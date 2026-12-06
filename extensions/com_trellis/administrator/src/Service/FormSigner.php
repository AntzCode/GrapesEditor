<?php

/**
 * @package     Trellis
 * @copyright   (C) 2026 Trellis contributors
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace Trellis\Component\Trellis\Administrator\Service;

use Joomla\CMS\Factory;

\defined('_JEXEC') or die;

/**
 * Signed values for rendered forms (docs/07, docs/10).
 *
 * Everything a rendered form carries is derived deterministically or signed. A form inside a cached
 * article is served to every visitor, so it can't hold per-visitor or per-request values (S7).
 */
final class FormSigner
{
    /** Submissions faster than this after render are treated as bots (time trap). */
    public const MIN_SECONDS = 2;

    /** Older render stamps are refused; the forms script fetches a fresh one before submitting. */
    public const MAX_AGE = 86400;

    /**
     * The render stamp: form id, source and time, signed.
     *
     * @return string
     */
    public static function stamp(int $formId, string $context = '', int $itemId = 0, int $time = 0): string
    {
        $payload = self::b64(json_encode(['f' => $formId, 't' => $time ?: time(), 'c' => mb_substr($context, 0, 100), 'i' => $itemId], JSON_THROW_ON_ERROR));

        return $payload . '.' . self::b64(self::mac('stamp', $payload));
    }

    /** @return array{f: int, t: int, c: string, i: int}|null */
    public static function verifyStamp(string $stamp): ?array
    {
        $parts = explode('.', $stamp);

        if (\count($parts) !== 2 || !hash_equals(self::b64(self::mac('stamp', $parts[0])), $parts[1])) {
            return null;
        }

        $claims = json_decode((string) base64_decode(strtr($parts[0], '-_', '+/'), true), true);

        if (!\is_array($claims) || !isset($claims['f'], $claims['t'])) {
            return null;
        }

        return ['f' => (int) $claims['f'], 't' => (int) $claims['t'], 'c' => (string) ($claims['c'] ?? ''), 'i' => (int) ($claims['i'] ?? 0)];
    }

    /** Stable per form, page and occurrence, so element ids are unique on a page and the same in every cached copy. */
    public static function instanceKey(int $formId, string $context, int $itemId, int $occurrence): string
    {
        return substr(bin2hex(self::mac('instance', $formId . '|' . $context . '|' . $itemId . '|' . $occurrence)), 0, 8);
    }

    /** The honeypot input's name: unpredictable without the site secret, stable per form. */
    public static function honeypotName(int $formId): string
    {
        return 'hp_' . substr(bin2hex(self::mac('honeypot', (string) $formId)), 0, 10);
    }

    private static function mac(string $purpose, string $data): string
    {
        $key = hash_hmac('sha256', 'trellis-form-' . $purpose, (string) Factory::getApplication()->get('secret'), true);

        return hash_hmac('sha256', $data, $key, true);
    }

    private static function b64(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }
}
