<?php

use AntzCode\Component\GjsBuilder\Administrator\Service\FormLayout;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormSchema;

$html = '<div class="gjsbuilder-doc gjsbuilder-d-12345678" data-gjsbuilder-doc="12345678-aaaa-bbbb-cccc-1234567890ab">'
    . '<div class="t-row"><div class="t-col">'
    . '<div class="gjsbuilder-field t-abc12" data-gjsbuilder-field="full_name" data-type="text" data-label="Full &quot;legal&quot; name" data-required="1" data-maxlength="60" data-placeholder="Jo Bloggs"></div>'
    . '</div><div class="t-col">'
    . '<div data-type="select" data-gjsbuilder-field="topic" data-label="Topic" data-options="sales|Sales&#10;support | Support &#10;&#10;other"></div>'
    . '</div></div>'
    . "<div data-gjsbuilder-field='send' data-type='submit' data-label='Send it'>\n</div>"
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
check('public tag keeps classes only', FormLayout::publicOpeningTag(' class="gjsbuilder-field t-abc12" data-gjsbuilder-field="x" data-label="Secret"'), '<div class="gjsbuilder-field t-abc12">');
check('public tag without class', FormLayout::publicOpeningTag(' data-gjsbuilder-field="x"'), '<div>');
check('no placeholders, no fields', FormLayout::extractSchema('<p>x</p>')['fields'], []);
