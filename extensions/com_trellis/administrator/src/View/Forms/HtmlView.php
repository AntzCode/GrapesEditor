<?php

/**
 * @package     Trellis
 * @copyright   (C) 2026 Trellis contributors
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace Trellis\Component\Trellis\Administrator\View\Forms;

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

        ToolbarHelper::title(Text::_('COM_TRELLIS_FORMS'), 'list');

        $user = Factory::getApplication()->getIdentity();

        if ($user->authorise('core.create', 'com_trellis')) {
            ToolbarHelper::addNew('form.add');
        }

        if ($user->authorise('core.edit.state', 'com_trellis')) {
            ToolbarHelper::publish('forms.publish', 'JTOOLBAR_PUBLISH', true);
            ToolbarHelper::unpublish('forms.unpublish', 'JTOOLBAR_UNPUBLISH', true);
        }

        if ($user->authorise('core.delete', 'com_trellis')) {
            ToolbarHelper::deleteList('COM_TRELLIS_FORMS_DELETE_CONFIRM', 'forms.delete');
        }

        if ($user->authorise('core.admin', 'com_trellis')) {
            ToolbarHelper::preferences('com_trellis');
        }

        parent::display($tpl);
    }
}
