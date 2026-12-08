<?php

/**
 * @package     GjsEditor
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 *
 * Plain PHP unit tests for Grapes Editor services that don't need Joomla (no PHPUnit dependency).
 * Run: npm run test:php
 */

define('_JEXEC', 1);

require __DIR__ . '/../../extensions/com_gjseditor/administrator/src/Service/FormSchema.php';
require __DIR__ . '/../../extensions/com_gjseditor/administrator/src/Service/FormLayout.php';
require __DIR__ . '/../../extensions/com_gjseditor/administrator/src/Service/CssSanitiser.php';

$failures = 0;
$count    = 0;

function check(string $name, mixed $actual, mixed $expected): void
{
    global $failures, $count;
    $count++;

    if ($actual !== $expected) {
        $failures++;
        echo "FAIL $name\n  expected: " . var_export($expected, true) . "\n  actual:   " . var_export($actual, true) . "\n";
    }
}

foreach (glob(__DIR__ . '/*.test.php') as $file) {
    require $file;
}

echo "$count checks, $failures failed\n";
exit($failures ? 1 : 0);
