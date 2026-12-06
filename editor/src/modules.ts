import type { Component, Editor } from 'grapesjs';
import type { JoomlaApi, ModuleInfo, ModulesData, PreviewRequest } from './joomla-api';

/**
 * Joomla module and module position blocks (docs/06). The stored element is an empty placeholder that
 * plg_content_trellis renders on the site; the canvas shows a static preview rendered by the site app.
 */
export function registerModuleTypes(editor: Editor, data: ModulesData, api: JoomlaApi): void {
  const dc = editor.Components;
  const chromeOptions = data.chromes.map((c) => ({ id: c, label: c }));
  const titleOptions = [
    { id: 'inherit', label: 'As set in the module' },
    { id: 'show', label: 'Show' },
    { id: 'hide', label: 'Hide' },
  ];
  const byId = new Map(data.modules.map((m) => [String(m.id), m]));

  const modulePreview = (request: (model: Component) => PreviewRequest | null, label: (model: Component) => string) =>
    previewView(editor, api, request, label, 'Choose a module in the settings panel.');

  dc.addType('trellis-module', {
    isComponent: (el) => (el.hasAttribute?.('data-trellis-module') ? { type: 'trellis-module' } : false),
    model: {
      defaults: {
        name: 'Module',
        tagName: 'div',
        classes: ['trellis-module'],
        droppable: false,
        editable: false,
        attributes: { 'data-trellis-module': '', 'data-trellis-chrome': 'none', 'data-trellis-showtitle': 'inherit' },
        traits: [
          {
            type: 'select',
            name: 'data-trellis-module',
            label: 'Module',
            options: [{ id: '', label: '- Choose -' }, ...data.modules.map((m) => ({ id: String(m.id), label: moduleLabel(m) }))],
          },
          { type: 'select', name: 'data-trellis-chrome', label: 'Chrome', options: chromeOptions },
          { type: 'select', name: 'data-trellis-showtitle', label: 'Title', options: titleOptions },
        ],
      },
      init(this: Component) {
        // Keep the title hint in step with the chosen module (docs/06: only a hint for the editor).
        this.on('change:attributes:data-trellis-module', () => {
          const m = byId.get(String(this.getAttributes()['data-trellis-module']));
          this.addAttributes({ 'data-trellis-title': m?.title ?? '' });
        });
      },
    },
    view: modulePreview(
      (model) => {
        const a = model.getAttributes();
        const id = Number(a['data-trellis-module']);
        return id ? { type: 'module', id, chrome: a['data-trellis-chrome'] || 'none', showtitle: a['data-trellis-showtitle'] } : null;
      },
      (model) => {
        const a = model.getAttributes();
        const m = byId.get(String(a['data-trellis-module']));
        const override = m?.style ? ` · module style ${m.style} overrides chrome` : '';
        return m ? `Module: ${m.title} (${m.module})${override}` : 'Module';
      },
    ) as never,
  });

  dc.addType('trellis-position', {
    isComponent: (el) => (el.hasAttribute?.('data-trellis-position') ? { type: 'trellis-position' } : false),
    model: {
      defaults: {
        name: 'Module position',
        tagName: 'div',
        classes: ['trellis-position'],
        droppable: false,
        editable: false,
        attributes: { 'data-trellis-position': '', 'data-trellis-chrome': 'none' },
        traits: [
          {
            type: 'select',
            name: 'data-trellis-position',
            label: 'Position',
            options: [{ id: '', label: '- Choose -' }, ...data.positions.map((p) => ({ id: p, label: p }))],
          },
          { type: 'select', name: 'data-trellis-chrome', label: 'Chrome', options: chromeOptions },
        ],
      },
    },
    view: modulePreview(
      (model) => {
        const a = model.getAttributes();
        return a['data-trellis-position'] ? { type: 'position', position: a['data-trellis-position'], chrome: a['data-trellis-chrome'] || 'none' } : null;
      },
      (model) => `Position: ${model.getAttributes()['data-trellis-position'] || '(none)'}`,
    ) as never,
  });
}

export function addModuleBlocks(editor: Editor, data: ModulesData): void {
  const bm = editor.Blocks;
  const icon =
    '<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 9h18"/></svg>';

  bm.add('trellis-position', {
    label: 'Module position',
    category: 'Joomla',
    media: icon,
    content: { type: 'trellis-position' },
  });

  for (const m of data.modules) {
    bm.add(`trellis-module-${m.id}`, {
      label: `${escapeHtml(m.title)}<small class="trellis-block__meta">${escapeHtml(m.module.replace(/^mod_/, ''))}${m.published ? '' : ' · unpublished'}</small>`,
      category: 'Joomla modules',
      media: icon,
      attributes: { title: `${m.title} (${m.module}, ${m.position || 'no position'}, ${m.access})` },
      content: {
        type: 'trellis-module',
        attributes: {
          'data-trellis-module': String(m.id),
          'data-trellis-chrome': 'none',
          'data-trellis-showtitle': 'inherit',
          'data-trellis-title': m.title,
        },
      },
    });
  }
}

/** A placeholder view that shows a static preview rendered by the site application. */
export function previewView(
editor: Editor,
api: JoomlaApi,
request: (model: Component) => PreviewRequest | null,
label: (model: Component) => string,
emptyNote: string,
) {
return {
  init(this: any) {
    this.listenTo(this.model, 'change:attributes', this.loadPreview);
  },
  onRender(this: any) {
    this.loadPreview();
  },
  async loadPreview(this: any) {
    const req = request(this.model);
    const seq = (this._seq = (this._seq ?? 0) + 1);
    if (!req) {
      this.showPreview('', label(this.model), emptyNote);
      return;
    }
    this.showPreview('', label(this.model), 'Loading preview…');
    try {
      const result = await api.preview(req);
      if (seq !== this._seq) {
        return;
      }
      injectCanvasStyles(editor, result.styles, result.inlineStyles);
      this.showPreview(result.html, label(this.model), result.html.trim() ? '' : 'This renders nothing for you here.');
    } catch (e) {
      this.showPreview('', label(this.model), `Preview failed: ${(e as Error).message}`);
    }
  },
  showPreview(this: any, html: string, title: string, note: string) {
    // Only the view's DOM changes: the model keeps no children, so the stored element stays empty.
    this.el.innerHTML =
      `<span class="trellis-preview__label">${escapeHtml(title)}</span>` +
      (note ? `<span class="trellis-preview__note">${escapeHtml(note)}</span>` : '') +
      `<div class="trellis-preview">${html}</div>`;
  },
};
}

function moduleLabel(m: ModuleInfo): string {
  return `${m.title} (${m.module.replace(/^mod_/, '')}${m.published ? '' : ', unpublished'})`;
}

function injectCanvasStyles(editor: Editor, urls: string[], inline: string[]): void {
  const doc = editor.Canvas.getDocument();
  if (!doc) {
    return;
  }
  for (const url of urls) {
    if (!doc.head.querySelector(`link[data-trellis-preview="${CSS.escape(url)}"]`)) {
      const link = doc.createElement('link');
      link.rel = 'stylesheet';
      link.href = url;
      link.dataset.trellisPreview = url;
      doc.head.append(link);
    }
  }
  for (const css of inline) {
    const key = String(hash(css));
    if (!doc.head.querySelector(`style[data-trellis-preview="${key}"]`)) {
      const style = doc.createElement('style');
      style.dataset.trellisPreview = key;
      style.textContent = css;
      doc.head.append(style);
    }
  }
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  }
  return h;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
