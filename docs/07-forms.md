# 07 — Forms

## Core decisions

1. **Forms are first-class entities** (`#__gjsbuilder_forms`). They are not inline markup inside articles.
   - A form can be reused on several pages.
   - Submissions belong to a form, not to a page.
   - Copying an article does not silently duplicate a form schema.
2. **Forms are designed in the same GrapesJS editor**, in "form mode":
   - opened from Components → Grapes Builder → Forms → Edit, or from a form block in a page through "Edit form", which opens a dialog
   - layout is free: fields sit next to any layout or content block (rows, columns, headings, text, images)
3. **The schema is the source of truth, not the markup.**
   - On save, the editor extracts a **form schema** (fields, validation, conditions, steps) from the field components.
   - The server validates submissions against the stored schema. Posted markup or client-side rules are never trusted.
4. **Fields render server-side through JLayouts.**
   - The stored layout HTML contains **field placeholders**. At render time each placeholder becomes a field rendered from `layouts/gjsbuilder/field/<type>.php`.
   - Templates can override these layouts (Bootstrap 5, UIkit, custom).
   - The server controls names, ids, `aria-*`, error messages and re-populated values.
5. **Page embedding** uses the same empty-placeholder pattern as modules:
   ```html
   <div class="gjsbuilder-form" data-gjsbuilder-form="5"></div>
   ```

## Form editor (form mode)

**Blocks:**
- **Layout and content blocks** (shared with page mode)
- **Fields:**
  - text, email, tel, url, number, textarea
  - select (single and multi), radio group, checkbox group, single checkbox, consent
  - date, time, file
  - hidden, calculated-hidden (v2)
  - captcha, honeypot (automatic, not a block)
  - submit, reset (discouraged), step / page break
  - fieldset and legend group, free-text help
- Per-field visual design is done with the style manager on the field's wrapper and its parts (label, input, help, error).
- The field preview in the canvas uses a **JS renderer that mirrors the JLayout markup**. The two must stay in sync (see the risk register). The alternative, fetching server-rendered field HTML from an endpoint for each change, is too slow for interactive editing.

**Field traits (common):**

| Trait | Notes |
|---|---|
| `name` (machine name) | Unique per form, `[a-z0-9_]`. Auto-generated from the label, then editable. Renaming after submissions exist shows a warning (export columns change). |
| label, placeholder, help text, default value | Default values support tokens: `{user.name}`, `{user.email}`, `{request.param}` (allow-list), `{page.title}` |
| required, plus a custom required message | |
| validation | email, url, int, float, min/max, minlength/maxlength, regex (with a test box), options-only (for choice fields) |
| width / responsive columns | Through layout, not field traits |
| conditional visibility | See the conditions section |
| "Do not store" | For passwords and confirmation fields; also excluded from emails |
| "Personal data" | Marks the field for privacy export and anonymization |
| autocomplete token | e.g. `email`, `given-name` |

**Choice fields:**
- Options are edited in a table: label, value, selected.
- v1 adds options **from a source**: Joomla categories, tags, a SQL query (**super user only**, run read-only), or a plugin-provided list.

## Form settings (per form, in the component, not the canvas)

| Tab | Settings |
|---|---|
| General | title, alias, published state, language, access (who may see and submit), CSS class, "show form title" |
| After submit | Show a message (rich text with placeholders) / redirect to a URL or menu item / show a message and reset. "Hide form after submit". |
| Emails | A list of email actions (see below) |
| Storage | Store submissions (on/off), store IP (off / anonymized / full), store user agent, retention days |
| Limits | Max submissions total, per user, per IP per period; open/close dates; "already submitted" message |
| Spam | Captcha plugin (none / site default / specific), honeypot on, minimum fill time (e.g. 3 s), block disposable domains (v2), own per-IP rate limit (Joomla core has none for this) |
| Actions | Webhook POST JSON (v1), plugin actions (`onGjsBuilderFormSubmissionActions`), e.g. create a user, an article, a newsletter subscription (v2) |
| Advanced | Custom submit button handling, multi-step options (progress bar, validate per step) |

## Schema (stored as JSON in `#__gjsbuilder_forms.schema_json`)

```json
{
  "version": 3,
  "fields": [
    { "name": "full_name", "type": "text", "label": "Full name", "required": true,
      "validate": { "maxlength": 120 }, "personal": true, "step": 0 },
    { "name": "email", "type": "email", "label": "Email", "required": true,
      "personal": true, "autocomplete": "email", "step": 0 },
    { "name": "topic", "type": "select", "label": "Topic",
      "options": [ {"value":"sales","label":"Sales"}, {"value":"support","label":"Support"} ], "step": 0 },
    { "name": "order_no", "type": "text", "label": "Order number", "step": 0,
      "when": { "all": [ { "field": "topic", "op": "eq", "value": "support" } ] } },
    { "name": "attachment", "type": "file", "label": "Attachment",
      "validate": { "ext": ["pdf","jpg","png"], "maxBytes": 5242880, "maxFiles": 3 }, "step": 1 }
  ],
  "steps": [ { "title": "Your details" }, { "title": "Files" } ]
}
```

- `version` increases on each save that changes fields. Submissions store the schema version they were submitted against.
- The layout is stored separately (`layout_html` with placeholders, `project_json`, `css`). The schema is extracted from the project, never hand-edited.

## Conditions

- Rule format: `{ all|any: [ {field, op, value} | nested group ] }`.
  - Operators: `eq`, `neq`, `in`, `nin`, `empty`, `notEmpty`, `gt`, `lt`, `contains`.
- Actions in v1: show/hide a field or a layout block (blocks can carry a `when` too). v2 adds required-if, set value and skip to step.
- **The same evaluator runs in JS (live) and in PHP (on submit).**
  - Hidden fields are not validated as required, and their values are discarded server-side.
  - A shared JSON test-vector file keeps both implementations honest (they are unit-tested against the same cases).

## Site rendering

- `FormRenderer` (com_gjsbuilder service), called from the content plugin's placeholder expansion (and from a `com_gjsbuilder` `view=form` menu item type for standalone form pages):
  1. Check that the form is published and open (dates, limits), plus access and language.
  2. Substitute field placeholders with JLayout-rendered fields.
     - Ids are prefixed per instance (`tf5-i2-email`), so two forms, or the same form twice on one page, never collide.
     - Values and errors are re-populated from the session after a no-JS failed submit (PRG pattern).
  3. Add hidden inputs: form id, instance key, a render timestamp signed with HMAC (time trap), honeypot field (random visually-hidden name), the captcha plugin's output, and the CSRF token.
  4. `<form method="post" action="index.php?option=com_gjsbuilder&task=form.submit" enctype=…>`. The action is set server-side at render, not stored, because text filters may strip `action` and because it must be correct for the router.
  5. Register `gjsbuilder.forms` behavior JS: conditions, steps, AJAX submit, client-side validation using the same rules.

## Submission pipeline (`task=form.submit`)

```mermaid
flowchart TD
  A[POST] --> B{CSRF token valid?}
  B -- no --> B2[Refresh-token flow / error]
  B -- yes --> C{Form open, access, limits?}
  C -- no --> X[Error message]
  C -- yes --> D[Spam checks: honeypot, time trap, captcha, rate limit]
  D -- fail --> S[Mark spam or reject silently]
  D -- pass --> E[Filter input per field type]
  E --> F[Evaluate conditions, drop hidden fields]
  F --> G[Validate against schema]
  G -- errors --> R[JSON errors / PRG redirect with session state]
  G -- ok --> H[Event onGjsBuilderFormBeforeStore - plugins may add errors]
  H --> I[Store submission + values + files - transaction]
  I --> J[Email actions via Joomla Mailer]
  J --> K[Webhook / plugin actions - queued if slow]
  K --> L[Event onGjsBuilderFormAfterSubmit]
  L --> M[Respond: message / redirect URL]
```

- AJAX: `Accept: application/json` gets JSON `{ok, errors:{field:msg}, message, redirect}`. A no-JS POST gets a redirect (PRG).
- **Page cache vs CSRF:** pages with forms may be served from the System - Page Cache or a CDN with a stale token.
  - The forms JS always calls `task=form.token` (uncached, `format=json`) before submit, and sends the fresh token in the `X-CSRF-Token` header. `Session::checkToken()` accepts that header (confirmed in the 5.4 source).
  - Fallback for no-JS on cached pages: document "exclude form pages from page cache", or the plugin can set `$app->allowCache(false)` when a form is rendered (verify the interaction with plg_system_cache).
- Email sending can be slow. v1 may defer webhooks to a queue table processed by the task plugin or `onAfterRespond`.

## Emails

- **Email actions**, several per form:
  - to (fixed address, or a field value such as `{field:email}`), cc, bcc, reply-to (a field), from (site default; a user-chosen "From" is not allowed, for SPF/DMARC)
  - subject, body (rich text with placeholders), attach uploaded files (on/off)
  - send condition (same rule format)
- Placeholders:
  - `{field:name}`, `{field:name:label}`
  - `{all_fields}` (an HTML table of the visible, storable fields)
  - `{form.title}`, `{submission.id}`, `{submission.date}`, `{page.url}`, `{site.name}`, `{user.*}`
- Values are HTML-escaped in HTML emails. Header fields are stripped of newlines (header injection).
- Sending uses Joomla's Mailer (`MailerFactoryInterface` in 5/6, verify), so the global mail config, SMTP and mail plugins apply.
- Integration with `com_mails` mail templates is an option for v2. com_mails expects fixed template ids and tags, which fits per-form dynamic fields poorly.

## File uploads

- Stored **outside the webroot** if configured, otherwise in `media/com_gjsbuilder/uploads/<form_id>/<yyyy>/<mm>/` with a deny-all `.htaccess` and a `web.config`, under random filenames (no original names on disk).
- Validation:
  - extension allow-list per field
  - real MIME sniffing (`finfo`) checked against the extension
  - max size per file and in total
  - images can be re-encoded (strip EXIF) optionally
- Downloads only through the admin `task=submission.download&id=…` with ACL, never as direct URLs.
- `#__gjsbuilder_submission_files` keeps the original name, size, MIME and sha256.
- Respect `upload_max_filesize` / `post_max_size`. The editor warns when field limits exceed the server limits.

## Admin: submissions

| Feature | Phase |
|---|---|
| List per form: date, summary columns (choose which fields), status (new, read, spam, starred) | P |
| View a single submission with files and email log | P |
| Search and date filters | 1 |
| Edit a submission (audit-logged) | 2 |
| Export CSV (UTF-8 BOM option for Excel), field selection, date range | 1 |
| Export XLSX | 2 (needs a dependency) |
| Bulk delete, mark as spam | 1 |
| Resend emails | 1 |
| Dashboard counts per form | 2 |

ACL (`access.xml`):
- `core.manage`, `core.create`, `core.edit`, `core.delete`, `core.edit.state`
- `gjsbuilder.submissions.view`, `gjsbuilder.submissions.export`, `gjsbuilder.submissions.delete`
- Per-form assets, so that some users see only some forms' submissions (v1).

## Privacy and compliance

- `plg_privacy_gjsbuilder`:
  - export (all submissions where any "personal" email field matches the requester's email)
  - removal (anonymize the personal fields, delete the files)
- Retention: a per-form `retention_days`, purged by `plg_task_gjsbuilder`.
- IP storage: off, anonymized (last octet or /64 zeroed), or full.
- A consent field records its text and version in the submission, so the exact wording that was accepted is kept.

## Multilingual

- **v1:** one form per language (the `language` column), with a "copy to language" action. Submissions record the form id and language.
- **v2:** a single form with per-language labels, options and messages (a translations JSON), switched by the current language. Export columns are then stable across languages.
- Language strings in field labels? No. Authors write literal labels. Joomla language-constant support (`COM_X_LABEL`) is offered as an advanced toggle for integrators.

## Accessibility (built into the field layouts)

- Every input gets a `<label for>`. Radio and checkbox groups use `fieldset` and `legend`.
- Required fields are marked with text and `aria-required`.
- Errors: `aria-invalid` plus `aria-describedby` pointing to the error message, and an error summary on submit with links to the fields and focus moved to it.
- Steps: progress uses `aria-current`, and focus is managed on step change.
- Honeypot: `aria-hidden`, `tabindex="-1"` and `autocomplete="off"`.

## Developer extension points

| Event | Use |
|---|---|
| `onGjsBuilderFormFieldTypes` | Register new field types: PHP class (filter, validate, render with a JLayout, format for email/CSV) plus a JS component definition asset for the editor |
| `onGjsBuilderFormBeforeRender` | Change the schema or values before render (prefill from a CRM) |
| `onGjsBuilderFormValidate` | Add errors |
| `onGjsBuilderFormBeforeStore` / `onGjsBuilderFormAfterSubmit` | Integrations |
| `onGjsBuilderFormSubmissionActions` | Provide selectable actions with their own settings form |
