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

/** @var \AntzCode\Component\GjsBuilder\Administrator\View\Submissions\HtmlView $this */
HTMLHelper::_('behavior.multiselect');
$current = (int) $this->state->get('filter.form_id');
?>
<form action="<?php echo Route::_('index.php?option=com_gjsbuilder&view=submissions'); ?>" method="post" name="adminForm" id="adminForm">
    <div class="mb-3" style="max-width: 30rem">
        <label class="form-label" for="filter_form_id"><?php echo Text::_('COM_GJSBUILDER_SUBMISSIONS_FILTER_FORM'); ?></label>
        <select name="form_id" id="filter_form_id" class="form-select" onchange="this.form.submit()">
            <option value="0"><?php echo Text::_('COM_GJSBUILDER_SUBMISSIONS_ALL_FORMS'); ?></option>
            <?php foreach ($this->forms as $id => $title) : ?>
                <option value="<?php echo (int) $id; ?>"<?php echo (int) $id === $current ? ' selected' : ''; ?>><?php echo $this->escape($title); ?></option>
            <?php endforeach; ?>
        </select>
    </div>
    <?php if (!$this->items) : ?>
        <div class="alert alert-info"><?php echo Text::_('COM_GJSBUILDER_SUBMISSIONS_EMPTY'); ?></div>
    <?php else : ?>
        <table class="table" id="submissionList">
            <thead>
                <tr>
                    <td class="w-1 text-center"><?php echo HTMLHelper::_('grid.checkall'); ?></td>
                    <th scope="col" class="w-15"><?php echo Text::_('JDATE'); ?></th>
                    <th scope="col"><?php echo Text::_('COM_GJSBUILDER_SUBMISSIONS_SUMMARY'); ?></th>
                    <th scope="col" class="w-15"><?php echo Text::_('COM_GJSBUILDER_SUBMISSIONS_FORM'); ?></th>
                    <th scope="col" class="w-10"><?php echo Text::_('JSTATUS'); ?></th>
                    <th scope="col" class="w-5"><?php echo Text::_('JGRID_HEADING_ID'); ?></th>
                </tr>
            </thead>
            <tbody>
            <?php foreach ($this->items as $i => $item) :
                $data    = json_decode((string) $item->data_json, true) ?: [];
                $summary = [];
                foreach (array_slice($data, 0, 3) as $entry) {
                    $value     = is_array($entry['value'] ?? '') ? implode(', ', $entry['value']) : (string) ($entry['value'] ?? '');
                    $summary[] = mb_strimwidth($value, 0, 60, '…');
                }
                ?>
                <tr class="<?php echo $item->status === 'new' ? 'fw-bold' : ''; ?>">
                    <td class="text-center"><?php echo HTMLHelper::_('grid.id', $i, $item->id); ?></td>
                    <td><?php echo HTMLHelper::_('date', $item->created, Text::_('DATE_FORMAT_LC5')); ?></td>
                    <th scope="row">
                        <a href="<?php echo Route::_('index.php?option=com_gjsbuilder&view=submission&id=' . (int) $item->id); ?>"><?php echo $this->escape(implode(' · ', $summary) ?: '#' . $item->id); ?></a>
                    </th>
                    <td><?php echo $this->escape((string) $item->form_title); ?></td>
                    <td><span class="badge <?php echo $item->status === 'new' ? 'bg-success' : 'bg-secondary'; ?>"><?php echo Text::_('COM_GJSBUILDER_SUBMISSION_STATUS_' . strtoupper($item->status)); ?></span></td>
                    <td><?php echo (int) $item->id; ?></td>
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
