<?php

/**
 * @package     Trellis
 * @copyright   (C) 2026 Trellis contributors
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace Trellis\Component\Trellis\Administrator\Service;

\defined('_JEXEC') or die;

/**
 * A form's schema (docs/07): the field list a submission is validated against. Posted data is only ever
 * read for the fields named here; anything else in the request is ignored.
 *
 * Pure PHP with no Joomla calls, so it is unit-tested on its own (tests/php). Errors are codes with an
 * optional argument; the caller turns them into language strings.
 */
final class FormSchema
{
    /** Field types that take input, and those that don't (layout only). */
    public const INPUT_TYPES  = ['text', 'email', 'tel', 'url', 'number', 'textarea', 'select', 'radio', 'checkboxes', 'checkbox', 'consent'];
    public const OTHER_TYPES  = ['submit'];

    private const NAME_PATTERN = '/^[a-z][a-z0-9_]{0,63}$/';

    /** Hard caps whatever the schema says, so a schema can't make storage unbounded. */
    private const MAX_TEXT     = 1000;
    private const MAX_TEXTAREA = 20000;

    /** @var array<int, array<string, mixed>> */
    private array $fields = [];

    /** @param array<string, mixed> $schema Decoded schema_json */
    public function __construct(array $schema)
    {
        $seen = [];

        foreach ((array) ($schema['fields'] ?? []) as $field) {
            if (!\is_array($field)) {
                continue;
            }

            $name = (string) ($field['name'] ?? '');
            $type = (string) ($field['type'] ?? '');

            if (!preg_match(self::NAME_PATTERN, $name) || isset($seen[$name])) {
                continue;
            }

            if (!\in_array($type, self::INPUT_TYPES, true) && !\in_array($type, self::OTHER_TYPES, true)) {
                continue;
            }

            $seen[$name]    = true;
            $field['name']  = $name;
            $field['type']  = $type;
            $field['label'] = (string) ($field['label'] ?? $name);
            $this->fields[] = $field;
        }
    }

    public static function fromJson(string $json): self
    {
        $data = json_decode($json, true);

        return new self(\is_array($data) ? $data : []);
    }

    /** @return array<int, array<string, mixed>> All valid fields, in schema order. */
    public function fields(): array
    {
        return $this->fields;
    }

    /** @return array<int, array<string, mixed>> Fields that take input. */
    public function inputFields(): array
    {
        return array_values(array_filter($this->fields, static fn (array $f) => \in_array($f['type'], self::INPUT_TYPES, true)));
    }

    /** @return array<string, mixed>|null */
    public function field(string $name): ?array
    {
        foreach ($this->fields as $field) {
            if ($field['name'] === $name) {
                return $field;
            }
        }

        return null;
    }

    /**
     * Filter and validate posted values.
     *
     * @param  array<string, mixed>  $posted  The request's field array (tf[...]), untrusted
     *
     * @return array{values: array<string, string|array<int, string>>, errors: array<string, array{0: string, 1?: mixed}>}
     */
    public function validate(array $posted): array
    {
        $values = [];
        $errors = [];

        foreach ($this->inputFields() as $field) {
            $name  = $field['name'];
            $value = $this->filter($field, $posted[$name] ?? null);
            $error = $this->check($field, $value);

            $values[$name] = $value;

            if ($error) {
                $errors[$name] = $error;
            }
        }

        return ['values' => $values, 'errors' => $errors];
    }

    /** @return string|array<int, string> */
    private function filter(array $field, mixed $raw): string|array
    {
        if ($field['type'] === 'checkboxes') {
            $list = \is_array($raw) ? $raw : [];
            $out  = [];

            foreach ($list as $item) {
                if (\is_string($item)) {
                    $out[] = self::clean($item, false, self::MAX_TEXT);
                }
            }

            return array_values(array_unique($out));
        }

        if (!\is_string($raw) && !\is_int($raw)) {
            return '';
        }

        $multiline = $field['type'] === 'textarea';
        $value     = self::clean((string) $raw, $multiline, $multiline ? self::MAX_TEXTAREA : self::MAX_TEXT);

        if (\in_array($field['type'], ['checkbox', 'consent'], true)) {
            return $value === '' ? '' : '1';
        }

        if ($field['type'] === 'email') {
            return strtolower($value);
        }

        return $value;
    }

    /** Strip control characters (keeping line breaks and tabs in multi-line text), invalid UTF-8, and trim. */
    public static function clean(string $value, bool $multiline, int $max): string
    {
        if (!mb_check_encoding($value, 'UTF-8')) {
            $value = mb_convert_encoding($value, 'UTF-8', 'UTF-8');
        }

        $value = str_replace("\r\n", "\n", $value);
        $value = $multiline
            ? preg_replace('/[\x00-\x08\x0B-\x1F\x7F]/u', '', $value)
            : preg_replace('/[\x00-\x1F\x7F]/u', ' ', $value);

        return mb_substr(trim((string) $value), 0, $max);
    }

    /** @return array{0: string, 1?: mixed}|null */
    private function check(array $field, string|array $value): ?array
    {
        $rules    = (array) ($field['validate'] ?? []);
        $required = !empty($field['required']) || $field['type'] === 'consent';
        $empty    = $value === '' || $value === [];

        if ($empty) {
            return $required ? ['required'] : null;
        }

        $options = array_map(static fn ($o) => (string) (\is_array($o) ? ($o['value'] ?? '') : $o), (array) ($field['options'] ?? []));

        switch ($field['type']) {
            case 'email':
                if (!filter_var($value, FILTER_VALIDATE_EMAIL)) {
                    return ['email'];
                }
                break;

            case 'url':
                if (!filter_var($value, FILTER_VALIDATE_URL) || !preg_match('#^https?://#i', $value)) {
                    return ['url'];
                }
                break;

            case 'tel':
                if (!preg_match('/^\+?[0-9 ()\-.]{3,30}$/', $value)) {
                    return ['tel'];
                }
                break;

            case 'number':
                if (!is_numeric($value)) {
                    return ['number'];
                }
                if (isset($rules['min']) && (float) $value < (float) $rules['min']) {
                    return ['min', $rules['min']];
                }
                if (isset($rules['max']) && (float) $value > (float) $rules['max']) {
                    return ['max', $rules['max']];
                }
                break;

            case 'select':
            case 'radio':
                if (!\in_array($value, $options, true)) {
                    return ['option'];
                }
                break;

            case 'checkboxes':
                if (array_diff($value, $options)) {
                    return ['option'];
                }
                break;
        }

        if (\is_string($value)) {
            $length = mb_strlen($value);

            if (isset($rules['minlength']) && $length < (int) $rules['minlength']) {
                return ['minlength', (int) $rules['minlength']];
            }

            if (isset($rules['maxlength']) && $length > (int) $rules['maxlength']) {
                return ['maxlength', (int) $rules['maxlength']];
            }

            if (!empty($rules['pattern']) && \is_string($rules['pattern'])) {
                $regex = '/^(?:' . str_replace('/', '\/', $rules['pattern']) . ')$/u';
                // An invalid pattern or one that hits the backtrack limit fails closed.
                if (@preg_match($regex, $value) !== 1) {
                    return ['pattern'];
                }
            }
        }

        return null;
    }
}
