<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

\defined('_JEXEC') or die;

use Joomla\CMS\Factory;
use Joomla\CMS\Installer\InstallerAdapter;
use Joomla\Database\DatabaseInterface;
use Joomla\Registry\Registry;

class Pkg_GjsBuilderInstallerScript
{
    protected $minimumPhp = '8.1.0';

    protected $minimumJoomla = '5.2.0';

    public function preflight(string $type, InstallerAdapter $parent): bool
    {
        if (version_compare(PHP_VERSION, $this->minimumPhp, '<') || version_compare(JVERSION, $this->minimumJoomla, '<')) {
            Factory::getApplication()->enqueueMessage(
                sprintf('Grapes Builder needs PHP %s and Joomla %s or newer.', $this->minimumPhp, $this->minimumJoomla),
                'error'
            );

            return false;
        }

        return true;
    }

    /**
     * Before the editor plugin goes: whoever has Grapes Builder as their editor (the site default or a user's own
     * choice) gets TinyMCE, or no editor if TinyMCE is off, instead of an editor that no longer exists.
     */
    public function uninstall(InstallerAdapter $parent): void
    {
        $db       = Factory::getContainer()->get(DatabaseInterface::class);
        $fallback = $this->fallbackEditor($db);

        $query = $db->getQuery(true)
            ->select($db->quoteName(['id', 'params']))
            ->from($db->quoteName('#__users'))
            ->where($db->quoteName('params') . ' LIKE ' . $db->quote('%"editor":"gjsbuilder"%'));

        foreach ($db->setQuery($query)->loadObjectList() as $user) {
            $params = new Registry($user->params);
            $params->set('editor', '');
            $update = $db->getQuery(true)
                ->update($db->quoteName('#__users'))
                ->set($db->quoteName('params') . ' = ' . $db->quote($params->toString()))
                ->where($db->quoteName('id') . ' = ' . (int) $user->id);
            $db->setQuery($update)->execute();
        }

        if (Factory::getApplication()->get('editor') === 'gjsbuilder') {
            $this->setGlobalEditor($fallback);
        }
    }

    private function fallbackEditor(DatabaseInterface $db): string
    {
        $query = $db->getQuery(true)
            ->select('COUNT(*)')
            ->from($db->quoteName('#__extensions'))
            ->where($db->quoteName('type') . ' = ' . $db->quote('plugin'))
            ->where($db->quoteName('folder') . ' = ' . $db->quote('editors'))
            ->where($db->quoteName('element') . ' = ' . $db->quote('tinymce'))
            ->where($db->quoteName('enabled') . ' = 1');

        return (int) $db->setQuery($query)->loadResult() ? 'tinymce' : 'none';
    }

    /** The way Global Configuration writes configuration.php. */
    private function setGlobalEditor(string $editor): void
    {
        $file = JPATH_CONFIGURATION . '/configuration.php';

        if (!class_exists('JConfig')) {
            require_once $file;
        }

        $config = new Registry(new \JConfig());
        $config->set('editor', $editor);

        $readonly = !is_writable($file);

        if ($readonly) {
            @chmod($file, 0644);
        }

        if (!@file_put_contents($file, $config->toString('PHP', ['class' => 'JConfig', 'closingtag' => false]))) {
            Factory::getApplication()->enqueueMessage(
                sprintf('Grapes Builder was the default editor, and configuration.php could not be changed: set the editor to "%s" in Global Configuration.', $editor),
                'warning'
            );
        }

        if ($readonly) {
            @chmod($file, 0444);
        }

        Factory::getApplication()->set('editor', $editor);
    }

    /** Plugins are installed disabled; on first install, switch ours on. */
    public function postflight(string $type, InstallerAdapter $parent): void
    {
        if ($type !== 'install') {
            return;
        }

        $db    = Factory::getContainer()->get(DatabaseInterface::class);
        $query = $db->getQuery(true)
            ->update($db->quoteName('#__extensions'))
            ->set($db->quoteName('enabled') . ' = 1')
            ->where($db->quoteName('type') . ' = ' . $db->quote('plugin'))
            ->where($db->quoteName('element') . ' = ' . $db->quote('gjsbuilder'))
            ->whereIn($db->quoteName('folder'), ['editors', 'content'], \Joomla\Database\ParameterType::STRING);

        $db->setQuery($query)->execute();
    }
}
