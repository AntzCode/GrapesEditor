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

/**
 * Stores the GrapesJS project data and scoped CSS of builder documents.
 *
 * A document is identified by the UUID in its content wrapper (data-gjsbuilder-doc), not by the item that
 * holds it, so copies of an article share their document until one of them is edited (see docs/02).
 */
final class DocumentStore
{
    /** Matches Joomla's readmore separator, as ArticleModel splits on it. */
    public const READMORE_PATTERN = '#<hr\s+id=("|\')system-readmore("|\')\s*/*>#i';

    /** Matches a document UUID in content. */
    public const UUID_PATTERN = '/data-gjsbuilder-doc="([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"/';

    public function __construct(private readonly DatabaseInterface $db)
    {
    }

    public static function create(): self
    {
        return new self(Factory::getContainer()->get(DatabaseInterface::class));
    }

    /**
     * Hash of content text as Joomla stores it. Intro and full text are hashed as separate parts, so the
     * hash is the same whether the text arrives combined (editor display) or split (after save).
     */
    public static function hashText(string $text): string
    {
        $parts = preg_split(self::READMORE_PATTERN, $text, 2);

        return self::hashParts($parts[0], $parts[1] ?? '');
    }

    public static function hashParts(string $intro, string $full): string
    {
        return hash('sha256', trim($intro) . "\0" . trim($full));
    }

    /** @return string[] Unique document UUIDs found in the text, in order. */
    public static function findUuids(string $text): array
    {
        if (!str_contains($text, 'data-gjsbuilder-doc')) {
            return [];
        }

        preg_match_all(self::UUID_PATTERN, $text, $matches);

        return array_values(array_unique($matches[1]));
    }

    public static function newUuid(): string
    {
        $b    = random_bytes(16);
        $b[6] = \chr((\ord($b[6]) & 0x0f) | 0x40);
        $b[8] = \chr((\ord($b[8]) & 0x3f) | 0x80);

        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
    }

    /** Rewrite an article's stored text (used when a copied document is forked). */
    public function updateItemText(string $table, int $id, string $intro, string $full): void
    {
        $query = $this->db->getQuery(true)
            ->update($this->db->quoteName($table))
            ->set($this->db->quoteName('introtext') . ' = :intro')
            ->set($this->db->quoteName('fulltext') . ' = :full')
            ->where($this->db->quoteName('id') . ' = :id')
            ->bind(':intro', $intro)
            ->bind(':full', $full)
            ->bind(':id', $id, ParameterType::INTEGER);

        $this->db->setQuery($query)->execute();
    }

    public function find(string $uuid): ?object
    {
        $query = $this->db->getQuery(true)
            ->select('*')
            ->from($this->db->quoteName('#__gjsbuilder_documents'))
            ->where($this->db->quoteName('uuid') . ' = :uuid')
            ->bind(':uuid', $uuid);

        return $this->db->setQuery($query)->loadObject() ?: null;
    }

    /**
     * Project data and CSS that match the given stored text: the current document if its hash matches,
     * otherwise a revision with that hash (restored versions), otherwise null.
     */
    public function findForText(string $uuid, string $text): ?object
    {
        $doc = $this->find($uuid);

        if (!$doc) {
            return null;
        }

        $hash = self::hashText($text);

        if (hash_equals($doc->html_hash, $hash)) {
            return $doc;
        }

        $docId = (int) $doc->id;
        $query = $this->db->getQuery(true)
            ->select($this->db->quoteName(['project_json', 'css', 'revision']))
            ->from($this->db->quoteName('#__gjsbuilder_document_revisions'))
            ->where($this->db->quoteName('document_id') . ' = :id')
            ->where($this->db->quoteName('html_hash') . ' = :hash')
            ->bind(':id', $docId, ParameterType::INTEGER)
            ->bind(':hash', $hash);

        $revision = $this->db->setQuery($query)->loadObject();

        if (!$revision) {
            return null;
        }

        $doc->project_json = $revision->project_json;
        $doc->css          = $revision->css;
        $doc->revision     = $revision->revision;

        return $doc;
    }

    /** @param string[] $uuids  @return array<string, string> uuid => css */
    public function cssFor(array $uuids): array
    {
        if (!$uuids) {
            return [];
        }

        $query = $this->db->getQuery(true)
            ->select($this->db->quoteName(['uuid', 'css']))
            ->from($this->db->quoteName('#__gjsbuilder_documents'))
            ->whereIn($this->db->quoteName('uuid'), $uuids, ParameterType::STRING);

        return $this->db->setQuery($query)->loadAssocList('uuid', 'css');
    }

    /**
     * Save a document after its item was saved. $storedText is the item's text as stored (after Joomla's
     * text filter), which is what the hash must describe.
     */
    public function save(
        string $uuid,
        string $context,
        int $itemId,
        string $field,
        string $projectJson,
        string $css,
        string $storedText,
        int $userId,
        string $editorVersion
    ): void {
        $now  = Factory::getDate()->toSql();
        $hash = self::hashText($storedText);
        $doc  = $this->find($uuid);

        if ($doc) {
            $doc->context        = $context;
            $doc->item_id        = $itemId;
            $doc->field          = $field;
            $doc->project_json   = $projectJson;
            $doc->css            = $css;
            $doc->html_hash      = $hash;
            $doc->editor_version = $editorVersion;
            $doc->revision       = (int) $doc->revision + 1;
            $doc->modified       = $now;
            $doc->modified_by    = $userId;
            $this->db->updateObject('#__gjsbuilder_documents', $doc, 'id');
        } else {
            $doc = (object) [
                'uuid'           => $uuid,
                'context'        => $context,
                'item_id'        => $itemId,
                'field'          => $field,
                'project_json'   => $projectJson,
                'css'            => $css,
                'html_hash'      => $hash,
                'editor_version' => $editorVersion,
                'revision'       => 1,
                'created'        => $now,
                'created_by'     => $userId,
                'modified'       => $now,
                'modified_by'    => $userId,
            ];
            $this->db->insertObject('#__gjsbuilder_documents', $doc, 'id');
        }

        // One revision per distinct stored text, so restoring an older article version finds its styles.
        $docId = (int) $doc->id;
        $query = $this->db->getQuery(true)
            ->delete($this->db->quoteName('#__gjsbuilder_document_revisions'))
            ->where($this->db->quoteName('document_id') . ' = :id')
            ->where($this->db->quoteName('html_hash') . ' = :hash')
            ->bind(':id', $docId, ParameterType::INTEGER)
            ->bind(':hash', $hash);
        $this->db->setQuery($query)->execute();

        $revision = (object) [
            'document_id'  => $docId,
            'revision'     => $doc->revision,
            'html_hash'    => $hash,
            'project_json' => $projectJson,
            'css'          => $css,
            'created'      => $now,
            'created_by'   => $userId,
        ];
        $this->db->insertObject('#__gjsbuilder_document_revisions', $revision);
    }

    /** @return array<int, object> */
    public function listRecent(int $limit): array
    {
        $query = $this->db->getQuery(true)
            ->select($this->db->quoteName(['uuid', 'context', 'item_id', 'revision', 'modified']))
            ->from($this->db->quoteName('#__gjsbuilder_documents'))
            ->order($this->db->quoteName('modified') . ' DESC')
            ->setLimit($limit);

        return $this->db->setQuery($query)->loadObjectList();
    }
}
