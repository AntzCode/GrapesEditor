/**
 * Pure helpers for the stored document format (see docs/02-architecture.md, "Stored content format").
 * No GrapesJS or DOM dependencies, so they are unit-tested in Node.
 */

export const READMORE_HTML = '<hr id="system-readmore">';

/** Same pattern Joomla's ArticleModel splits intro and full text on. */
export const READMORE_PATTERN = /<hr\s+id=("|')system-readmore("|')\s*\/*>/i;

/** Class that scopes a document's CSS. Must match CssSanitiser::scopeClass() in PHP. */
export function scopeClass(uuid: string): string {
  return 'gjsbuilder-d-' + uuid.toLowerCase().replace(/[^0-9a-f]/g, '').slice(0, 8);
}

export function newUuid(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // randomUUID needs a secure context; plain-http dev sites don't have one.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Wrap exported parts (intro, and full text when there is a read more) in document wrappers. */
export function wrapParts(parts: string[], uuid: string): string {
  const cls = scopeClass(uuid);
  const open = (part?: string) =>
    `<div class="gjsbuilder-doc ${cls}" data-gjsbuilder-doc="${uuid}"${part ? ` data-gjsbuilder-part="${part}"` : ''}>`;

  if (parts.length < 2) {
    return `${open()}${parts[0] ?? ''}</div>`;
  }
  return `${open('intro')}${parts[0]}</div>${READMORE_HTML}${open('full')}${parts[1]}</div>`;
}

/**
 * Prefix every selector of a rule with the document scope. The canvas body maps to the scope itself.
 * Mirrors CssSanitiser::scopeSelector() in PHP, which re-checks everything server-side.
 */
export function scopeSelectors(selectors: string, scope: string): string {
  return selectors
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      if (/^(body|html|:root|#wrapper)$/i.test(s)) {
        return scope;
      }
      const rest = s.replace(/^(body|html|:root|#wrapper)\b\s*/i, '');
      return `${scope} ${rest}`;
    })
    .join(',');
}

export interface RuleParts {
  selectors: string;
  body: string;
  atRule: string;
}

/** Build scoped CSS from rule parts, keeping rule order and wrapping at-rules per rule. */
export function buildScopedCss(rules: RuleParts[], uuid: string): string {
  const scope = '.' + scopeClass(uuid);
  return rules
    .filter((r) => r.selectors.trim() && r.body.trim())
    .map((r) => {
      const css = `${scopeSelectors(r.selectors, scope)}{${r.body.trim()}}`;
      return r.atRule ? `${r.atRule}{${css}}` : css;
    })
    .join('\n');
}

/** Remove a document scope from stored CSS, to load it back into the editor. */
export function unscopeCss(css: string, uuid: string): string {
  const scope = '.' + scopeClass(uuid);
  return css.split(scope + ' ').join('').split(scope).join('body');
}

/**
 * Turn boolean attribute values into name="name": Joomla's text filter drops valueless attributes
 * (spike S6), so `controls` would be lost for filtered users.
 */
export function explicitBooleans(attrs: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(attrs)) {
    if (v === true || v === '') {
      out[k] = BOOLEAN_ATTRIBUTES.has(k) ? k : v;
    } else if (v !== false && v !== null && v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

const BOOLEAN_ATTRIBUTES = new Set([
  'allowfullscreen', 'async', 'autofocus', 'autoplay', 'checked', 'controls', 'default', 'defer', 'disabled',
  'formnovalidate', 'hidden', 'inert', 'ismap', 'loop', 'multiple', 'muted', 'nomodule', 'novalidate', 'open',
  'playsinline', 'readonly', 'required', 'reversed', 'selected',
]);
