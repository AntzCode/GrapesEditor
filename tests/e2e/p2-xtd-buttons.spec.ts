import { expect, test } from '@playwright/test';
import { adminLogin, articleIdFromUrl, newArticle, save, sql, withEditor } from './helpers';

/**
 * P2 (docs/13): Joomla's editors-xtd buttons under the builder insert through the decorator's
 * replaceSelection (S1 open question).
 */
const run = Date.now().toString(36);

test.beforeEach(async ({ page }) => {
  await adminLogin(page);
});

test('Read More, Module and Article buttons insert into the builder', async ({ page }) => {
  const [[moduleId, moduleTitle]] = sql(`SELECT id, title FROM jos_modules WHERE client_id = 0 AND published = 1 AND module = 'mod_custom' ORDER BY id DESC LIMIT 1`);
  const [[articleId, articleTitle]] = sql(`SELECT id, title FROM jos_content WHERE state = 1 ORDER BY id LIMIT 1`);

  await newArticle(page, `XTD ${run}`);
  await withEditor(page, (editor) => {
    editor.addComponents('<p>Intro paragraph</p>');
  });
  const canvas = page.frameLocator('.gjs-frame');

  // Read More: inserted once; a second press gets core's "already exists" alert.
  await page.getByRole('button', { name: 'Read More' }).click();
  await expect(canvas.locator('hr#system-readmore')).toHaveCount(1);
  await page.getByRole('button', { name: 'Read More' }).click();
  await expect(page.getByRole('dialog')).toContainText('already');
  await page.getByRole('dialog').getByRole('button', { name: /OK|Close/ }).click();
  await expect(canvas.locator('hr#system-readmore')).toHaveCount(1);

  // Module: the modal's {loadmoduleid N} becomes a module block with a preview.
  await page.getByRole('button', { name: 'Module', exact: true }).click();
  const modal = page.frameLocator('joomla-dialog iframe');
  await modal.locator('#filter_search').fill(`id:${moduleId}`);
  await modal.locator('#filter_search').press('Enter');
  await modal.locator(`[data-content-select][data-id="${moduleId}"]`).first().click();
  await expect(canvas.locator(`.gjsbuilder-module[data-gjsbuilder-module="${moduleId}"]`)).toHaveCount(1);
  const label = canvas.locator(`.gjsbuilder-module[data-gjsbuilder-module="${moduleId}"] .gjsbuilder-preview__label`);
  await expect(label).toContainText(moduleTitle);

  // Article: a link to the article, in its own paragraph.
  await page.getByRole('button', { name: 'Article', exact: true }).click();
  const articles = page.frameLocator('joomla-dialog iframe');
  await articles.locator('#filter_search').fill(`id:${articleId}`);
  await articles.locator('#filter_search').press('Enter');
  await articles.locator(`[data-content-select][data-id="${articleId}"]`).click();
  await expect(canvas.locator('p > a', { hasText: articleTitle })).toHaveCount(1);

  await save(page);
  const id = articleIdFromUrl(page);
  const [[intro, full]] = sql(`SELECT introtext, \`fulltext\` FROM jos_content WHERE id = ${id}`);
  expect(intro).toContain('Intro paragraph');
  expect(intro).not.toContain('{loadmoduleid');
  expect(full).toMatch(new RegExp(`<div[^>]*data-gjsbuilder-module="${moduleId}"[^>]*></div>`));
  expect(full).toMatch(new RegExp(`<a [^>]*href="[^"]*id=${articleId}[^"]*"[^>]*>${articleTitle}</a>`));
});
