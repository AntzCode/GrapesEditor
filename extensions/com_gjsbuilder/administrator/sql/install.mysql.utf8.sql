CREATE TABLE IF NOT EXISTS `#__gjsbuilder_documents` (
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

CREATE TABLE IF NOT EXISTS `#__gjsbuilder_document_revisions` (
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

CREATE TABLE IF NOT EXISTS `#__gjsbuilder_forms` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `uuid` char(36) NOT NULL,
  `title` varchar(255) NOT NULL DEFAULT '',
  `alias` varchar(400) NOT NULL DEFAULT '',
  `state` tinyint NOT NULL DEFAULT 1,
  `language` char(7) NOT NULL DEFAULT '*',
  `access` int unsigned NOT NULL DEFAULT 1,
  `schema_json` mediumtext NOT NULL,
  `schema_version` int unsigned NOT NULL DEFAULT 1,
  `layout_html` mediumtext NOT NULL,
  `project_json` mediumtext,
  `css` mediumtext,
  `settings_json` text NOT NULL,
  `created` datetime NOT NULL,
  `created_by` int unsigned NOT NULL DEFAULT 0,
  `modified` datetime,
  `modified_by` int unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_uuid` (`uuid`),
  KEY `idx_state` (`state`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 DEFAULT COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `#__gjsbuilder_submissions` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `form_id` int unsigned NOT NULL,
  `schema_version` int unsigned NOT NULL DEFAULT 1,
  `language` char(7) NOT NULL DEFAULT '*',
  `user_id` int unsigned NOT NULL DEFAULT 0,
  `created` datetime NOT NULL,
  `status` varchar(16) NOT NULL DEFAULT 'new',
  `source_context` varchar(100) NOT NULL DEFAULT '',
  `source_item_id` int unsigned NOT NULL DEFAULT 0,
  `page_url` varchar(2048) NOT NULL DEFAULT '',
  `ip` varchar(45),
  `user_agent` varchar(512),
  `data_json` mediumtext NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_form_created` (`form_id`, `created`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 DEFAULT COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `#__gjsbuilder_submission_values` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `submission_id` int unsigned NOT NULL,
  `field_name` varchar(100) NOT NULL,
  `value` mediumtext NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_submission` (`submission_id`),
  KEY `idx_field` (`field_name`, `submission_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 DEFAULT COLLATE=utf8mb4_unicode_ci;
