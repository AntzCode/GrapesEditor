<?php

/**
 * @package     GjsEditor
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 *
 * @var  \AntzCode\Component\GjsEditor\Site\View\Form\HtmlView  $this
 */

\defined('_JEXEC') or die;
?>
<div class="gjseditor-form-page">
    <h1><?php echo $this->escape($this->title); ?></h1>
    <div class="gjseditor-form"><?php echo $this->html; ?></div>
</div>
