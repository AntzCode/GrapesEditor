import { describe, expect, it } from 'vitest';
import { safeHref } from '../src/links';

describe('safeHref', () => {
  it.each([
    ['https://example.com/x', 'https://example.com/x'],
    ['mailto:a@example.com', 'mailto:a@example.com'],
    ['tel:+6421000000', 'tel:+6421000000'],
    ['index.php?Itemid=101', 'index.php?Itemid=101'],
    ['#contact', '#contact'],
    ['images/files/a.pdf', 'images/files/a.pdf'],
    ['relative/page', 'relative/page'],
    ['javascript:alert(1)', ''],
    [' JavaScript:alert(1)', ''],
    ['data:text/html,x', ''],
  ])('%s -> %s', (input, expected) => {
    expect(safeHref(input)).toBe(expected);
  });
});
