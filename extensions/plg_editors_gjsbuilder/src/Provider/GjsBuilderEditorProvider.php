<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Plugin\Editors\GjsBuilder\Provider;

use Joomla\CMS\Application\CMSApplicationInterface;
use Joomla\CMS\Editor\AbstractEditorProvider;
use Joomla\CMS\Editor\Editor;
use Joomla\CMS\Language\Text;
use Joomla\CMS\Session\Session;
use Joomla\CMS\Uri\Uri;
use Joomla\Database\DatabaseInterface;
use Joomla\CMS\Factory;
use Joomla\Event\DispatcherInterface;
use Joomla\Registry\Registry;
use AntzCode\Component\GjsBuilder\Administrator\Service\DocumentStore;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormRepository;

\defined('_JEXEC') or die;

/**
 * Hosts the GrapesJS builder in a Joomla editor field.
 *
 * The textarea stays the form's source of truth for the HTML. The project data, scoped CSS and document UUID
 * travel in hidden "gjsbuilder[<field>][...]" inputs, which plg_content_gjsbuilder stores after the item is saved.
 */
final class GjsBuilderEditorProvider extends AbstractEditorProvider
{
    public const VERSION = '0.1.0';

    /** Fields that open in the builder; everything else uses the fallback editor. */
    private const BUILDER_FIELDS = [
        'com_content' => ['jform[articletext]'],
        'com_gjsbuilder' => ['jform[layout_html]'],
    ];

    public function __construct(
        private readonly Registry $params,
        private readonly CMSApplicationInterface $application,
        DispatcherInterface $dispatcher
    ) {
        $this->setDispatcher($dispatcher);
    }

    public function getName(): string
    {
        return 'gjsbuilder';
    }

    public function display(string $name, string $content = '', array $attributes = [], array $params = []): string
    {
        // Joomla's editor field passes the value HTML-escaped (ENT_COMPAT).
        $html = htmlspecialchars_decode($content, ENT_COMPAT);
        $id   = $attributes['id'] ?: $name;

        if (!$this->useBuilder($name, $html)) {
            return $this->displayFallback($name, $content, $attributes, $params);
        }

        $field = $this->fieldKey($name);
        $mode  = $this->application->getInput()->getCmd('option') === 'com_gjsbuilder' && $field === 'layout_html' ? 'form' : 'page';
        $state = $mode === 'form' ? $this->loadFormState($html) : $this->loadState($html);

        $wa = $this->application->getDocument()->getWebAssetManager();
        $wa->registerAndUseStyle('plg_editors_gjsbuilder.editor', 'plg_editors_gjsbuilder/gjsbuilder-editor.css')
            ->registerAndUseScript(
                'plg_editors_gjsbuilder.editor',
                'plg_editors_gjsbuilder/gjsbuilder-editor.js',
                ['version' => self::VERSION],
                ['type' => 'module'],
                ['editors']
            );

        $this->application->getDocument()->addScriptOptions('plg_editors_gjsbuilder', [
            $id => [
                'field'        => $field,
                'mode'         => $mode,
                'canCode'      => $this->application->getIdentity()->authorise('gjsbuilder.code', 'com_gjsbuilder'),
                'uuid'         => $state['uuid'],
                'project'      => $state['project'],
                'css'          => $state['css'],
                'fork'         => $state['fork'],
                'drift'        => $state['drift'],
                'siteRoot'     => Uri::root(),
                'canvasStyles' => $this->canvasStyles(),
                'version'      => self::VERSION,
                'language'     => $this->itemLanguage(),
                'token'        => Session::getFormToken(),
                'endpoints'    => [
                    'modules' => 'index.php?option=com_gjsbuilder&task=builder.modules&format=json',
                    'forms'   => 'index.php?option=com_gjsbuilder&task=builder.forms&format=json',
                    'sign'    => 'index.php?option=com_gjsbuilder&task=builder.sign&format=json',
                    'preview' => Uri::root() . 'index.php?option=com_gjsbuilder&task=preview.render&format=json',
                    'media'   => 'index.php?option=com_media&task=api.files&format=json',
                ],
                'mediaAdapters' => $this->mediaAdapters(),
            ],
        ], true);

        Text::script('PLG_EDITORS_GJSBUILDER_DRIFT_NOTICE');

        $buttons = $this->displayButtons(
            $params['buttons'] ?? true,
            ['asset' => $params['asset'] ?? 0, 'author' => $params['author'] ?? 0, 'editorId' => $id]
        );

        $prefix = 'gjsbuilder[' . $field . ']';

        return '<gjsbuilder-editor data-editor-id="' . htmlspecialchars($id, ENT_QUOTES) . '">'
            . '<textarea name="' . htmlspecialchars($name, ENT_QUOTES) . '" id="' . htmlspecialchars($id, ENT_QUOTES)
            . '" hidden>' . $content . '</textarea>'
            . '<input type="hidden" name="' . $prefix . '[uuid]" value="" data-gjsbuilder="uuid">'
            . '<input type="hidden" name="' . $prefix . '[project]" value="" data-gjsbuilder="project">'
            . '<input type="hidden" name="' . $prefix . '[css]" value="" data-gjsbuilder="css">'
            . '<div class="gjsbuilder-editor__mount"></div>'
            . '</gjsbuilder-editor>'
            . $buttons;
    }

    private function useBuilder(string $name, string $html): bool
    {
        if (str_contains($html, 'data-gjsbuilder-doc')) {
            return true;
        }

        $option = $this->application->getInput()->getCmd('option');

        return \in_array($name, self::BUILDER_FIELDS[$option] ?? [], true);
    }

    /** "jform[articletext]" -> "articletext" */
    private function fieldKey(string $name): string
    {
        return preg_match('/\[([a-z0-9_]+)\]$/i', $name, $m) ? strtolower($m[1]) : preg_replace('/\W/', '', $name);
    }

    /**
     * @return array{uuid: ?string, project: ?array, css: ?string, fork: bool, drift: bool}
     */
    private function loadState(string $html): array
    {
        $state = ['uuid' => null, 'project' => null, 'css' => null, 'fork' => false, 'drift' => false];
        $uuids = DocumentStore::findUuids($html);

        if (!$uuids) {
            return $state;
        }

        $state['uuid'] = $uuids[0];
        $store         = DocumentStore::create();
        $doc           = $store->findForText($uuids[0], $html);

        if (!$doc) {
            // Edited outside the builder (or an unknown document): the editor rebuilds from the HTML, and
            // takes the last saved styles, whose classes mostly still match.
            $known          = $store->find($uuids[0]);
            $state['drift'] = $known !== null;
            $state['css']   = $known?->css;

            return $state;
        }

        $state['project'] = json_decode($doc->project_json, true) ?: null;

        // A copy of another item's document (batch copy, save as copy) gets its own UUID on this edit.
        $itemId        = $this->currentItemId();
        $state['fork'] = $itemId > 0 && (int) $doc->item_id > 0 && (int) $doc->item_id !== $itemId;

        return $state;
    }

    /**
     * A form's layout: its builder project and CSS live in #__gjsbuilder_forms. The layout is only edited in the
     * builder, so there is no drift check; without a project the editor rebuilds from the HTML, whose field
     * placeholders carry their full definitions.
     *
     * @return array{uuid: ?string, project: ?array, css: ?string, fork: bool, drift: bool}
     */
    private function loadFormState(string $html): array
    {
        $state = ['uuid' => null, 'project' => null, 'css' => null, 'fork' => false, 'drift' => false];
        $uuid  = DocumentStore::findUuids($html)[0] ?? null;
        $form  = $uuid ? FormRepository::create()->findByUuid($uuid) : null;

        if (!$form) {
            return $state;
        }

        $state['uuid']    = $uuid;
        $state['project'] = json_decode((string) $form->project_json, true) ?: null;
        $state['css']     = $state['project'] ? null : (string) $form->css;

        return $state;
    }

    /**
     * Filesystem adapters of the core local filesystem plugin ("local-images" and so on). Third-party
     * adapters (S3 and others) are a later addition (docs/05).
     *
     * @return string[]
     */
    private function mediaAdapters(): array
    {
        $plugin = \Joomla\CMS\Plugin\PluginHelper::getPlugin('filesystem', 'local');

        if (!$plugin) {
            return [];
        }

        $params      = new Registry($plugin->params ?? '{}');
        $directories = array_column((array) json_decode(json_encode($params->get('directories', [])), true), 'directory');

        return array_map(static fn (string $dir) => 'local-' . $dir, $directories ?: ['images']);
    }

    /** Language of the item being edited, for module previews ("*" for all). */
    private function itemLanguage(): string
    {
        $key  = $this->application->getInput()->getCmd('option') === 'com_gjsbuilder' ? 'com_gjsbuilder.edit.form.data' : 'com_content.edit.article.data';
        $data = $this->application->getUserState($key, []);

        return \is_array($data) && !empty($data['language']) ? (string) $data['language'] : '*';
    }

    private function currentItemId(): int
    {
        $input = $this->application->getInput();

        return $input->getInt('a_id') ?: $input->getInt('id');
    }

    /** @return string[] */
    private function canvasStyles(): array
    {
        $urls = array_filter(array_map('trim', preg_split('/\R/', (string) $this->params->get('canvas_styles', ''))));

        if (!$urls) {
            [$template, $style] = $this->siteTemplateStyle();
            $base               = "media/templates/site/$template/css";
            $candidates         = ["$base/template.min.css"];

            // Cassiopeia-style templates keep their colours and fonts in per-style sheets (S3): without them,
            // variables such as the primary colour are undefined and buttons render transparent.
            foreach (['colorName', 'useFontScheme'] as $param) {
                $sheet = preg_replace('/[^a-z0-9_-]/i', '', (string) $style->get($param, ''));

                if ($sheet !== '' && $sheet !== '0') {
                    $candidates[] = "$base/global/$sheet.min.css";
                }
            }

            $candidates[] = "$base/user.css";
            $candidates[] = 'media/system/css/joomla-fontawesome.min.css';

            foreach ($candidates as $path) {
                if (is_file(JPATH_ROOT . '/' . $path)) {
                    $urls[] = $path;
                }
            }
        }

        $urls[] = 'media/plg_content_gjsbuilder/css/gjsbuilder.css';
        $urls[] = 'media/com_gjsbuilder/css/forms.css';
        $root   = Uri::root();

        return array_values(array_map(
            static fn (string $url) => preg_match('#^(https?:)?//#', $url) ? $url : $root . ltrim($url, '/'),
            $urls
        ));
    }

    /** @return array{0: string, 1: Registry} The default site template and its style parameters. */
    private function siteTemplateStyle(): array
    {
        $db    = Factory::getContainer()->get(DatabaseInterface::class);
        $query = $db->getQuery(true)
            ->select($db->quoteName(['template', 'params']))
            ->from($db->quoteName('#__template_styles'))
            ->where($db->quoteName('client_id') . ' = 0')
            ->where($db->quoteName('home') . ' = ' . $db->quote('1'));
        $row = $db->setQuery($query)->loadObject();

        return [
            preg_replace('/[^a-z0-9_-]/i', '', (string) ($row->template ?? '')) ?: 'cassiopeia',
            new Registry($row->params ?? '{}'),
        ];
    }

    private function displayFallback(string $name, string $content, array $attributes, array $params): string
    {
        $fallback = (string) $this->params->get('fallback', 'tinymce');

        if ($fallback === '' || $fallback === $this->getName()) {
            $fallback = 'none';
        }

        return Editor::getInstance($fallback)->display(
            $name,
            $content,
            $attributes['width'] ?? '',
            $attributes['height'] ?? '',
            $attributes['col'] ?? '',
            $attributes['row'] ?? '',
            $params['buttons'] ?? true,
            $attributes['id'] ?? null,
            $params['asset'] ?? null,
            $params['author'] ?? null,
            $params
        );
    }
}
