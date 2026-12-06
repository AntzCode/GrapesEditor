<?php

/**
 * @package     Trellis
 * @copyright   (C) 2026 Trellis contributors
 * @license     GNU General Public License version 2 or later; see LICENSE
 *
 * @var  \Trellis\Component\Trellis\Site\View\Form\HtmlView  $this
 */

\defined('_JEXEC') or die;
?>
<div class="trellis-form-page">
    <h1><?php echo $this->escape($this->title); ?></h1>
    <div class="trellis-form"><?php echo $this->html; ?></div>
</div>
