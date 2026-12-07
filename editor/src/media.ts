import type { Component, Editor } from 'grapesjs';
import { escapeHtml } from './modules';
import type { GjsBuilderOptions } from './editor';

/**
 * Media picker backed by com_media's own JSON API (docs/05), replacing GrapesJS' asset manager UI.
 * Browsing, upload and permissions are com_media's; stored image paths are site-relative ("images/x.jpg"),
 * and the canvas gets a <base href> for the site root so they display.
 */

interface MediaItem {
  type: 'dir' | 'file';
  name: string;
  path: string;
  extension?: string;
  mime_type?: string;
  width?: number;
  height?: number;
  url?: string;
  thumb_path?: string;
}

const IMAGE_EXT = /^(jpe?g|png|gif|webp|avif|svg)$/i;

export class MediaApi {
  constructor(private readonly opts: GjsBuilderOptions) {}

  async list(path: string): Promise<MediaItem[]> {
    const url = `${this.opts.endpoints.media}&path=${encodeURIComponent(path)}&url=true`;
    const res = await fetch(url, { headers: { 'X-CSRF-Token': this.opts.token }, credentials: 'same-origin' });
    return unwrap<MediaItem[]>(res);
  }

  async upload(path: string, file: File): Promise<MediaItem> {
    const content = await toBase64(file);
    const url = `${this.opts.endpoints.media}&path=${encodeURIComponent(path)}&url=true`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'X-CSRF-Token': this.opts.token, 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ name: file.name, content, override: false }),
    });
    return unwrap<MediaItem>(res);
  }
}

async function unwrap<T>(res: Response): Promise<T> {
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.success === false) {
    throw new Error(json?.message || `HTTP ${res.status}`);
  }
  return json.data as T;
}

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Site-relative path for a URL on this site ("https://site/images/x.jpg" -> "images/x.jpg"). */
export function relativeToSite(url: string, siteRoot: string): string {
  return url.startsWith(siteRoot) ? decodeURI(url.slice(siteRoot.length)) : url;
}

export function registerMedia(editor: Editor, opts: GjsBuilderOptions): void {
  const api = new MediaApi(opts);
  let browser: MediaBrowser | null = null;

  // The canvas <base href> for site-relative paths is set in createEditor (canvas.frameContent).

  editor.AssetManager.getConfig().custom = {
    open(props: { select: (asset: unknown, complete?: boolean) => void; close: () => void; options?: { target?: Component } }) {
      const target = (props.options?.target ?? editor.getSelected()) as Component | undefined;
      browser = new MediaBrowser(api, opts, (item) => {
        const src = relativeToSite(item.url ?? '', opts.siteRoot);
        const asset = editor.AssetManager.add({ src, name: item.name, width: item.width, height: item.height });
        props.select(asset, true);
        if (target && target.get('type') === 'image') {
          // GrapesJS images keep src as a model property; the attribute alone isn't rendered.
          target.set('src', src);
          target.addAttributes({
            src,
            ...(item.width ? { width: String(item.width) } : {}),
            ...(item.height ? { height: String(item.height) } : {}),
            'data-gjsbuilder-media': item.path,
          });
        }
        // GrapesJS doesn't always route its close back to custom.close(), so close our dialog directly.
        props.close();
        browser?.close();
      });
      browser.open(() => props.close());
    },
    close() {
      browser?.close();
      browser = null;
    },
  } as never;
}

class MediaBrowser {
  private dialog = document.createElement('dialog');
  private adapter: string;
  private path = '/';

  constructor(
    private readonly api: MediaApi,
    private readonly opts: GjsBuilderOptions,
    private readonly onPick: (item: MediaItem) => void,
  ) {
    this.adapter = opts.mediaAdapters[0] ?? 'local-images';
  }

  open(onClose: () => void): void {
    this.dialog.className = 'gjsbuilder-dialog gjsbuilder-media';
    this.dialog.addEventListener('close', onClose);
    (document.querySelector('gjsbuilder-editor.gjsbuilder-editor--fullscreen') ?? document.body).append(this.dialog);
    this.dialog.showModal();
    void this.render();
  }

  close(): void {
    if (this.dialog.open) {
      this.dialog.close();
    }
    this.dialog.remove();
  }

  private location(): string {
    return `${this.adapter}:${this.path}`;
  }

  private async render(message = ''): Promise<void> {
    const adapters = this.opts.mediaAdapters
      .map((a) => `<option value="${escapeHtml(a)}"${a === this.adapter ? ' selected' : ''}>${escapeHtml(a.replace(/^local-/, ''))}</option>`)
      .join('');
    const crumbs = ['/', ...this.path.split('/').filter(Boolean)];

    this.dialog.innerHTML = `
      <div class="gjsbuilder-dialog__head">
        <div class="gjsbuilder-media__where">
          <select class="gjsbuilder-media__adapter" aria-label="Media folder">${adapters}</select>
          <nav class="gjsbuilder-media__crumbs">${crumbs
            .map((c, i) => `<button type="button" data-depth="${i}">${escapeHtml(i === 0 ? 'Home' : c)}</button>`)
            .join('<span>/</span>')}</nav>
        </div>
        <div>
          <label class="btn btn-primary btn-sm gjsbuilder-media__upload">Upload<input type="file" accept="image/*" multiple hidden></label>
          <a class="btn btn-secondary btn-sm" data-manager target="_blank" rel="noopener"
             href="index.php?option=com_media&amp;path=${encodeURIComponent(this.location())}"
             title="Rename, move, edit or delete files in a new tab">Media Manager</a>
          <button type="button" class="btn btn-secondary btn-sm" data-refresh title="Show changes made in the Media Manager">Refresh</button>
          <button type="button" class="btn btn-secondary btn-sm" data-close>Close</button>
        </div>
      </div>
      <div class="gjsbuilder-media__body" tabindex="-1">${message ? `<p class="gjsbuilder-media__msg">${escapeHtml(message)}</p>` : ''}<p class="gjsbuilder-media__msg">Loading…</p></div>`;

    this.dialog.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.dialog.querySelector('[data-refresh]')!.addEventListener('click', () => void this.render());
    this.dialog.querySelector<HTMLSelectElement>('.gjsbuilder-media__adapter')!.addEventListener('change', (e) => {
      this.adapter = (e.target as HTMLSelectElement).value;
      this.path = '/';
      void this.render();
    });
    this.dialog.querySelectorAll<HTMLButtonElement>('.gjsbuilder-media__crumbs button').forEach((b) =>
      b.addEventListener('click', () => {
        const depth = Number(b.dataset.depth);
        this.path = '/' + this.path.split('/').filter(Boolean).slice(0, depth).join('/');
        void this.render();
      }),
    );
    const input = this.dialog.querySelector<HTMLInputElement>('.gjsbuilder-media__upload input')!;
    input.addEventListener('change', () => void this.upload([...(input.files ?? [])]));

    const body = this.dialog.querySelector<HTMLElement>('.gjsbuilder-media__body')!;
    body.addEventListener('dragover', (e) => e.preventDefault());
    body.addEventListener('drop', (e) => {
      e.preventDefault();
      void this.upload([...(e.dataTransfer?.files ?? [])]);
    });

    let items: MediaItem[];
    try {
      items = await this.api.list(this.location());
    } catch (e) {
      body.innerHTML = `<p class="gjsbuilder-media__msg">${escapeHtml((e as Error).message)}</p>`;
      return;
    }

    const dirs = items.filter((i) => i.type === 'dir');
    const images = items.filter((i) => i.type === 'file' && IMAGE_EXT.test(i.extension ?? ''));
    body.innerHTML =
      (message ? `<p class="gjsbuilder-media__msg">${escapeHtml(message)}</p>` : '') +
      `<ul class="gjsbuilder-media__grid">` +
      dirs.map((d) => `<li><button type="button" class="gjsbuilder-media__item gjsbuilder-media__dir" data-dir="${escapeHtml(d.name)}"><span aria-hidden="true">📁</span>${escapeHtml(d.name)}</button></li>`).join('') +
      images
        .map(
          (f) =>
            `<li><button type="button" class="gjsbuilder-media__item" data-path="${escapeHtml(f.path)}" title="${escapeHtml(f.name)}${f.width ? ` (${f.width}×${f.height})` : ''}">` +
            `<img src="${escapeHtml(f.thumb_path || f.url || '')}" alt="" loading="lazy"><span>${escapeHtml(f.name)}</span></button></li>`,
        )
        .join('') +
      `</ul>` +
      (dirs.length + images.length === 0 ? '<p class="gjsbuilder-media__msg">No images here yet. Upload or drop files.</p>' : '');

    body.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach((b) =>
      b.addEventListener('click', () => {
        this.path = `${this.path.replace(/\/$/, '')}/${b.dataset.dir}`;
        void this.render();
      }),
    );
    body.querySelectorAll<HTMLButtonElement>('[data-path]').forEach((b) =>
      b.addEventListener('click', () => {
        const item = images.find((i) => i.path === b.dataset.path);
        if (item) {
          this.onPick(item);
        }
      }),
    );
  }

  private async upload(files: File[]): Promise<void> {
    const errors: string[] = [];
    for (const file of files) {
      try {
        await this.api.upload(this.location(), file);
      } catch (e) {
        errors.push(`${file.name}: ${(e as Error).message}`);
      }
    }
    await this.render(errors.join(' '));
  }
}
