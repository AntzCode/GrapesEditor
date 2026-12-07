<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\Table;

use Joomla\CMS\Table\Table;
use Joomla\Database\DatabaseDriver;

\defined('_JEXEC') or die;

class SubmissionTable extends Table
{
    public function __construct(DatabaseDriver $db)
    {
        parent::__construct('#__gjsbuilder_submissions', 'id', $db);
    }

    /** Values go with their submission. */
    public function delete($pk = null)
    {
        $pk = (int) ($pk ?? $this->id);

        if (!parent::delete($pk)) {
            return false;
        }

        $query = $this->_db->getQuery(true)
            ->delete($this->_db->quoteName('#__gjsbuilder_submission_values'))
            ->where($this->_db->quoteName('submission_id') . ' = ' . $pk);
        $this->_db->setQuery($query)->execute();

        return true;
    }
}
