import { expect, test } from '@playwright/test';
import { adminLogin, articleIdFromUrl, newArticle, save, sql, waitForBuilder, withEditor } from './helpers';

/** P1 (docs/13): the raw HTML block, gated by com_gjsbuilder "gjsbuilder.code" (default: Super Users). */
const run = Date.now().toString(36);
let articleId = 0;

test('a Super User adds and edits an HTML block', async ({ page }) => {
  await adminLogin(page);
  await newArticle(page, `HTML block ${run}`);
  await withEditor(page, (editor) => {
    editor.addComponents(editor.Blocks.get('t-html').get('content'));
    editor.select(editor.getWrapper().find('.t-html')[0]);
  });
  await withEditor(page, (editor) => editor.Panels.getButton('views', 'open-tm')?.set('active', true));
  await page.getByRole('button', { name: 'Edit HTML…' }).click();
  const dialog = page.locator('dialog.gjsbuilder-html-dialog');
  await dialog.locator('textarea').fill(`<table class="table"><tr><td>Cell ${run}</td></tr></table>`);
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(page.frameLocator('.gjs-frame').locator('.t-html td')).toHaveText(`Cell ${run}`);

  await save(page);
  articleId = articleIdFromUrl(page);
  const [[text]] = sql(`SELECT introtext FROM jos_content WHERE id = ${articleId}`);
  expect(text).toMatch(new RegExp(`<div class="t-html[^"]*"><table class="table"><tbody><tr><td>Cell ${run}</td></tr></tbody></table></div>`));

  // Reloaded: still one HTML block, its markup not split into editable parts.
  await page.reload();
  await waitForBuilder(page);
  const types = await withEditor(page, (editor) => editor.getWrapper().find('.t-html').map((c: any) => [c.get('type'), c.components().at(0).get('selectable')]));
  expect(types).toEqual([['t-html', false]]);
});

test('a Manager has no HTML block, and can open the page without editing the markup', async ({ page }) => {
  sql(`UPDATE jos_content SET checked_out = NULL, checked_out_time = NULL WHERE id = ${articleId}`);
  await adminLogin(page, 'manager');
  await page.goto(`/administrator/index.php?option=com_content&task=article.edit&id=${articleId}`);
  await waitForBuilder(page);
  const state = await withEditor(page, (editor) => ({
    block: !!editor.Blocks.get('t-html'),
    traits: editor.getWrapper().find('.t-html')[0].getTraits().length,
  }));
  expect(state).toEqual({ block: false, traits: 0 });
});
