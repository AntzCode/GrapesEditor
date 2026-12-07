import { expect, test, type Page } from '@playwright/test';
import { adminLogin, articleIdFromUrl, newArticle, save, sql, withEditor } from './helpers';

/**
 * Spike S2 (docs/13): module blocks. Modules render by id with a chosen chrome, ignoring menu assignment,
 * and the canvas shows a preview rendered by the site application.
 */
const run = Date.now().toString(36);

/** A site mod_custom module with no menu assignment ("No pages") and no position. */
function customModule(title: string, html: string, access = 1): number {
  sql(`INSERT INTO jos_modules (title, note, content, ordering, position, published, module, access, showtitle, params, client_id, language)
       VALUES ('${title}', '', '${html}', 1, '', 1, 'mod_custom', ${access}, 1, '{"prepare_content":"0"}', 0, '*')`);
  const [[id]] = sql(`SELECT id FROM jos_modules WHERE title = '${title}' ORDER BY id DESC LIMIT 1`);
  return Number(id);
}

async function addModule(page: Page, id: number, chrome = 'none') {
  await withEditor(
    page,
    new Function('editor', `
      editor.addComponents({ type: 'gjsbuilder-module', attributes: {
        'data-gjsbuilder-module': '${id}', 'data-gjsbuilder-chrome': '${chrome}', 'data-gjsbuilder-showtitle': 'inherit' } });
    `) as never,
  );
}

const canvas = (page: Page) => page.frameLocator('.gjs-frame');

test.beforeEach(async ({ page }) => {
  await adminLogin(page);
});

test('unassigned module: listed, previewed in the canvas, rendered on the site', async ({ page }) => {
  const id = customModule(`S2 custom ${run}`, `<p class="s2-body">Embedded S2 content ${run}</p>`);
  await newArticle(page, `S2 module ${run}`);

  const blockIds = await withEditor(page, (editor) => editor.Blocks.getAll().map((b: any) => b.getId()));
  expect(blockIds).toContain(`gjsbuilder-module-${id}`);

  await addModule(page, id, 'card');
  await expect(canvas(page).locator('.gjsbuilder-module .s2-body')).toHaveText(`Embedded S2 content ${run}`);

  await save(page);
  const articleId = articleIdFromUrl(page);
  const [[text]] = sql(`SELECT introtext FROM jos_content WHERE id = ${articleId}`);
  const placeholder = new RegExp(`<div [^>]*data-gjsbuilder-module="${id}"[^>]*></div>`).exec(text)?.[0] ?? '';
  expect(placeholder, 'empty placeholder in stored text').toContain('data-gjsbuilder-chrome="card"');
  expect(placeholder).toContain('class="gjsbuilder-module');

  await page.goto(`/index.php?option=com_content&view=article&id=${articleId}`);
  const placed = page.locator(`.gjsbuilder-doc [data-gjsbuilder-module="${id}"]`);
  await expect(placed.locator('.s2-body')).toHaveText(`Embedded S2 content ${run}`);
  await expect(placed.locator('.card')).toHaveCount(1); // Cassiopeia's card chrome
  await expect(placed.locator('.card-header')).toHaveText(`S2 custom ${run}`);
});

test('access levels: a Registered module previews for the editor but not for guests', async ({ page, browser }) => {
  const id = customModule(`S2 registered ${run}`, `<p class="s2-reg">Members only ${run}</p>`, 2);
  await newArticle(page, `S2 registered ${run}`);
  await addModule(page, id);
  await expect(canvas(page).locator('.s2-reg')).toHaveText(`Members only ${run}`);
  await save(page);
  const articleId = articleIdFromUrl(page);

  const guest = await browser.newPage({ ignoreHTTPSErrors: true });
  await guest.goto(`/index.php?option=com_content&view=article&id=${articleId}`);
  await expect(guest.locator(`.gjsbuilder-doc [data-gjsbuilder-module="${id}"]`)).toHaveCount(1);
  await expect(guest.locator('.s2-reg')).toHaveCount(0);
  await guest.close();
});

test('module position: renders the modules assigned to it', async ({ page }) => {
  await newArticle(page, `S2 position ${run}`);
  await withEditor(page, (editor) => {
    editor.addComponents({ type: 'gjsbuilder-position', attributes: { 'data-gjsbuilder-position': 'sidebar-right', 'data-gjsbuilder-chrome': 'none' } });
  });
  // The lab's Main Menu module sits in sidebar-right on all pages.
  await expect(canvas(page).locator('.gjsbuilder-position .mod-menu')).toHaveCount(1);
  await save(page);

  await page.goto(`/index.php?option=com_content&view=article&id=${articleIdFromUrl(page)}`);
  await expect(page.locator('.gjsbuilder-doc .gjsbuilder-position .mod-menu')).toHaveCount(1);
});

test('preview endpoint rejects forged tokens', async ({ request }) => {
  const res = await request.post('/index.php?option=com_gjsbuilder&task=preview.render&format=json', {
    form: { token: 'eyJ0eXBlIjoibW9kdWxlIn0.forged' },
  });
  expect(res.status()).toBe(403);
});

test('drag and drop: a module tile dropped on the canvas becomes a module placement', async ({ page }) => {
  const id = customModule(`S2 drag ${run}`, `<p class="s2-drag">Dragged ${run}</p>`);
  await newArticle(page, `S2 drag ${run}`);
  await page.locator('gjsbuilder-editor').evaluate((el: any) => el.toggleFullscreen());
  await page.locator('.gjs-pn-btn.fa-th-large').click();

  const tile = page.locator(`.gjs-block[title^="S2 drag ${run}"]`);
  await tile.scrollIntoViewIfNeeded();
  const from = (await tile.boundingBox())!;
  const frame = (await page.locator('.gjs-frame').boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(frame.x + 30 * i, frame.y + 10 * i, { steps: 2 });
  }
  await page.mouse.up();

  await expect(canvas(page).locator('.s2-drag')).toHaveText(`Dragged ${run}`);
  const placed = await withEditor(page, (editor) =>
    editor.getWrapper().find('[data-gjsbuilder-module]').map((c: any) => c.getAttributes()['data-gjsbuilder-module']),
  );
  expect(placed).toEqual([String(id)]);
});
