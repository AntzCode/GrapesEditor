import grapesjs, { type Component, type CssRule, type Editor } from 'grapesjs';
import { registerBlocks } from './blocks';
import { buildScopedCss, explicitBooleans, unscopeCss, wrapParts, type RuleParts } from './document';

export interface GjsBuilderOptions {
  field: string;
  uuid: string | null;
  project: Record<string, unknown> | null;
  css: string | null;
  fork: boolean;
  drift: boolean;
  siteRoot: string;
  canvasStyles: string[];
  version: string;
  language: string;
  token: string;
  endpoints: { modules: string; forms: string; sign: string; preview: string; media: string };
  /** "page" for articles; "form" when editing a com_gjsbuilder form's layout. */
  mode: 'page' | 'form';
  /** com_gjsbuilder "gjsbuilder.code": may add raw HTML blocks. */
  canCode: boolean;
  mediaAdapters: string[];
}

/** CSS that only exists inside the canvas, to make editor-only markers visible. */
const CANVAS_CSS = `
* { box-sizing: border-box; }
.gjsbuilder-field__preview { pointer-events: none; }
body { margin: 0; padding: 1rem; min-height: 100vh; }
hr#system-readmore { border: 0; border-top: 2px dashed #c00; margin: 2rem 0; position: relative; overflow: visible; }
hr#system-readmore::after { content: "Read more"; position: absolute; top: -0.8em; left: 50%; transform: translateX(-50%);
  background: #fff; color: #c00; font: 12px/1.6 system-ui, sans-serif; padding: 0 .5em; }
.t-col:empty, .t-container:empty, .t-section:empty { min-height: 4rem; outline: 1px dashed #bbb; }
.t-spacer { outline: 1px dashed #ddd; }
.gjsbuilder-module, .gjsbuilder-position { position: relative; min-height: 3rem; outline: 1px dashed #7a5af8; outline-offset: 2px; }
.gjsbuilder-preview { pointer-events: none; }
.gjsbuilder-preview__label { display: block; font: 11px/1.8 system-ui, sans-serif; color: #5b3fd6; background: #f1edff; padding: 0 .5em; }
.gjsbuilder-preview__note { display: block; font: italic 12px/1.6 system-ui, sans-serif; color: #666; padding: .5em; }
`;

/**
 * GrapesJS writes margin, padding and border-radius as one shorthand (`margin: 0 0 0 0`), so setting one
 * side sets the other three to 0 and a cleared side comes back as 0. Written per side instead, each side
 * can be set or cleared on its own and falls back to the theme's value.
 */
function detachSides(editor: Editor): void {
  // The Style Manager builds its properties when the editor loads.
  editor.onReady(() => {
    for (const [sector, name] of [['dimension', 'margin'], ['dimension', 'padding'], ['decorations', 'border-radius']]) {
      editor.StyleManager.getProperty(sector, name)?.set('detached', true);
    }
  });
}

export function createEditor(mount: HTMLElement, opts: GjsBuilderOptions): Editor {
  const editor = grapesjs.init({
    container: mount,
    height: '100%',
    width: 'auto',
    fromElement: false,
    storageManager: false,
    undoManager: { trackSelection: false },
    protectedCss: CANVAS_CSS,
    canvas: { styles: opts.canvasStyles },
    selectorManager: { componentFirst: false },
    deviceManager: {
      devices: [
        { id: 'desktop', name: 'Desktop', width: '' },
        { id: 'tablet', name: 'Tablet', width: '820px', widthMedia: '991.98px' },
        { id: 'mobile', name: 'Mobile', width: '390px', widthMedia: '767.98px' },
      ],
    },
    assetManager: { assets: [], upload: false },
  });

  // Stored media paths are site-relative ("images/x.jpg"). The canvas needs a <base> for the site root
  // before the body renders, or images fail to load and GrapesJS swaps in its placeholder. GrapesJS
  // rebuilds the head on frame load, so the base is added once the head is rendered.
  editor.on('canvas:frame:load:head', ({ window: win }: { window: Window }) => {
    const base = win.document.createElement('base');
    base.href = opts.siteRoot;
    win.document.head.prepend(base);
  });

  registerBlocks(editor);
  addPanels(editor);
  styleWithClasses(editor);
  detachSides(editor);

  return editor;
}

/** Load either the stored project or, when there is none (new, legacy or drifted content), the HTML. */
export function loadContent(editor: Editor, opts: GjsBuilderOptions, html: string): void {
  if (opts.project) {
    editor.loadProjectData(opts.project);
    return;
  }

  editor.setComponents(unwrapHtml(html));

  if (opts.css && opts.uuid) {
    editor.setStyle(unscopeCss(opts.css, opts.uuid));
  }
}

/** The document's HTML as Joomla should store it: wrapped, with intro and full text split at read more. */
export function exportHtml(editor: Editor, uuid: string): string {
  const parts: string[] = [''];
  const toHtml = (c: Component) =>
    c.toHTML({ attributes: (_c: Component, attrs: Record<string, unknown>) => explicitBooleans(attrs) as never });

  editor.getWrapper()?.components().forEach((c: Component) => {
    if (c.get('type') === 't-readmore') {
      parts.push('');
    } else {
      parts[parts.length - 1] += toHtml(c);
    }
  });

  // Joomla has one intro/full split; anything after a second read more joins the full text.
  const merged = parts.length > 2 ? [parts[0], parts.slice(1).join('')] : parts;

  if (merged.every((p) => p.trim() === '')) {
    return '';
  }

  return wrapParts(merged, uuid);
}

/** The document's CSS, every rule scoped under the document's class. */
export function exportCss(editor: Editor, uuid: string): string {
  const rules = (editor.getCss({ json: true, avoidProtected: true }) ?? []) as unknown as CssRule[];
  const parts: RuleParts[] = rules.map((rule) => {
    const decl = rule.getDeclaration();
    return {
      selectors: rule.selectorsToString(),
      body: decl.slice(decl.indexOf('{') + 1, decl.lastIndexOf('}')),
      atRule: rule.getAtRule(),
    };
  });

  return buildScopedCss(parts, uuid);
}

/** Strip document wrappers from stored HTML, keeping the read more between intro and full text. */
export function unwrapHtml(html: string): string {
  if (!html.includes('data-gjsbuilder-doc')) {
    return html;
  }

  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><body>${html}</body>`, 'text/html');
  let out = '';

  doc.body.childNodes.forEach((node) => {
    if (node instanceof HTMLElement && node.hasAttribute('data-gjsbuilder-doc')) {
      out += node.innerHTML;
    } else if (node instanceof HTMLElement) {
      out += node.outerHTML;
    } else if (node.textContent?.trim()) {
      out += node.textContent;
    }
  });

  return out;
}

/**
 * Style through classes, not ids: give a component a generated class when it is selected and has none,
 * so the style manager writes class rules (docs/02, "CSS scoping").
 */
function styleWithClasses(editor: Editor): void {
  editor.on('component:selected', (component: Component) => {
    if (!component || component.get('type') === 'wrapper' || component.get('stylable') === false) {
      return;
    }
    if (component.getClasses().length === 0) {
      component.addClass('t-' + Math.random().toString(36).slice(2, 7));
    }
  });
}

function addPanels(editor: Editor): void {
  const pn = editor.Panels;

  pn.addPanel({ id: 'gjsbuilder-devices', visible: true });
  pn.addButton('options', [
    { id: 'device-desktop', command: () => editor.setDevice('Desktop'), className: 'fa fa-desktop', attributes: { title: 'Desktop' }, togglable: false },
    { id: 'device-tablet', command: () => editor.setDevice('Tablet'), className: 'fa fa-tablet', attributes: { title: 'Tablet' }, togglable: false },
    { id: 'device-mobile', command: () => editor.setDevice('Mobile'), className: 'fa fa-mobile', attributes: { title: 'Mobile' }, togglable: false },
    { id: 'undo', command: () => editor.UndoManager.undo(), className: 'fa fa-undo', attributes: { title: 'Undo' }, togglable: false },
    { id: 'redo', command: () => editor.UndoManager.redo(), className: 'fa fa-repeat', attributes: { title: 'Redo' }, togglable: false },
    { id: 'gjsbuilder-fullscreen', command: 'gjsbuilder:fullscreen', className: 'fa fa-expand', attributes: { title: 'Full screen' }, togglable: false },
  ]);

  pn.addPanel({
    id: 'gjsbuilder-actions',
    el: undefined,
    buttons: [
      { id: 'gjsbuilder-save', command: 'gjsbuilder:save', label: 'Save', className: 'gjsbuilder-action', attributes: { title: 'Save' }, togglable: false },
      { id: 'gjsbuilder-save-close', command: 'gjsbuilder:save-close', label: 'Save & Close', className: 'gjsbuilder-action', attributes: { title: 'Save & Close' }, togglable: false },
    ],
  });

  // The default "fullscreen" uses the browser API; ours covers the admin page but keeps the toolbar usable.
  pn.removeButton('options', 'fullscreen');
}
