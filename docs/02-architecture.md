# 02 — Architecture

## Why an editor plugin alone is not enough

An editor plugin only owns a textarea in the admin form. It does not own the following:

- **Persistence of the GrapesJS project JSON.** The textarea holds HTML only.
- **Render-time expansion.** Modules, forms and dynamic blocks have to become real output on the site.
- **CSS delivery and behavior scripts** on the site, which must not live inline in the content.
- **Form schemas and submissions**, with their admin UI, emails and exports.
- **Server endpoints** for module previews, form submits, library storage and so on.

The product therefore ships as a **Joomla package** (`pkg_gjseditor`).

## Package contents

| Extension | Type | Responsibility |
|---|---|---|
| `plg_editors_gjseditor` | editor plugin | Registers a `GjsEditorEditorProvider` on `onEditorSetup`. Mounts GrapesJS, syncs HTML to the textarea, carries the project JSON and CSS in side-channel fields. Falls back to another editor in contexts that are not on the allow list. |
| `com_gjseditor` | component | **Admin:** Forms, Submissions, Library, Settings; JSON endpoints for the editor (modules list, module preview signing, forms list, library CRUD, template CSS discovery). **Site:** form submit, CSRF token refresh, signed preview renderer, `page` view. |
| `plg_content_gjseditor` | content plugin | `onContentPrepare`: expands module, form and dynamic placeholders and registers CSS and behavior assets through the WebAssetManager. `onContentAfterSave` / `onContentAfterDelete`: links document records to item ids. |
| `plg_system_gjseditor` | system plugin | Safety net. `onAfterRender` scans the response for `data-gjseditor-doc` markers whose CSS was not registered (contexts where content plugins did not run) and injects `<link>` tags before `</head>`. Also loads the editor assets only when needed. |
| `plg_privacy_gjseditor` | privacy plugin | com_privacy export and removal of form submissions by email address. |
| `plg_task_gjseditor` | task plugin | Scheduled Tasks: submission retention purge, orphan document cleanup, revision pruning. |
| `plg_actionlog_gjseditor` | action log plugin | Logs form and submission admin actions (optional, v1). |
| `plg_gjseditor_*` | own plugin group | Extension points: extra blocks, field types and submission actions (see [09](09-data-model.md#plugin-events)). |
| `media/` | assets | The bundled editor (GrapesJS plus our code), site behaviors JS, base site CSS. |

All plugins use the modern structure: `services/provider.php`, `SubscriberInterface`, namespaced classes, no legacy `onDisplay`.

## High-level data flow

```mermaid
flowchart LR
  subgraph Admin["Admin: article edit"]
    E["GrapesJS editor<br/>plg_editors_gjseditor"] -->|HTML| TA["jform[articletext]"]
    E -->|project JSON + CSS + doc uuid| SC["gjseditor side-channel fields"]
  end
  TA --> SAVE[com_content save]
  SC --> SAVE
  SAVE -->|onContentBeforeSave / onContentAfterSave| CP[plg_content_gjseditor]
  CP --> DOC[("gjseditor_documents<br/>+ revisions")]
  SAVE --> ART[("content table")]

  subgraph Site["Site: render"]
    ART --> PREP["onContentPrepare<br/>plg_content_gjseditor"]
    DOC -->|compiled CSS file| PREP
    PREP -->|modules / forms / dynamic blocks| OUT[HTML]
    PREP -->|WebAssetManager: CSS + behaviors| HEAD[document head]
    OUT --> AR["onAfterRender safety net<br/>plg_system_gjseditor"]
  end
```

## Stored content format

What goes into `#__content.introtext` / `fulltext`:

```html
<div class="gjseditor-doc gjseditor-d-7f3a9c" data-gjseditor-doc="7f3a9c2e-...-uuid">
  <section class="t-section c-x12ab"> ... static HTML ... </section>

  <div class="gjseditor-module" data-gjseditor-module="123" data-gjseditor-chrome="card"></div>

  <div class="gjseditor-form" data-gjseditor-form="5"></div>

  <a href="index.php?Itemid=101">About us</a>
</div>
```

Principles:

1. **The content is real, readable HTML.** If our plugins are disabled, the page still shows its text and images, and links still work through the core SEF plugin. Only the styling and the dynamic placeholders (modules, forms) degrade: they render as empty elements. See [06](06-modules.md#placeholder-format) for why there is no `{loadmoduleid}` fallback.
2. **No `<style>`, no `<script>`, no inline event handlers, and no `id` attributes needed for styling.** These are often stripped by Joomla text filters for non-super-users, and they collide when several articles render on one page (blog views).
3. **CSS lives in the document record.** It is compiled to a static file: `media/gjseditor/css/doc-<uuid>-<hash>.css` or, if the media folder must stay read-only, `images/gjseditor/css/...` (verify writable location policy). It is scoped under `.gjseditor-d-<short>`. Pages serve a cacheable file instead of inline CSS, and CSP stays strict.
4. **The doc wrapper is keyed by a UUID, not by an article id.** So:
   - **Batch copy, Save as Copy and import/export** keep pointing at the same CSS. On the next edit of a copy, the editor notices the document belongs to another item and **forks** a new UUID.
   - **Version restore** (com_contenthistory) brings back old HTML with its hash. The revisions table is keyed by `(uuid, html_hash)`, so the matching project JSON and CSS are found.

### CSS scoping

At save time, the editor walks the CssComposer rules and prefixes every selector with `.gjseditor-d-<short>`:

- `body` and `wrapper` rules are mapped to the wrapper itself.
- `@media` rules keep their conditions.
- Rules that cannot be scoped are dropped with a warning: `:root`, `html`, `@font-face` (to be decided), `@import`.

Styling uses classes, never ids. The editor is configured to style selected components through classes it generates, such as `c-x12ab` (verify the GrapesJS selector-manager options during spike S3).

## Rendering pipeline (site)

1. **`onContentPrepare`** (our content plugin, for any context):
   - Cheap check: `str_contains($text, 'data-gjseditor-')`. If absent, return.
   - Find doc markers and register `gjseditor.doc.<uuid>` (a CSS file) plus `gjseditor.base` through the WebAssetManager.
   - Expand placeholders with **targeted regexes** on our own marker attributes. Do not use a DOM parser: PHP's `DOMDocument` is HTML4/libxml and mangles HTML5, and `Dom\HTMLDocument` needs PHP 8.4, above our minimum.
   - Module placeholders are rendered with `ModuleHelper::renderModule()`. Form placeholders are rendered by the com_gjseditor form renderer. Dynamic blocks (articles list) are rendered by their providers.
   - Register behavior assets (tabs, accordion, carousel, forms) according to the `data-gjseditor-behavior` markers present.
   - Guard against recursion: a module containing an article containing a module. Cap the depth at 3.
2. **The document head is rendered after the component and modules** (verify: Joomla HtmlDocument renders head-type jdoc includes last), so assets registered in step 1 still reach `<head>`.
3. **`onAfterRender`** (system plugin): if the body contains doc markers whose CSS was not registered, inject `<link>` tags before `</head>`. Typical case: a `mod_custom` module with "Prepare content" off. Placeholders cannot be expanded at this stage, because their assets would be lost, so the plugin only logs a debug notice.
4. **Core `plg_system_sef`** rewrites `href="index.php?..."` to SEF URLs in `onAfterRender` (confirmed in 5.4 source). Our links rely on this. See [04](04-links-and-menus.md).

## Page hosting

- **Default:** a normal article viewed with the template's article layout. Authors hide the title, info block and so on through the article options.
- **"Grapes Editor page" menu item type** (`com_gjseditor&view=page&id=<article_id>`, v1):
  - Renders the article's text with no article chrome.
  - Respects the article's access, publishing state and language.
  - Sets page title and metadata from the article.
  - There is no second content store: the page is still an article.
- **Full-bleed sections** depend on the template's container. We offer:
  - a per-section "break out of the container" option, using the CSS `width:100vw` technique, with caveats about scrollbars
  - documentation for setting up Cassiopeia (fluid layout) and other templates

## Platform targets

| Item | Target |
|---|---|
| Joomla | 6.x (current 6.2) and 5.4.x, both checked on 2026-12 (verify release status). |
| PHP | 8.3+ for Joomla 6 (confirmed in the manual). For 5.4 it is 8.1+ (from memory; verify). |
| DB | MySQL 8.0.13+ and MariaDB 10.4+ (tested: MySQL 8 only). PostgreSQL is not supported yet: the install SQL is MySQL only. Use the query builder only, and no JSON column types. |
| Browsers (editor) | Current evergreen desktop browsers. Authoring on mobile is not supported. |

## Source repository layout (proposed)

```
/packages/pkg_gjseditor/            package manifest, install script
/extensions/
  com_gjseditor/                    admin + site + api? (api = v2)
  plg_editors_gjseditor/
  plg_content_gjseditor/
  plg_system_gjseditor/
  plg_privacy_gjseditor/
  plg_task_gjseditor/
/editor/                          TypeScript sources for the GrapesJS integration
  src/core/                       editor bootstrap, storage, decorator
  src/blocks/                     block and component types
  src/joomla/                     links, media, modules, dialogs bridges
  src/forms/                      form components, schema extraction
/site-js/                         site behaviors (tabs, accordion, forms runtime)
/build/                           build scripts, zip packaging
/docs/                            design notes and spike reports
/tests/                           PHPUnit + Playwright (e2e)
```

The build uses Node (TypeScript + Vite) to output into each extension's `media/` folder, plus a `joomla.asset.json` per extension. The shipped package has one JavaScript dependency, `grapesjs` (BSD-3), and no Composer dependencies.
