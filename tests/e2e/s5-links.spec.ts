import { expect, test, type Page } from '@playwright/test';
import { adminLogin, articleIdFromUrl, newArticle, save, sql, withEditor } from './helpers';

/**
 * Spike S5 (docs/13): links picked from Joomla's own menu item and article modals, stored non-SEF and
 * routed by plg_system_sef on output.
 */
const run = Date.now().toString(36);

test.beforeEach(async ({ page }) => {
  await adminLogin(page);
});

async function selectLink(page: Page, index: number) {
  await withEditor(page, new Function('editor', `editor.select(editor.getWrapper().find('a')[${index}]);`) as never);
  // Traits live in the settings panel.
  await page.locator('.gjs-pn-btn.fa-cog').click();
  await expect(page.locator('.gjsbuilder-link-trait')).toBeVisible();
}

test('menu item and article links via the core modals, SEF on the site', async ({ page }) => {
  const [[homeId]] = sql(`SELECT id FROM jos_menu WHERE home = 1 AND client_id = 0 AND published = 1 LIMIT 1`);
  const [[targetId, targetTitle]] = sql(`SELECT id, title FROM jos_content WHERE state = 1 ORDER BY id LIMIT 1`);

  await newArticle(page, `S5 links ${run}`);
  await page.locator('gjsbuilder-editor').evaluate((el: any) => el.toggleFullscreen());
  await withEditor(page, (editor) => {
    editor.addComponents('<p><a class="t-btn" href="#">To home</a> <a href="#">To article</a></p>');
  });

  // Menu item
  await selectLink(page, 0);
  await page.locator('.gjsbuilder-link-trait button[data-kind="menu"]').click();
  const menuFrame = page.frameLocator('.gjsbuilder-dialog__frame');
  await menuFrame.locator(`[data-content-select][data-id="${homeId}"]`).click();
  await expect(page.locator('.gjsbuilder-dialog')).toHaveCount(0);
  await expect(page.locator('.gjsbuilder-link-trait__picked')).toContainText('Menu item: ');

  // Article
  await selectLink(page, 1);
  await page.locator('.gjsbuilder-link-trait button[data-kind="article"]').click();
  const articleFrame = page.frameLocator('.gjsbuilder-dialog__frame');
  await articleFrame.locator('#filter_search').fill(`id:${targetId}`);
  await articleFrame.locator('#filter_search').press('Enter');
  await articleFrame.locator(`[data-content-select][data-id="${targetId}"]`).click();
  await expect(page.locator('.gjsbuilder-link-trait__picked')).toContainText(`Article: ${targetTitle}`);

  const attrs = await withEditor(page, (editor) => editor.getWrapper().find('a').map((a: any) => a.getAttributes()));
  expect(attrs[0]).toMatchObject({ href: `index.php?Itemid=${homeId}`, 'data-gjsbuilder-link': `menu:${homeId}` });
  expect(attrs[1].href).toMatch(new RegExp(`^index\\.php\\?option=com_content&view=article&id=${targetId}`));
  expect(attrs[1]['data-gjsbuilder-link']).toBe(`article:${targetId}`);

  await page.locator('gjsbuilder-editor').evaluate((el: any) => el.toggleFullscreen());
  await save(page);
  const id = articleIdFromUrl(page);
  const [[text]] = sql(`SELECT introtext FROM jos_content WHERE id = ${id}`);
  expect(text).toContain(`href="index.php?Itemid=${homeId}"`);

  await page.goto(`/index.php?option=com_content&view=article&id=${id}`);
  const hrefs = await page.locator('.gjsbuilder-doc a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  // plg_system_sef routed both: no non-SEF query strings left.
  for (const href of hrefs) {
    expect(href).not.toContain('index.php?');
  }
  await page.locator('.gjsbuilder-doc a', { hasText: 'To article' }).click();
  // Core's SEF route for an article without a menu item: /component/content/article/<alias>?catid=N
  await expect(page).toHaveURL(/\/article\//);
  await expect(page.locator('.item-page')).toBeVisible();
});
