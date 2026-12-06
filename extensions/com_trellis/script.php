<?php

/**
 * @package     Trellis
 * @copyright   (C) 2026 Trellis contributors
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

\defined('_JEXEC') or die;

use Joomla\CMS\Component\ComponentHelper;
use Joomla\CMS\Factory;
use Joomla\CMS\Installer\InstallerAdapter;
use Joomla\Database\DatabaseInterface;

class Com_TrellisInstallerScript
{
    /** Child tables before their parents. */
    private const TABLES = [
        '#__trellis_document_revisions',
        '#__trellis_documents',
        '#__trellis_submission_values',
        '#__trellis_submissions',
        '#__trellis_forms',
    ];

    /** Drops the component's tables unless the site chose to keep them (Options: Keep Data on Uninstall). */
    public function uninstall(InstallerAdapter $parent): bool
    {
        if ((int) ComponentHelper::getParams('com_trellis')->get('keep_data', 0) === 1) {
            Factory::getApplication()->enqueueMessage('Trellis data (forms, submissions, builder documents) was kept.', 'notice');

            return true;
        }

        $db = Factory::getContainer()->get(DatabaseInterface::class);

        foreach (self::TABLES as $table) {
            $db->setQuery('DROP TABLE IF EXISTS ' . $db->quoteName($table))->execute();
        }

        return true;
    }
}
