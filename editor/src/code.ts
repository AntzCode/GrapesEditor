import type { Component, Editor } from 'grapesjs';
import { escapeHtml } from './modules';

/**
 * Raw HTML block (docs/08), offered only to users with com_gjsbuilder' "gjsbuilder.code" permission.
 *
 * The permission keeps the block out of everyone else's palette. It is not the security boundary: what
 * any user saves still goes through Joomla's text filter for their groups (docs/10, S6), so a filtered
 * user's raw HTML loses scripts and handlers like any other content.
 */
export function registerCodeBlock(editor: Editor, allowed: boolean): void {
  editor.Components.addType('t-html', {
    isComponent: (el) => (el.classList?.contains('t-html') ? { type: 't-html' } : false),
    model: {
      defaults: {
        name: 'HTML',
        tagName: 'div',
        classes: ['t-html'],
        droppable: false,
        editable: false,
        // The children are the user's markup; they are edited as a whole, not one by one.
        propagate: ['selectable', 'hoverable', 'draggable', 'droppable', 'copyable', 'removable'] as never,
        selectable: true,
        traits: allowed ? [{ type: 'button', name: 'edit-html', label: 'HTML', text: 'Edit HTML…', full: true, command: 'gjsbuilder:edit-html' }] : [],
      },
      init(this: Component) {
        this.components().forEach((child: Component) => child.set({ selectable: false, hoverable: false, draggable: false, droppable: false, editable: false }));
      },
    },
  });

  editor.Commands.add('gjsbuilder:edit-html', {
    run(ed: Editor) {
      const target = ed.getSelected();
      if (target?.get('type') === 't-html') {
        openHtmlDialog(ed, target);
      }
    },
  });

  if (allowed) {
    editor.Blocks.add('t-html', {
      label: 'HTML',
      category: 'Advanced',
      media: '<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"/></svg>',
      content: { type: 't-html', components: '<p>Custom HTML</p>' },
      activate: true,
    });
    editor.on('block:drag:stop', (component: Component | undefined) => {
      if (component?.get('type') === 't-html') {
        editAfterDrop(editor, component);
      }
    });
  }
}

function editAfterDrop(editor: Editor, component: Component): void {
  editor.select(component);
  openHtmlDialog(editor, component);
}

export function openHtmlDialog(editor: Editor, component: Component): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'gjsbuilder-dialog gjsbuilder-html-dialog';
  const current = component.components().map((c: Component) => c.toHTML()).join('\n');
  dialog.innerHTML =
    `<div class="gjsbuilder-dialog__head"><strong>Edit HTML</strong><span>` +
    `<button type="button" class="btn btn-primary btn-sm" data-apply>Apply</button> ` +
    `<button type="button" class="btn btn-secondary btn-sm" data-close>Cancel</button></span></div>` +
    `<textarea class="gjsbuilder-html-dialog__code" spellcheck="false" aria-label="HTML">${escapeHtml(current)}</textarea>` +
    `<p class="gjsbuilder-html-dialog__note">Scripts, event handlers and other markup your account's text filter forbids are removed when you save.</p>`;

  const close = () => {
    dialog.close();
    dialog.remove();
  };
  dialog.querySelector('[data-close]')!.addEventListener('click', close);
  dialog.addEventListener('cancel', close);
  dialog.querySelector('[data-apply]')!.addEventListener('click', () => {
    const code = dialog.querySelector<HTMLTextAreaElement>('textarea')!.value;
    component.components(code);
    component.components().forEach((child: Component) => child.set({ selectable: false, hoverable: false, draggable: false, droppable: false, editable: false }));
    editor.trigger('change:canvasOffset');
    close();
  });

  (document.querySelector('gjsbuilder-editor.gjsbuilder-editor--fullscreen') ?? document.body).append(dialog);
  dialog.showModal();
  dialog.querySelector<HTMLTextAreaElement>('textarea')!.focus();
}
