<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\Service;

use Joomla\CMS\Factory;
use Joomla\CMS\Log\Log;
use Joomla\CMS\Mail\MailerFactoryInterface;

\defined('_JEXEC') or die;

/**
 * The notification email for a submission (prototype: one action from settings.email; docs/07 "Emails").
 * Sent with Joomla's mailer, so the global mail configuration and mail plugins apply.
 */
final class FormMailer
{
    /** @param array<string, string|array<int, string>> $values */
    public static function send(array $form, array $values, int $submissionId): bool
    {
        $email = (array) ($form['settings']['email'] ?? []);
        $to    = trim((string) ($email['to'] ?? ''));

        if ($to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
            return false;
        }

        $app     = Factory::getApplication();
        $fields  = $form['schema']->inputFields();
        $tokens  = [
            '{form.title}'    => $form['title'],
            '{site.name}'     => (string) $app->get('sitename'),
            '{submission.id}' => (string) $submissionId,
        ];

        foreach ($fields as $field) {
            $value                                = $values[$field['name']] ?? '';
            $tokens['{field:' . $field['name'] . '}'] = \is_array($value) ? implode(', ', $value) : $value;
        }

        // Header values never contain line breaks, whatever a visitor typed.
        $subject = strtr((string) ($email['subject'] ?? 'New submission: {form.title}'), $tokens);
        $subject = trim(preg_replace('/[\r\n\t]+/', ' ', $subject));

        $rows = '';

        foreach ($fields as $field) {
            if (!empty($field['nostore'])) {
                continue;
            }

            $value = self::display($field, $values[$field['name']] ?? '');
            $rows .= '<tr><th align="left" valign="top" style="padding:4px 12px 4px 0">' . self::e($field['label']) . '</th>'
                . '<td style="padding:4px 0">' . nl2br(self::e($value)) . '</td></tr>';
        }

        $body = '<p>' . self::e(strtr('New submission to {form.title} on {site.name} (#{submission.id}).', $tokens)) . '</p>'
            . '<table cellspacing="0" cellpadding="0">' . $rows . '</table>';

        try {
            $mailer = Factory::getContainer()->get(MailerFactoryInterface::class)->createMailer();
            $mailer->addRecipient($to);
            $mailer->setSubject($subject);
            $mailer->isHtml(true);
            $mailer->setBody($body);

            $replyField = (string) ($email['replyto'] ?? '');
            $replyTo    = $replyField !== '' ? ($values[$replyField] ?? '') : '';

            if (\is_string($replyTo) && filter_var($replyTo, FILTER_VALIDATE_EMAIL)) {
                $mailer->addReplyTo($replyTo);
            }

            return (bool) $mailer->Send();
        } catch (\Throwable $e) {
            // The submission is already stored; a mail failure must not lose it or reach the visitor.
            Log::add('Grapes Builder form ' . $form['id'] . ' mail failed: ' . $e->getMessage(), Log::WARNING, 'gjsbuilder');

            return false;
        }
    }

    /** A value as a person reads it: option labels instead of values, lists joined. */
    private static function display(array $field, string|array $value): string
    {
        $labels = [];

        foreach ((array) ($field['options'] ?? []) as $option) {
            if (\is_array($option) && isset($option['value'])) {
                $labels[(string) $option['value']] = (string) ($option['label'] ?? $option['value']);
            }
        }

        $list = array_map(static fn ($v) => $labels[$v] ?? $v, (array) $value);

        return \in_array($field['type'], ['checkbox', 'consent'], true)
            ? ($value === '1' ? 'Yes' : 'No')
            : implode(', ', $list);
    }

    private static function e(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
}
