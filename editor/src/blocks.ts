import type { Component, Editor } from 'grapesjs';

/**
 * Layout and basic content blocks (prototype set, docs/08). Layout uses Grapes Builder's own small stylesheet
 * (plg_content_gjsbuilder/css/gjsbuilder.css), not the template's Bootstrap.
 */
export function registerBlocks(editor: Editor): void {
  const dc = editor.Components;
  const bm = editor.Blocks;
  const isType = (c: Component | undefined, type: string) => c?.get('type') === type;

  dc.addType('t-section', {
    isComponent: (el) => el.tagName === 'SECTION' && el.classList.contains('t-section'),
    model: { defaults: { tagName: 'section', name: 'Section', classes: ['t-section'] } },
  });

  dc.addType('t-container', {
    isComponent: (el) => el.tagName === 'DIV' && el.classList.contains('t-container'),
    model: { defaults: { name: 'Container', classes: ['t-container'] } },
  });

  dc.addType('t-row', {
    isComponent: (el) => el.tagName === 'DIV' && el.classList.contains('t-row'),
    model: {
      defaults: {
        name: 'Row',
        classes: ['t-row'],
        droppable: (src: Component) => isType(src, 't-col'),
      },
    },
  });

  dc.addType('t-col', {
    isComponent: (el) => el.tagName === 'DIV' && el.classList.contains('t-col'),
    model: {
      defaults: {
        name: 'Column',
        classes: ['t-col'],
        draggable: (_src: Component, target: Component) => isType(target, 't-row'),
      },
    },
  });

  dc.addType('t-heading', {
    extend: 'text',
    isComponent: (el) => /^H[1-6]$/.test(el.tagName),
    model: {
      defaults: {
        name: 'Heading',
        tagName: 'h2',
        traits: [
          {
            type: 'select',
            name: 'tagName',
            label: 'Level',
            changeProp: true,
            options: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((id) => ({ id, label: id.toUpperCase() })),
          },
          'title',
        ],
      },
    },
  });

  // Joomla's read more: top level only, so intro and full text each get a complete wrapper (docs/03).
  dc.addType('t-readmore', {
    isComponent: (el) => el.tagName === 'HR' && el.id === 'system-readmore',
    model: {
      defaults: {
        name: 'Read more',
        tagName: 'hr',
        attributes: { id: 'system-readmore' },
        draggable: (_src: Component, target: Component) => isType(target, 'wrapper'),
        droppable: false,
        stylable: false,
        copyable: false,
        traits: [],
      },
    },
  });

  const col = (span: number) => ({ type: 't-col', classes: ['t-col', `t-span-${span}`] });
  const row = (...spans: number[]) => ({ type: 't-row', components: spans.map(col) });

  const blocks: Array<{ id: string; label: string; category: string; content: unknown }> = [
    {
      id: 't-section',
      label: 'Section',
      category: 'Layout',
      content: { type: 't-section', components: [{ type: 't-container', components: [row(12)] }] },
    },
    { id: 't-row-1', label: '1 column', category: 'Layout', content: row(12) },
    { id: 't-row-2', label: '2 columns', category: 'Layout', content: row(6, 6) },
    { id: 't-row-3', label: '3 columns', category: 'Layout', content: row(4, 4, 4) },
    { id: 't-row-4', label: '4 columns', category: 'Layout', content: row(3, 3, 3, 3) },
    { id: 't-row-1-2', label: '1/3 + 2/3', category: 'Layout', content: row(4, 8) },
    { id: 't-row-2-1', label: '2/3 + 1/3', category: 'Layout', content: row(8, 4) },
    { id: 't-spacer', label: 'Spacer', category: 'Layout', content: '<div class="t-spacer"></div>' },
    { id: 't-divider', label: 'Divider', category: 'Layout', content: '<hr class="t-divider">' },
    { id: 't-readmore', label: 'Read more', category: 'Layout', content: { type: 't-readmore' } },
    { id: 't-heading', label: 'Heading', category: 'Basic', content: { type: 't-heading', content: 'Heading' } },
    {
      id: 't-text',
      label: 'Text',
      category: 'Basic',
      content: { type: 'text', tagName: 'div', classes: ['t-text'], components: '<p>Type your text here.</p>' },
    },
    {
      id: 't-image',
      label: 'Image',
      category: 'Basic',
      content: { type: 'image', classes: ['t-image'], attributes: { alt: '', loading: 'lazy' }, activate: true },
    },
    {
      id: 't-button',
      label: 'Button',
      category: 'Basic',
      content: { type: 'link', classes: ['t-btn'], content: 'Button', attributes: { href: '#' } },
    },
  ];

  for (const b of blocks) {
    bm.add(b.id, {
      label: b.label,
      category: b.category,
      content: b.content as never,
      media: ICONS[b.id] ?? '',
    });
  }
}

const svg = (path: string) =>
  `<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5">${path}</svg>`;

const ICONS: Record<string, string> = {
  't-section': svg('<rect x="2" y="5" width="20" height="14" rx="1"/>'),
  't-row-1': svg('<rect x="3" y="6" width="18" height="12"/>'),
  't-row-2': svg('<rect x="3" y="6" width="8" height="12"/><rect x="13" y="6" width="8" height="12"/>'),
  't-row-3': svg('<rect x="2" y="6" width="6" height="12"/><rect x="9" y="6" width="6" height="12"/><rect x="16" y="6" width="6" height="12"/>'),
  't-row-4': svg('<rect x="1" y="6" width="5" height="12"/><rect x="7" y="6" width="4" height="12"/><rect x="13" y="6" width="4" height="12"/><rect x="18" y="6" width="5" height="12"/>'),
  't-row-1-2': svg('<rect x="3" y="6" width="5" height="12"/><rect x="10" y="6" width="11" height="12"/>'),
  't-row-2-1': svg('<rect x="3" y="6" width="11" height="12"/><rect x="16" y="6" width="5" height="12"/>'),
  't-spacer': svg('<path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4"/>'),
  't-divider': svg('<path d="M3 12h18"/>'),
  't-readmore': svg('<path d="M3 12h4M10 12h4M17 12h4"/><path d="M8 17l4 3 4-3"/>'),
  't-heading': svg('<path d="M6 4v16M18 4v16M6 12h12"/>'),
  't-text': svg('<path d="M4 6h16M4 10h16M4 14h16M4 18h10"/>'),
  't-image': svg('<rect x="3" y="5" width="18" height="14" rx="1"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-6-6-8 8"/>'),
  't-button': svg('<rect x="3" y="8" width="18" height="8" rx="4"/>'),
};
