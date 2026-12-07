import { expect, test } from '@playwright/test';
import { adminLogin, articleIdFromUrl, newArticle, save, sql, sqlString, waitForBuilder, withEditor } from './helpers';

/**
 * E6 / risk R1 (docs/13, docs/10): a page built and saved by an account subject to Joomla's text filter.
 * Manager is the first group with administrator access, and it gets the "default forbidden list", the
 * same filter as Author and Editor (S6).
 */
const run = Date.now().toString(36);

test('a Manager (filtered) builds and saves a page: markers, links, styles, modules and forms survive', async ({ page, browser }) => {
  const [[moduleId]] = sql(`SELECT id FROM jos_modules WHERE client_id = 0 AND published = 1 AND module = 'mod_custom' ORDER BY id DESC LIMIT 1`);
  // Its own published form, so the test doesn't depend on what other specs left in the database.
  const schema = { version: 1, fields: [{ name: 'email', type: 'email', label: 'Email', required: true }, { name: 'send', type: 'submit', label: 'Send' }] };
  sql(`INSERT INTO jos_gjsbuilder_forms (uuid, title, alias, state, language, access, schema_json, schema_version, layout_html, settings_json, created, created_by)
       VALUES (UUID(), ${sqlString(`E6 form ${run}`)}, ${sqlString(`e6-form-${run}`)}, 1, '*', 1, ${sqlString(JSON.stringify(schema))}, 1,
               '<div data-gjsbuilder-field="email"></div><div data-gjsbuilder-field="send"></div>', '{}', NOW(), 0)`);
  const [[formId]] = sql(`SELECT id FROM jos_gjsbuilder_forms WHERE alias = ${sqlString(`e6-form-${run}`)}`);
  const [[menuId]] = sql(`SELECT id FROM jos_menu WHERE home = 1 AND client_id = 0 LIMIT 1`);

  await adminLogin(page, 'manager');
  await newArticle(page, `E6 filtered ${run}`);
  await withEditor(page, new Function('editor', `
    editor.addComponents(
      '<section class="t-section"><div class="t-container">' +
        '<h2>Filtered ${run}</h2>' +
        '<div class="t-row"><div class="t-col"><p>Left <a href="index.php?Itemid=${menuId}" data-gjsbuilder-link="menu:${menuId}" target="_blank" rel="noopener">home</a></p></div>' +
        '<div class="t-col"><img src="images/joomla_black.png" alt="Logo" width="225" height="50" loading="lazy"></div></div>' +
      '</div></section>'
    );
    editor.addComponents({ type: 'gjsbuilder-module', attributes: { 'data-gjsbuilder-module': '${moduleId}', 'data-gjsbuilder-chrome': 'card', 'data-gjsbuilder-showtitle': 'show' } });
    editor.addComponents({ type: 'gjsbuilder-form', attributes: { 'data-gjsbuilder-form': '${formId}' } });
    editor.addComponents({ type: 't-readmore' });
    editor.addComponents('<p class="e6-full">Full text ${run}</p>');
    const h = editor.getWrapper().find('h2')[0];
    editor.select(h);
    editor.getSelectedToStyle().addStyle({ color: 'rgb(0, 0, 150)' });
  `) as never);
  await save(page);
  const id = articleIdFromUrl(page);

  const [[intro, full]] = sql(`SELECT introtext, \`fulltext\` FROM jos_content WHERE id = ${id}`);
  const stored = intro + full;
  // Everything the builder relies on passed the filter.
  expect(stored).toMatch(/<div class="gjsbuilder-doc gjsbuilder-d-[0-9a-f]{8}" data-gjsbuilder-doc="[0-9a-f-]{36}"/);
  expect(stored).toMatch(new RegExp(`data-gjsbuilder-module="${moduleId}"`));
  expect(stored).toContain('data-gjsbuilder-chrome="card"');
  expect(stored).toMatch(new RegExp(`<div[^>]*data-gjsbuilder-form="${formId}"[^>]*></div>`));
  expect(stored).toContain(`href="index.php?Itemid=${menuId}"`);
  expect(stored).toContain('target="_blank"');
  expect(stored).toContain('loading="lazy"');
  expect(full).toContain(`Full text ${run}`);
  expect(intro).not.toContain('Full text');

  const [[css, hash]] = sql(`SELECT css, html_hash FROM jos_gjsbuilder_documents WHERE item_id = ${id} AND context = 'com_content.article'`);
  expect(css).toContain('color:rgb(0, 0, 150)');
  expect(hash).toMatch(/^[0-9a-f]{64}$/);

  // Reopened by the same user: from the stored project, no drift notice.
  await page.reload();
  await waitForBuilder(page);
  await expect(page.locator('.gjsbuilder-notice')).toHaveCount(0);
  const reloaded = await withEditor(page, (editor) => ({
    module: editor.getWrapper().find('[data-gjsbuilder-module]').length,
    form: editor.getWrapper().find('[data-gjsbuilder-form]').length,
  }));
  expect(reloaded).toEqual({ module: 1, form: 1 });

  // Published by a Super User; the site renders everything.
  sql(`UPDATE jos_content SET state = 1 WHERE id = ${id}`);
  const context = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: test.info().project.use.baseURL });
  const guest = await context.newPage();
  await guest.goto(`/index.php?option=com_content&view=article&id=${id}`);
  await expect(guest.locator('.gjsbuilder-doc h2')).toHaveCSS('color', 'rgb(0, 0, 150)');
  await expect(guest.locator('.gjsbuilder-module .card')).toHaveCount(1);
  await expect(guest.locator('.gjsbuilder-form form.gjsbuilder-form__form')).toHaveCount(1);
  await context.close();
});

test('a filtered user cannot inject script through the builder side channel', async ({ page }) => {
  await adminLogin(page, 'manager');
  await newArticle(page, `E6 inject ${run}`);
  await withEditor(page, (editor) => {
    editor.addComponents('<p>Safe</p>');
  });
  // Tamper with what the builder posts: markup in the HTML, a breakout in the CSS.
  await page.locator('gjsbuilder-editor').evaluate((el: any) => {
    el.sync();
    clearTimeout(el.timer);
    const ta = el.querySelector('textarea');
    ta.value = ta.value.replace('<p>Safe</p>', '<p>Safe</p><script>window.e6=1</script><img src="x" onerror="window.e6=2">');
    el.querySelector('[data-gjsbuilder="css"]').value = '.x{color:red}</style><script>window.e6=3</script>';
    el.sync = () => {};
  });
  await save(page);
  const id = articleIdFromUrl(page);
  const [[text]] = sql(`SELECT introtext FROM jos_content WHERE id = ${id}`);
  expect(text).not.toContain('<script');
  expect(text).not.toContain('onerror');
  // The script tag is gone; Joomla's filter leaves its text, which is inert (S6).
  // The document is stored, with the CSS rejected as a whole.
  const [[docId, css]] = sql(`SELECT id, css FROM jos_gjsbuilder_documents WHERE item_id = ${id} AND context = 'com_content.article'`);
  expect(Number(docId)).toBeGreaterThan(0);
  expect(css ?? '').toBe('');
  sql(`DELETE FROM jos_gjsbuilder_documents WHERE id = ${docId}`);
  sql(`DELETE FROM jos_content WHERE id = ${id}`);
});
