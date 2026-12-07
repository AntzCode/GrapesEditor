<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 *
 * Override in templates/<template>/html/layouts/com_gjsbuilder/field/.
 *
 * @var  array  $displayData  field (schema entry), id, name, value, error
 */

\defined('_JEXEC') or die;

$field    = $displayData['field'];
$id       = $displayData['id'];
$error    = $displayData['error'];
$required = !empty($field['required']) || $field['type'] === 'consent';
$e        = static fn ($v): string => htmlspecialchars((string) $v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$describe = trim((!empty($field['help']) ? $id . '-help ' : '') . $id . '-error');
$star     = $required ? ' <span class="gjsbuilder-field__required" aria-hidden="true">*</span>' : '';
$help     = !empty($field['help']) ? '<div class="form-text" id="' . $id . '-help">' . $e($field['help']) . '</div>' : '';
$errorBox = '<div class="invalid-feedback d-block" id="' . $id . '-error"' . ($error === '' ? ' hidden' : '') . '>' . $e($error) . '</div>';
$invalid  = $error !== '' ? ' is-invalid' : '';
$aria     = ' aria-describedby="' . $describe . '"' . ($error !== '' ? ' aria-invalid="true"' : '') . ($required ? ' required' : '');
?>
<div class="mb-3 gjsbuilder-field gjsbuilder-field--textarea" data-field="<?php echo $e($field['name']); ?>">
    <label class="form-label" for="<?php echo $id; ?>"><?php echo $e($field['label']) . $star; ?></label>
    <textarea class="form-control<?php echo $invalid; ?>" id="<?php echo $id; ?>" name="<?php echo $e($displayData['name']); ?>"
        rows="<?php echo (int) ($field['rows'] ?? 5); ?>"<?php echo $aria; ?>><?php echo $e(is_array($displayData['value']) ? '' : $displayData['value']); ?></textarea>
    <?php echo $help . $errorBox; ?>
</div>
