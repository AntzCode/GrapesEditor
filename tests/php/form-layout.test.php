<?php

/**
 * @package     GjsEditor
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

use AntzCode\Component\GjsEditor\Administrator\Service\FormLayout;
use AntzCode\Component\GjsEditor\Administrator\Service\FormSchema;

$html = '<div class="gjseditor-doc gjseditor-d-12345678" data-gjseditor-doc="12345678-aaaa-bbbb-cccc-1234567890ab">'
    . '<div class="t-row"><div class="t-col">'
    . '<div class="gjseditor-field t-abc12" data-gjseditor-field="full_name" data-type="text" data-label="Full &quot;legal&quot; name" data-required="1" data-maxlength="60" data-placeholder="Jo Bloggs"></div>'
    . '</div><div class="t-col">'
    . '<div data-type="select" data-gjseditor-field="topic" data-label="Topic" data-options="sales|Sales&#10;support | Support &#10;&#10;other"></div>'
    . '</div></div>'
    . "<div data-gjseditor-field='send' data-type='submit' data-label='Send it'>\n</div>"
    . '<p>Not a field</p></div>';

$schema = FormLayout::extractSchema($html);
check('field names in layout order', array_column($schema['fields'], 'name'), ['full_name', 'topic', 'send']);
check('text field definition', $schema['fields'][0], [
    'name' => 'full_name', 'type' => 'text', 'label' => 'Full "legal" name', 'placeholder' => 'Jo Bloggs',
    'required' => true, 'validate' => ['maxlength' => 60],
]);
check('options parsed', $schema['fields'][1]['options'], [
    ['value' => 'sales', 'label' => 'Sales'], ['value' => 'support', 'label' => 'Support'], ['value' => 'other', 'label' => 'other'],
]);
check('single-quoted attributes', $schema['fields'][2]['label'], 'Send it');
check('the extracted schema validates', count((new FormSchema($schema))->inputFields()), 2);
check('public tag keeps classes only', FormLayout::publicOpeningTag(' class="gjseditor-field t-abc12" data-gjseditor-field="x" data-label="Secret"'), '<div class="gjseditor-field t-abc12">');
check('public tag without class', FormLayout::publicOpeningTag(' data-gjseditor-field="x"'), '<div>');
check('no placeholders, no fields', FormLayout::extractSchema('<p>x</p>')['fields'], []);
