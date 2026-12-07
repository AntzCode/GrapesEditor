<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

\defined('_JEXEC') or die;

use Joomla\CMS\HTML\HTMLHelper;
use Joomla\CMS\Language\Text;

/** @var \AntzCode\Component\GjsBuilder\Administrator\View\Dashboard\HtmlView $this */
?>
<div class="card">
	<div class="card-body">
		<h2 class="card-title"><?php echo Text::_('COM_GJSBUILDER_DASHBOARD_DOCUMENTS'); ?></h2>
		<?php if (!$this->documents) : ?>
			<p><?php echo Text::_('COM_GJSBUILDER_DASHBOARD_NO_DOCUMENTS'); ?></p>
		<?php else : ?>
			<table class="table">
				<thead>
					<tr>
						<th scope="col"><?php echo Text::_('COM_GJSBUILDER_HEADING_UUID'); ?></th>
						<th scope="col"><?php echo Text::_('COM_GJSBUILDER_HEADING_CONTEXT'); ?></th>
						<th scope="col"><?php echo Text::_('COM_GJSBUILDER_HEADING_ITEM'); ?></th>
						<th scope="col"><?php echo Text::_('COM_GJSBUILDER_HEADING_REVISION'); ?></th>
						<th scope="col"><?php echo Text::_('JGLOBAL_FIELD_MODIFIED_LABEL'); ?></th>
					</tr>
				</thead>
				<tbody>
				<?php foreach ($this->documents as $doc) : ?>
					<tr>
						<td><code><?php echo $this->escape($doc->uuid); ?></code></td>
						<td><?php echo $this->escape($doc->context); ?></td>
						<td><?php echo (int) $doc->item_id; ?></td>
						<td><?php echo (int) $doc->revision; ?></td>
						<td><?php echo HTMLHelper::_('date', $doc->modified, Text::_('DATE_FORMAT_LC5')); ?></td>
					</tr>
				<?php endforeach; ?>
				</tbody>
			</table>
		<?php endif; ?>
	</div>
</div>
