<?php

/**
 * @package     Trellis
 * @copyright   (C) 2026 Trellis contributors
 * @license     GNU General Public License version 2 or later; see LICENSE
 *
 * @var  array  $displayData  field, id
 */

\defined('_JEXEC') or die;

$field = $displayData['field'];
?>
<div class="mb-3 trellis-field trellis-field--submit">
    <button type="submit" class="btn btn-primary" id="<?php echo $displayData['id']; ?>"><?php echo htmlspecialchars((string) $field['label'], ENT_QUOTES, 'UTF-8'); ?></button>
</div>
