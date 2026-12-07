import { expect, test, type APIRequestContext } from '@playwright/test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { adminLogin, articleIdFromUrl, cacheDir, clearCache, newArticle, save, setCaching, setPageCache, sql, withEditor } from './helpers';

/**
 * Spike S7 (docs/13): Grapes Builder output under Joomla caching. A cache hit skips onContentPrepare, so the
 * document CSS (an inline WebAsset style) and module output must come back from the cache.
 */
test.describe.configure({ mode: 'serial' });

const run = Date.now().toString(36);
let articleId = 0;
let moduleId = '';
let scope = '';

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await adminLogin(page);
  sql(`INSERT INTO jos_modules (title, note, content, ordering, position, published, module, access, showtitle, params, client_id, language)
       VALUES ('S7 module ${run}', '', '<p class="s7-module">Module ${run}</p>', 1, '', 1, 'mod_custom', 1, 0, '{"prepare_content":"0"}', 0, '*')`);
  [[moduleId]] = sql(`SELECT id FROM jos_modules WHERE title = 'S7 module ${run}'`);

  await newArticle(page, `S7 cache ${run}`);
  await withEditor(page, new Function('editor', `
    editor.addComponents('<h2 class="s7-heading">Cached ${run}</h2>');
    editor.addComponents({ type: 'gjsbuilder-module', attributes: { 'data-gjsbuilder-module': '${moduleId}', 'data-gjsbuilder-chrome': 'none', 'data-gjsbuilder-showtitle': 'inherit' } });
    const h = editor.getWrapper().find('h2')[0];
    editor.select(h);
    editor.getSelectedToStyle().addStyle({ color: 'rgb(0, 120, 0)' });
  `) as never);
  await page.locator('#jform_state').selectOption('1');
  await save(page);
  articleId = articleIdFromUrl(page);
  const [[uuid]] = sql(`SELECT uuid FROM jos_gjsbuilder_documents WHERE item_id = ${articleId} AND context = 'com_content.article'`);
  scope = `gjsbuilder-d-${uuid.replace(/-/g, '').slice(0, 8)}`;
  await page.close();
});

test.afterAll(async () => {
  await setCaching(0);
  setPageCache(false);
  clearCache();
});

function setModuleText(text: string): void {
  sql(`UPDATE jos_modules SET content = '<p class="s7-module">${text}</p>' WHERE id = ${moduleId}`);
}

/**
 * Two guest requests (the request fixture has no admin cookies). Between them the module's content
 * changes in the database, so a second response that still shows the old text came from the cache.
 */
async function twoGuestHits(request: APIRequestContext): Promise<string[]> {
  const bodies: string[] = [];
  setModuleText(`Module ${run}`);
  for (let i = 0; i < 2; i++) {
    if (i === 1) {
      setModuleText(`Changed ${run}`);
    }
    const res = await request.get(`/index.php?option=com_content&view=article&id=${articleId}`, { headers: { Cookie: '' } });
    expect(res.status()).toBe(200);
    bodies.push(await res.text());
  }
  return bodies;
}

function expectGjsBuilderOutput(body: string, moduleText = `Module ${run}`): void {
  expect(body, 'document CSS').toMatch(new RegExp(`\\.${scope}[^{]*\\{[^}]*color:\\s*rgb\\(0,\\s*120,\\s*0\\)`));
  expect(body, 'module output').toContain(`<p class="s7-module">${moduleText}</p>`);
  expect(body, 'base stylesheet').toContain('plg_content_gjsbuilder/css/gjsbuilder');
}

test('no caching (baseline)', async ({ request }) => {
  await setCaching(0);
  clearCache();
  const [first, second] = await twoGuestHits(request);
  expectGjsBuilderOutput(first);
  expectGjsBuilderOutput(second, `Changed ${run}`);
});

test('conservative caching: the second hit comes from the com_content view cache', async ({ request }) => {
  await setCaching(1);
  clearCache();
  const bodies = await twoGuestHits(request);
  expect(existsSync(resolve(cacheDir, 'com_content')), 'view cache written').toBe(true);
  for (const body of bodies) {
    expectGjsBuilderOutput(body);
  }
});

test('System - Page Cache: the second hit is the cached page', async ({ request }) => {
  await setCaching(1);
  setPageCache(true);
  clearCache();
  const bodies = await twoGuestHits(request);
  expect(existsSync(resolve(cacheDir, 'page')), 'page cache written').toBe(true);
  for (const body of bodies) {
    expectGjsBuilderOutput(body);
  }
});
