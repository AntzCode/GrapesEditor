import { expect, test } from '@playwright/test';
import { adminLogin, articleIdFromUrl, newArticle, save, sql, waitForBuilder, withEditor } from './helpers';

/**
 * Spike S1 (docs/13): the editor provider round-trip.
 * Runs against the lab site; each test makes its own articles with a unique suffix.
 */
const run = Date.now().toString(36);

test.beforeEach(async ({ page }) => {
  await adminLogin(page);
});

async function buildSimplePage(page: import('@playwright/test').Page, withReadmore = false) {
  await withEditor(
    page,
    new Function(
      'editor',
      `
      const added = editor.addComponents(
        '<section class="t-section"><div class="t-container"><h2>Hello Trellis</h2><div class="t-text"><p>Intro text</p></div></div></section>'
      );
      ${withReadmore ? `editor.addComponents({ type: 't-readmore' }); editor.addComponents('<p class="full">Full text</p>');` : ''}
      const heading = editor.getWrapper().find('h2')[0];
      editor.select(heading);
      editor.getSelectedToStyle().addStyle({ color: 'rgb(200, 0, 0)' });
      return heading.getClasses();
    ` as string,
    ) as never,
  );
}

test('new article: saves HTML, project and scoped CSS; reloads from the project', async ({ page }) => {
  await newArticle(page, `S1 basic ${run}`);
  await buildSimplePage(page);
  await save(page);

  const id = articleIdFromUrl(page);
  expect(id).toBeGreaterThan(0);

  const [[introtext, fulltext]] = sql(`SELECT introtext, \`fulltext\` FROM jos_content WHERE id = ${id}`);
  const uuid = /data-trellis-doc="([0-9a-f-]{36})"/.exec(introtext)?.[1];
  expect(uuid, 'wrapper with uuid in stored text').toBeTruthy();
  expect(fulltext).toBe('');
  expect(introtext).not.toContain('<style');
  expect(introtext).not.toMatch(/ id="i/); // styling went to a class, not a generated id

  const [[itemId, css, hashLen]] = sql(
    `SELECT item_id, css, LENGTH(html_hash) FROM jos_trellis_documents WHERE uuid = '${uuid}'`,
  );
  expect(Number(itemId)).toBe(id);
  expect(hashLen).toBe('64');
  expect(css).toMatch(new RegExp(`^\\.trellis-d-${uuid!.replace(/-/g, '').slice(0, 8)} \\.t-[a-z0-9]+\\{color:rgb\\(200, 0, 0\\);?\\}`, 'm'));

  // After saving, the edit form is shown again: the editor must load the stored project (no drift notice).
  await waitForBuilder(page);
  await expect(page.locator('.trellis-editor__notice')).toHaveCount(0);
  const reloaded = await withEditor(page, (editor) => editor.getWrapper().find('h2')[0]?.getEl()?.textContent);
  expect(reloaded).toBe('Hello Trellis');

  // Site: the article shows with its scoped CSS.
  await page.goto(`/index.php?option=com_content&view=article&id=${id}`);
  const heading = page.locator(`.trellis-doc h2`);
  await expect(heading).toHaveText('Hello Trellis');
  await expect(heading).toHaveCSS('color', 'rgb(200, 0, 0)');
});

test('read more: intro and full text each get a complete wrapper', async ({ page }) => {
  await newArticle(page, `S1 readmore ${run}`);
  await buildSimplePage(page, true);
  await save(page);

  const id = articleIdFromUrl(page);
  const [[introtext, fulltext]] = sql(`SELECT introtext, \`fulltext\` FROM jos_content WHERE id = ${id}`);
  expect(introtext).toMatch(/^<div class="trellis-doc [^"]+" data-trellis-doc="[^"]+" data-trellis-part="intro">.*<\/div>$/s);
  expect(fulltext).toMatch(/^<div class="trellis-doc [^"]+" data-trellis-doc="[^"]+" data-trellis-part="full"><p class="full">Full text<\/p><\/div>$/s);

  // The editor reloads it as one document with the read more in place.
  await waitForBuilder(page);
  await expect(page.locator('.trellis-editor__notice')).toHaveCount(0);
  const types = await withEditor(page, (editor) => editor.getWrapper().components().map((c: any) => c.get('type')));
  expect(types).toContain('t-readmore');
});

test('save as copy: the copy forks its own document on its next save', async ({ page }) => {
  await newArticle(page, `S1 copy source ${run}`);
  await buildSimplePage(page);
  await save(page);
  const sourceId = articleIdFromUrl(page);
  const [[sourceText]] = sql(`SELECT introtext FROM jos_content WHERE id = ${sourceId}`);
  const sourceUuid = /data-trellis-doc="([0-9a-f-]{36})"/.exec(sourceText)![1];

  await waitForBuilder(page);
  await page.fill('#jform_title', `S1 copy ${run}`);
  await page.getByRole('button', { name: 'Toggle Dropdown' }).click();
  await Promise.all([page.waitForNavigation(), page.getByRole('button', { name: 'Save as Copy' }).click()]);

  const copyId = articleIdFromUrl(page);
  expect(copyId).not.toBe(sourceId);
  const [[copyText]] = sql(`SELECT introtext FROM jos_content WHERE id = ${copyId}`);
  const copyUuid = /data-trellis-doc="([0-9a-f-]{36})"/.exec(copyText)![1];
  expect(copyUuid, 'save as copy posts a fresh document').not.toBe(sourceUuid);

  // The source document still belongs to the source article.
  const [[owner]] = sql(`SELECT item_id FROM jos_trellis_documents WHERE uuid = '${sourceUuid}'`);
  expect(Number(owner)).toBe(sourceId);
});

test('drift: content changed outside the builder is rebuilt from HTML with a notice', async ({ page }) => {
  await newArticle(page, `S1 drift ${run}`);
  await buildSimplePage(page);
  await save(page);
  const id = articleIdFromUrl(page);

  sql(`UPDATE jos_content SET introtext = REPLACE(introtext, 'Intro text', 'Edited elsewhere') WHERE id = ${id}`);
  await page.goto(`/administrator/index.php?option=com_content&task=article.edit&id=${id}`);
  await waitForBuilder(page);

  await expect(page.locator('.trellis-editor__notice')).toBeVisible();
  const text = await withEditor(page, (editor) => editor.getHtml());
  expect(text).toContain('Edited elsewhere');
  // The old styles are carried over, unscoped, so the heading keeps its colour.
  const css = await withEditor(page, (editor) => editor.getCss());
  expect(css).toContain('color:rgb(200, 0, 0)');
});

test('failed server validation: the reloaded form keeps the builder project', async ({ page }) => {
  const alias = `s1-dup-${run}`;
  await newArticle(page, `S1 dup A ${run}`, alias);
  await buildSimplePage(page);
  await save(page);

  // A second article with the same alias in the same category fails on the server.
  await newArticle(page, `S1 dup B ${run}`, alias);
  await buildSimplePage(page);
  const before = await withEditor(page, (editor) => JSON.stringify(editor.getProjectData().styles));
  await save(page);

  await expect(page.locator('joomla-alert[type="danger"], .alert-danger').first()).toBeVisible();
  await waitForBuilder(page);
  await expect(page.locator('.trellis-editor__notice')).toHaveCount(0);
  const after = await withEditor(page, (editor) => JSON.stringify(editor.getProjectData().styles));
  expect(after).toBe(before);
});

test('version restore: old text finds its matching revision, so no drift', async ({ page }) => {
  await newArticle(page, `S1 versions ${run}`);
  await buildSimplePage(page);
  await save(page);
  const id = articleIdFromUrl(page);
  const [[v1]] = sql(`SELECT introtext FROM jos_content WHERE id = ${id}`);

  await waitForBuilder(page);
  await withEditor(page, (editor) => {
    editor.getWrapper().find('h2')[0].components('Second version');
  });
  await save(page);
  const [[v2]] = sql(`SELECT introtext FROM jos_content WHERE id = ${id}`);
  expect(v2).toContain('Second version');

  // What com_contenthistory's restore does to the article text.
  sql(`UPDATE jos_content SET introtext = ${JSON.stringify(v1)} WHERE id = ${id}`);
  await page.goto(`/administrator/index.php?option=com_content&task=article.edit&id=${id}`);
  await waitForBuilder(page);
  await expect(page.locator('.trellis-editor__notice')).toHaveCount(0);
  expect(await withEditor(page, (editor) => editor.getWrapper().find('h2')[0].getEl().textContent)).toBe('Hello Trellis');
});

test('blog view: two documents on one page each get their own scoped CSS', async ({ page }) => {
  const ids: number[] = [];
  for (const colour of ['rgb(200, 0, 0)', 'rgb(0, 120, 0)']) {
    await newArticle(page, `S1 blog ${colour} ${run}`);
    await withEditor(
      page,
      new Function('editor', `
        editor.addComponents('<h2>Blog ${colour} ${run}</h2>');
        editor.select(editor.getWrapper().find('h2')[0]);
        editor.getSelectedToStyle().addStyle({ color: '${colour}' });
      `) as never,
    );
    await save(page);
    ids.push(articleIdFromUrl(page));
  }
  sql(`UPDATE jos_content SET featured = 1 WHERE id IN (${ids.join(',')})`);
  sql(`INSERT IGNORE INTO jos_content_frontpage (content_id, ordering) VALUES (${ids[0]}, 0), (${ids[1]}, 0)`);

  await page.goto('/index.php?option=com_content&view=featured');
  await expect(page.locator('.trellis-doc h2', { hasText: `Blog rgb(200, 0, 0) ${run}` })).toHaveCSS('color', 'rgb(200, 0, 0)');
  await expect(page.locator('.trellis-doc h2', { hasText: `Blog rgb(0, 120, 0) ${run}` })).toHaveCSS('color', 'rgb(0, 120, 0)');
});

test('fullscreen: the builder saves with its own button and comes back fullscreen', async ({ page }) => {
  await newArticle(page, `S1 fullscreen ${run}`);
  await page.locator('trellis-editor').evaluate((el: any) => el.toggleFullscreen());
  await buildSimplePage(page);
  await Promise.all([page.waitForNavigation(), page.locator('.gjs-pn-trellis-actions .trellis-action', { hasText: /^Save$/ }).click()]);
  expect(articleIdFromUrl(page)).toBeGreaterThan(0);
  await waitForBuilder(page);
  await expect(page.locator('trellis-editor')).toHaveClass(/trellis-editor--fullscreen/);
  await page.locator('trellis-editor').evaluate((el: any) => el.toggleFullscreen());
});

test('fullscreen: an invalid form leaves fullscreen; Save & Close does not carry it to the next article', async ({ page }) => {
  await newArticle(page, `S1 fs-invalid ${run}`);
  await page.locator('#jform_title').fill('');
  await page.locator('trellis-editor').evaluate((el: any) => el.toggleFullscreen());
  await page.locator('.gjs-pn-trellis-actions .trellis-action', { hasText: /^Save$/ }).click();
  await expect(page.locator('trellis-editor')).not.toHaveClass(/trellis-editor--fullscreen/);
  await expect(page.locator('#jform_title')).toHaveClass(/invalid/);

  await page.locator('#jform_title').fill(`S1 fs-close ${run}`);
  await page.locator('trellis-editor').evaluate((el: any) => el.toggleFullscreen());
  await buildSimplePage(page);
  await Promise.all([page.waitForURL(/view=articles/), page.locator('.gjs-pn-trellis-actions .trellis-action', { hasText: 'Save & Close' }).click()]);

  await newArticle(page, `S1 fs-next ${run}`);
  await expect(page.locator('trellis-editor')).not.toHaveClass(/trellis-editor--fullscreen/);
});

test('outside fullscreen the canvas and panels are visible and usable', async ({ page }) => {
  await newArticle(page, `S1 inline ${run}`);
  await withEditor(page, (editor) => {
    editor.addComponents('<p class="inline-check">Visible inline</p>');
  });
  const frame = (await page.locator('.gjs-frame').boundingBox())!;
  expect(frame.height).toBeGreaterThan(400);
  await expect(page.frameLocator('.gjs-frame').locator('p.inline-check')).toBeVisible();
  await page.locator('.gjs-pn-btn.fa-th-large').click();
  await expect(page.locator('.gjs-block', { hasText: 'Section' })).toBeVisible();
});

test('style panel: one side of margin, padding or radius is set and cleared on its own', async ({ page }) => {
  await newArticle(page, `S1 sides ${run}`);
  await withEditor(page, (editor) => {
    editor.addComponents('<p>Sides</p>');
    editor.select(editor.getWrapper().find('p')[0]);
    editor.Panels.getButton('views', 'open-sm')?.set('active', true);
    editor.StyleManager.getSector('dimension')?.setOpen(true);
    editor.StyleManager.getSector('decorations')?.setOpen(true);
  });
  const css = () => withEditor(page, (editor) => editor.getCss({ avoidProtected: true }) as string);

  for (const side of ['margin-bottom', 'padding-left', 'border-top-left-radius']) {
    const input = page.locator(`.gjs-sm-property__${side} input`).first();
    await input.fill('0');
    await input.press('Tab');
    const set = await css();
    expect(set).toContain(`${side}:0px`);
    expect(set, 'the other sides stay unset').not.toMatch(/(margin|padding|border-radius):/);
    await input.fill('');
    await input.press('Tab');
    expect(await css()).not.toContain(side);
    await expect(input).toHaveValue('');
  }

  // A shorthand stored before this change still shows per side.
  const values = await withEditor(page, (editor) => {
    editor.getSelectedToStyle().setStyle({ margin: '1px 2px 3px 4px' });
    editor.StyleManager.select(editor.getSelected());
    return editor.StyleManager.getProperty('dimension', 'margin').getValues({ byName: true });
  });
  expect(values).toMatchObject({ 'margin-top': '1px', 'margin-right': '2px', 'margin-bottom': '3px', 'margin-left': '4px' });
});
