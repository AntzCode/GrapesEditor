# Spike S4: Media through com_media

- **Date:** 2026-12-07
- **Site:** Joomla 5.4.12 lab
- **Test:** [`tests/e2e/s4-media.spec.ts`](../../tests/e2e/s4-media.spec.ts), passing

## Result: viable

GrapesJS' asset manager UI is replaced by a Grapes Builder media dialog backed by **com_media's internal JSON API**. Browsing, uploading and permissions all stay com_media's.

| Operation | Request |
|---|---|
| List | `GET index.php?option=com_media&task=api.files&format=json&path=local-images:/folder&url=true` returns `data: [{type, name, path, extension, width, height, url, thumb_path, ...}]` |
| Upload | `POST` to the same URL, JSON `{name, content: <base64>, override: false}` with an `X-CSRF-Token` header (com_media checks `Session::checkToken('json')`, which accepts the header). Returns the new file. |
| Adapters | From the core `filesystem/local` plugin's directories (default `images` → `local-images`). |

Images are stored with a **site-relative** `src` (`images/x.png`), plus `width`/`height` from com_media (no layout shift) and `data-gjsbuilder-media="local-images:/x.png"`. They display:

- **on the site**, where `plg_system_sef` prefixes the base path on SEF URLs (the test checks the non-SEF article URL only; a SEF-URL check is still to do);
- **in the canvas**, through a `<base href>` set to the site root.

## Findings

1. **GrapesJS image components keep `src` as a model property.** Setting only the attribute doesn't render. A failed load also makes GrapesJS swap in its placeholder SVG for good.
2. **The `<base>` must go in on `canvas:frame:load:head`.** GrapesJS re-renders the frame head from its own head component after `canvas:frame:load` (and after writing `canvas.frameContent`), which removes anything added earlier. `frame:load:head` fires after that render and before the body, so stored images load on first paint. The test reopens the saved article to check this.
3. **GrapesJS doesn't reliably route `close` back to `assetManager.custom.close()`** after a select, so the dialog closes itself.
4. The dialog lives inside the builder's fullscreen overlay so it stacks correctly. It is a native `<dialog>` and doesn't depend on JoomlaDialog.

## Not covered yet

- The full com_media manager in a dialog, for renaming, editing and deleting (docs/05 "secondary"). The `onMediaFileSelected` path is still unverified.
- Non-image files (documents, video) and the file-link picker.
- Third-party filesystem adapters, responsive variants, focal point.
