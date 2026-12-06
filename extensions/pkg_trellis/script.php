<?php

/**
 * @package     Trellis
 * @copyright   (C) 2026 Trellis contributors
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

\defined('_JEXEC') or die;

use Joomla\CMS\Factory;
use Joomla\CMS\Installer\InstallerAdapter;
use Joomla\Database\DatabaseInterface;

class Pkg_TrellisInstallerScript
{
    protected $minimumPhp = '8.1.0';

    protected $minimumJoomla = '5.2.0';

    public function preflight(string $type, InstallerAdapter $parent): bool
    {
        if (version_compare(PHP_VERSION, $this->minimumPhp, '<') || version_compare(JVERSION, $this->minimumJoomla, '<')) {
            Factory::getApplication()->enqueueMessage(
                sprintf('Trellis needs PHP %s and Joomla %s or newer.', $this->minimumPhp, $this->minimumJoomla),
                'error'
            );

            return false;
        }

        return true;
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
            ->where($db->quoteName('element') . ' = ' . $db->quote('trellis'))
            ->whereIn($db->quoteName('folder'), ['editors', 'content'], \Joomla\Database\ParameterType::STRING);

        $db->setQuery($query)->execute();
    }
}
