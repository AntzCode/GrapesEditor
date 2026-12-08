<?php

/**
 * @package     GjsEditor
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

use AntzCode\Component\GjsEditor\Administrator\Service\FormSchema;

$schema = new FormSchema([
    'fields' => [
        ['name' => 'full_name', 'type' => 'text', 'label' => 'Full name', 'required' => true, 'validate' => ['maxlength' => 10]],
        ['name' => 'email', 'type' => 'email', 'required' => true],
        ['name' => 'topic', 'type' => 'select', 'options' => [['value' => 'sales'], ['value' => 'support']]],
        ['name' => 'colours', 'type' => 'checkboxes', 'options' => [['value' => 'red'], ['value' => 'blue']]],
        ['name' => 'age', 'type' => 'number', 'validate' => ['min' => 18, 'max' => 120]],
        ['name' => 'code', 'type' => 'text', 'validate' => ['pattern' => '[A-Z]{3}']],
        ['name' => 'message', 'type' => 'textarea'],
        ['name' => 'site', 'type' => 'url'],
        ['name' => 'consent', 'type' => 'consent'],
        ['name' => 'send', 'type' => 'submit'],
        // Rejected by the schema itself:
        ['name' => 'Bad Name', 'type' => 'text'],
        ['name' => 'email', 'type' => 'text'],
        ['name' => 'evil', 'type' => 'script'],
    ],
]);

check('schema keeps valid, unique fields only', array_column($schema->fields(), 'name'),
    ['full_name', 'email', 'topic', 'colours', 'age', 'code', 'message', 'site', 'consent', 'send']);
check('submit is not an input', in_array('send', array_column($schema->inputFields(), 'name'), true), false);

$ok = $schema->validate([
    'full_name' => "  Ana\r\nBcc: x@evil.test ",
    'email'     => 'Ana@Example.TEST',
    'topic'     => 'support',
    'colours'   => ['red', 'red'],
    'age'       => '30',
    'code'      => 'ABC',
    'message'   => "line 1\r\nline 2\x07",
    'site'      => 'https://example.test/',
    'consent'   => 'yes',
    'unknown'   => 'ignored',
]);
check('valid submission has no errors', $ok['errors'], ['full_name' => ['maxlength', 10]]);
check('single-line text loses line breaks (header injection)', $ok['values']['full_name'], 'Ana Bcc: x@evil.test');
check('email lowercased', $ok['values']['email'], 'ana@example.test');
check('textarea keeps newlines, drops control chars', $ok['values']['message'], "line 1\nline 2");
check('checkbox list de-duplicated', $ok['values']['colours'], ['red']);
check('consent normalised', $ok['values']['consent'], '1');
check('unknown posted fields are dropped', array_key_exists('unknown', $ok['values']), false);

$bad = $schema->validate([
    'full_name' => '',
    'email'     => 'not-an-email',
    'topic'     => 'hacked',
    'colours'   => ['red', 'green'],
    'age'       => '12',
    'code'      => 'abc',
    'site'      => 'javascript:alert(1)',
]);
check('errors', $bad['errors'], [
    'full_name' => ['required'],
    'email'     => ['email'],
    'topic'     => ['option'],
    'colours'   => ['option'],
    'age'       => ['min', 18],
    'code'      => ['pattern'],
    'site'      => ['url'],
    'consent'   => ['required'],
]);

$types = $schema->validate(['full_name' => ['array'], 'email' => ['x'], 'topic' => ['sales'], 'colours' => 'red', 'age' => 'abc']);
check('arrays where strings are expected count as empty', $types['values']['full_name'], '');
check('a string where a list is expected counts as empty', $types['values']['colours'], []);
check('non-numeric number', $types['errors']['age'], ['number']);

check('invalid UTF-8 cleaned', FormSchema::clean("ok\xC3\x28", false, 100) === 'ok?(' || FormSchema::clean("ok\xC3\x28", false, 100) === 'ok(', true);
check('length cap', mb_strlen(FormSchema::clean(str_repeat('é', 50), false, 10)), 10);

$broken = new FormSchema(['fields' => [['name' => 'x', 'type' => 'text', 'validate' => ['pattern' => '(']]]]);
check('an invalid pattern fails closed', $broken->validate(['x' => 'a'])['errors'], ['x' => ['pattern']]);
check('empty schema JSON', FormSchema::fromJson('nonsense')->fields(), []);
