# 05 — Media

## What Joomla gives us (confirmed in 5.4 source)

- **Media field / dialog** (`joomla-field-media`):
  - It opens `com_media` in a `JoomlaDialog` iframe.
  - The picker dispatches the DOM `CustomEvent` `onMediaFileSelected`, and `joomla-media-select` stores the item in `Joomla.selectedMediaFile`.
  - On "Select", `Joomla.getMedia(item, input, field)` resolves the URL through the media API.
  - Image values are stored as `images/x.jpg#joomlaImage://local-images/x.jpg?width=W&height=H`.
  - The selection path uses **no postMessage**. The dialog is an iframe, though, so how the child's `onMediaFileSelected` reaches the parent's listener is unverified: the dispatching code inside com_media was not read. **(verify, S4)**
- **Internal media JSON API** (used by the Media Manager app and the field):
  - URL: `index.php?option=com_media&format=json&task=api.files&path=<adapter:/path>&url=true&mediatypes=0,1,2,3&<csrf>=1`
  - Listing files and folders and getting public URLs (`url=true`) is confirmed from the field's JS. Upload support through POST is assumed from the Media Manager app and has not been checked. Auth is the admin session.
  - **(verify, spike S4):** the upload request format and the response shape, the thumbnails, and how errors are reported.
- **Filesystem adapters** (`local-images`, `local-files`, plus third-party adapters such as S3) are exposed as `adapter:/path`.
- **Web Services API** (`api/index.php/v1/media/...`) needs API tokens. It is not used by the editor.

## Integration design

### 1. In-editor Asset Manager backed by com_media (primary)

- GrapesJS `assetManager.custom` mode: we render our own panel in `props.container` on `asset:custom`.
- The panel shows:
  - adapter and folder navigation (from `task=api.files` on folders)
  - a grid of thumbnails with search and type filter (image, video, audio, document)
  - an upload control with drag-and-drop, plus files dropped straight onto the canvas
  - a "Open full Media Manager" button
- Selecting an asset calls `props.select(asset, complete)`.
- Asset objects carry `src` (an absolute URL for the canvas), `path` (`local-images:/foo/bar.jpg`), `width`, `height` and `mime`.

### 2. Full Media Manager dialog (secondary)

- Open the core media modal URL (`index.php?option=com_media&view=media&tmpl=component&mediatypes=…&path=…`) in a `JoomlaDialog`.
- Listen for `onMediaFileSelected` exactly as `joomla-media-select` does, and resolve with `Joomla.getMedia`, or call our API directly.
- This gives authors the full Joomla UX: folders, renaming, editing and cropping through the media-action plugins.

## URL conventions

| Where | Stored form | Why |
|---|---|---|
| `img src`, `video src`, `a href` (file) | **Root-relative without a leading slash**: `images/folder/x.jpg` | The Joomla convention. The SEF plugin prefixes the base path for subfolder installs (confirmed for `src`, `href`, `poster`, `srcset`). Survives domain changes. |
| CSS `background-image` | In project JSON: `url(images/x.jpg)`. In the compiled CSS file: `url(/<base>/images/x.jpg)`. | Compiled CSS lives under `media/…`, so relative paths would break. The compiler rewrites them to root-absolute paths at compile time. Moving the site to a different base path needs a "Rebuild CSS" admin action. |
| Non-local adapters (S3, CDN) | Absolute URL as returned | Must not be relativized |
| Editor canvas | Absolute (`Uri::root() + path`) | The canvas iframe has no Joomla base. Converted back to relative on export (only for URLs that start with `Uri::root()`). |

**Image metadata:**
- We do **not** store the `#joomlaImage://` suffix in `src`. We write `width` and `height` attributes instead, which prevents layout shift (CLS).
- We add `loading="lazy"` by default, except on the first image section (a "priority" toggle sets `fetchpriority="high"`).
- Keep `data-gjsbuilder-media="local-images:/foo/x.jpg"` so that the editor can reopen the picker in the right folder.

## Image block features

| Feature | Phase |
|---|---|
| alt text: required unless marked decorative (`alt=""` + `role="presentation"`), with an a11y warning | P |
| width, height, object-fit, border radius, link (see [04](04-links-and-menus.md)) | P |
| caption (`figure` / `figcaption`) | 1 |
| lightbox (behavior) | 1 |
| Responsive `srcset`: **Joomla core has no on-the-fly resizing in 5.x/6.x** (verify). Options: (a) generate size variants on insert through our endpoint (GD or Imagick, as Joomla's `Image` class does), stored next to the original as `_gjsbuilder/w800/x.jpg`; (b) leave it to a CDN or image plugin. Prototype: none. v1: option (a), behind a setting. | 1 |
| Focal point and art direction (`picture`) | 2 |
| WebP/AVIF conversion | 2 (via variant generation) |

## Other media

- **Video:** local MP4 or WebM through the picker, as `<video controls preload="metadata">`. Poster image through the picker.
- **Embeds** (YouTube, Vimeo): stored as a placeholder (`data-gjsbuilder-embed="youtube:ID"`) and expanded at render time into an iframe, or into a click-to-load facade (privacy and performance). This avoids storing `<iframe>`, which default text filters strip for non-super users.
- **Documents:** a file link (see [04](04-links-and-menus.md)), with an optional "file card" block showing the icon, name and size (resolved at render time).
- **SVG:** allowed only from the media library as `<img src=…svg>`. Inline SVG paste is restricted to users with "unfiltered" permission, because of the XSS risk.

## Permissions

- The picker respects `com_media` ACL (`core.create` for upload, and so on) because it uses the com_media API in the user's session.
- Upload types and sizes follow the com_media options (allowed extensions, MIME check, max size). **Do not** reimplement them.
- Form file uploads are a separate pipeline ([07](07-forms.md#file-uploads)). They never go into `images/`.
