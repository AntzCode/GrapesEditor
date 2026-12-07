# 04 — Links and menus

## Principle: store non-SEF, let core route

- Internal links are stored as **non-SEF Joomla URLs**, relative to the site root (for example `index.php?Itemid=101`).
- Core `plg_system_sef` (`onAfterRender`, site only) rewrites every `href="index.php?..."` through `Route::_()` (confirmed in the 5.4 source).
- Results:
  - Links survive alias changes, menu moves and SEF on/off.
  - Multilingual routing picks up the right language segment.
  - No routing code runs in our plugin.
- Caveat: the SEF plugin only **routes** `href`. `src`, `poster` and `srcset` are only base-path prefixed. That is fine for media, but a non-SEF URL must never be put in `src`.
- Caveat: the SEF plugin must stay enabled. Add a check to our system plugin that shows an admin warning if it is disabled.

## Link dialog (one dialog for every link-capable component)

The dialog is used for text links in the RTE, buttons, linked images and card links.

| Link type | Picker | Stored `href` |
|---|---|---|
| Menu item | Core `com_menus` items modal (`view=items&layout=modal&tmpl=component`, filterable by menutype and language) | `index.php?Itemid=N` (the modal rows already expose `data-uri="index.php?Itemid=N"`; confirmed) |
| Article | Core `com_content` articles modal | `index.php?option=com_content&view=article&id=ID&catid=CATID` (verify the format matches what the core Article xtd button builds) |
| Category | `com_categories` modal (`extension=com_content`) | `index.php?option=com_content&view=category&id=ID` |
| Contact | `com_contact` contacts modal | `index.php?option=com_contact&view=contact&id=ID&catid=…` |
| File / document | `com_media` picker (see [05](05-media.md)) | `images/…/file.pdf`, relative. Optional `download` attribute. |
| Form page | Grapes Builder form picker | A link to an article that holds the form, so the same flow as Article |
| Anchor | A list of anchors defined in the current document (any component with an "anchor id" trait) | `#anchor`. Anchors use `id` attributes, so check filter behavior ([10](10-security.md)). Fallback: a `data-gjsbuilder-anchor` attribute plus a small behavior script. |
| URL | Free text | Absolute URL. Scheme allow-list: `http`, `https`, `mailto`, `tel`, `sms`, plus relative. No `javascript:`. |
| Email / phone | Fields | `mailto:` / `tel:` (optional address cloaking, see below) |

**Link options:**
- target: same tab or new tab (`rel="noopener"` added automatically)
- `rel` flags: nofollow, sponsored, ugc
- title and aria-label
- download

## Modal plumbing (parent side confirmed, child side partly unverified)

- Confirmed, parent side (`modal-content-select-field.es6.js`):
  - Core modal select fields open a `JoomlaDialog` iframe and set `window.JoomlaExpectingPostMessage = true`.
  - They listen for `message` events from the **same origin**, with `messageType: 'joomla:content-select'` (reading `id|value` and `title`) or `'joomla:cancel'`.
- Seen but not confirmed as posted: the menu items modal rows carry `data-uri="index.php?Itemid=N"` and `data-language`. Whether these fields end up in the posted message depends on the child-side script, which we have not read.
- Grapes Builder reuses this exact contract. A small `openContentSelect(url): Promise<Selection>` helper:
  1. opens the dialog
  2. resolves on `joomla:content-select`
  3. builds the href from `data.uri` when present, otherwise from a type-specific template, for example `index.php?Itemid={id}`
- **(verify, spike S5)**
  - Which modals post `uri` and `language`: menus, articles, categories and contacts all need checking.
  - The exact `function` / `data-function` query parameter each modal needs in 5.4 and 6.x.
- The editor runs in admin, so the modals run in the admin app. For frontend editing (v2), it has to be checked which select modals exist on the site side **(verify)**. Menu-item selection most likely has none, and would need our own endpoint.

## Showing link state in the editor

- The editor stores the picked title in `data-gjsbuilder-link-title`, and the type and id in `data-gjsbuilder-link="menu:101"`. With these:
  - the link trait shows "Menu: About us", not a raw URL
  - a **link checker** (v1) can resolve all internal links in a document through a com_gjsbuilder endpoint and flag the problems:
    - unpublished, trashed or deleted menu items, articles and contacts
    - language mismatches (an `en-GB` article linking to an `fr-FR` menu item)
- **Decision:** keep these data attributes in the exported HTML. They are harmless, and they let the HTML-parse fallback rebuild the link state.

## Multilingual

- A menu item belongs to a language. If an article in language A links to a menu item in language B, the link goes across languages. Usually that is a mistake, so the link checker warns.
- With **associations**, a "translate this page" helper (v2) can rewrite internal links of a copied document to the associated items of the target language.
- Articles set to language `*` render on every language. Their menu links point to one fixed language. Document this.

## Email cloaking

- Core `plg_content_emailcloak` runs on `onContentPrepare` and rewrites `mailto:` links into a JS-assembled form.
- Ordering: our content plugin must run **before** emailcloak, so that emails inside form-confirmation markup are not cloaked. Set the plugin ordering on install, or detect and document it.
- Within visible page content, cloaking is fine.

## Menu-related features beyond links

| Feature | Use | Phase |
|---|---|---|
| **"Menu" block** | Renders a `mod_menu`-style list from a chosen menu and level range, server-side (essentially a module without a module record). Alternative: users drop an existing `mod_menu` module through the module block, which works in the prototype. | 2 |
| **"Grapes Builder page" menu item type** | See [02](02-architecture.md#page-hosting) | 1 |
| **Breadcrumbs, sitemap** | Use the existing modules through the module block | — |
