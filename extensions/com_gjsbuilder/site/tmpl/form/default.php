<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 *
 * @var  \AntzCode\Component\GjsBuilder\Site\View\Form\HtmlView  $this
 */

\defined('_JEXEC') or die;
?>
<div class="gjsbuilder-form-page">
    <h1><?php echo $this->escape($this->title); ?></h1>
    <div class="gjsbuilder-form"><?php echo $this->html; ?></div>
</div>
