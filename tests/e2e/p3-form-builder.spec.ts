import { expect, test, type Page } from '@playwright/test';
import { adminLogin, articleIdFromUrl, findMail, newArticle, save, sql, waitForBuilder, withEditor } from './helpers';

/**
 * P3 (docs/13): forms built in the builder's form mode, managed in com_gjsbuilder, placed in a page with the
 * form block, submitted on the site and read in the admin.
 */
test.describe.configure({ mode: 'serial' });

const run = Date.now().toString(36);
const inbox = `builder-${run}@example.test`;
let formId = 0;

const canvas = (page: Page) => page.frameLocator('.gjs-frame');

async function dragBlock(page: Page, title: string, into: { x: number; y: number }) {
  await page.locator('.gjs-pn-btn.fa-th-large').click();
  const tile = page.locator('.gjs-block', { hasText: title }).first();
  await tile.scrollIntoViewIfNeeded();
  const from = (await tile.boundingBox())!;
  const frame = (await page.locator('.gjs-frame').boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(frame.x + (into.x * i) / 10, frame.y + (into.y * i) / 10, { steps: 2 });
  }
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await adminLogin(page);
});

test('build a form in form mode: blocks, traits, unique names; schema extracted on save', async ({ page }) => {
  await page.goto('/administrator/index.php?option=com_gjsbuilder&view=forms');
  await page.locator('#toolbar-new button').click();
  await page.locator('#jform_title').fill(`Builder form ${run}`);
  await waitForBuilder(page);
  await page.locator('gjsbuilder-editor').evaluate((el: any) => el.toggleFullscreen());

  // Form mode: field blocks, no module blocks or read more.
  await page.locator('.gjs-pn-btn.fa-th-large').click();
  await expect(page.locator('.gjs-block-category', { hasText: 'Form fields' })).toBeVisible();
  await expect(page.locator('.gjs-block', { hasText: 'Read more' })).toHaveCount(0);
  await expect(page.locator('.gjs-block-category', { hasText: 'Joomla modules' })).toHaveCount(0);

  // A real drag of one field block.
  await dragBlock(page, 'Email', { x: 300, y: 60 });
  await expect(canvas(page).locator('.gjsbuilder-field input[type="email"]')).toBeVisible();

  await withEditor(page, (editor) => {
    const add = (id: string) => editor.addComponents(editor.Blocks.get(id).get('content'));
    add('gjsbuilder-field-text');
    add('gjsbuilder-field-text'); // a second text field: must get its own name
    add('gjsbuilder-field-select');
    add('gjsbuilder-field-textarea');
    add('gjsbuilder-field-consent');
    add('gjsbuilder-field-submit');
  });

  // Edit the dropdown through its traits.
  await withEditor(page, (editor) => {
    editor.select(editor.getWrapper().find('[data-type="select"]')[0]);
  });
  await page.locator('.gjs-pn-btn.fa-cog').click();
  const nameInput = page.locator('.gjs-trt-trait', { hasText: 'Name' }).locator('input');
  await nameInput.fill('Topic Area!');
  await nameInput.press('Enter');
  const labelInput = page.locator('.gjs-trt-trait').filter({ has: page.locator('input') }).filter({ hasText: /^\s*Label\s*$/ }).locator('input');
  await labelInput.fill('Topic');
  await labelInput.press('Enter');
  await expect(page).toHaveURL(/view=form/); // Enter didn't submit the page
  await page.locator('.gjsbuilder-lines-trait').fill('sales|Sales\nsupport|Support');
  await page.locator('.gjsbuilder-lines-trait').blur();
  await expect(canvas(page).locator('.gjsbuilder-field select option', { hasText: 'Support' })).toHaveCount(1);

  const names = await withEditor(page, (editor) =>
    editor.getWrapper().find('[data-gjsbuilder-field]').map((c: any) => c.getAttributes()['data-gjsbuilder-field']),
  );
  expect(names).toEqual(['email', 'text', 'text_2', 'topic_area', 'message', 'i_agree_to_the_privacy_policy', 'submit']);

  // Style one field: class-only CSS, scoped by the form's document.
  await withEditor(page, (editor) => {
    editor.select(editor.getWrapper().find('[data-type="textarea"]')[0]);
    editor.getSelectedToStyle().addStyle({ 'margin-top': '40px' });
  });

  await page.locator('gjsbuilder-editor').evaluate((el: any) => el.toggleFullscreen());
  await page.getByRole('tab', { name: 'Email' }).click();
  await page.locator('#jform_settings_email_to').fill(inbox);
  await page.locator('#jform_settings_email_replyto').fill('email');
  await page.getByRole('tab', { name: 'After submit' }).click();
  await page.locator('#jform_settings_message').fill(`Built ${run} and sent.`);
  await page.locator('#toolbar-apply button').click();
  await expect(page.locator('#system-message-container')).toContainText('saved');

  formId = Number(new URL(page.url()).searchParams.get('id'));
  expect(formId).toBeGreaterThan(0);
  const [[schemaJson, layout, css, uuid, version]] = sql(`SELECT schema_json, layout_html, css, uuid, schema_version FROM jos_gjsbuilder_forms WHERE id = ${formId}`);
  const schema = JSON.parse(schemaJson);
  expect(schema.fields.map((f: any) => f.name)).toEqual(names);
  expect(schema.fields.find((f: any) => f.name === 'topic_area')).toMatchObject({
    type: 'select', label: 'Topic', options: [{ value: 'sales', label: 'Sales' }, { value: 'support', label: 'Support' }],
  });
  expect(schema.fields.find((f: any) => f.name === 'i_agree_to_the_privacy_policy')).toMatchObject({ type: 'consent', required: true });
  expect(layout).toContain(`data-gjsbuilder-doc="${uuid}"`);
  expect(css).toMatch(new RegExp(`^\\.gjsbuilder-d-${uuid.replace(/-/g, '').slice(0, 8)} `));
  expect(css).toContain('margin-top:40px');
  expect(version).toBe('1');
});

test('reopened, the form loads into the builder with its fields', async ({ page }) => {
  await page.goto(`/administrator/index.php?option=com_gjsbuilder&task=form.edit&id=${formId}`);
  await waitForBuilder(page);
  await expect(canvas(page).locator('.gjsbuilder-field')).toHaveCount(7);
  await expect(canvas(page).locator('.gjsbuilder-field select option', { hasText: 'Support' })).toHaveCount(1);
  // Changing a field bumps the schema version.
  await withEditor(page, (editor) => {
    editor.getWrapper().find('[data-gjsbuilder-field="text_2"]')[0].addAttributes({ 'data-label': 'Company' });
  });
  await page.locator('#toolbar-save button').click();
  await expect(page).toHaveURL(/view=forms/);
  expect(sql(`SELECT schema_version FROM jos_gjsbuilder_forms WHERE id = ${formId}`)[0][0]).toBe('2');
  // The list links to the form's submissions.
  await expect(page.locator('#formList tr', { hasText: `Builder form ${run}` })).toBeVisible();
});

test('placed in an article from the form blocks, previewed, submitted, read in the admin', async ({ page, browser }) => {
  await newArticle(page, `Form page ${run}`);
  await page.locator('gjsbuilder-editor').evaluate((el: any) => el.toggleFullscreen());
  await dragBlock(page, `Builder form ${run}`, { x: 300, y: 60 });
  // The canvas shows the site's rendering of the form.
  await expect(canvas(page).locator('.gjsbuilder-form form.gjsbuilder-form__form label', { hasText: 'Company' })).toBeVisible();
  await expect(canvas(page).locator('.gjsbuilder-preview__label', { hasText: `Form: Builder form ${run}` })).toBeVisible();
  await page.locator('gjsbuilder-editor').evaluate((el: any) => el.toggleFullscreen());
  await save(page);
  const articleId = articleIdFromUrl(page);
  const [[text]] = sql(`SELECT introtext FROM jos_content WHERE id = ${articleId}`);
  expect(text).toMatch(new RegExp(`<div[^>]*data-gjsbuilder-form="${formId}"[^>]*></div>`));

  const context = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: test.info().project.use.baseURL });
  const guest = await context.newPage();
  await guest.goto(`/index.php?option=com_content&view=article&id=${articleId}`);
  const form = guest.locator('form.gjsbuilder-form__form');
  // Visitors don't get the builder's field definitions.
  expect(await form.innerHTML()).not.toContain('data-label=');
  await form.getByLabel('Email').fill(`visitor.${run}@example.test`);
  await form.getByLabel('Text', { exact: true }).fill('Hello');
  await form.getByLabel('Topic').selectOption('sales');
  await form.getByLabel('Message').fill('From the built form');
  await form.getByLabel('I agree to the privacy policy').check();
  await guest.waitForTimeout(2200);
  await form.getByRole('button', { name: 'Send' }).click();
  await expect(form.locator('.gjsbuilder-form__status')).toContainText(`Built ${run} and sent.`);
  await context.close();

  // The shortcode embeds the same form in content not made with the builder.
  sql(`UPDATE jos_content SET introtext = '<p>Shortcode:</p><p>{gjsbuilder-form ${formId}}</p>' WHERE id = ${articleId}`);
  const viaCode = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: test.info().project.use.baseURL });
  const codePage = await viaCode.newPage();
  await codePage.goto(`/index.php?option=com_content&view=article&id=${articleId}`);
  await expect(codePage.locator('form.gjsbuilder-form__form label', { hasText: 'Company' })).toBeVisible();
  expect(await codePage.content()).not.toContain('{gjsbuilder-form');
  await viaCode.close();

  await expect.poll(async () => (await findMail(`to:${inbox}`)).length).toBe(1);
  expect((await findMail(`to:${inbox}`))[0].ReplyTo.map((r) => r.Address)).toEqual([`visitor.${run}@example.test`]);

  await page.goto(`/administrator/index.php?option=com_gjsbuilder&view=submissions&form_id=${formId}`);
  const row = page.locator('#submissionList tbody tr');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('New');
  await row.locator('th a').click();
  await expect(page.locator('#submissionValues td[data-field="message"]')).toHaveText('From the built form');
  await expect(page.locator('#submissionValues td[data-field="topic_area"]')).toHaveText('sales');
  expect(sql(`SELECT status FROM jos_gjsbuilder_submissions WHERE form_id = ${formId}`)[0][0]).toBe('read');
});

test('a form with submissions is not deleted', async ({ page }) => {
  await page.goto('/administrator/index.php?option=com_gjsbuilder&view=forms');
  await page.locator('#formList tr', { hasText: `Builder form ${run}` }).locator('input[type="checkbox"]').check();
  await page.locator('#toolbar-delete button').click();
  // Joomla's own confirm dialog
  await page.getByRole('dialog').getByRole('button', { name: 'Yes' }).click();
  await expect(page.locator('#system-message-container')).toContainText("can't be deleted");
  expect(sql(`SELECT COUNT(*) FROM jos_gjsbuilder_forms WHERE id = ${formId}`)[0][0]).toBe('1');
});
