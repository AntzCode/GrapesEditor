<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\Service;

use Joomla\CMS\Factory;
use Joomla\Database\DatabaseInterface;
use Joomla\Database\ParameterType;

\defined('_JEXEC') or die;

/** Forms and their submissions (#__gjsbuilder_forms, #__gjsbuilder_submissions, #__gjsbuilder_submission_values). */
final class FormRepository
{
    public function __construct(private readonly DatabaseInterface $db)
    {
    }

    public static function create(): self
    {
        return new self(Factory::getContainer()->get(DatabaseInterface::class));
    }

    /**
     * A form the current visitor may see and submit: published, in their view levels and language
     * (null: any language, for builder previews).
     *
     * @param  int[]  $levels
     *
     * @return array{id: int, uuid: string, title: string, schema: FormSchema, schema_version: int, layout_html: string, css: string, settings: array<string, mixed>, language: string}|null
     */
    public function findAvailable(int $id, array $levels, ?string $language): ?array
    {
        $query = $this->db->getQuery(true)
            ->select($this->db->quoteName(['id', 'uuid', 'title', 'state', 'access', 'language', 'schema_json', 'schema_version', 'layout_html', 'css', 'settings_json']))
            ->from($this->db->quoteName('#__gjsbuilder_forms'))
            ->where($this->db->quoteName('id') . ' = :id')
            ->bind(':id', $id, ParameterType::INTEGER);

        $row = $this->db->setQuery($query)->loadObject();

        if (!$row || (int) $row->state !== 1 || !\in_array((int) $row->access, array_map('intval', $levels), true)) {
            return null;
        }

        if ($language !== null && $row->language !== '*' && $row->language !== $language) {
            return null;
        }

        $settings = json_decode((string) $row->settings_json, true);

        return [
            'id'             => (int) $row->id,
            'uuid'           => (string) $row->uuid,
            'title'          => (string) $row->title,
            'schema'         => FormSchema::fromJson((string) $row->schema_json),
            'schema_version' => (int) $row->schema_version,
            'layout_html'    => (string) $row->layout_html,
            'css'            => (string) $row->css,
            'settings'       => \is_array($settings) ? $settings : [],
            'language'       => (string) $row->language,
        ];
    }

    /**
     * Forms for the builder's block panel.
     *
     * @return array<int, array{id: int, title: string, published: bool}>
     */
    public function listForBuilder(): array
    {
        $query = $this->db->getQuery(true)
            ->select($this->db->quoteName(['id', 'title', 'state']))
            ->from($this->db->quoteName('#__gjsbuilder_forms'))
            ->where($this->db->quoteName('state') . ' IN (0, 1)')
            ->order($this->db->quoteName('title'));

        return array_map(
            static fn (object $r) => ['id' => (int) $r->id, 'title' => (string) $r->title, 'published' => (int) $r->state === 1],
            $this->db->setQuery($query)->loadObjectList()
        );
    }

    /** The builder state of a form's layout, by its document UUID. */
    public function findByUuid(string $uuid): ?object
    {
        $query = $this->db->getQuery(true)
            ->select($this->db->quoteName(['id', 'uuid', 'project_json', 'css', 'language']))
            ->from($this->db->quoteName('#__gjsbuilder_forms'))
            ->where($this->db->quoteName('uuid') . ' = :uuid')
            ->bind(':uuid', $uuid);

        return $this->db->setQuery($query)->loadObject() ?: null;
    }

    /**
     * Store a submission and its values in one transaction.
     *
     * @param  array<string, string|array<int, string>>  $values  Validated values, keyed by field name
     * @param  array{context: string, item: int, url: string, ip: ?string, language: string, user: int}  $meta
     */
    public function storeSubmission(array $form, array $values, array $meta): int
    {
        $snapshot = [];

        foreach ($form['schema']->inputFields() as $field) {
            if (!empty($field['nostore'])) {
                continue;
            }

            $snapshot[$field['name']] = ['label' => $field['label'], 'value' => $values[$field['name']] ?? ''];
        }

        $now = Factory::getDate()->toSql();
        $row = (object) [
            'form_id'        => $form['id'],
            'schema_version' => $form['schema_version'],
            'language'       => $meta['language'],
            'user_id'        => $meta['user'],
            'created'        => $now,
            'status'         => 'new',
            'source_context' => mb_substr($meta['context'], 0, 100),
            'source_item_id' => $meta['item'],
            'page_url'       => mb_substr($meta['url'], 0, 2048),
            'ip'             => $meta['ip'],
            'user_agent'     => null,
            'data_json'      => json_encode($snapshot, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
        ];

        $this->db->transactionStart();

        try {
            $this->db->insertObject('#__gjsbuilder_submissions', $row, 'id');

            foreach ($snapshot as $name => $entry) {
                $value = $entry['value'];
                $entryRow = (object) [
                    'submission_id' => (int) $row->id,
                    'field_name'    => $name,
                    'value'         => \is_array($value) ? json_encode($value, JSON_UNESCAPED_UNICODE) : $value,
                ];
                $this->db->insertObject('#__gjsbuilder_submission_values', $entryRow);
            }

            $this->db->transactionCommit();
        } catch (\Throwable $e) {
            $this->db->transactionRollback();

            throw $e;
        }

        return (int) $row->id;
    }

    /** IPv4 last octet / IPv6 last 80 bits zeroed (docs/07, "Privacy"). */
    public static function anonymiseIp(string $ip): ?string
    {
        $packed = @inet_pton($ip);

        if ($packed === false) {
            return null;
        }

        $packed = \strlen($packed) === 4
            ? substr($packed, 0, 3) . "\0"
            : substr($packed, 0, 6) . str_repeat("\0", 10);

        return inet_ntop($packed) ?: null;
    }
}
