<?php

/**
 * @package     Trellis
 * @copyright   (C) 2026 Trellis contributors
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace Trellis\Component\Trellis\Administrator\View\Submissions;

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

        ToolbarHelper::title(Text::_('COM_TRELLIS_SUBMISSIONS'), 'envelope');

        if (Factory::getApplication()->getIdentity()->authorise('core.delete', 'com_trellis')) {
            ToolbarHelper::deleteList('COM_TRELLIS_SUBMISSIONS_DELETE_CONFIRM', 'submissions.delete');
        }

        parent::display($tpl);
    }
}
