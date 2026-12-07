<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\Model;

use Joomla\CMS\Factory;
use Joomla\CMS\MVC\Model\ListModel;
use Joomla\Database\ParameterType;

\defined('_JEXEC') or die;

class SubmissionsModel extends ListModel
{
    public function __construct($config = [])
    {
        $config['filter_fields'] = $config['filter_fields'] ?? ['id', 'a.id', 'created', 'a.created', 'status', 'a.status', 'form_id', 'a.form_id'];

        parent::__construct($config);
    }

    protected function populateState($ordering = 'a.created', $direction = 'desc')
    {
        $formId = Factory::getApplication()->getInput()->getInt('form_id', 0);
        $this->setState('filter.form_id', $formId ?: (int) $this->getUserStateFromRequest($this->context . '.filter.form_id', 'form_id', 0, 'int'));

        parent::populateState($ordering, $direction);
    }

    protected function getStoreId($id = '')
    {
        return parent::getStoreId($id . ':' . $this->getState('filter.form_id'));
    }

    protected function getListQuery()
    {
        $db    = $this->getDatabase();
        $query = $db->getQuery(true)
            ->select($db->quoteName(['a.id', 'a.form_id', 'a.created', 'a.status', 'a.source_context', 'a.source_item_id', 'a.page_url', 'a.data_json']))
            ->select($db->quoteName('f.title', 'form_title'))
            ->from($db->quoteName('#__gjsbuilder_submissions', 'a'))
            ->join('LEFT', $db->quoteName('#__gjsbuilder_forms', 'f'), $db->quoteName('f.id') . ' = ' . $db->quoteName('a.form_id'));

        $formId = (int) $this->getState('filter.form_id');

        if ($formId > 0) {
            $query->where($db->quoteName('a.form_id') . ' = :form')->bind(':form', $formId, ParameterType::INTEGER);
        }

        $order = $db->escape($this->getState('list.ordering', 'a.created'));
        $dir   = strtoupper($this->getState('list.direction', 'DESC')) === 'ASC' ? 'ASC' : 'DESC';

        return $query->order($order . ' ' . $dir . ', a.id ' . $dir);
    }

    /** id => title, for the form filter. */
    public function getForms(): array
    {
        $db = $this->getDatabase();

        return $db->setQuery(
            $db->getQuery(true)->select($db->quoteName(['id', 'title']))->from($db->quoteName('#__gjsbuilder_forms'))->order($db->quoteName('title'))
        )->loadAssocList('id', 'title');
    }
}
