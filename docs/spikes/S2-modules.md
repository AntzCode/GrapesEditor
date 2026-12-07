# Spike S2: Module blocks (render, preview, drag and drop)

- **Date:** 2026-12-07
- **Site:** Joomla 5.4.12 lab (Cassiopeia)
- **Tests:** [`tests/e2e/s2-modules.spec.ts`](../../tests/e2e/s2-modules.spec.ts), all passing

## Result: viable, as designed in docs/06

| Question | Result |
|---|---|
| Render an **unassigned** module (assignment "No pages", no position) by id, from `onContentPrepare` | Yes. `ModuleLoader` reads `#__modules` directly. It checks published, extension enabled, dates, access and language, and ignores menu assignment. |
| Chrome per placement | Yes. `renderModule(['style' => …])` with Cassiopeia's `card` chrome gives `.card` / `.card-header` markup. |
| Access on the site | A Registered-only module renders nothing for guests. The placeholder element stays, empty. |
| Module position block | Yes, via `ModuleHelper::getModules()`, so menu assignment applies, as for any position. |
| Canvas preview rendered by the **site** app | Yes. The admin signs an HMAC token (5 minutes, carrying the user's view levels), and the canvas POSTs it to `com_gjsbuilder` `task=preview.render`. The response holds the HTML plus stylesheet URLs, which are injected into the canvas. Forged tokens get a 403. |
| Preview respects the editor's access levels | Yes. A Registered-only module previews for a Super User, using the levels in the token. |
| **Drag and drop** from the block panel | Yes. Every site module is a tile under "Joomla modules". A real mouse drag into the canvas creates a placement with a live preview. |
| Stored format | An empty `<div class="gjsbuilder-module" data-gjsbuilder-module="ID" data-gjsbuilder-chrome="…" data-gjsbuilder-showtitle="…" data-gjsbuilder-title="…"></div>`. Our regex matches it on the site, keeping the opening tag so document styles still apply. |

## Findings

1. **Return JSON through the document, not `$app->close()`.** Echoing and closing skips Joomla's header sending, so status codes such as 403 were lost. With `format=json`, echo the `JsonResponse` and let the application render it.
2. The admin endpoints sit behind a custom `Dispatcher::checkAccess()`. `builder.*` tasks are open to anyone who can create or edit articles, not only users who can manage com_gjsbuilder.
3. Previews are static. Module scripts are not run in the canvas (docs/06), so a slider previews as its markup.
4. The editor shows when a module's own "Module Style" overrides the placement chrome: "module style X overrides chrome".

## Not covered yet

- "Edit module" and "New module" dialogs from the builder (v1).
- Per-placement heading level override.
- Assets of modules rendered inside `mod_custom` with "Prepare content" (nested rendering): the recursion guard is in place but untested.
- Joomla 6.x.
