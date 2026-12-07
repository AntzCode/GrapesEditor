<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\Service;

\defined('_JEXEC') or die;

/**
 * A form's layout as the builder stores it: HTML with empty field placeholders that carry each field's
 * definition as data attributes, so the layout alone describes the form:
 *
 *   <div class="gjsbuilder-field" data-gjsbuilder-field="email" data-type="email" data-label="Email"
 *        data-required="1" data-placeholder="you@example.com"></div>
 *   <div ... data-gjsbuilder-field="topic" data-type="select" data-options="sales|Sales&#10;support|Support"></div>
 *
 * On save the schema is extracted from these attributes (never written by hand, docs/07). On render the
 * definitions are dropped from the opening tag, so visitors only see the class.
 *
 * Pure PHP (tests/php).
 */
final class FormLayout
{
    public const PLACEHOLDER = '#<div\b([^>]*\bdata-gjsbuilder-field=(?:"[^"]*"|\'[^\']*\')[^>]*)>\s*</div>#';

    /** Attributes copied into the schema, as data-<attr> => schema key. */
    private const SCALARS = [
        'label'        => 'label',
        'placeholder'  => 'placeholder',
        'help'         => 'help',
        'autocomplete' => 'autocomplete',
        'default'      => 'default',
        'rows'         => 'rows',
    ];

    /**
     * @return array{version: int, fields: array<int, array<string, mixed>>}
     */
    public static function extractSchema(string $html): array
    {
        $fields = [];

        if (preg_match_all(self::PLACEHOLDER, $html, $matches)) {
            foreach ($matches[1] as $attrs) {
                $a = self::attributes($attrs);
                $f = [
                    'name' => (string) ($a['data-gjsbuilder-field'] ?? ''),
                    'type' => (string) ($a['data-type'] ?? 'text'),
                ];

                foreach (self::SCALARS as $attr => $key) {
                    if (isset($a['data-' . $attr]) && $a['data-' . $attr] !== '') {
                        $f[$key] = $key === 'rows' ? (int) $a['data-' . $attr] : $a['data-' . $attr];
                    }
                }

                if (($a['data-required'] ?? '') === '1') {
                    $f['required'] = true;
                }

                $validate = [];

                foreach (['minlength', 'maxlength', 'min', 'max'] as $rule) {
                    if (isset($a['data-' . $rule]) && is_numeric($a['data-' . $rule])) {
                        $validate[$rule] = $a['data-' . $rule] + 0;
                    }
                }

                if (!empty($a['data-pattern'])) {
                    $validate['pattern'] = $a['data-pattern'];
                }

                if ($validate) {
                    $f['validate'] = $validate;
                }

                if (isset($a['data-options'])) {
                    $f['options'] = self::options($a['data-options']);
                }

                $fields[] = $f;
            }
        }

        return ['version' => 1, 'fields' => $fields];
    }

    /** "value|Label" per line; a line without "|" is both. */
    public static function options(string $lines): array
    {
        $options = [];

        foreach (preg_split('/\r\n|\r|\n/', $lines) as $line) {
            $line = trim($line);

            if ($line === '') {
                continue;
            }

            [$value, $label] = str_contains($line, '|') ? array_map('trim', explode('|', $line, 2)) : [$line, $line];
            $options[]       = ['value' => $value, 'label' => $label !== '' ? $label : $value];
        }

        return $options;
    }

    /** The placeholder's opening tag as visitors get it: its classes only. */
    public static function publicOpeningTag(string $attrs): string
    {
        $a = self::attributes($attrs);

        return isset($a['class']) && $a['class'] !== ''
            ? '<div class="' . htmlspecialchars($a['class'], ENT_QUOTES, 'UTF-8') . '">'
            : '<div>';
    }

    /** @return array<string, string> Lower-case attribute names to decoded values. */
    public static function attributes(string $attrs): array
    {
        $out = [];

        if (preg_match_all('/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|\'([^\']*)\')/', $attrs, $m, PREG_SET_ORDER)) {
            foreach ($m as $attr) {
                $value                       = $attr[3] !== '' || !isset($attr[4]) ? $attr[3] : $attr[4];
                $out[strtolower($attr[1])] = html_entity_decode($value, ENT_QUOTES | ENT_HTML5, 'UTF-8');
            }
        }

        return $out;
    }
}
