import { expect, test, type Frame, type Locator, type Page } from '@playwright/test';
import { adminLogin, articleIdFromUrl, newArticle, save, sql, withEditor } from './helpers';

/**
 * S3 (docs/13): how close the canvas comes to the site with the discovered template CSS. The same document is
 * measured in both: computed typography and colours, and sizes relative to the document's width (the canvas
 * and the site's content column differ in width). Screenshots go to docs/spikes/img when S3_SHOTS=1.
 */
const run = Date.now().toString(36);
const PROPS = ['font-family', 'font-size', 'font-weight', 'line-height', 'color', 'background-color', 'border-radius', 'padding-top', 'padding-left', 'margin-bottom', 'text-align'];
const ELEMENTS: Record<string, string> = {
  heading: 'h2',
  paragraph: '.t-text p',
  'column 1 (1/3)': '.t-row > .t-col:nth-child(1)',
  'column 2 (2/3)': '.t-row > .t-col:nth-child(2)',
  image: 'img',
  button: '.t-btn',
  'form label': '.gjsbuilder-form label.form-label',
  'form input': '.gjsbuilder-form input.form-control',
  'form button': '.gjsbuilder-form button[type="submit"]',
};

type Measure = Record<string, Record<string, string | number>>;

async function measure(root: Locator): Promise<Measure> {
  return root.evaluate((doc, { elements, props }) => {
    // Proportions against the section's container: present in both, unlike the canvas body's padding.
    const width = doc.querySelector('.t-container')!.getBoundingClientRect().width;
    const out: Record<string, Record<string, string | number>> = {};
    for (const [name, sel] of Object.entries(elements)) {
      const el = doc.querySelector(sel);
      if (!el) {
        out[name] = { missing: 1 };
        continue;
      }
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      out[name] = Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
      // Form parts sit outside the section: their width is relative to the form.
      const base = el.closest('.gjsbuilder-form') ? el.closest('form')!.getBoundingClientRect().width : width;
      // Content-sized elements (images, buttons) keep their own width; layout elements fill a share.
      if (/^(IMG|A|BUTTON)$/.test(el.tagName)) {
        out[name]['width px'] = Math.round(r.width);
      } else {
        out[name]['width %'] = Math.round((r.width / base) * 1000) / 10;
      }
    }
    return out;
  }, { elements: ELEMENTS, props: PROPS });
}

test('canvas vs site: typography, colours and proportions match', async ({ page, browser }) => {
  const [[formId]] = sql(`SELECT id FROM jos_gjsbuilder_forms WHERE state = 1 AND access = 1 ORDER BY id LIMIT 1`);
  await adminLogin(page);
  await newArticle(page, `S3 fidelity ${run}`);
  await withEditor(page, new Function('editor', `
    editor.addComponents(
      '<section class="t-section"><div class="t-container">' +
      '<h2>Canvas fidelity</h2><div class="t-text"><p>Paragraph text in the template\\'s body font.</p></div>' +
      '<div class="t-row"><div class="t-col t-span-4"><img class="t-image" src="images/joomla_black.png" alt="Logo"></div>' +
      '<div class="t-col t-span-8"><a class="t-btn" href="#">Button</a></div></div>' +
      '</div></section>'
    );
    editor.addComponents({ type: 'gjsbuilder-form', attributes: { 'data-gjsbuilder-form': '${formId}' } });
    const h = editor.getWrapper().find('h2')[0];
    editor.select(h);
    editor.getSelectedToStyle().addStyle({ color: 'rgb(0, 90, 60)', 'text-align': 'center' });
    editor.select(null);
  `) as never);
  const frame = page.frameLocator('.gjs-frame');
  await expect(frame.locator('.gjsbuilder-form form label').first()).toBeVisible();
  await page.locator('gjsbuilder-editor').evaluate((el: any) => el.toggleFullscreen());
  await page.waitForTimeout(500);
  const canvasWidth = (await page.locator('.gjs-frame').boundingBox())!.width;
  const canvas = await measure(frame.locator('body'));
  if (process.env.S3_SHOTS) {
    await page.locator('.gjs-frame').screenshot({ path: 'docs/spikes/img/s3-canvas.png' });
  }
  await page.locator('gjsbuilder-editor').evaluate((el: any) => el.toggleFullscreen());
  await save(page);
  const id = articleIdFromUrl(page);

  // The site at a viewport whose content column is about as wide as the canvas.
  const context = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: test.info().project.use.baseURL, viewport: { width: Math.round(canvasWidth) + 80, height: 1000 } });
  const guest = await context.newPage();
  await guest.goto(`/index.php?option=com_content&view=article&id=${id}`);
  const site = await measure(guest.locator('.gjsbuilder-doc'));
  if (process.env.S3_SHOTS) {
    await guest.locator('.gjsbuilder-doc').screenshot({ path: 'docs/spikes/img/s3-site.png' });
  }
  await context.close();

  const gaps: string[] = [];
  for (const name of Object.keys(ELEMENTS)) {
    for (const [prop, value] of Object.entries(site[name])) {
      const c = canvas[name][prop];
      const close = typeof value === 'number' && typeof c === 'number' ? Math.abs(value - c) <= 3 : value === c;
      if (!close) {
        gaps.push(`${name} ${prop}: canvas ${c} | site ${value}`);
      }
    }
  }
  sql(`UPDATE jos_content SET state = -2 WHERE id = ${id}`);
  console.log('S3 GAPS\n' + (gaps.join('\n') || 'none'));
  expect(gaps).toEqual([]);
  expect(site['column 1 (1/3)']['width %']).toBeLessThan(40);
});
