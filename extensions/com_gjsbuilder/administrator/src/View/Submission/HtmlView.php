<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\View\Submission;

use Joomla\CMS\Language\Text;
use Joomla\CMS\MVC\View\HtmlView as BaseHtmlView;
use Joomla\CMS\Router\Route;
use Joomla\CMS\Toolbar\Toolbar;
use Joomla\CMS\Toolbar\ToolbarHelper;

\defined('_JEXEC') or die;

class HtmlView extends BaseHtmlView
{
    public $item;

    public function display($tpl = null)
    {
        $this->item = $this->get('Item');

        if (!$this->item || !$this->item->id) {
            throw new \Exception(Text::_('JERROR_PAGE_NOT_FOUND'), 404);
        }

        ToolbarHelper::title(Text::sprintf('COM_GJSBUILDER_SUBMISSION_TITLE', $this->item->id), 'envelope');
        Toolbar::getInstance()->linkButton('back', 'JTOOLBAR_BACK')
            ->url(Route::_('index.php?option=com_gjsbuilder&view=submissions&form_id=' . (int) $this->item->form_id, false))
            ->icon('icon-arrow-left');

        parent::display($tpl);
    }
}
