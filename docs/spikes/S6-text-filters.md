# Spike S6: Joomla text filters versus Grapes Builder markup

- **Date:** 2026-12-07
- **Site:** Joomla 5.4.12 lab, with default Global Configuration → Text Filters
- **Script:** [`spikes/s6-text-filters/filter-test.php`](../../spikes/s6-text-filters/filter-test.php)

## Method

1. The script boots the site application.
2. It loads each test user as the identity (both `loadIdentity()` and the session `user`, because `Factory::getUser()` reads the session).
3. It runs every sample through `ComponentHelper::filterText()`, the call com_content makes on save.

Default filter types per group (from `com_config` params):

| Filter type | Groups |
|---|---|
| **No filtering** | Super Users |
| **No HTML** | Public, Guest, Registered |
| **Default forbidden list** | Author, Editor, Publisher, Manager, Administrator |

Administrator, Editor and Author gave identical results.

## Results (filtered users)

| Sample | Result |
|---|---|
| `class`, `data-*` attributes, escaped values (`&gt;`, `&quot;`) | **kept** |
| `id` attributes (anchors, `hr#system-readmore`) | **kept** |
| `style="..."` attribute | **kept** |
| `role`, `aria-*`, `tabindex` | **kept** |
| `<details>`/`<summary>`, `<figure>`, `<img loading width height>` | kept (re-serialized) |
| Empty marker `<div data-gjsbuilder-module="123" ...></div>` | **kept** byte-identical |
| `<style>` | tag removed, **CSS text left as visible text** |
| `<script>` | tag removed, script text left as visible text |
| `on*=` handlers | removed |
| `href="javascript:..."` | `href` removed |
| `<iframe>` | removed entirely |
| `<form action>` | `action` removed |
| Custom elements (`<gjsbuilder-x>`) | tag removed, content kept |
| Valueless boolean attributes (`controls`, `playsinline`, `hidden`) | **removed**. `controls="controls"` and `muted=""` are kept. |
| camelCase attributes (`viewBox`) | **lowercased**, so inline SVG breaks |
| Void elements | re-serialized as XHTML (`<hr>` → `<hr />`, `<img ... />`) |

## Consequences for the design

1. **The marker design survives as planned.** Doc wrappers and module and form placeholders pass untouched, so no change is needed.
2. **The filter re-serializes HTML,** so the stored text differs from what the editor exported (`<hr>` → `<hr />` and so on). **The `html_hash` must be computed server-side from the text as stored (after filtering), never by the client.** On load, the hash is compared against the stored article text. Implemented in `plg_content_gjsbuilder`.
3. **The editor must export boolean attributes with values** (`controls="controls"`, `playsinline="playsinline"`). Otherwise filtered users lose them silently.
4. **No inline SVG** for filtered users. Icons use the icon font or `<img src="...svg">`, as already planned.
5. **No custom elements in stored content.** We already use `div` plus data attributes.
6. **`<style>` in content is actively harmful:** filtered users would see the CSS as text. This confirms CSS has to live outside the content.
7. **`id` and `style` attributes survive,** so they are not a filter problem. We still prefer classes for scoping, to avoid collisions across several docs on one page, and for CSP.
