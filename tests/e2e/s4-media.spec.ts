import { rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { deflateSync } from 'node:zlib';
import { adminLogin, articleIdFromUrl, newArticle, save, sql, waitForBuilder, withEditor } from './helpers';

/**
 * Spike S4 (docs/13): the media picker on com_media's API: browse, upload, insert with a site-relative
 * path and the image's size, displayed in the canvas and on the site.
 */
const run = Date.now().toString(36);

// The upload is test data: remove it from the lab's images folder afterwards.
const labImages = resolve(process.env.LAB_DIR ?? resolve(import.meta.dirname, '../../../joomla54-lab'), 'public/images');
test.afterAll(() => {
  for (const file of [`gjsbuilder-s4-${run}.png`, `gjsbuilder-s4-${run}-b.png`]) {
    rmSync(resolve(labImages, file), { force: true });
  }
});

/** A small solid-colour PNG, so the test needs no fixture files. */
function png(width: number, height: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const t = Buffer.from(type);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(Buffer.concat([t, data])));
    return Buffer.concat([len, t, data, sum]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x3c)]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

test.beforeEach(async ({ page }) => {
  await adminLogin(page);
});

test('pick and upload through com_media; relative src with size; shows in canvas and on site', async ({ page }) => {
  const name = `gjsbuilder-s4-${run}.png`;
  await newArticle(page, `S4 media ${run}`);
  await page.locator('gjsbuilder-editor').evaluate((el: any) => el.toggleFullscreen());

  await withEditor(page, (editor) => {
    const [img] = editor.addComponents({ type: 'image', attributes: { alt: 'Test image' } });
    editor.select(img);
    editor.runCommand('core:open-assets', { target: img });
  });

  const dialog = page.locator('dialog.gjsbuilder-media');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.gjsbuilder-media__item[data-path="local-images:/joomla_black.png"]')).toBeVisible();

  // The full Media Manager opens at the same folder, in a new tab; Refresh shows what changed there.
  await expect(dialog.locator('[data-manager]')).toHaveAttribute('href', 'index.php?option=com_media&path=local-images%3A%2F');
  await expect(dialog.locator('[data-manager]')).toHaveAttribute('target', '_blank');
  writeFileSync(resolve(labImages, `gjsbuilder-s4-${run}-b.png`), png(8, 8));
  await dialog.locator('[data-refresh]').click();
  await expect(dialog.locator(`.gjsbuilder-media__item[data-path="local-images:/gjsbuilder-s4-${run}-b.png"]`)).toBeVisible();

  await dialog.locator('.gjsbuilder-media__upload input').setInputFiles({ name, mimeType: 'image/png', buffer: png(64, 48) });
  const uploaded = dialog.locator(`.gjsbuilder-media__item[data-path="local-images:/${name}"]`);
  await expect(uploaded).toBeVisible();
  await uploaded.click();
  await expect(dialog).toHaveCount(0);

  const attrs = await withEditor(page, (editor) => editor.getWrapper().find('img')[0].getAttributes());
  expect(attrs).toMatchObject({ src: `images/${name}`, width: '64', height: '48', 'data-gjsbuilder-media': `local-images:/${name}` });

  const canvasWidth = await page.frameLocator('.gjs-frame').locator('img').evaluate((img: HTMLImageElement) =>
    img.complete ? img.naturalWidth : new Promise((r) => img.addEventListener('load', () => r(img.naturalWidth))),
  );
  expect(canvasWidth).toBe(64);

  await page.locator('gjsbuilder-editor').evaluate((el: any) => el.toggleFullscreen());
  await save(page);
  const id = articleIdFromUrl(page);
  const [[text]] = sql(`SELECT introtext FROM jos_content WHERE id = ${id}`);
  expect(text).toContain(`src="images/${name}"`);

  // Reopened in the builder, the stored relative src still displays (no placeholder).
  await waitForBuilder(page);
  const reloaded = await page.frameLocator('.gjs-frame').locator('img').evaluate((img: HTMLImageElement) =>
    img.complete ? img.naturalWidth : new Promise((r) => img.addEventListener('load', () => r(img.naturalWidth))),
  );
  expect(reloaded).toBe(64);

  await page.goto(`/index.php?option=com_content&view=article&id=${id}`);
  const siteWidth = await page.locator('.gjsbuilder-doc img').evaluate((img: HTMLImageElement) =>
    img.complete ? img.naturalWidth : new Promise((r) => img.addEventListener('load', () => r(img.naturalWidth))),
  );
  expect(siteWidth).toBe(64);
});
