import type { Component, Editor } from 'grapesjs';
import type { FormInfo, JoomlaApi } from './joomla-api';
import { escapeHtml, previewView } from './modules';

/**
 * Forms in the builder (docs/07).
 *
 * Form mode (editing a com_gjsbuilder form): field placeholders carry their definition as data attributes,
 * which the server turns into the schema on save (FormLayout::extractSchema). The canvas preview mirrors
 * the site's JLayout markup (Bootstrap 5); the two must be kept in step (risk register).
 *
 * Page mode: a form block per form, stored as an empty <div data-gjsbuilder-form="ID"> and previewed by the
 * site renderer like a module.
 */

export type FieldType =
  | 'text' | 'email' | 'tel' | 'url' | 'number' | 'textarea'
  | 'select' | 'radio' | 'checkboxes' | 'checkbox' | 'consent' | 'submit';

interface FieldDef {
  type: FieldType;
  label: string;
  block: string;
  icon: string;
  options?: string;
}

const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const INPUT = '<rect x="3" y="7" width="18" height="10" rx="1"/>';
export const FIELD_TYPES: FieldDef[] = [
  { type: 'text', label: 'Text', block: 'Text input', icon: svg(INPUT + '<path d="M6 12h6"/>') },
  { type: 'email', label: 'Email', block: 'Email', icon: svg(INPUT + '<path d="M6 10l6 3 6-3"/>') },
  { type: 'tel', label: 'Phone', block: 'Phone', icon: svg(INPUT + '<path d="M7 12h1M10 12h1M13 12h1M16 12h1"/>') },
  { type: 'number', label: 'Number', block: 'Number', icon: svg(INPUT + '<path d="M7 10v4M10 10h2v4M15 10h2v2h-2v2h2"/>') },
  { type: 'url', label: 'Website', block: 'Web address', icon: svg(INPUT + '<circle cx="12" cy="12" r="3"/>') },
  { type: 'textarea', label: 'Message', block: 'Text area', icon: svg('<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M6 8h12M6 12h12M6 16h8"/>') },
  { type: 'select', label: 'Choose one', block: 'Dropdown', icon: svg(INPUT + '<path d="M15 11l2 2 2-2"/>'), options: 'option_1|Option 1\noption_2|Option 2' },
  { type: 'radio', label: 'Choose one', block: 'Radio buttons', icon: svg('<circle cx="6" cy="8" r="2"/><circle cx="6" cy="16" r="2"/><path d="M11 8h8M11 16h8"/>'), options: 'option_1|Option 1\noption_2|Option 2' },
  { type: 'checkboxes', label: 'Choose any', block: 'Checkboxes', icon: svg('<rect x="4" y="6" width="4" height="4"/><rect x="4" y="14" width="4" height="4"/><path d="M11 8h8M11 16h8"/>'), options: 'option_1|Option 1\noption_2|Option 2' },
  { type: 'checkbox', label: 'Yes, please', block: 'Checkbox', icon: svg('<rect x="4" y="9" width="6" height="6"/><path d="M13 12h7"/>') },
  { type: 'consent', label: 'I agree to the privacy policy', block: 'Consent', icon: svg('<rect x="4" y="9" width="6" height="6"/><path d="M5.5 12l1.5 1.5 2.5-3M13 12h7"/>') },
  { type: 'submit', label: 'Send', block: 'Submit button', icon: svg('<rect x="4" y="8" width="16" height="8" rx="2"/><path d="M9 12h6"/>') },
];

const CHOICE: FieldType[] = ['select', 'radio', 'checkboxes'];
const TEXTUAL: FieldType[] = ['text', 'email', 'tel', 'url', 'number', 'textarea'];

/** "Full name!" -> "full_name" */
export function machineName(value: string): string {
  const name = value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/^[^a-z]+/, '')
    .slice(0, 64);
  return name || 'field';
}

/** A name not used by any other field in the form. */
export function uniqueName(base: string, taken: Set<string>): string {
  let name = machineName(base);
  for (let i = 2; taken.has(name); i++) {
    name = `${machineName(base).slice(0, 60)}_${i}`;
  }
  return name;
}

export function parseOptions(lines: string): Array<{ value: string; label: string }> {
  return lines
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [value, label] = l.includes('|') ? l.split('|', 2).map((s) => s.trim()) : [l, l];
      return { value, label: label || value };
    });
}

/** The canvas preview: the same markup as the site's field layouts, without names or behavior. */
export function fieldPreview(a: Record<string, string>): string {
  const type = (a['data-type'] || 'text') as FieldType;
  const label = escapeHtml(a['data-label'] || '');
  const required = a['data-required'] === '1' || type === 'consent';
  const star = required ? ' <span class="gjsbuilder-field__required" aria-hidden="true">*</span>' : '';
  const help = a['data-help'] ? `<div class="form-text">${escapeHtml(a['data-help'])}</div>` : '';
  const placeholder = a['data-placeholder'] ? ` placeholder="${escapeHtml(a['data-placeholder'])}"` : '';
  const options = parseOptions(a['data-options'] || '');

  switch (type) {
    case 'submit':
      return `<button type="button" class="btn btn-primary" tabindex="-1">${label || 'Send'}</button>`;
    case 'textarea':
      return `<label class="form-label">${label}${star}</label><textarea class="form-control" rows="${Number(a['data-rows']) || 5}"${placeholder} tabindex="-1" readonly></textarea>${help}`;
    case 'select':
      return (
        `<label class="form-label">${label}${star}</label><select class="form-select" tabindex="-1"><option>${escapeHtml(a['data-placeholder'] || '- Select -')}</option>` +
        options.map((o) => `<option>${escapeHtml(o.label)}</option>`).join('') +
        `</select>${help}`
      );
    case 'radio':
    case 'checkboxes':
      return (
        `<div class="form-label">${label}${star}</div>` +
        options
          .map((o) => `<div class="form-check"><input class="form-check-input" type="${type === 'radio' ? 'radio' : 'checkbox'}" tabindex="-1"><label class="form-check-label">${escapeHtml(o.label)}</label></div>`)
          .join('') +
        help
      );
    case 'checkbox':
    case 'consent':
      return `<div class="form-check"><input class="form-check-input" type="checkbox" tabindex="-1"><label class="form-check-label">${label}${star}</label></div>${help}`;
    default:
      return `<label class="form-label">${label}${star}</label><input class="form-control" type="${type}"${placeholder} tabindex="-1" readonly>${help}`;
  }
}

function traitsFor(type: FieldType): unknown[] {
  const traits: unknown[] = [
    { type: 'text', name: 'data-gjsbuilder-field', label: 'Name', changeProp: false },
    { type: 'text', name: 'data-label', label: type === 'submit' ? 'Button text' : 'Label' },
  ];
  if (type === 'submit') {
    return traits;
  }
  if (type !== 'consent') {
    traits.push({ type: 'checkbox', name: 'data-required', label: 'Required', valueTrue: '1', valueFalse: '' });
  }
  if (TEXTUAL.includes(type) || type === 'select') {
    traits.push({ type: 'text', name: 'data-placeholder', label: 'Placeholder' });
  }
  if (CHOICE.includes(type)) {
    traits.push({ type: 'gjsbuilder-lines', name: 'data-options', label: 'Options (value|Label per line)' });
  }
  if (TEXTUAL.includes(type) && type !== 'number') {
    traits.push({ type: 'number', name: 'data-maxlength', label: 'Max length', min: 1 });
  }
  if (type === 'number') {
    traits.push({ type: 'number', name: 'data-min', label: 'Minimum' }, { type: 'number', name: 'data-max', label: 'Maximum' });
  }
  traits.push({ type: 'text', name: 'data-help', label: 'Help text' });
  return traits;
}

function fieldNames(editor: Editor, except?: Component): Set<string> {
  const names = new Set<string>();
  editor
    .getWrapper()
    ?.find('[data-gjsbuilder-field]')
    .forEach((c) => c !== except && names.add(String(c.getAttributes()['data-gjsbuilder-field'] ?? '')));
  return names;
}

export function registerFieldTypes(editor: Editor): void {
  editor.Traits.addType('gjsbuilder-lines', {
    createInput({ trait }: { trait: any }) {
      const el = document.createElement('textarea');
      el.rows = 5;
      el.className = 'gjsbuilder-lines-trait';
      el.value = String(trait.getTargetValue() ?? '');
      return el;
    },
    onEvent({ elInput, component, trait }: { elInput: HTMLTextAreaElement; component: Component; trait: any }) {
      component.addAttributes({ [trait.getName()]: elInput.value });
    },
    onUpdate({ elInput, component, trait }: { elInput: HTMLTextAreaElement; component: Component; trait: any }) {
      elInput.value = String(component.getAttributes()[trait.getName()] ?? '');
    },
  } as never);

  editor.Components.addType('gjsbuilder-field', {
    isComponent: (el) => (el.hasAttribute?.('data-gjsbuilder-field') ? { type: 'gjsbuilder-field' } : false),
    model: {
      defaults: {
        name: 'Field',
        tagName: 'div',
        classes: ['gjsbuilder-field'],
        droppable: false,
        editable: false,
        traits: [],
      },
      init(this: Component) {
        const type = (this.getAttributes()['data-type'] || 'text') as FieldType;
        this.set('traits', traitsFor(type) as never);
        this.set('name', `${FIELD_TYPES.find((f) => f.type === type)?.block ?? 'Field'}`);
        // Names stay machine-safe and unique in the form; they become the submission's keys.
        this.on('change:attributes:data-gjsbuilder-field', () => {
          const raw = String(this.getAttributes()['data-gjsbuilder-field'] ?? '');
          const clean = uniqueName(raw || type, fieldNames(editor, this));
          if (clean !== raw) {
            this.addAttributes({ 'data-gjsbuilder-field': clean });
          }
        });
      },
    },
    view: {
      init(this: any) {
        this.listenTo(this.model, 'change:attributes', this.renderPreview);
      },
      onRender(this: any) {
        this.renderPreview();
      },
      renderPreview(this: any) {
        // View-only DOM: the stored placeholder stays empty.
        const a = this.model.getAttributes();
        this.el.innerHTML = `<div class="mb-3 gjsbuilder-field__preview">${fieldPreview(a)}</div>`;
      },
    } as never,
  });

  // A dropped or pasted field gets a free name.
  editor.on('component:add', (c: Component) => {
    if (c.get('type') === 'gjsbuilder-field') {
      const raw = String(c.getAttributes()['data-gjsbuilder-field'] ?? '');
      const taken = fieldNames(editor, c);
      if (!raw || taken.has(raw)) {
        c.addAttributes({ 'data-gjsbuilder-field': uniqueName(raw || c.getAttributes()['data-type'] || 'field', taken) });
      }
    }
  });
}

export function addFieldBlocks(editor: Editor): void {
  for (const f of FIELD_TYPES) {
    const attributes: Record<string, string> = {
      'data-gjsbuilder-field': f.type === 'submit' ? 'submit' : machineName(f.label),
      'data-type': f.type,
      'data-label': f.label,
    };
    if (f.options) {
      attributes['data-options'] = f.options;
    }
    if (f.type === 'consent') {
      attributes['data-required'] = '1';
    }
    editor.Blocks.add(`gjsbuilder-field-${f.type}`, {
      label: f.block,
      category: 'Form fields',
      media: f.icon,
      content: { type: 'gjsbuilder-field', attributes },
    });
  }
}

/** Page mode: the form block and its preview. */
export function registerFormBlock(editor: Editor, forms: FormInfo[], api: JoomlaApi): void {
  const byId = new Map(forms.map((f) => [String(f.id), f]));

  editor.Components.addType('gjsbuilder-form', {
    isComponent: (el) => (el.hasAttribute?.('data-gjsbuilder-form') ? { type: 'gjsbuilder-form' } : false),
    model: {
      defaults: {
        name: 'Form',
        tagName: 'div',
        classes: ['gjsbuilder-form'],
        droppable: false,
        editable: false,
        attributes: { 'data-gjsbuilder-form': '' },
        traits: [
          {
            type: 'select',
            name: 'data-gjsbuilder-form',
            label: 'Form',
            options: [{ id: '', label: '- Choose -' }, ...forms.map((f) => ({ id: String(f.id), label: f.title + (f.published ? '' : ' (unpublished)') }))],
          },
        ],
      },
    },
    view: previewView(
      editor,
      api,
      (model) => {
        const id = Number(model.getAttributes()['data-gjsbuilder-form']);
        return id ? { type: 'form', id, chrome: 'none' } : null;
      },
      (model) => {
        const f = byId.get(String(model.getAttributes()['data-gjsbuilder-form']));
        return f ? `Form: ${f.title}` : 'Form';
      },
      'Choose a form in the settings panel.',
    ) as never,
  });

  const icon = svg('<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M7 7h10M7 11h10M7 15h5"/>');
  for (const f of forms) {
    editor.Blocks.add(`gjsbuilder-form-${f.id}`, {
      label: `${escapeHtml(f.title)}${f.published ? '' : '<small class="gjsbuilder-block__meta">unpublished</small>'}`,
      category: 'Joomla forms',
      media: icon,
      content: { type: 'gjsbuilder-form', attributes: { 'data-gjsbuilder-form': String(f.id) } },
    });
  }
}
