import { describe, expect, it } from 'vitest';
import { buildScopedCss, explicitBooleans, newUuid, scopeClass, unscopeCss, wrapParts } from '../src/document';

const uuid = '7f3a9c2e-1111-2222-3333-444455556666';

describe('scopeClass', () => {
  it('uses the first 8 hex digits, like the PHP sanitiser', () => {
    expect(scopeClass(uuid)).toBe('gjsbuilder-d-7f3a9c2e');
  });
});

describe('wrapParts', () => {
  it('wraps a single part', () => {
    expect(wrapParts(['<p>x</p>'], uuid)).toBe(
      `<div class="gjsbuilder-doc gjsbuilder-d-7f3a9c2e" data-gjsbuilder-doc="${uuid}"><p>x</p></div>`,
    );
  });

  it('wraps intro and full text separately around the readmore', () => {
    const html = wrapParts(['<p>a</p>', '<p>b</p>'], uuid);
    expect(html).toContain('data-gjsbuilder-part="intro"><p>a</p></div><hr id="system-readmore"><div');
    expect(html).toContain('data-gjsbuilder-part="full"><p>b</p></div>');
  });
});

describe('buildScopedCss', () => {
  it('scopes selectors, maps body to the scope and keeps media queries', () => {
    const css = buildScopedCss(
      [
        { selectors: '.a, .b:hover', body: 'color:red;', atRule: '' },
        { selectors: 'body', body: 'margin:0;', atRule: '' },
        { selectors: '.a', body: 'display:none;', atRule: '@media (max-width: 767.98px)' },
        { selectors: '.empty', body: '', atRule: '' },
      ],
      uuid,
    );
    expect(css).toBe(
      '.gjsbuilder-d-7f3a9c2e .a,.gjsbuilder-d-7f3a9c2e .b:hover{color:red;}\n' +
        '.gjsbuilder-d-7f3a9c2e{margin:0;}\n' +
        '@media (max-width: 767.98px){.gjsbuilder-d-7f3a9c2e .a{display:none;}}',
    );
  });

  it('round-trips through unscopeCss', () => {
    const css = buildScopedCss([{ selectors: '.a', body: 'color:red;', atRule: '' }], uuid);
    expect(unscopeCss(css, uuid)).toBe('.a{color:red;}');
  });
});

describe('explicitBooleans', () => {
  it('gives boolean attributes a value and drops false ones', () => {
    expect(explicitBooleans({ controls: true, muted: '', hidden: false, src: 'a.mp4' })).toEqual({
      controls: 'controls',
      muted: 'muted',
      src: 'a.mp4',
    });
  });
});

describe('newUuid', () => {
  it('returns a v4 UUID', () => {
    expect(newUuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
