# 06 — Modules (drag-and-drop module blocks)

Authors drag an existing Joomla module, or a whole module position, into a layout cell. The module then renders there with its normal output, chrome and assets.

## Authoring UX

The block panel gets a **"Joomla" tab** with these groups:

| Group | Contents | Phase |
|---|---|---|
| **Modules** | Every site module (`client_id = 0`, not trashed) as a draggable tile, grouped by module type (Menu, Custom, Articles - Latest…). Each tile shows the title, type icon, position, published state, access and language. Includes search, filters (type, position, language, state) and a virtualized list for sites with hundreds of modules. | P |
| **Module position** | One tile. On drop, pick a position name from the list of positions in use and the template's positions. | P |
| **New module…** | Pick a module type, open the `com_modules` edit screen in a dialog, and on save put the new module id in place. Uses the "No pages" assignment and position "none" by default. | 1 |
| **Forms** | Grapes Builder forms (see [07](07-forms.md)) | P |
| **Dynamic** | Articles list and other server-rendered blocks | 1 |

**Dropping a module tile** creates a `gjsbuilder-module` component with these traits:

| Trait | Options |
|---|---|
| Module | Picker (our list, or the core `com_modules` modal `view=modules&layout=modal&client_id=0`; verify the modal's select contract in 5.4/6.x) |
| Chrome / style | `none`, `html5`, `card`, `outline`, and the active template's chromes discovered from `templates/<tpl>/html/layouts/chromes/*` |
| Show title | Inherit / show / hide (overrides the module's `showtitle` only for this placement) |
| Heading level | Overrides the `header_tag` param for this placement (v1) |
| Respect menu assignment | Off by default; see below |
| Wrapper class | Free text |

**Toolbar actions on the selected module:**
- **Edit module:** opens `com_modules` `task=module.edit&id=N&tmpl=component` in a dialog (v1). After the dialog closes, the canvas preview refreshes. Checkout and check-in are handled by the dialog's own Close and Save buttons. **(verify)** that the module edit screen works inside a `tmpl=component` dialog.
- **Refresh preview**
- **Replace module**

## Placeholder format

```html
<div class="gjsbuilder-module" data-gjsbuilder-module="123" data-gjsbuilder-chrome="card"
     data-gjsbuilder-showtitle="inherit" data-gjsbuilder-title="Latest news"></div>
<div class="gjsbuilder-position" data-gjsbuilder-position="sidebar-right" data-gjsbuilder-chrome="html5"></div>
```

The element is **always empty**, which lets the content plugin match it with a simple, safe regex:

```
<div\b[^>]*\bdata-gjsbuilder-module="(\d+)"[^>]*>\s*</div>
```

We considered putting `{loadmoduleid 123}` inside the element as a fallback for when our plugin is disabled, and rejected it, for three reasons:

1. If core `plg_content_loadmodule` runs first, the element ends up holding arbitrary nested markup. Matching the element's end tag then needs a DOM parser.
2. `{loadmoduleid}` always renders with chrome `none`, so it ignores our chrome (confirmed in the 5.4 source).
3. `{loadmoduleid}` only finds modules that are **assigned to the current menu item** (see below), so the fallback would often render nothing anyway.

`data-gjsbuilder-title` is only a hint for the editor and the HTML-parse fallback. It is never trusted at render time.

- The editor always writes attribute values HTML-escaped (`&gt;`, `&quot;`), so a module title containing `>` cannot break the `[^>]*` match.
- **(verify, S6)** Check that the text filter does not un-escape these values. If it does, drop the title attribute.

## Server-side rendering

### Why we do not use `ModuleHelper::getModuleById()`

In the 5.4 source (confirmed), `getModuleById()` only searches the list from `ModuleHelper::load()` → `getModuleList()`. That list is filtered by:

- published state, extension enabled, client and access
- publish up/down dates
- language
- **menu assignment to the current Itemid**

So a module meant only for embedding (assignment "No pages", the usual way to do it) is **never found**. That is a well-known `{loadmoduleid}` gotcha.

### Grapes Builder module loader (`ModuleLoader` service in com_gjsbuilder)

1. Query `#__modules` (joined with `#__extensions` to check `enabled = 1`) by id, selecting the same columns `getModuleList()` selects (`id, title, module, position, content, showtitle, params, menuid, style…`). Filter on:
   - `client_id = 0`
   - `published = 1`
   - access in `$user->getAuthorisedViewLevels()`
   - `publish_up`/`publish_down` against now
   - language in (current, `*`) when the language filter is active
2. **Menu assignment is ignored by default.** The placement itself is the assignment. The optional per-placement trait "respect menu assignment" enforces it through `#__modules_menu`, using the same semantics as core (positive, negative, all).
3. Trigger `onPrepareModuleList`-like extension points? **No.** Core events stay untouched. Instead we fire our own `onGjsBuilderBeforeModuleRender($module, $placement)`, so that plugins (Advanced Module Manager-style tools) can veto or modify.
4. Render with `ModuleHelper::renderModule($module, ['style' => $chrome, ...])`:
   - **Gotcha (confirmed):** if the module's own Advanced → "Module Style" param is set, it **overrides** the passed `style`. The editor shows the effective chrome in the trait, as "Module overrides: card".
5. Module caching (the module's own `cache` param) is handled inside `renderModule()`.
6. Assets the module registers through the WebAssetManager reach `<head>`, because we run during `onContentPrepare`, before the head is rendered (verify for the article view and for modules rendered inside `mod_custom`).

**Positions:**
- Use `ModuleHelper::getModules($position)`. That **does** respect menu assignment, which is the expected behavior for positions.
- Render each module with the chosen chrome.

**Recursion:** a module may be a `mod_custom` that holds Grapes Builder content with another module placeholder.
- Keep a render stack of module ids, and refuse cycles.
- Cap the depth at 3.
- Admins see a debug notice when either limit is hit.

**Missing, unpublished or inaccessible modules:**
- They render nothing.
- With Joomla debug on, they render an HTML comment.
- The editor marks the placement with a warning badge.

## Canvas preview

**Problem:**
- The editor runs in the **administrator** app, but modules must render in the **site** app, with the site template, overrides, chromes, router and language.
- The admin and site sessions are separate cookies, unless "Shared sessions" is on.

**Solution: a signed site preview endpoint.**

1. The editor asks the admin endpoint `com_gjsbuilder` `task=preview.sign` for a token. The admin side checks that the user can edit the item. It returns:
   ```
   HMAC-SHA256(secret, json{type:"module", id, chrome, lang, itemid, viewlevels, exp: now+300})
   ```
   The key is derived from the site `secret`.
2. The canvas POSTs the token in the request body, not in the URL, to the site endpoint:
   ```
   POST index.php?option=com_gjsbuilder&task=preview.render&format=json
   ```
   The site side checks the signature and expiry, then renders with the **view levels in the token**. A guest site session therefore previews Registered-only modules as the editing user would see them.
3. Response:
   ```
   { html, styles: [urls], inlineStyles: [], scripts: [urls], warnings: [] }
   ```
   It is built from the WebAssetManager state after rendering.
4. The canvas inserts the HTML into the component as a **locked view**: not editable, not droppable, children not selectable. It injects the style URLs into the canvas `<head>` (deduplicated) and adds an overlay label: `Module: Latest news (mod_articles_latest)`.
5. **Scripts are not executed by default.** Sliders, maps and accordions therefore preview as their static markup. An opt-in "run scripts in preview" toggle (v2) loads the module's script URLs into the canvas. That can break the editor or conflict with GrapesJS, so it stays opt-in.
6. Preview context:
   - **language** = the article's language
   - **Itemid** = the first menu item that points to the article, or else the home item. This matters for `mod_menu` active states and breadcrumbs.
7. Caching: previews are cached in memory per editor session, keyed by id and chrome. They refresh after "Edit module" and on demand.

**Limitations to communicate:**
- Previews of context-dependent modules (breadcrumbs, related items, "most read" for the current article) only approximate the real output.
- Modules that output different HTML per device or user agent render the server's choice.
- The canvas has no access to cookies or the session state of the real site visitor.

## Permissions

- **Listing modules** needs `core.manage` on `com_modules`, or a Grapes Builder permission `gjsbuilder.modules.embed` (configurable). Otherwise authors see the module tiles as read-only, or not at all (plugin setting).
- **"Edit module"** follows `core.edit` on the module's asset.
- An author **cannot elevate access** by embedding a module: at render time, the visitor's view levels are always enforced.

## Module block options

| Option | Support |
|---|---|
| Module by id | yes |
| Module by position | yes |
| Module style / chrome | yes, with a list of template chromes |
| Title show/hide | yes (placement override) |
| Edit module from the builder | v1 |
| Live preview | approximate (static, no scripts) |
