# 08 — Blocks catalogue

## Component model rules

- Every block is a **custom GrapesJS component type**, registered with `editor.Components.addType()`, with explicit traits. Raw HTML blocks are the exception (gated, see [10](10-security.md)).
- **No `script` property on component types that export to content.** GrapesJS exports component scripts as inline `<script>` that targets element ids (confirmed in the docs). That breaks our "no inline script, no ids" rule.
  - Interactive blocks instead export `data-gjsbuilder-behavior="tabs"` (plus data-attribute options).
  - The site loads `gjsbuilder.behavior.tabs` through the WebAssetManager when the marker is present.
  - The same behavior module is injected into the canvas through `canvas.scripts`, with an editor-aware init, so the preview stays interactive where that is safe.
- **Layout does not depend on Bootstrap.** Joomla core ships Bootstrap 5, but templates may not load it, or may load another version. Layout primitives use their own small stylesheet (`gjsbuilder.base`, roughly 3 KB). An optional "use Bootstrap classes" toggle on rows and columns is planned for v2.
- Icons: Joomla core ships Font Awesome Free (the `fontawesome` web asset). The icon block loads it on demand.

## Catalogue (phase in brackets)

### Layout
| Block | Notes |
|---|---|
| Section [P] | Full-width background (color, image, gradient, video [2]), inner container width (template / custom / full), padding, anchor id, "break out of container" |
| Row / Columns [P] | CSS grid. Presets 1, 2, 3 and 4 columns, plus 1/3+2/3 and similar. Per-device column spans, gap, vertical alignment, reverse order on mobile. |
| Container / Div [P] | Generic box |
| Spacer, Divider [P] | |
| Read more [P] | Top-level only (see [03](03-editor-integration.md#readmore-and-page-breaks)) |

### Basic content
| Block | Notes |
|---|---|
| Heading [P] | h1–h6 trait, with a warning if more than one h1 |
| Text [P] | RTE |
| Image [P] | See [05](05-media.md) |
| Button / Button group [P] | Link dialog, style variants mapped to template classes optional |
| Icon, Icon + text (feature box) [P/1] | |
| List [1] | |
| Quote / Testimonial [1] | |
| Video (local / YouTube / Vimeo) [1] | Embed placeholder, click-to-load |
| Map [1] | OpenStreetMap embed or a static image + link (privacy). Google Maps needs an API key and consent. |
| Raw HTML [P] | Permission-gated |

### Interactive (behaviors)
| Block | Notes |
|---|---|
| Tabs [1] | Prefer the core `joomla-tab` web component, verify that its markup suits per-tab nested blocks; otherwise our own behavior |
| Accordion [1] | `<details>`/`<summary>` based, so it works without JS |
| Carousel / slider [1] | Own small behavior, CSS scroll-snap based. No heavy dependency. |
| Gallery + lightbox [1] | Lightbox behavior (native `<dialog>`) |
| Counter, countdown, progress [2] | |
| Modal / popup trigger [2] | |

### Joomla / dynamic (server-rendered)
| Block | Notes |
|---|---|
| Module [P] | See [06](06-modules.md) |
| Module position [P] | See [06](06-modules.md) |
| Form [P] | See [07](07-forms.md) |
| Articles list [1] | Category(ies), tags, featured, count, ordering, layout (list, cards, grid), fields shown. Rendered via `com_content` `ArticlesModel` with access, language and publishing applied. The canvas preview goes through the signed preview endpoint. |
| Article / custom field value [2] | Show a field of the current article (page templates) |
| Breadcrumbs / menu [2] | Or simply use modules |
| Global section (library reference) [2] | `data-gjsbuilder-library="uuid"` rendered server-side, so editing it once updates every page |
| Login / search [—] | Use modules |

### Form fields (form mode only)
See [07](07-forms.md#form-editor-form-mode).

## Responsive design

- Device Manager devices: Desktop (default), Tablet (≤ 991.98 px), Mobile (≤ 767.98 px). They match Bootstrap 5's lg/md breakpoints used by Cassiopeia.
- Configurable per site in the plugin settings. Changing them later does **not** rewrite existing CSS, so document this. Rebuild only re-scopes.
- Desktop-first media queries (`max-width`), as GrapesJS does by default (verify the `mediaCondition` option).
- "Hide on device" trait: generates scoped `display:none` rules.

## Block extension SDK (for third parties)

**PHP:**
- `onGjsBuilderRegisterBlocks(RegisterBlocksEvent $e)`.
- `$e->add(new BlockDefinition(id, label, category, jsAsset, siteAssets[], renderer?))`.
  - `jsAsset`: a WebAsset name for the editor script that calls `GjsBuilder.registerBlock()`.
  - `siteAssets`: behavior assets loaded when `data-gjsbuilder-behavior="<id>"` is present.
  - `renderer`: an optional server-side placeholder renderer for dynamic blocks (`data-gjsbuilder-dynamic="<id>"`).

**JS:**
```js
GjsBuilder.registerBlock({
  id: 'acme-pricing',
  category: 'Marketing',
  label: 'Pricing table',
  component: { /* GrapesJS addType definition */ },
  block: { /* GrapesJS block definition */ },
});
```


## Library (saved blocks and templates)

- `#__gjsbuilder_library`: user-saved sections, blocks and full-page templates (project JSON fragment + scoped CSS). Categories, thumbnails (a canvas snapshot via html-to-image? that would be a dependency; v2), and per-user / shared visibility.
- Inserted as a **copy** (P/1). Global, linked references are v2.
- Export / import as JSON files across sites.
