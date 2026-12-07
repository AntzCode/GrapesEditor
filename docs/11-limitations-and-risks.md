# 11 — Limitations and risks

- **Likelihood (L)** and **impact (I)**: H = high, M = medium, L = low.
- **Spike** refers to the reports in [spikes](spikes/).

| # | Risk / limitation | L | I | Mitigation | Spike |
|---|---|---|---|---|---|
| R1 | **Text filters** strip markup needed by Grapes Builder for non-super users | M | H | Marker-only HTML (no style, script, iframe or ids); filter dry run; document the recommended filter settings | S6 |
| R2 | **Canvas does not match the site**: template CSS compiled at runtime, structural selectors, JS-driven layouts | H | M | Template asset discovery + per-style overrides + skeleton wrapper + "Preview on site". Accept "close enough". | S3 |
| R3 | **Project JSON and HTML drift apart** (edited in another editor, API, DB search-replace, Smart Search admin tools) | M | M | html_hash check, revision lookup, HTML parse fallback with warning | S1 |
| R4 | **HTML parse fallback is lossy**: custom components need recognizers (GrapesJS `isComponent`, verify the API) for every block type | M | M | Every block type ships a recognizer on its marker attributes; tested through round-trip tests (export → parse → export is equal) | S1 |
| R5 | **Module preview fidelity**: site context, sessions, scripts not run | H | L | Signed site preview, static preview, clear labelling | S2 |
| R6 | **`renderModule` assets do not reach `<head>`** in some contexts (e.g. inside `mod_custom` rendered late, or in templates that render the head early) | L | M | Verify the order; fall back to the `onAfterRender` injection of collected asset URLs | S2 |
| R7 | **Module style param overrides the placement chrome** (core behavior) | H | L | Show the effective chrome in the editor | — |
| R8 | **Page cache / CDN + CSRF** for forms | H | M | Token refresh endpoint + header; disable cache on form pages | S7 |
| R8b | **View / conservative caching** (global System → Cache, com_content view cache) may cache article output *after* `onContentPrepare`. Expanded modules (with user-specific output) and forms (with tokens and time-trap stamps) would then be frozen in the cache. | M | M | Test with conservative and progressive caching. If affected, render forms through JS hydration (token and stamp fetched on load) and document that module embeds follow the article's cache. | S7 |
| R9 | **Readmore split** breaks the wrapper | H | M | Top-level readmore block exporting two wrappers | S1 |
| R10 | **Blog / category views**: several Grapes Builder documents on one page; intro text only | H | L | Scoped CSS per doc, no ids, CSS registered per doc found | S1 |
| R11 | **Content plugins not run** in some contexts (`mod_custom` with prepare off, custom fields, third-party extensions) | M | L | `onAfterRender` CSS safety net; placeholders stay empty (documented) | — |
| R12 | **GrapesJS UX gaps for content editors** (polish, presets, inline editing feel, block design library) | H | H | Not yet tried with content editors. | — |
| R13 | **GrapesJS upgrades** change the project data format or APIs (pre-1.0 versioning) | M | M | Pin the version; store `editor_version`; migration hooks; upgrade tests on a fixture corpus | — |
| R14 | **Field markup duplicated** in the JS canvas renderer and the PHP JLayouts | H | L | Golden-markup tests; keep layouts simple; template overrides only change the site | — |
| R15 | **Bundle size and performance** of the editor in admin (GrapesJS + our code: several hundred KB minified, unverified) | M | L | Load only on builder mode; code-split forms and modules features | — |
| R16 | **Accessibility of authoring**: drag-and-drop has limited keyboard support in GrapesJS | H | M | Provide a layer tree + "move up/down" commands; document | — |
| R17 | **Mobile authoring** not usable | H | L | Out of scope; documented | — |
| R18 | **Full-bleed layouts** depend on the template container | H | M | Grapes Builder page view + breakout option + template guidance | S3 |
| R19 | **Joomla 5 vs 6 differences** (removed b/c layer, editor API changes, modal contracts) | M | M | CI matrix on 5.4 and 6.x; avoid deprecated APIs from day one | S1, S5 |
| R20 | **Multilingual**: links across languages, per-language forms duplicating effort | M | M | Link checker; v2 translatable forms | — |
| R21 | **Email deliverability** (From spoofing, SPF/DMARC) | M | M | Site From address only; reply-to from the field | — |
| R23 | **Writable location for compiled CSS** (read-only `media/` on some hosts / deployments) | L | M | Configurable path; fallback to inline `addInlineStyle` (CSP note) | — |
| R24 | **Third-party ecosystem**: we start with no third-party blocks or templates | H | M | Block SDK; library import / export | — |
| R25 | **Smart Search indexes placeholders**, not the rendered modules or forms | H | L | Acceptable; indexing the static text is what matters. Optional finder plugin enhancement in v2. | — |
| R26 | **Licensing**: GrapesJS core BSD-3 (GPL-compatible). Some community plugins may have other licenses (grapesjs-plugin-forms license unverified; we do not plan to use it). CKEditor 5 GPL/commercial if chosen. | L | M | License review per dependency | — |
| R27 | **Scope creep toward a template builder** (headers, footers, mega-menus) | M | H | Explicit non-goal | — |

## Hard limitations (accepted, documented)

1. The canvas is an approximation of the site, never exact.
2. Module previews are static and context-approximate.
3. Content edited outside the builder may lose builder-specific styling on next builder edit.
4. Forms do not run arbitrary PHP. Integrations are plugins.
5. Page-level chrome (header, footer, navigation) remains the template's job.
6. Without our plugins enabled, pages show unstyled content and empty module and form slots.
