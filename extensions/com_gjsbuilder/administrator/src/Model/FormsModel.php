<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\Model;

use Joomla\CMS\MVC\Model\ListModel;

\defined('_JEXEC') or die;

class FormsModel extends ListModel
{
    public function __construct($config = [])
    {
        $config['filter_fields'] = $config['filter_fields'] ?? ['id', 'a.id', 'title', 'a.title', 'state', 'a.state', 'created', 'a.created', 'submissions'];

        parent::__construct($config);
    }

    protected function populateState($ordering = 'a.title', $direction = 'asc')
    {
        parent::populateState($ordering, $direction);
    }

    protected function getListQuery()
    {
        $db    = $this->getDatabase();
        $count = $db->getQuery(true)
            ->select('COUNT(*)')
            ->from($db->quoteName('#__gjsbuilder_submissions', 's'))
            ->where($db->quoteName('s.form_id') . ' = ' . $db->quoteName('a.id'));

        $query = $db->getQuery(true)
            ->select($db->quoteName(['a.id', 'a.title', 'a.alias', 'a.state', 'a.access', 'a.language', 'a.created', 'a.schema_version']))
            ->select('(' . $count . ') AS ' . $db->quoteName('submissions'))
            ->select($db->quoteName('ag.title', 'access_level'))
            ->from($db->quoteName('#__gjsbuilder_forms', 'a'))
            ->join('LEFT', $db->quoteName('#__viewlevels', 'ag'), $db->quoteName('ag.id') . ' = ' . $db->quoteName('a.access'));

        $search = trim((string) $this->getState('filter.search'));

        if ($search !== '') {
            $like = '%' . $search . '%';
            $query->where($db->quoteName('a.title') . ' LIKE :search')->bind(':search', $like);
        }

        $order = $db->escape($this->getState('list.ordering', 'a.title'));
        $dir   = strtoupper($this->getState('list.direction', 'ASC')) === 'DESC' ? 'DESC' : 'ASC';

        return $query->order($order . ' ' . $dir);
    }
}
