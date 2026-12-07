<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\View\Dashboard;

use Joomla\CMS\Language\Text;
use Joomla\CMS\MVC\View\HtmlView as BaseHtmlView;
use Joomla\CMS\Toolbar\ToolbarHelper;
use AntzCode\Component\GjsBuilder\Administrator\Service\DocumentStore;

\defined('_JEXEC') or die;

class HtmlView extends BaseHtmlView
{
    /** @var array<int, object> */
    public array $documents = [];

    public function display($tpl = null): void
    {
        $this->documents = DocumentStore::create()->listRecent(50);

        ToolbarHelper::title(Text::_('COM_GJSBUILDER'), 'puzzle-piece');

        parent::display($tpl);
    }
}
