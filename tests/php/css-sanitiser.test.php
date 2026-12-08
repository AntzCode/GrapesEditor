<?php

/**
 * @package     GjsEditor
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

use AntzCode\Component\GjsEditor\Administrator\Service\CssSanitiser;

$uuid  = '7f3a9c2e-1111-2222-3333-444455556666';
$scope = '.gjseditor-d-7f3a9c2e';
$s     = static fn (string $css) => CssSanitiser::sanitise($css, $uuid);

check('scope class', CssSanitiser::scopeClass($uuid), 'gjseditor-d-7f3a9c2e');
check('unscoped rule gets the scope', $s('.t-abc{color:red}'), "$scope .t-abc{color:red}");
check('already scoped rule kept', $s("$scope .t-abc{color:red}"), "$scope .t-abc{color:red}");
check('scope itself kept', $s("$scope{padding:1rem}"), "$scope{padding:1rem}");
check('body and html map to the scope', $s('body{margin:0}html .x{color:red}'), "$scope{margin:0}$scope .x{color:red}");
check('selector lists each scoped', $s('.a,.b{color:red}'), "$scope .a,$scope .b{color:red}");
check('sibling right after the scope is rescoped', $s("$scope ~ .site{display:none}"), "$scope $scope ~ .site{display:none}");
check('media query kept and scoped', $s('@media (max-width: 767.98px){.a{color:red}}'), "@media (max-width: 767.98px){{$scope} .a{color:red}}");
check('other at-rules dropped', $s('@font-face{font-family:x;src:url(x.woff)}.a{color:red}'), "$scope .a{color:red}");
check('comments removed', $s('/* x */.a{color:red}'), "$scope .a{color:red}");
check('breaking out of <style> rejects everything', $s('.a{color:red}</style><script>alert(1)</script>'), '');
check('@import rejected', $s('@import url(//evil.test/x.css);.a{color:red}'), '');
check('expression() rejected', $s('.a{width:expression(alert(1))}'), '');
check('javascript: rejected', $s('.a{background:url("javascript:alert(1)")}'), '');
check('-moz-binding rejected', $s('.a{-moz-binding:url(x)}'), '');
check('unbalanced braces rejected', $s('.a{color:red'), '');
check('stray closing brace rejected', $s('.a{color:red}}'), '');
check('unterminated string rejected', $s('.a{content:"x}'), '');
check('braces inside strings are text', $s('.a::after{content:"}{"}'), "$scope .a::after{content:\"}{\"}");
check('nesting depth limited', $s(str_repeat('@media screen{', 5) . '.a{color:red}' . str_repeat('}', 5)), '');
