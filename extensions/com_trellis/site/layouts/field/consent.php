<?php

/**
 * @package     Trellis
 * @copyright   (C) 2026 Trellis contributors
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

\defined('_JEXEC') or die;

use Joomla\CMS\Layout\FileLayout;

// Same markup as a text input (the input type comes from the field), so an override of field.checkbox applies.
echo (new FileLayout('field.checkbox', null, ['component' => 'com_trellis', 'client' => 0]))->render($displayData);
