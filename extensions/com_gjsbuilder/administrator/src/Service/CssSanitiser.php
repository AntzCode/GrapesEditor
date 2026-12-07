<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\Service;

\defined('_JEXEC') or die;

/**
 * Server-side check of builder CSS before it is stored and printed into pages.
 *
 * The editor already scopes every rule under the document's class. This class does not trust that: it
 * re-parses the CSS, drops anything dangerous, and forces the scope onto every selector, so CSS posted by a
 * user can never style the rest of the site or break out of its <style> element.
 */
final class CssSanitiser
{
    /** At-rules whose blocks contain rules (and get scoped); every other at-rule is dropped. */
    private const GROUP_AT_RULES = ['media', 'supports', 'container', 'layer'];

    private const FORBIDDEN = ['expression(', 'javascript:', 'vbscript:', 'behavior:', '-moz-binding', '@import', '@charset'];

    /** The class that scopes a document's CSS: "gjsbuilder-d-" and the first 8 hex digits of its UUID. */
    public static function scopeClass(string $uuid): string
    {
        return 'gjsbuilder-d-' . substr(preg_replace('/[^0-9a-f]/', '', strtolower($uuid)), 0, 8);
    }

    public static function sanitise(string $css, string $uuid): string
    {
        // A "<" is never needed in our CSS and is how a style element is broken out of.
        if (str_contains($css, '<')) {
            return '';
        }

        $css   = preg_replace('#/\*.*?\*/#s', '', $css);
        $lower = strtolower($css);

        foreach (self::FORBIDDEN as $needle) {
            if (str_contains($lower, $needle)) {
                return '';
            }
        }

        $blocks = self::parse($css);

        if ($blocks === null) {
            return '';
        }

        return self::render($blocks, '.' . self::scopeClass($uuid));
    }

    /**
     * Parse into a list of [prelude, body] where body is a declaration string or, for group at-rules, a
     * nested list. Returns null when braces don't balance or a string literal is unterminated.
     *
     * @return array<int, array{0: string, 1: string|array}>|null
     */
    private static function parse(string $css, int &$pos = 0, int $depth = 0): ?array
    {
        $blocks  = [];
        $prelude = '';
        $length  = \strlen($css);

        while ($pos < $length) {
            $char = $css[$pos];

            if ($char === '"' || $char === "'") {
                $end = strpos($css, $char, $pos + 1);

                if ($end === false) {
                    return null;
                }

                $prelude .= substr($css, $pos, $end - $pos + 1);
                $pos = $end + 1;

                continue;
            }

            if ($char === '}') {
                if ($depth === 0) {
                    return null;
                }

                $pos++;

                return $blocks;
            }

            if ($char === '{') {
                $pos++;
                $head = trim($prelude);
                $prelude = '';

                if (preg_match('/^@([a-z-]+)/i', $head, $m) && \in_array(strtolower($m[1]), self::GROUP_AT_RULES, true)) {
                    if ($depth > 2) {
                        return null;
                    }

                    $inner = self::parse($css, $pos, $depth + 1);

                    if ($inner === null) {
                        return null;
                    }

                    $blocks[] = [$head, $inner];

                    continue;
                }

                $body = self::readDeclarations($css, $pos);

                if ($body === null) {
                    return null;
                }

                $blocks[] = [$head, $body];

                continue;
            }

            $prelude .= $char;
            $pos++;
        }

        return $depth === 0 ? $blocks : null;
    }

    private static function readDeclarations(string $css, int &$pos): ?string
    {
        $body   = '';
        $length = \strlen($css);

        while ($pos < $length) {
            $char = $css[$pos];

            if ($char === '"' || $char === "'") {
                $end = strpos($css, $char, $pos + 1);

                if ($end === false) {
                    return null;
                }

                $body .= substr($css, $pos, $end - $pos + 1);
                $pos = $end + 1;

                continue;
            }

            if ($char === '{') {
                return null;
            }

            $pos++;

            if ($char === '}') {
                return trim($body);
            }

            $body .= $char;
        }

        return null;
    }

    /** @param array<int, array{0: string, 1: string|array}> $blocks */
    private static function render(array $blocks, string $scope): string
    {
        $out = '';

        foreach ($blocks as [$prelude, $body]) {
            if (\is_array($body)) {
                $inner = self::render($body, $scope);

                if ($inner !== '') {
                    $out .= $prelude . '{' . $inner . '}';
                }

                continue;
            }

            // Other at-rules (@font-face, @keyframes, @page, ...) are not supported in documents yet.
            if ($prelude === '' || $prelude[0] === '@' || $body === '') {
                continue;
            }

            $selectors = [];

            foreach (explode(',', $prelude) as $selector) {
                $selector = trim($selector);

                if ($selector !== '') {
                    $selectors[] = self::scopeSelector($selector, $scope);
                }
            }

            $out .= implode(',', $selectors) . '{' . $body . '}';
        }

        return $out;
    }

    private static function scopeSelector(string $selector, string $scope): string
    {
        // Already scoped (the editor maps the canvas body to the scope itself). A sibling combinator right
        // after the scope would reach outside the document, so those selectors are scoped again instead.
        if (str_starts_with($selector, $scope)) {
            $rest = substr($selector, \strlen($scope));

            if ($rest === '' || preg_match('/^(\s+[^~+\s]|\s*>|:|\.|\[)/', $rest)) {
                return $selector;
            }
        }

        $selector = preg_replace('/^(html|body|:root)\b\s*/i', '', $selector);

        return $selector === '' ? $scope : $scope . ' ' . $selector;
    }
}
