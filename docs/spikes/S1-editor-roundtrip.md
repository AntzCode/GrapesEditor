# Spike S1: Editor provider and round-trip

- **Date:** 2026-12-07
- **Site:** Joomla 5.4.12 lab (Cassiopeia)
- **Tests:** [`tests/e2e/s1-roundtrip.spec.ts`](../../tests/e2e/s1-roundtrip.spec.ts), all passing

## Result: viable

The Joomla 5 editor provider API (`onEditorSetup` → `AbstractEditorProvider`, JS `JoomlaEditorDecorator`) hosts GrapesJS without problems. The article's textarea stays the form's source of truth, and the project JSON and CSS travel in side-channel fields.

| Scenario | Result | Notes |
|---|---|---|
| New article: save, reload | pass | Project JSON loads back with no drift. The hash is computed server-side from the stored text (see S6). |
| Site render | pass | Scoped CSS is added as an inline style through the WebAssetManager. |
| Read more | pass | Intro and full text each get their own wrapper. The editor shows one document with a read-more marker. |
| Save as Copy | pass **after a fix** | The copy posted the source's UUID and would have taken over its document. `plg_content_gjsbuilder` now forks it on save: new UUID, rewritten wrapper and scope class, updated article text. |
| Drift (text changed outside the builder) | pass | The editor rebuilds from the HTML, reuses the last saved CSS (unscoped), and shows a notice. |
| Version restore | pass | Old text matches a stored revision by hash, so there is no drift. |
| Failed server validation (duplicate alias) | pass | `onContentBeforeSave` doesn't run, as predicted. The client `sessionStorage` stash, keyed by UUID and matched on the exact HTML, restores the project. |
| Blog view, two documents | pass | Each document gets its own scoped CSS. No collisions. |
| Class-only styling | pass | Selecting a component without a class gives it a generated `t-xxxxx` class, so the style manager writes class rules and no ids end up in the content. |

## Findings to carry forward

1. Joomla's editor field passes the value **HTML-escaped** (`htmlspecialchars`, ENT_COMPAT) to `display()`. Decode it before any server-side parsing.
2. `Factory::getUser()` reads the session user, not only the application identity. This matters for CLI or scripted checks.
3. The editor bundle is about 1.4 MB minified with GrapesJS (about 330 KB gzipped). It only loads in builder mode.
4. GrapesJS UI icons (Font Awesome 4 names) render well enough through Joomla's Font Awesome 6 in the admin.

## Not covered yet

- **editors-xtd buttons:** the decorator implements `replaceSelection`, but the core buttons were not exercised. Move to P2.
- **Fullscreen overlay:** it covers the Joomla toolbar, so it needs its own Save / Save & Close buttons (P1).
- **Joomla 6.x:** not run yet. It needs a second lab site.
- **Frontend article edit** (`com_content.form` context): wired up but untested.
