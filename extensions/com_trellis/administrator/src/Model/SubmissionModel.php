<?php

/**
 * @package     Trellis
 * @copyright   (C) 2026 Trellis contributors
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace Trellis\Component\Trellis\Administrator\Model;

use Joomla\CMS\MVC\Model\AdminModel;

\defined('_JEXEC') or die;

/** A submission: read-only in the prototype (view, mark read, delete). */
class SubmissionModel extends AdminModel
{
    public function getTable($name = 'Submission', $prefix = 'Administrator', $options = [])
    {
        return parent::getTable($name, $prefix, $options);
    }

    public function getForm($data = [], $loadData = true)
    {
        return false;
    }

    public function getItem($pk = null)
    {
        $item = parent::getItem($pk);

        if ($item && $item->id) {
            $item->data = json_decode((string) $item->data_json, true) ?: [];

            $db              = $this->getDatabase();
            $item->formTitle = (string) $db->setQuery(
                $db->getQuery(true)->select($db->quoteName('title'))->from($db->quoteName('#__trellis_forms'))->where($db->quoteName('id') . ' = ' . (int) $item->form_id)
            )->loadResult();

            if ($item->status === 'new') {
                $table = $this->getTable();
                $table->load($item->id);
                $table->status = 'read';
                $table->store();
            }
        }

        return $item;
    }
}
