<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

\defined('_JEXEC') or die;

use Joomla\CMS\HTML\HTMLHelper;
use Joomla\CMS\Language\Text;
use Joomla\CMS\Router\Route;

/** @var \AntzCode\Component\GjsBuilder\Administrator\View\Form\HtmlView $this */
$this->getDocument()->getWebAssetManager()->useScript('keepalive')->useScript('form.validate');
?>
<form action="<?php echo Route::_('index.php?option=com_gjsbuilder&layout=edit&id=' . (int) $this->item->id); ?>" method="post" name="adminForm" id="form-form" class="form-validate">
    <div class="row title-alias form-vertical mb-3">
        <div class="col-12 col-md-6"><?php echo $this->form->renderField('title'); ?></div>
        <div class="col-12 col-md-6"><?php echo $this->form->renderField('alias'); ?></div>
    </div>
    <div class="main-card">
        <?php echo HTMLHelper::_('uitab.startTabSet', 'myTab', ['active' => 'layout', 'recall' => true, 'breakpoint' => 768]); ?>

        <?php echo HTMLHelper::_('uitab.addTab', 'myTab', 'layout', Text::_('COM_GJSBUILDER_FORM_TAB_LAYOUT')); ?>
            <?php echo $this->form->getInput('layout_html'); ?>
        <?php echo HTMLHelper::_('uitab.endTab'); ?>

        <?php echo HTMLHelper::_('uitab.addTab', 'myTab', 'aftersubmit', Text::_('COM_GJSBUILDER_FORM_TAB_AFTER_SUBMIT')); ?>
            <div class="form-vertical"><?php echo $this->form->renderFieldset('aftersubmit'); ?></div>
        <?php echo HTMLHelper::_('uitab.endTab'); ?>

        <?php echo HTMLHelper::_('uitab.addTab', 'myTab', 'email', Text::_('COM_GJSBUILDER_FORM_TAB_EMAIL')); ?>
            <div class="form-vertical"><?php echo $this->form->renderFieldset('email'); ?></div>
        <?php echo HTMLHelper::_('uitab.endTab'); ?>

        <?php echo HTMLHelper::_('uitab.addTab', 'myTab', 'publishing', Text::_('COM_GJSBUILDER_FORM_TAB_PUBLISHING')); ?>
            <div class="form-vertical">
                <?php echo $this->form->renderFieldset('publishing'); ?>
                <?php echo $this->form->renderFieldset('storage'); ?>
            </div>
        <?php echo HTMLHelper::_('uitab.endTab'); ?>

        <?php echo HTMLHelper::_('uitab.endTabSet'); ?>
    </div>
    <?php echo $this->form->getInput('id'); ?>
    <input type="hidden" name="task" value="">
    <?php echo HTMLHelper::_('form.token'); ?>
</form>
