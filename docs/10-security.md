# 10 — Security

## Joomla text filters (the biggest compatibility risk)

- On save, Joomla filters article text per user group, as set in Global Configuration → Text Filters: Default forbidden list, Custom forbidden list, Allowed list, or No filtering.
- Super Users default to "No filtering". Other groups typically get the default forbidden list.
- **Tested on 5.4.12 in [spike S6](spikes/S6-text-filters.md).** For Author through Administrator, the default forbidden list removes `<style>` and `<script>` tags (leaving their text visible), `on*` handlers, `javascript:` URLs, `<iframe>`, form `action`, custom elements and valueless boolean attributes. It lowercases camelCase attributes and re-serializes void elements. `class`, `id`, `style=""`, `data-*`, `aria-*` and our empty markers survive. Joomla 6.x is still to be tested.

Our design assumes the worst case: stored HTML needs **none of the following**:

| Construct | Why we avoid it | What we do instead |
|---|---|---|
| `<style>` | Stripped; collides across articles | Compiled CSS file per document |
| `<script>`, `on*=` | Stripped; XSS | Behavior markers + WebAsset scripts |
| `<iframe>` | Stripped | Embed placeholders expanded at render |
| `<form action>` | Stripped; must be routed | Form placeholder rendered server-side |
| `id=` | Survives the filter (S6), but collides across docs | Classes; ids only for anchors and readmore |
| Valueless boolean attributes | Stripped (S6) | Always export `attr="attr"` |
| Inline SVG | `viewBox` lowercased (S6) | `<img src=…svg>` or the icon font |

If a non-super user's save still loses Grapes Builder markers or attributes, the editor detects it **before** submit:
1. It runs a dry run against the endpoint `filter.preview`, which applies `ComponentHelper::filterText()` as the current user.
2. It warns: "Your account's text filter will remove X. Ask an administrator."

The prototype may skip the dry run. v1 should have it.

## Side-channel input (project JSON, CSS)

These fields bypass Joomla's form filter, so we sanitize them ourselves:

**Permission:**
- `core.edit` / `core.edit.own` on the item, which Joomla already enforced for the save.
- In addition, `gjsbuilder.code` for custom CSS and raw-HTML blocks (see the ACL summary).

**Size limits:** configurable, by default 5 MB for JSON and 1 MB for CSS.

**JSON:** must decode, and must have the expected top-level keys.

**CSS sanitiser.** It works on the GrapesJS rule list, not on a free-text CSS blob. It rejects:
- `</style`, `<`, `@import`, `@charset`
- `expression(`, `javascript:`, `behavior:`, `-moz-binding`
- `url()` values that are not http(s), root-relative, relative, or data-image
- selectors outside the scope prefix (every rule gets the prefix forcibly)

**Raw HTML / custom attributes:**
- Users who are subject to text filtering get the same filter applied to the project JSON's HTML strings (`ComponentHelper::filterText`).
- The project JSON can therefore never re-inject what the article filter removed. The editor reloads from the filtered HTML if the hashes differ.

## Preview endpoint (site)

**Token:**
- HMAC-SHA256 with a key derived from the Joomla `secret` + `'gjsbuilder-preview'`.
- Expires after at most 5 minutes.
- Bound to: type, id, chrome, language, Itemid, the user's view levels, and the admin user id (for the audit log).

**Data exposure:**
- The token can grant the editing user's view levels to an anonymous request for 5 minutes, but only for the single module or block it names. That is acceptable.
- Tokens are never logged in URLs: they are sent as POST bodies.

**Hardening:**
- Rate-limited.
- `X-Robots-Tag: noindex`, `Cache-Control: no-store`.

## Forms

- **CSRF:** the Joomla form token, refreshed via `form.token` for cached pages.
- **Spam:** honeypot, signed render timestamp (minimum fill time; maximum age 24 h), captcha plugins, per-IP rate limit (stored as a hash in a small table or in Joomla cache).
- **Input:** each field type has a filter:
  - text → `STRING` with control characters stripped
  - email → `Joomla\CMS\String\PunycodeHelper` + `filter_var`
  - number → numeric with locale handling
  - choice → must be one of the schema's options (no free values)
- **Output escaping:**
  - The admin submission view escapes everything.
  - CSV export guards against formula injection (prefix `'` to values starting with `= + - @ \t \r`).
- **Email header injection:** strip CR/LF from all header values. Reply-to only from validated email fields.
- **Uploads:**
  - extension allow-list + finfo MIME + size
  - random storage names, non-public storage, downloads through ACL
  - never executable: deny-all server config in the folder, no original extensions kept on disk
- **Webhooks:**
  - https only by default
  - block private and loopback IP targets (SSRF)
  - timeout 5 s
  - HMAC signature header for receivers

## ACL summary

| Action | Permission |
|---|---|
| Use builder on an item | `core.edit`/`core.edit.own` on the item (Joomla) |
| Custom CSS, raw HTML, inline SVG | `gjsbuilder.code` (default: Super Users, Administrator) |
| See and embed modules | `gjsbuilder.modules.embed` or `core.manage` on com_modules |
| Edit module from the builder | `core.edit` on the module (Joomla) |
| Manage forms | `core.*` on com_gjsbuilder / the form asset |
| View, export and delete submissions | `gjsbuilder.submissions.view|export|delete` |
| Library: save shared blocks | `gjsbuilder.library.share` |

## Content Security Policy

- The proof of concept adds each document's CSS inline through `addInlineStyle`, so a strict CSP needs a nonce. Compiled CSS files per document would remove inline styles altogether. Joomla's httpheaders plugin can add nonces to WebAsset inline styles (verify).
- `style=""` attributes: GrapesJS can emit them when a component style is not moved to a class. Configure it to avoid them (verify).
- Sites using `plg_system_httpheaders` with a strict CSP therefore work.
- The **editor** needs `blob:` and possibly `'unsafe-inline'` styles in the admin. Document this. Admin CSP is rarely strict.
