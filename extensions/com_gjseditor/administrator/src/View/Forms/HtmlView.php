<?php

/**
 * @package     GjsEditor
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsEditor\Administrator\View\Forms;

use Joomla\CMS\Factory;
use Joomla\CMS\Language\Text;
use Joomla\CMS\MVC\View\HtmlView as BaseHtmlView;
use Joomla\CMS\Toolbar\ToolbarHelper;

\defined('_JEXEC') or die;

class HtmlView extends BaseHtmlView
{
    public array $items = [];

    public $pagination;

    public $state;

    public function display($tpl = null)
    {
        $model            = $this->getModel();
        $this->items      = $model->getItems() ?: [];
        $this->pagination = $model->getPagination();
        $this->state      = $model->getState();

        ToolbarHelper::title(Text::_('COM_GJSEDITOR_FORMS'), 'list');

        $user = Factory::getApplication()->getIdentity();

        if ($user->authorise('core.create', 'com_gjseditor')) {
            ToolbarHelper::addNew('form.add');
        }

        if ($user->authorise('core.edit.state', 'com_gjseditor')) {
            ToolbarHelper::publish('forms.publish', 'JTOOLBAR_PUBLISH', true);
            ToolbarHelper::unpublish('forms.unpublish', 'JTOOLBAR_UNPUBLISH', true);
        }

        if ($user->authorise('core.delete', 'com_gjseditor')) {
            ToolbarHelper::deleteList('COM_GJSEDITOR_FORMS_DELETE_CONFIRM', 'forms.delete');
        }

        if ($user->authorise('core.admin', 'com_gjseditor')) {
            ToolbarHelper::preferences('com_gjseditor');
        }

        parent::display($tpl);
    }
}
