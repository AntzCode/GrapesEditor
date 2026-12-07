<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\View\Submissions;

use Joomla\CMS\Factory;
use Joomla\CMS\Language\Text;
use Joomla\CMS\MVC\View\HtmlView as BaseHtmlView;
use Joomla\CMS\Toolbar\ToolbarHelper;

\defined('_JEXEC') or die;

class HtmlView extends BaseHtmlView
{
    public array $items = [];

    public array $forms = [];

    public $pagination;

    public $state;

    public function display($tpl = null)
    {
        $model            = $this->getModel();
        $this->items      = $model->getItems() ?: [];
        $this->pagination = $model->getPagination();
        $this->state      = $model->getState();
        $this->forms      = $model->getForms();

        ToolbarHelper::title(Text::_('COM_GJSBUILDER_SUBMISSIONS'), 'envelope');

        if (Factory::getApplication()->getIdentity()->authorise('core.delete', 'com_gjsbuilder')) {
            ToolbarHelper::deleteList('COM_GJSBUILDER_SUBMISSIONS_DELETE_CONFIRM', 'submissions.delete');
        }

        parent::display($tpl);
    }
}
