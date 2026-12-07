<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

\defined('_JEXEC') or die;

use Joomla\CMS\Component\ComponentHelper;
use Joomla\CMS\Factory;
use Joomla\CMS\Installer\InstallerAdapter;
use Joomla\Database\DatabaseInterface;

class Com_GjsBuilderInstallerScript
{
    /** Child tables before their parents. */
    private const TABLES = [
        '#__gjsbuilder_document_revisions',
        '#__gjsbuilder_documents',
        '#__gjsbuilder_submission_values',
        '#__gjsbuilder_submissions',
        '#__gjsbuilder_forms',
    ];

    /** Drops the component's tables unless the site chose to keep them (Options: Keep Data on Uninstall). */
    public function uninstall(InstallerAdapter $parent): bool
    {
        if ((int) ComponentHelper::getParams('com_gjsbuilder')->get('keep_data', 0) === 1) {
            Factory::getApplication()->enqueueMessage('Grapes Builder data (forms, submissions, builder documents) was kept.', 'notice');

            return true;
        }

        $db = Factory::getContainer()->get(DatabaseInterface::class);

        foreach (self::TABLES as $table) {
            $db->setQuery('DROP TABLE IF EXISTS ' . $db->quoteName($table))->execute();
        }

        return true;
    }
}
