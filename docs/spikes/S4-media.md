# Spike S4: Media through com_media

- **Date:** 2026-12-07
- **Site:** Joomla 5.4.12 lab
- **Test:** [`tests/e2e/s4-media.spec.ts`](../../tests/e2e/s4-media.spec.ts), passing

## Result: viable

GrapesJS' asset manager UI is replaced by a Trellis media dialog backed by **com_media's internal JSON API**. Browsing, uploading and permissions all stay com_media's.

| Operation | Request |
|---|---|
| List | `GET index.php?option=com_media&task=api.files&format=json&path=local-images:/folder&url=true` returns `data: [{type, name, path, extension, width, height, url, thumb_path, ...}]` |
| Upload | `POST` to the same URL, JSON `{name, content: <base64>, override: false}` with an `X-CSRF-Token` header (com_media checks `Session::checkToken('json')`, which accepts the header). Returns the new file. |
| Adapters | From the core `filesystem/local` plugin's directories (default `images` → `local-images`). |

Images are stored with a **site-relative** `src` (`images/x.png`), plus `width`/`height` from com_media (no layout shift) and `data-trellis-media="local-images:/x.png"`. They display:

- **on the site**, where `plg_system_sef` prefixes the base path;
- **in the canvas**, through a `<base href>` set to the site root.

## Findings

1. **GrapesJS image components keep `src` as a model property.** Setting only the attribute doesn't render. A failed relative load (before the canvas had its `<base>`) also makes GrapesJS swap in its placeholder SVG.
2. **`canvas:frame:load` had already fired** by the time our listener was registered. The `<base>` is now also added in `onReady`.
3. **GrapesJS doesn't reliably route `close` back to `assetManager.custom.close()`** after a select, so the dialog closes itself.
4. The dialog lives inside the builder's fullscreen overlay so it stacks correctly. It is a native `<dialog>` and doesn't depend on JoomlaDialog.

## Not covered yet

- The full com_media manager in a dialog, for renaming, editing and deleting (docs/05 "secondary"). The `onMediaFileSelected` path is still unverified.
- Non-image files (documents, video) and the file-link picker.
- Third-party filesystem adapters, responsive variants, focal point.
