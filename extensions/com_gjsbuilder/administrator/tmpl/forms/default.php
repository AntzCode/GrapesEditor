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

/** @var \AntzCode\Component\GjsBuilder\Administrator\View\Forms\HtmlView $this */
HTMLHelper::_('behavior.multiselect');
$search = $this->escape((string) $this->state->get('filter.search'));
?>
<form action="<?php echo Route::_('index.php?option=com_gjsbuilder&view=forms'); ?>" method="post" name="adminForm" id="adminForm">
    <div class="input-group mb-3" style="max-width: 30rem">
        <input type="search" name="filter[search]" id="filter_search" class="form-control" value="<?php echo $search; ?>" placeholder="<?php echo Text::_('JSEARCH_FILTER'); ?>">
        <button type="submit" class="btn btn-primary"><?php echo Text::_('JSEARCH_FILTER_SUBMIT'); ?></button>
    </div>
    <?php if (!$this->items) : ?>
        <div class="alert alert-info"><?php echo Text::_('COM_GJSBUILDER_FORMS_EMPTY'); ?></div>
    <?php else : ?>
        <table class="table" id="formList">
            <thead>
                <tr>
                    <td class="w-1 text-center"><?php echo HTMLHelper::_('grid.checkall'); ?></td>
                    <th scope="col" class="w-1 text-center"><?php echo Text::_('JSTATUS'); ?></th>
                    <th scope="col"><?php echo Text::_('JGLOBAL_TITLE'); ?></th>
                    <th scope="col" class="w-10"><?php echo Text::_('COM_GJSBUILDER_FORMS_EMBED'); ?></th>
                    <th scope="col" class="w-10 text-center"><?php echo Text::_('COM_GJSBUILDER_SUBMISSIONS'); ?></th>
                    <th scope="col" class="w-10 d-none d-md-table-cell"><?php echo Text::_('JGRID_HEADING_ACCESS'); ?></th>
                    <th scope="col" class="w-5 d-none d-md-table-cell"><?php echo Text::_('JGRID_HEADING_ID'); ?></th>
                </tr>
            </thead>
            <tbody>
            <?php foreach ($this->items as $i => $item) : ?>
                <tr>
                    <td class="text-center"><?php echo HTMLHelper::_('grid.id', $i, $item->id, false, 'cid', 'cb', $item->title); ?></td>
                    <td class="text-center"><?php echo HTMLHelper::_('jgrid.published', $item->state, $i, 'forms.', true, 'cb'); ?></td>
                    <th scope="row">
                        <a href="<?php echo Route::_('index.php?option=com_gjsbuilder&task=form.edit&id=' . (int) $item->id); ?>"><?php echo $this->escape($item->title); ?></a>
                        <div class="small"><?php echo Text::sprintf('JGLOBAL_LIST_ALIAS', $this->escape($item->alias)); ?></div>
                    </th>
                    <td><code>{gjsbuilder-form <?php echo (int) $item->id; ?>}</code></td>
                    <td class="text-center">
                        <a class="badge bg-info" href="<?php echo Route::_('index.php?option=com_gjsbuilder&view=submissions&form_id=' . (int) $item->id); ?>"><?php echo (int) $item->submissions; ?></a>
                    </td>
                    <td class="d-none d-md-table-cell"><?php echo $this->escape((string) $item->access_level); ?></td>
                    <td class="d-none d-md-table-cell"><?php echo (int) $item->id; ?></td>
                </tr>
            <?php endforeach; ?>
            </tbody>
        </table>
        <?php echo $this->pagination->getListFooter(); ?>
    <?php endif; ?>
    <input type="hidden" name="task" value="">
    <input type="hidden" name="boxchecked" value="0">
    <?php echo HTMLHelper::_('form.token'); ?>
</form>
