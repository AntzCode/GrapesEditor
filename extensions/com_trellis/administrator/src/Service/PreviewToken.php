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
 * Short-lived signed tokens that let the builder canvas (admin session) ask the site application to render
 * a preview with the editing user's access levels (docs/06, "Canvas preview"; docs/10).
 */
final class PreviewToken
{
    public const TTL = 300;

    /** @param array<string, mixed> $claims */
    public static function sign(array $claims): string
    {
        $claims['exp'] = time() + self::TTL;
        $payload       = self::b64(json_encode($claims, JSON_THROW_ON_ERROR));

        return $payload . '.' . self::b64(hash_hmac('sha256', $payload, self::key(), true));
    }

    /** @return array<string, mixed>|null The claims, or null if the token is forged or expired. */
    public static function verify(string $token): ?array
    {
        $parts = explode('.', $token);

        if (\count($parts) !== 2) {
            return null;
        }

        $expected = self::b64(hash_hmac('sha256', $parts[0], self::key(), true));

        if (!hash_equals($expected, $parts[1])) {
            return null;
        }

        $claims = json_decode((string) base64_decode(strtr($parts[0], '-_', '+/'), true), true);

        return \is_array($claims) && ($claims['exp'] ?? 0) >= time() ? $claims : null;
    }

    private static function key(): string
    {
        return hash_hmac('sha256', 'trellis-preview', (string) Factory::getApplication()->get('secret'), true);
    }

    private static function b64(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }
}
