<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Site\Controller;

use Joomla\CMS\MVC\Controller\BaseController;

\defined('_JEXEC') or die;

class DisplayController extends BaseController
{
    protected $default_view = 'form';

    /** Never cached: the form view shows one visitor's errors and values. */
    public function display($cachable = false, $urlparams = [])
    {
        return parent::display(false, $urlparams);
    }
}
