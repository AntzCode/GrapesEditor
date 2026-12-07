# 09 — Data model, endpoints, events

All tables are created through the Joomla schema SQL (`sql/install.mysql.utf8.sql` + `sql/install.postgresql.sql`) and use only query-builder-compatible types. They have no JSON column types, because MySQL and PostgreSQL differ there.

## Tables

### `#__gjsbuilder_documents`
| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| uuid | char(36) unique | Referenced by `data-gjsbuilder-doc` |
| context | varchar(100) | `com_content.article`, `com_modules.module`, … |
| item_id | int | Owner item. 0 until first save. |
| field | varchar(100) | `articletext`, `content` |
| project_json | mediumtext | GrapesJS project data |
| css | mediumtext | Scoped CSS (source) |
| css_file | varchar(255) | Compiled file name `doc-<uuid>-<hash>.css` |
| html_hash | char(64) | sha256 of normalized exported HTML |
| editor_version | varchar(20) | GrapesJS + Grapes Builder version, for migrations |
| revision | int | Increments per save |
| created, created_by, modified, modified_by | | |

Index: `(context, item_id)`.

### `#__gjsbuilder_document_revisions`
Columns: `id, document_id, revision, html_hash, project_json, css, created, created_by`.
- Unique index on `(document_id, html_hash)`.
- Pruned to N revisions, or to entries younger than N days (task plugin), always keeping the hashes still referenced by `#__history` (com_contenthistory).

### `#__gjsbuilder_forms`
Columns:
- identity: `id, uuid, title, alias, state, language, access, asset_id`
- design: `schema_json, schema_version, layout_html, project_json, css, css_file`
- settings and bookkeeping: `settings_json, created…, modified…, checked_out, checked_out_time, publish_up, publish_down`

### `#__gjsbuilder_submissions`
Columns:
- core: `id, form_id, schema_version, language, user_id, created, status (new|read|spam|starred), source_context, source_item_id, page_url`
- metadata: `ip (nullable), user_agent (nullable), data_json (snapshot)`

Index: `(form_id, created)`.

### `#__gjsbuilder_submission_values`
Columns: `id, submission_id, field_name, value (mediumtext)`.
- Index: `(submission_id)`, `(field_name, submission_id)`.
- This is the EAV store for filtering, search and export. `data_json` is the immutable snapshot.

### `#__gjsbuilder_submission_files`
`id, submission_id, field_name, original_name, stored_path, mime, size, sha256`

### `#__gjsbuilder_mail_log` (v1)
`id, submission_id, action_key, recipient, subject, status, error, created`

### `#__gjsbuilder_library`
`id, uuid, title, category, type (section|block|page|form-template), project_json, css, thumbnail, access, created_by, shared, created, modified`

### `#__gjsbuilder_queue` (v1, for webhooks and slow actions)
`id, type, payload, attempts, run_after, last_error, created`

## Endpoints

All JSON endpoints return the shape `{ success, data, message }`, compatible with Joomla `JsonResponse`. CSRF is checked through the `X-CSRF-Token` header, which `Session::checkToken()` accepts (confirmed).

### Administrator (`administrator/index.php?option=com_gjsbuilder&format=json&task=…`)
| Task | Purpose | Phase |
|---|---|---|
| `modules.list` | Site modules for the block panel (filters, paging) | P |
| `positions.list` | Positions in use + template positions | P |
| `chromes.list` | Core + template chromes | P |
| `preview.sign` | Signed token for site preview rendering | P |
| `template.assets` | CSS URLs and body classes for the canvas | P |
| `forms.list` / `form.get` | Form block picker and preview data | P |
| `links.check` | Resolve and validate internal links in a document | 1 |
| `filter.preview` | Dry-run Joomla's text filter as the current user on the exported HTML ([10](10-security.md)) | 1 |
| `library.*` | CRUD for saved blocks | 1 |
| `document.get` | Reload project JSON (conflict handling, "load revision") | 1 |
| `media.variants` | Generate responsive image variants | 1 |

### Site (`index.php?option=com_gjsbuilder&…`)
| Task | Purpose | Phase |
|---|---|---|
| `form.submit` | Submission (AJAX + PRG) | P |
| `form.token` | Fresh CSRF token for cached pages (`format=json`, no-cache headers) | P |
| `preview.render` | HMAC-verified render of module / position / dynamic block / form for the canvas | P |
| `view=page` | "Grapes Builder page" menu item type | 1 |
| `view=form` | Standalone form menu item type | 1 |

### Web Services API (`api/index.php/v1/gjsbuilder/…`, v2)
Forms and submissions for headless / integration use.

## Plugin events

Plugin group `gjsbuilder`, plus the content, system and privacy groups for core integrations.

| Event | Phase |
|---|---|
| `onGjsBuilderRegisterBlocks` | 1 |
| `onGjsBuilderBeforeModuleRender` | 1 |
| `onGjsBuilderRenderDynamic` (render a `data-gjsbuilder-dynamic` placeholder) | 1 |
| `onGjsBuilderFormFieldTypes` | 1 |
| `onGjsBuilderFormBeforeRender` | 1 |
| `onGjsBuilderFormValidate` | P |
| `onGjsBuilderFormBeforeStore` | 1 |
| `onGjsBuilderFormAfterSubmit` | P |
| `onGjsBuilderFormSubmissionActions` | 1 |
| `onGjsBuilderDocumentAfterSave` | 1 |

Events are typed classes (`Joomla\Component\GjsBuilder\Administrator\Event\…`) dispatched through the application dispatcher.
