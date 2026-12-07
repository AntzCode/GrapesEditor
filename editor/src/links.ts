import type { Component, Editor } from 'grapesjs';
import { escapeHtml } from './modules';

/**
 * Joomla links (docs/04). Internal links are stored as non-SEF URLs (index.php?Itemid=N, or the article's
 * route), which core plg_system_sef turns into SEF URLs on output. The picked item is kept in
 * data-gjsbuilder-link ("menu:101") and data-gjsbuilder-link-title, so the editor can show it by name.
 */

export interface Picked {
  id: string;
  title: string;
  uri: string;
  language?: string;
}

interface PickerDef {
  kind: string;
  label: string;
  url: string;
  /** Fallback when the modal does not post a URI. */
  uri: (id: string) => string;
}

const PICKERS: PickerDef[] = [
  {
    kind: 'menu',
    label: 'Menu item',
    url: 'index.php?option=com_menus&view=items&layout=modal&tmpl=component&client_id=0&menutype=',
    uri: (id) => `index.php?Itemid=${id}`,
  },
  {
    kind: 'article',
    label: 'Article',
    url: 'index.php?option=com_content&view=articles&layout=modal&tmpl=component',
    uri: (id) => `index.php?option=com_content&view=article&id=${id}`,
  },
];

/** Open a core Joomla select modal and resolve with the row the user picked (null if closed). */
export function pickFromModal(url: string, token: string, title: string): Promise<Picked | null> {
  return new Promise((resolve) => {
    const w = window as unknown as { JoomlaExpectingPostMessage?: boolean };
    w.JoomlaExpectingPostMessage = true;

    const dialog = document.createElement('dialog');
    dialog.className = 'gjsbuilder-dialog';
    dialog.innerHTML =
      `<div class="gjsbuilder-dialog__head"><strong>${escapeHtml(title)}</strong>` +
      `<button type="button" class="btn btn-secondary btn-sm" data-close>Close</button></div>` +
      `<iframe class="gjsbuilder-dialog__frame" src="${escapeHtml(`${url}&${token}=1`)}"></iframe>`;

    const finish = (result: Picked | null) => {
      window.removeEventListener('message', onMessage);
      dialog.close();
      dialog.remove();
      resolve(result);
    };

    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (event.origin !== window.location.origin || !data || typeof data !== 'object') {
        return;
      }
      if (data.messageType === 'joomla:content-select') {
        finish({ id: String(data.id ?? data.value ?? ''), title: String(data.title ?? ''), uri: String(data.uri ?? ''), language: data.language });
      } else if (data.messageType === 'joomla:cancel') {
        finish(null);
      }
    };

    window.addEventListener('message', onMessage);
    dialog.querySelector('[data-close]')?.addEventListener('click', () => finish(null));
    dialog.addEventListener('cancel', () => finish(null));
    // Inside the builder's fullscreen overlay, so the dialog stacks above it.
    (document.querySelector('gjsbuilder-editor.gjsbuilder-editor--fullscreen') ?? document.body).append(dialog);
    dialog.showModal();
  });
}

/** Make a link component point at a picked item. */
export function applyPicked(component: Component, kind: string, picked: Picked): void {
  const def = PICKERS.find((p) => p.kind === kind);
  const uri = picked.uri.startsWith('index.php?') ? picked.uri : def?.uri(picked.id) ?? picked.uri;
  component.addAttributes({
    href: uri,
    'data-gjsbuilder-link': `${kind}:${picked.id}`,
    'data-gjsbuilder-link-title': picked.title,
  });
}

/** Schemes a URL typed by hand may use (docs/04). */
export function safeHref(value: string): string {
  const v = value.trim();
  if (/^(https?:|mailto:|tel:|sms:|#|\/|index\.php|images\/)/i.test(v) || !/^[a-z][a-z0-9+.-]*:/i.test(v)) {
    return v;
  }
  return '';
}

export function registerLinks(editor: Editor, token: string): void {
  editor.Traits.addType('gjsbuilder-link', {
    createInput({ component }: { component: Component }) {
      const el = document.createElement('div');
      el.className = 'gjsbuilder-link-trait';
      el.innerHTML =
        `<input type="text" class="gjsbuilder-link-trait__href" placeholder="https://… or pick below">` +
        `<div class="gjsbuilder-link-trait__picked"></div>` +
        `<div class="gjsbuilder-link-trait__buttons">` +
        PICKERS.map((p) => `<button type="button" data-kind="${p.kind}">${escapeHtml(p.label)}…</button>`).join('') +
        `</div>`;

      el.querySelectorAll<HTMLButtonElement>('button[data-kind]').forEach((button) => {
        button.addEventListener('click', async () => {
          const def = PICKERS.find((p) => p.kind === button.dataset.kind)!;
          const picked = await pickFromModal(def.url, token, `Choose ${def.label.toLowerCase()}`);
          if (picked) {
            applyPicked(component, def.kind, picked);
            showPicked(el, component);
          }
        });
      });
      return el;
    },
    onEvent({ elInput, component }: { elInput: HTMLElement; component: Component }) {
      const input = elInput.querySelector<HTMLInputElement>('.gjsbuilder-link-trait__href')!;
      // Typing a URL by hand replaces any picked item.
      component.removeAttributes(['data-gjsbuilder-link', 'data-gjsbuilder-link-title']);
      component.addAttributes({ href: safeHref(input.value) });
      showPicked(elInput, component);
    },
    onUpdate({ elInput, component }: { elInput: HTMLElement; component: Component }) {
      showPicked(elInput, component);
    },
  });

  const linkTraits = [
    { type: 'gjsbuilder-link', name: 'href', label: 'Link' },
    {
      type: 'select',
      name: 'target',
      label: 'Open in',
      options: [
        { id: '', label: 'Same tab' },
        { id: '_blank', label: 'New tab' },
      ],
    },
    'title',
  ];

  editor.Components.addType('link', { model: { defaults: { traits: linkTraits } } });

  // A new tab link gets rel="noopener" (docs/04).
  editor.on('component:update:attributes', (component: Component) => {
    const a = component.getAttributes();
    if (component.get('type') === 'link' && a.target === '_blank' && !String(a.rel ?? '').includes('noopener')) {
      component.addAttributes({ rel: `${a.rel ? `${a.rel} ` : ''}noopener`.trim() });
    }
  });
}

function showPicked(el: HTMLElement, component: Component): void {
  const a = component.getAttributes();
  const input = el.querySelector<HTMLInputElement>('.gjsbuilder-link-trait__href')!;
  const picked = el.querySelector<HTMLElement>('.gjsbuilder-link-trait__picked')!;
  input.value = a.href ?? '';
  const [kind] = String(a['data-gjsbuilder-link'] ?? '').split(':');
  const def = PICKERS.find((p) => p.kind === kind);
  picked.textContent = def && a['data-gjsbuilder-link-title'] ? `${def.label}: ${a['data-gjsbuilder-link-title']}` : '';
}
