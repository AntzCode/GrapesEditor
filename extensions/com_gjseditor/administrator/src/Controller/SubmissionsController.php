<?php

/**
 * @package     GjsEditor
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsEditor\Administrator\Controller;

use Joomla\CMS\MVC\Controller\AdminController;

\defined('_JEXEC') or die;

class SubmissionsController extends AdminController
{
    protected $text_prefix = 'COM_GJSEDITOR_SUBMISSIONS';

    public function getModel($name = 'Submission', $prefix = 'Administrator', $config = ['ignore_request' => true])
    {
        return parent::getModel($name, $prefix, $config);
    }
}
