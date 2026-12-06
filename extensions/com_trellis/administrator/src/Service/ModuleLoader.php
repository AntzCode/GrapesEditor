<?php

/**
 * @package     Trellis
 * @copyright   (C) 2026 Trellis contributors
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace Trellis\Component\Trellis\Administrator\Service;

use Joomla\CMS\Factory;
use Joomla\CMS\Helper\ModuleHelper;
use Joomla\CMS\Language\LanguageHelper;
use Joomla\Database\DatabaseInterface;
use Joomla\Database\ParameterType;
use Joomla\Registry\Registry;

\defined('_JEXEC') or die;

/**
 * Loads and renders site modules placed in builder documents (docs/06).
 *
 * Unlike ModuleHelper::getModuleById(), menu assignment is ignored: the placement is the assignment, so
 * modules set to "No pages" (the usual way to keep a module for embedding) still render. Published state,
 * dates, access and language are enforced as in core.
 */
final class ModuleLoader
{
    /** Chrome names offered when the template has none of its own. */
    public const CORE_CHROMES = ['none', 'html5', 'outline', 'table'];

    private static int $depth = 0;

    /** @var array<int, true> Modules being rendered, to stop a module containing itself. */
    private static array $stack = [];

    public function __construct(private readonly DatabaseInterface $db)
    {
    }

    public static function create(): self
    {
        return new self(Factory::getContainer()->get(DatabaseInterface::class));
    }

    /**
     * @param int[] $viewLevels  Access levels allowed to see the module.
     */
    public function load(int $id, array $viewLevels, ?string $language = null): ?object
    {
        $now   = Factory::getDate()->toSql();
        $query = $this->db->getQuery(true)
            ->select($this->db->quoteName(['m.id', 'm.title', 'm.module', 'm.position', 'm.content', 'm.showtitle', 'm.params']))
            ->from($this->db->quoteName('#__modules', 'm'))
            ->join('INNER', $this->db->quoteName('#__extensions', 'e'), 'e.element = m.module AND e.client_id = m.client_id')
            ->where([
                $this->db->quoteName('m.id') . ' = :id',
                $this->db->quoteName('m.published') . ' = 1',
                $this->db->quoteName('e.enabled') . ' = 1',
                $this->db->quoteName('m.client_id') . ' = 0',
                '(' . $this->db->quoteName('m.publish_up') . ' IS NULL OR ' . $this->db->quoteName('m.publish_up') . ' <= :now1)',
                '(' . $this->db->quoteName('m.publish_down') . ' IS NULL OR ' . $this->db->quoteName('m.publish_down') . ' >= :now2)',
            ])
            ->whereIn($this->db->quoteName('m.access'), $viewLevels ?: [1])
            ->bind(':id', $id, ParameterType::INTEGER)
            ->bind(':now1', $now)
            ->bind(':now2', $now);

        if ($language !== null) {
            $query->whereIn($this->db->quoteName('m.language'), [$language, '*'], ParameterType::STRING);
        }

        $module = $this->db->setQuery($query)->loadObject();

        if (!$module) {
            return null;
        }

        // As ModuleHelper::cleanModuleList() prepares modules for rendering.
        $module->name     = substr($module->module, 4);
        $module->style    = null;
        $module->position = strtolower((string) $module->position);
        $module->menuid   = 0;

        return $module;
    }

    /**
     * Render a module with a placement's chrome and title setting. Returns '' for a missing module, and when
     * the module is already being rendered further up (a module containing itself) or nesting is too deep.
     *
     * @param string $showTitle  'inherit', 'show' or 'hide'
     */
    public function render(int $id, string $chrome, string $showTitle, array $viewLevels, ?string $language): string
    {
        if (isset(self::$stack[$id]) || self::$depth >= 3) {
            return '';
        }

        $module = $this->load($id, $viewLevels, $language);

        if (!$module) {
            return '';
        }

        if ($showTitle === 'show' || $showTitle === 'hide') {
            $module->showtitle = $showTitle === 'show' ? 1 : 0;
        }

        self::$stack[$id] = true;
        self::$depth++;

        try {
            return ModuleHelper::renderModule($module, ['style' => $chrome ?: 'none']);
        } finally {
            self::$depth--;
            unset(self::$stack[$id]);
        }
    }

    /** Render all modules in a position (menu assignment applies, as for any position). */
    public function renderPosition(string $position, string $chrome): string
    {
        if (self::$depth >= 3) {
            return '';
        }

        self::$depth++;

        try {
            $html = '';

            foreach (ModuleHelper::getModules($position) as $module) {
                if (isset(self::$stack[(int) $module->id])) {
                    continue;
                }

                $html .= ModuleHelper::renderModule($module, ['style' => $chrome ?: 'none']);
            }

            return $html;
        } finally {
            self::$depth--;
        }
    }

    /**
     * Site modules for the builder's module panel.
     *
     * @return array<int, array<string, mixed>>
     */
    public function listForBuilder(string $search = '', int $limit = 500): array
    {
        $query = $this->db->getQuery(true)
            ->select($this->db->quoteName(['m.id', 'm.title', 'm.module', 'm.position', 'm.published', 'm.language', 'm.params']))
            ->select($this->db->quoteName('ag.title', 'access_title'))
            ->from($this->db->quoteName('#__modules', 'm'))
            ->join('LEFT', $this->db->quoteName('#__viewlevels', 'ag'), 'ag.id = m.access')
            ->where($this->db->quoteName('m.client_id') . ' = 0')
            ->where($this->db->quoteName('m.published') . ' IN (0, 1)')
            ->order($this->db->quoteName(['m.module', 'm.title']))
            ->setLimit($limit);

        if ($search !== '') {
            $like = '%' . $search . '%';
            $query->where('(' . $this->db->quoteName('m.title') . ' LIKE :s1 OR ' . $this->db->quoteName('m.module') . ' LIKE :s2)')
                ->bind(':s1', $like)
                ->bind(':s2', $like);
        }

        $rows = $this->db->setQuery($query)->loadObjectList();

        return array_map(static function (object $row): array {
            $params = new Registry($row->params);

            return [
                'id'        => (int) $row->id,
                'title'     => $row->title,
                'module'    => $row->module,
                'position'  => $row->position,
                'published' => (int) $row->published === 1,
                'access'    => $row->access_title,
                'language'  => $row->language,
                // A module's own "Module Style" overrides the placement's chrome (core behaviour, docs/06).
                'style'     => (string) $params->get('style', ''),
            ];
        }, $rows);
    }

    /** @return string[] Positions in use by site modules. */
    public function positions(): array
    {
        $query = $this->db->getQuery(true)
            ->select('DISTINCT ' . $this->db->quoteName('position'))
            ->from($this->db->quoteName('#__modules'))
            ->where($this->db->quoteName('client_id') . ' = 0')
            ->where($this->db->quoteName('published') . ' IN (0, 1)')
            ->where($this->db->quoteName('position') . ' <> ' . $this->db->quote(''))
            ->order($this->db->quoteName('position'));

        return $this->db->setQuery($query)->loadColumn();
    }

    /** @return string[] Core chromes plus the default site template's own. */
    public static function chromes(string $template): array
    {
        $chromes = self::CORE_CHROMES;

        foreach (glob(JPATH_ROOT . '/templates/' . $template . '/html/layouts/chromes/*.php') ?: [] as $file) {
            $chromes[] = basename($file, '.php');
        }

        return array_values(array_unique($chromes));
    }

    /** The language filter for the current site request, as getModuleList() applies it. */
    public static function currentLanguage(): ?string
    {
        $app = Factory::getApplication();

        return $app->isClient('site') && $app->getLanguageFilter() ? $app->getLanguage()->getTag() : null;
    }
}
