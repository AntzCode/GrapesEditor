# Spike S5: Links via Joomla's select modals

- **Date:** 2026-12-07
- **Site:** Joomla 5.4.12 lab
- **Test:** [`tests/e2e/s5-links.spec.ts`](../../tests/e2e/s5-links.spec.ts) (passing). Unit tests for hand-typed URLs: [`editor/test/links.test.ts`](../../editor/test/links.test.ts).

## Result: viable

The **child side** of Joomla's modal contract is confirmed. `media/system/js/modal-content-select.js` posts every `data-*` attribute of the clicked row to `window.parent`, as `{messageType: 'joomla:content-select', contentType, id, title, uri, language, ...}`.

| Modal | URL | `uri` posted |
|---|---|---|
| Menu items | `com_menus&view=items&layout=modal&tmpl=component&client_id=0&menutype=` | `index.php?Itemid=N` |
| Articles | `com_content&view=articles&layout=modal&tmpl=component` | `RouteHelper::getArticleRoute()`: `index.php?option=com_content&view=article&id=N&catid=C` |

- The builder opens these modals in its own `<dialog>` and listens for same-origin messages. It does not use JoomlaDialog.
- The posted `uri` is stored as the `href`. `data-gjsbuilder-link="menu:N"` and `data-gjsbuilder-link-title` let the trait show "Menu item: Home".
- On the site, `plg_system_sef` routes both links. An article without a menu item gets core's `/component/content/article/<alias>?catid=N`.
- Hand-typed URLs pass a scheme allow-list (http/https, mailto, tel, sms, relative, anchors). `javascript:` and `data:` are rejected.
- New-tab links get `rel="noopener"`.

## Not covered yet

- Category, contact, file (media) and anchor pickers (docs/04).
- Link checker for unpublished or deleted targets.
- Multilingual: cross-language link warnings.
