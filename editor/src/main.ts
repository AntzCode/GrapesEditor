import 'grapesjs/dist/css/grapes.min.css';
import './gjseditor-editor.css';
import type { Component, Editor } from 'grapesjs';
import { JoomlaEditor, JoomlaEditorDecorator } from 'editor-api';
import { createEditor, exportCss, exportHtml, loadContent, unwrapHtml, type GjsEditorOptions } from './editor';
import { newUuid, READMORE_PATTERN } from './document';
import { JoomlaApi, type ModulesData } from './joomla-api';
import { addModuleBlocks, registerModuleTypes } from './modules';
import { registerLinks } from './links';
import { registerMedia } from './media';
import { addFieldBlocks, registerFieldTypes, registerFormBlock } from './forms';
import { registerCodeBlock } from './code';

const SYNC_DELAY = 250;

/**
 * <gjseditor-editor>: mounts GrapesJS for one editor field and keeps the form fields in step with it.
 * Markup comes from GjsEditorEditorProvider::display().
 */
class GjsEditorEditorElement extends HTMLElement {
  editor?: Editor;
  textarea!: HTMLTextAreaElement;
  uuid = '';
  private timer = 0;
  private decorator?: GjsEditorDecorator;

  connectedCallback(): void {
    if (this.editor) {
      return;
    }

    const id = this.dataset.editorId ?? '';
    const all = Joomla.getOptions<Record<string, GjsEditorOptions>>('plg_editors_gjseditor', {});
    const opts = all[id];
    const textarea = this.querySelector('textarea');
    const mount = this.querySelector<HTMLElement>('.gjseditor-editor__mount');

    if (!opts || !textarea || !mount) {
      return;
    }

    this.textarea = textarea;
    const html = textarea.value;
    const stash = this.readStash(opts, html);

    if (stash) {
      opts.project = stash.project;
    }

    this.uuid = !opts.uuid || opts.fork ? newUuid() : opts.uuid;
    // Read now: the editor's buttons work before onReady finishes, and a toggle made meanwhile must not be undone.
    const restoreFullscreen = sessionStorage.getItem(this.fullscreenKey()) === '1';
    const api = new JoomlaApi(opts);
    const formMode = opts.mode === 'form';
    const modules: Promise<ModulesData> = formMode
      ? Promise.resolve({ modules: [], positions: [], chromes: ['none'] })
      : api.modules().catch((e) => {
          console.warn('[gjseditor] module list unavailable:', e);
          return { modules: [], positions: [], chromes: ['none'] };
        });
    const forms = formMode
      ? Promise.resolve([])
      : api.forms().catch((e) => {
          console.warn('[gjseditor] form list unavailable:', e);
          return [];
        });

    this.editor = createEditor(mount, opts);
    registerLinks(this.editor, opts.token);
    registerMedia(this.editor, opts);
    registerCodeBlock(this.editor, opts.canCode);
    this.editor.Commands.add('gjseditor:fullscreen', () => this.toggleFullscreen());
    // Fullscreen hides Joomla's toolbar, so the builder offers Save and Save & Close itself. They press
    // the real toolbar buttons, keeping Joomla's validation and task names.
    this.editor.Commands.add('gjseditor:save', () => this.pressToolbar('.apply'));
    this.editor.Commands.add('gjseditor:save-close', () => this.pressToolbar('.save'));

    this.editor.onReady(async () => {
      // Module types must exist before the content is parsed, so placeholders become module components.
      if (formMode) {
        // Forms are a single page of fields and content: no modules, read more or nested forms.
        registerFieldTypes(this.editor!);
        addFieldBlocks(this.editor!);
        this.editor!.Blocks.remove('t-readmore');
      } else {
        const data = await modules;
        registerModuleTypes(this.editor!, data, api);
        addModuleBlocks(this.editor!, data);
        registerFormBlock(this.editor!, await forms, api);
      }

      loadContent(this.editor!, opts, html);
      this.editor!.UndoManager.clear();

      if (opts.drift && !stash) {
        this.notice(Joomla.Text._('PLG_EDITORS_GJSEDITOR_DRIFT_NOTICE'));
      }

      this.sync();
      // Back in fullscreen after a save reload, unless Joomla reported a problem: its messages are
      // shown above the form, which fullscreen would cover.
      const problem = document.querySelector('#system-message-container joomla-alert:not([type="success"]):not([type="info"])');
      if (restoreFullscreen && !problem && !this.classList.contains('gjseditor-editor--fullscreen')) {
        this.toggleFullscreen();
      }
      this.editor!.on('update', () => this.scheduleSync());
      this.editor!.on('component:selected', () => JoomlaEditor.setActive(id));
    });

    this.decorator = new GjsEditorDecorator(this, 'gjseditor', id);
    JoomlaEditor.register(this.decorator);

    // The builder's panels live inside Joomla's edit form: Enter in a panel input (trait, style, asset
    // search) must commit that value, not submit the page.
    this.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (e.key === 'Enter' && target instanceof HTMLInputElement) {
        e.preventDefault();
        target.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });

    // Flush before Joomla submits the form: on submit, and as soon as a toolbar button is pressed.
    this.closest('form')?.addEventListener('submit', () => this.sync(), true);
    document.addEventListener(
      'pointerdown',
      (e) => {
        if ((e.target as Element | null)?.closest('joomla-toolbar-button, #toolbar button, .button-apply, .button-save')) {
          this.sync();
        }
      },
      true,
    );
  }

  disconnectedCallback(): void {
    if (this.decorator) {
      JoomlaEditor.unregister(this.decorator);
    }
    this.editor?.destroy();
    this.editor = undefined;
  }

  scheduleSync(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.sync(), SYNC_DELAY);
  }

  /** Write HTML into the textarea and the project, CSS and UUID into the hidden fields. */
  sync(): void {
    if (!this.editor) {
      return;
    }
    window.clearTimeout(this.timer);

    const html = exportHtml(this.editor, this.uuid);
    const project = JSON.stringify(this.editor.getProjectData());
    const css = exportCss(this.editor, this.uuid);

    this.textarea.value = html;
    this.setHidden('uuid', html ? this.uuid : '');
    this.setHidden('project', html ? project : '');
    this.setHidden('css', html ? css : '');

    // If the save fails validation, Joomla reloads the form with this HTML but the server has no
    // document for it yet: the stash lets the editor pick up where it was (docs/03, "New items").
    if (html) {
      try {
        sessionStorage.setItem(`gjseditor:${this.uuid}`, JSON.stringify({ html, project }));
      } catch {
        // Storage full or disabled: the HTML fallback still works.
      }
    }
  }

  private readStash(opts: GjsEditorOptions, html: string): { project: Record<string, unknown> } | null {
    if (opts.project || !opts.uuid) {
      return null;
    }
    try {
      const raw = sessionStorage.getItem(`gjseditor:${opts.uuid}`);
      const stash = raw ? JSON.parse(raw) : null;
      return stash && stash.html === html ? { project: JSON.parse(stash.project) } : null;
    } catch {
      return null;
    }
  }

  private setHidden(name: string, value: string): void {
    const input = this.querySelector<HTMLInputElement>(`input[data-gjseditor="${name}"]`);
    if (input) {
      input.value = value;
    }
  }

  toggleFullscreen(): void {
    const on = this.classList.toggle('gjseditor-editor--fullscreen');
    document.documentElement.classList.toggle('gjseditor-noscroll', on);
    // Saving reloads the page; come back in the same mode.
    sessionStorage.setItem(this.fullscreenKey(), on ? '1' : '0');
    this.editor?.refresh();
  }

  /** Per document, so one article's fullscreen mode doesn't carry over to the next one opened. */
  private fullscreenKey(): string {
    return `gjseditor:fullscreen:${this.uuid}`;
  }

  private pressToolbar(taskSuffix: string): void {
    this.sync();
    const form = this.closest('form');
    const validator = (document as unknown as { formvalidator?: { isValid(f: HTMLFormElement): boolean } }).formvalidator;
    if (form && validator && !validator.isValid(form)) {
      // Joomla has marked the invalid fields and shown its message: leave fullscreen so both are visible.
      this.toggleFullscreen();
      return;
    }
    if (taskSuffix === '.save') {
      sessionStorage.removeItem(this.fullscreenKey());
    }
    const button = document.querySelector<HTMLButtonElement>(`joomla-toolbar-button[task$="${taskSuffix}"] button`);
    button?.click();
  }

  notice(message: string): void {
    const el = document.createElement('div');
    el.className = 'alert alert-warning gjseditor-editor__notice';
    el.setAttribute('role', 'status');
    el.textContent = message;
    this.prepend(el);
  }

  /** Insert HTML from an editors-xtd button: at the caret while editing text, else as a new block. */
  insert(html: string): void {
    const editor = this.editor;
    if (!editor) {
      return;
    }

    if (READMORE_PATTERN.test(html)) {
      // One read more per document, as in core.
      if (!editor.getWrapper()?.find('hr#system-readmore').length) {
        editor.getWrapper()?.append({ type: 't-readmore' });
      }
      return;
    }

    // The Module button's shortcodes become module blocks, with a preview and the chrome trait.
    const content = moduleShortcode(html.trim());
    if (content) {
      this.place(editor, content);
      return;
    }

    const rte = editor.RichTextEditor.globalRte;
    if (editor.getEditing() && rte) {
      rte.insertHTML(html);
      return;
    }

    // Bare text or inline markup (an Article or Menu link) goes in a paragraph of its own.
    this.place(editor, /^\s*<(p|div|section|h[1-6]|ul|ol|figure|table|hr|img)\b/i.test(html) ? html : `<p>${html}</p>`);
  }

  /** After the selected component, or at the end. */
  private place(editor: Editor, content: string | Record<string, unknown>): void {
    const selected = editor.getSelected() as Component | undefined;
    const parent = selected?.parent();
    if (selected && parent) {
      parent.append(content as never, { at: selected.index() + 1 });
    } else {
      editor.getWrapper()?.append(content as never);
    }
  }
}

/** {loadmoduleid 12} / {loadmodule mod_x,Title,style} / {loadposition pos,style} -> a builder module block. */
export function moduleShortcode(text: string): Record<string, unknown> | null {
  let m = /^\{loadmoduleid\s+(\d+)\s*\}$/.exec(text);
  if (m) {
    return { type: 'gjseditor-module', attributes: { 'data-gjseditor-module': m[1], 'data-gjseditor-chrome': 'none', 'data-gjseditor-showtitle': 'inherit' } };
  }
  m = /^\{loadposition\s+([\w-]+)\s*(?:,\s*([\w-]+))?\s*\}$/.exec(text);
  if (m) {
    return { type: 'gjseditor-position', attributes: { 'data-gjseditor-position': m[1], 'data-gjseditor-chrome': m[2] || 'none' } };
  }
  return null;
}

class GjsEditorDecorator extends JoomlaEditorDecorator {
  private get host(): GjsEditorEditorElement {
    return this.instance as GjsEditorEditorElement;
  }

  getValue(): string {
    this.host.sync();
    return this.host.textarea.value;
  }

  setValue(value: string): this {
    this.host.editor?.setComponents(unwrapHtml(value));
    this.host.sync();
    return this;
  }

  getSelection(): string {
    const selected = this.host.editor?.getSelected();
    return selected ? selected.toHTML() : '';
  }

  replaceSelection(value: string): this {
    this.host.insert(value);
    this.host.sync();
    return this;
  }

  disable(enable: boolean): this {
    this.host.toggleAttribute('inert', !enable);
    return this;
  }
}

if (!customElements.get('gjseditor-editor')) {
  customElements.define('gjseditor-editor', GjsEditorEditorElement);
}
