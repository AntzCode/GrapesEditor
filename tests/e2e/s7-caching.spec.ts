import { expect, test, type APIRequestContext } from '@playwright/test';
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { adminLogin, articleIdFromUrl, newArticle, save, sql, withEditor } from './helpers';

/**
 * Spike S7 (docs/13): Trellis output under Joomla caching. A cache hit skips onContentPrepare, so the
 * document CSS (an inline WebAsset style) and module output must come back from the cache.
 */
test.describe.configure({ mode: 'serial' });

const run = Date.now().toString(36);
const labDir = process.env.LAB_DIR ?? resolve(import.meta.dirname, '../../../joomla54-lab');
const configFile = resolve(labDir, 'public/configuration.php');
// Since Joomla 4 the site cache is JPATH_CACHE = administrator/cache too.
const cacheDir = resolve(labDir, 'public/administrator/cache');

/** Edits configuration.php, then waits out opcache.revalidate_freq (2 s in the lab) so PHP sees it. */
async function setCaching(level: 0 | 1 | 2): Promise<void> {
  chmodSync(configFile, 0o644);
  writeFileSync(configFile, readFileSync(configFile, 'utf8').replace(/public \$caching = \d;/, `public $caching = ${level};`));
  chmodSync(configFile, 0o444);
  await new Promise((r) => setTimeout(r, 3000));
}

/** Only the groups this spike creates; the rest (autoloader, media version) stays. */
function clearCache(): void {
  for (const group of ['com_content', 'page', 'com_modules', 'com_plugins', 'mod_custom']) {
    rmSync(resolve(cacheDir, group), { recursive: true, force: true });
  }
}

function setPageCache(enabled: boolean): void {
  sql(`UPDATE jos_extensions SET enabled = ${enabled ? 1 : 0} WHERE type = 'plugin' AND folder = 'system' AND element = 'cache'`);
}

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
    editor.addComponents({ type: 'trellis-module', attributes: { 'data-trellis-module': '${moduleId}', 'data-trellis-chrome': 'none', 'data-trellis-showtitle': 'inherit' } });
    const h = editor.getWrapper().find('h2')[0];
    editor.select(h);
    editor.getSelectedToStyle().addStyle({ color: 'rgb(0, 120, 0)' });
  `) as never);
  await page.locator('#jform_state').selectOption('1');
  await save(page);
  articleId = articleIdFromUrl(page);
  const [[uuid]] = sql(`SELECT uuid FROM jos_trellis_documents WHERE item_id = ${articleId} AND context = 'com_content.article'`);
  scope = `trellis-d-${uuid.replace(/-/g, '').slice(0, 8)}`;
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

function expectTrellisOutput(body: string, moduleText = `Module ${run}`): void {
  expect(body, 'document CSS').toMatch(new RegExp(`\\.${scope}[^{]*\\{[^}]*color:\\s*rgb\\(0,\\s*120,\\s*0\\)`));
  expect(body, 'module output').toContain(`<p class="s7-module">${moduleText}</p>`);
  expect(body, 'base stylesheet').toContain('plg_content_trellis/css/trellis');
}

test('no caching (baseline)', async ({ request }) => {
  await setCaching(0);
  clearCache();
  const [first, second] = await twoGuestHits(request);
  expectTrellisOutput(first);
  expectTrellisOutput(second, `Changed ${run}`);
});

test('conservative caching: the second hit comes from the com_content view cache', async ({ request }) => {
  await setCaching(1);
  clearCache();
  const bodies = await twoGuestHits(request);
  expect(existsSync(resolve(cacheDir, 'com_content')), 'view cache written').toBe(true);
  for (const body of bodies) {
    expectTrellisOutput(body);
  }
});

test('System - Page Cache: the second hit is the cached page', async ({ request }) => {
  await setCaching(1);
  setPageCache(true);
  clearCache();
  const bodies = await twoGuestHits(request);
  expect(existsSync(resolve(cacheDir, 'page')), 'page cache written').toBe(true);
  for (const body of bodies) {
    expectTrellisOutput(body);
  }
});
