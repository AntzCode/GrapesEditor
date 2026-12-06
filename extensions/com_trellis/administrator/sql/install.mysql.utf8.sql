CREATE TABLE IF NOT EXISTS `#__trellis_documents` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `uuid` char(36) NOT NULL,
  `context` varchar(100) NOT NULL DEFAULT '',
  `item_id` int unsigned NOT NULL DEFAULT 0,
  `field` varchar(100) NOT NULL DEFAULT '',
  `project_json` mediumtext NOT NULL,
  `css` mediumtext NOT NULL,
  `html_hash` char(64) NOT NULL DEFAULT '',
  `editor_version` varchar(20) NOT NULL DEFAULT '',
  `revision` int unsigned NOT NULL DEFAULT 0,
  `created` datetime NOT NULL,
  `created_by` int unsigned NOT NULL DEFAULT 0,
  `modified` datetime NOT NULL,
  `modified_by` int unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_uuid` (`uuid`),
  KEY `idx_item` (`context`, `item_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 DEFAULT COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `#__trellis_document_revisions` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `document_id` int unsigned NOT NULL,
  `revision` int unsigned NOT NULL DEFAULT 0,
  `html_hash` char(64) NOT NULL,
  `project_json` mediumtext NOT NULL,
  `css` mediumtext NOT NULL,
  `created` datetime NOT NULL,
  `created_by` int unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_doc_hash` (`document_id`, `html_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 DEFAULT COLLATE=utf8mb4_unicode_ci;
