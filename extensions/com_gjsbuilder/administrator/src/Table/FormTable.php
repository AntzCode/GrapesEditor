<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\Table;

use Joomla\CMS\Factory;
use Joomla\CMS\Filter\OutputFilter;
use Joomla\CMS\Language\Text;
use Joomla\CMS\Table\Table;
use Joomla\Database\DatabaseDriver;
use AntzCode\Component\GjsBuilder\Administrator\Service\DocumentStore;

\defined('_JEXEC') or die;

class FormTable extends Table
{
    public function __construct(DatabaseDriver $db)
    {
        parent::__construct('#__gjsbuilder_forms', 'id', $db);
        $this->setColumnAlias('published', 'state');
    }

    public function check()
    {
        $this->title = trim((string) $this->title);

        if ($this->title === '') {
            $this->setError(Text::_('COM_GJSBUILDER_FORM_ERROR_TITLE'));

            return false;
        }

        $this->alias = OutputFilter::stringURLSafe(trim((string) $this->alias) ?: $this->title) ?: Factory::getDate()->format('Y-m-d-H-i-s');

        if (empty($this->uuid)) {
            $this->uuid = DocumentStore::newUuid();
        }

        foreach (['schema_json' => '{"version":1,"fields":[]}', 'layout_html' => '', 'settings_json' => '{}'] as $column => $default) {
            if ($this->$column === null) {
                $this->$column = $default;
            }
        }

        $now  = Factory::getDate()->toSql();
        $user = (int) Factory::getApplication()->getIdentity()->id;

        if (empty($this->id)) {
            $this->created    = $now;
            $this->created_by = $user;
        }

        $this->modified    = $now;
        $this->modified_by = $user;

        return parent::check();
    }

    /** A form with submissions is not deleted: unpublish it instead, or delete its submissions first. */
    public function delete($pk = null)
    {
        $pk    = (int) ($pk ?? $this->id);
        $query = $this->_db->getQuery(true)
            ->select('COUNT(*)')
            ->from($this->_db->quoteName('#__gjsbuilder_submissions'))
            ->where($this->_db->quoteName('form_id') . ' = ' . $pk);

        if ((int) $this->_db->setQuery($query)->loadResult() > 0) {
            $this->setError(Text::_('COM_GJSBUILDER_FORM_ERROR_HAS_SUBMISSIONS'));

            return false;
        }

        return parent::delete($pk);
    }
}
