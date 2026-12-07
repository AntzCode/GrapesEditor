# 03 — Editor integration

## Joomla editor API (confirmed in 5.4-dev source)

**PHP:**
- The plugin subscribes to `onEditorSetup(EditorSetupEvent $event)` and calls `$event->getEditorsRegistry()->add(new GjsBuilderEditorProvider(...))`.
- The provider extends `Joomla\CMS\Editor\AbstractEditorProvider` and implements:
  - `getName(): string`, returning `'gjsbuilder'`
  - `display(string $name, string $content = '', array $attributes = [], array $params = []): string`
  - `getButtons()`, inherited
- The legacy `onDisplay` still works in 5.4, but it is deprecated and scheduled for removal in 7.0. Do not use it.

**JS:**
- Subclass `JoomlaEditorDecorator` (from `editor-decorator`) and implement `getValue`, `setValue`, `getSelection`, `replaceSelection` and `disable`.
- Register the subclass with `JoomlaEditor.register(instance)`, and call `JoomlaEditor.setActive()` on focus.
- editors-xtd buttons run through `JoomlaEditorButton.runAction(name, options)`, which calls a handler with the **active editor decorator**.
- So the core buttons (Article, Contact, Menu, Image, Module, Fields, Page break, Read more) *should* work through our decorator. **(verify, S1)** The individual button handlers were not read, so we have not confirmed that they all use `replaceSelection` and not some other path.

## Editor modes and contexts

GrapesJS is overkill for small fields such as category descriptions, custom HTML fields or a contact's misc info. The provider therefore decides per instance:

| Mode | When | Behavior |
|---|---|---|
| **builder** | The context is on the allow list (default: `com_content.article` `articletext` only; `mod_custom` content is v1 pending the note below), **or** the content already contains a `data-gjsbuilder-doc` marker | Full GrapesJS UI |
| **fallback** | Anything else | Delegates to the configured fallback editor (`Editor::getInstance('tinymce')->display(...)`), plus a "Switch to builder" button if the context is allowed |

**Context detection:**
- The provider does not receive the form context directly. It infers it from `option`, `view`, `layout` and `$name` (for example `jform[articletext]`).
- Custom fields of type editor (`jform[com_fields][x]`) default to fallback mode.
- **(verify)** Check that every target context can be recognized reliably, including the frontend article edit (`com_content` `view=form`).
- **`mod_custom` (v1):** saving a module goes through `com_modules`, not `com_content`. Our document linking listens for content events (`onContentAfterSave`), so first confirm which events the module save fires: `onExtensionAfterSave` is likely, **(verify)**. Then add a handler and put `com_modules.module` on the default allow list.

**User preference:**
- Joomla picks the editor per user (user param `editor`) or from the global default.
- Recommended setup: content authors use Grapes Builder as their editor, and the provider falls back to TinyMCE everywhere else.
- There is also an "Edit with builder / Edit as HTML" toggle per item, stored in the document record.

## Mounting and layout

- `display()` outputs:
  - `<gjsbuilder-editor>` (a custom element wrapper)
  - the real `<textarea name="jform[articletext]">`, hidden, which stays the source of truth for Joomla's form
  - side-channel hidden inputs (see below)
  - the editors-xtd buttons bar
- The article edit screen puts the editor in a tab with limited width. Grapes Builder therefore offers:
  - an **inline compact** view: a canvas preview plus an "Open builder" button
  - a **full-screen overlay** that covers the admin page and has its own Save, Save & Close and Close buttons. Those buttons proxy `Joomla.submitbutton('article.apply')` and so on.
- Editor assets are loaded only when `display()` runs, through the WebAssetManager presets `plg_editors_gjsbuilder.editor` (GrapesJS + our bundle + CSS).

## Save round-trip

```mermaid
sequenceDiagram
  participant G as GrapesJS
  participant T as textarea (articletext)
  participant H as hidden side-channel fields
  participant J as Joomla form submit
  participant P as plg_content_gjsbuilder
  participant D as gjsbuilder_documents table

  G->>T: on change (debounced 300ms) and on submit: exported HTML
  G->>H: project JSON, scoped CSS, doc uuid, html hash, base revision
  J->>P: onContentBeforeSave (validate permission, size, CSS sanitise)
  J->>P: onContentAfterSave (item id now known; isNew handled)
  P->>D: upsert by uuid, add revision (uuid, html_hash)
  P->>P: compile CSS file per uuid and hash
```

**Side-channel fields:**
- Posted outside `jform`, as `gjsbuilder[<fieldname>][uuid|project|css|hash|base_rev]`, so Joomla's form filter neither strips nor rejects them.
- We validate them ourselves (see [10](10-security.md)).

**New items:**
- No id exists yet. The uuid is created client-side, and `onContentAfterSave` attaches `item_id`.
- If saving the article fails validation, the form reloads from the user state. The side-channel data must survive this. Store it in the session under the uuid, and restore it in `display()` when the incoming HTML hash matches.
- **(verify, S1)** Form validation in `FormController::save()` runs before the model save, so `onContentBeforeSave` probably does **not** fire when validation fails. The stash may need an earlier hook, such as a system plugin on `onAfterRoute` for `task=*.save|apply`. A client-side `sessionStorage` copy keyed by uuid is the fallback.

**Loading:**
1. `display()` reads the uuid from the content's wrapper and loads the document record.
2. If `sha256(normalized HTML) === record.html_hash`, it passes the project JSON (projectData) to GrapesJS.
3. Otherwise, the revision table is searched by `(uuid, hash)`, which covers version restore.
4. Otherwise, GrapesJS **parses the HTML** as a lossy fallback and shows a notice: "content was changed outside the builder; some styling may need review".
5. For an existing article with no Grapes Builder marker, the HTML is imported into a single text section. This is the onboarding path for legacy content.

**Storage Manager:**
- GrapesJS `storageManager` is set to `false`, because Joomla's form submit is the persistence path.
- Optional v1 extra: a localStorage draft autosave keyed by uuid, offered for recovery after a crash.

## Readmore and page breaks

- Joomla splits `articletext` on `<hr id="system-readmore">` into `introtext` and `fulltext`.
- A plain split would cut our wrapper div in half and leave broken HTML.
- Solution: a **"Read more" block** that may only sit at the top level. Export then produces:
  ```html
  <div class="gjsbuilder-doc gjsbuilder-d-x" data-gjsbuilder-doc="uuid" data-gjsbuilder-part="intro">…</div>
  <hr id="system-readmore">
  <div class="gjsbuilder-doc gjsbuilder-d-x" data-gjsbuilder-doc="uuid" data-gjsbuilder-part="full">…</div>
  ```
- The `hr` keeps its required `id`. **(verify)** Check that the text filter does not strip it for non-super users; core TinyMCE inserts the same markup.
- The core "Read more" xtd button is intercepted: our decorator's `replaceSelection` recognizes that markup and inserts our block instead.
- Pagebreak (`<hr class="system-pagebreak">`): the same pattern, in v1.

## editors-xtd buttons inside the builder

`replaceSelection(html)` behavior:

| If… | Then |
|---|---|
| A text component is in RTE edit mode | Insert at the caret, using the GrapesJS RTE insert API (`insertHTML`, verify) |
| A component is selected | Append a new `text` or `raw` component after it |
| Nothing is selected | Append to the end of the current section |
| The value matches a known pattern (`{loadmoduleid N}`, `{loadposition x}`, readmore, image markup from the Image button) | Convert it to the corresponding Grapes Builder component, not raw text |

`getSelection()` returns the RTE selection's text, or the selected component's HTML.

## Rich text editing inside blocks

- The GrapesJS built-in RTE is minimal: bold, italic, underline, strike and link.
- Options:
  1. **Extend the built-in RTE** with lists, headings, alignment and clear-formatting, and our link dialog (recommended for the prototype).
  2. Replace it with CKEditor 5 or TipTap as the RTE through GrapesJS's custom RTE API (`setCustomRte`, verify the name and signature). This is better, but adds a dependency and licensing questions (CKEditor 5 is GPL with commercial options).

## Canvas fidelity (template CSS in the iframe)

- `canvas.styles` injects the site's stylesheets into the iframe. Canvas dependencies are **not** exported with the HTML (confirmed in the GrapesJS docs), which is what we want.
- `com_gjsbuilder` endpoint `template.assets?style_id=N`:
  - resolves the default site template style
  - loads its `joomla.asset.json`
  - returns its CSS URIs (template.css, user.css, the Bootstrap CSS of the core media, FontAwesome)
- Per-template-style override in the plugin settings: extra stylesheet URLs, and a "canvas body class" (e.g. `site com_content view-article`), so that template selectors match.
- **Limitation:** templates that compile CSS from parameters at runtime (Helix Ultimate, T4, YOOtheme, Gantry), or that scope styles under structural selectors (`.container-component …`), will not look exactly right in the canvas. Mitigations:
  - wrap the canvas body in a configurable skeleton, e.g. `<div class="container-component"><main>…</main></div>`
  - offer a "Preview on site" button that opens a signed site preview in a new tab

## Undo, checkout and concurrency

- GrapesJS has its own UndoManager, scoped to the session.
- Joomla checkout prevents two editors working on the same article at once.
- On save, `base_rev` is compared with the stored revision. If another save happened in between (for example through the API), the user gets a warning, never a silent overwrite.

## Frontend editing (v2)

- The same provider runs on the site side.
- It needs site-side endpoints that reuse admin services with site authentication.
- The fullscreen overlay must not clash with the template.
- The canvas can use the live template CSS directly.
