<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

\defined('_JEXEC') or die;

use Joomla\CMS\HTML\HTMLHelper;
use Joomla\CMS\Language\Text;

/** @var \AntzCode\Component\GjsBuilder\Administrator\View\Submission\HtmlView $this */
$item = $this->item;
?>
<div class="main-card p-4">
    <dl class="row">
        <dt class="col-sm-3"><?php echo Text::_('COM_GJSBUILDER_SUBMISSIONS_FORM'); ?></dt>
        <dd class="col-sm-9"><?php echo $this->escape($item->formTitle); ?></dd>
        <dt class="col-sm-3"><?php echo Text::_('JDATE'); ?></dt>
        <dd class="col-sm-9"><?php echo HTMLHelper::_('date', $item->created, Text::_('DATE_FORMAT_LC2')); ?></dd>
        <dt class="col-sm-3"><?php echo Text::_('COM_GJSBUILDER_SUBMISSION_PAGE'); ?></dt>
        <dd class="col-sm-9"><?php echo $this->escape((string) $item->page_url); ?>
            <span class="text-muted">(<?php echo $this->escape($item->source_context . ' #' . (int) $item->source_item_id); ?>)</span></dd>
        <dt class="col-sm-3"><?php echo Text::_('COM_GJSBUILDER_SUBMISSION_IP'); ?></dt>
        <dd class="col-sm-9"><?php echo $this->escape((string) ($item->ip ?? '–')); ?></dd>
    </dl>
    <table class="table" id="submissionValues">
        <tbody>
        <?php foreach ($item->data as $name => $entry) :
            $value = $entry['value'] ?? '';
            $value = is_array($value) ? implode(', ', $value) : (string) $value;
            ?>
            <tr>
                <th scope="row" class="w-25"><?php echo $this->escape((string) ($entry['label'] ?? $name)); ?></th>
                <td data-field="<?php echo $this->escape((string) $name); ?>"><?php echo nl2br($this->escape($value)); ?></td>
            </tr>
        <?php endforeach; ?>
        </tbody>
    </table>
</div>
