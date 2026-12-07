import { expect, test, type Browser, type Page } from '@playwright/test';
import {
  adminLogin, articleIdFromUrl, clearCache, findMail, mailHtml, newArticle, save, setCaching, setPageCache, sql, sqlString, withEditor,
} from './helpers';

/**
 * P3 forms pipeline (docs/07, docs/13): a form from a hand-written schema, embedded twice in an article,
 * rendered server-side, submitted with and without JavaScript, validated against the stored schema,
 * stored and emailed. The form editor UI comes later.
 */
test.describe.configure({ mode: 'serial' });

const run = Date.now().toString(36);
const inbox = `forms-${run}@example.test`;
let formId = 0;
let articleUrl = '';

const schema = {
  version: 1,
  fields: [
    { name: 'full_name', type: 'text', label: 'Full name', required: true, autocomplete: 'name', validate: { maxlength: 60 } },
    { name: 'email', type: 'email', label: 'Email', required: true, autocomplete: 'email' },
    { name: 'topic', type: 'select', label: 'Topic', options: [{ value: 'sales', label: 'Sales' }, { value: 'support', label: 'Support' }] },
    { name: 'message', type: 'textarea', label: 'Message', required: true },
    { name: 'consent', type: 'consent', label: 'I agree to be contacted' },
    { name: 'send', type: 'submit', label: 'Send enquiry' },
  ],
};

const layout =
  '<div class="t-row"><div class="t-col"><div data-gjsbuilder-field="full_name"></div></div><div class="t-col"><div data-gjsbuilder-field="email"></div></div></div>' +
  '<div data-gjsbuilder-field="topic"></div><div data-gjsbuilder-field="message"></div><div data-gjsbuilder-field="consent"></div><div data-gjsbuilder-field="send"></div>';

const settings = {
  message: `<p>Thanks ${run}, we will be in touch.</p>`,
  email: { to: inbox, subject: 'New enquiry from {field:full_name}', replyto: 'email' },
};

/** Counts of stored submissions for this run's form. */
function submissions(): number {
  return Number(sql(`SELECT COUNT(*) FROM jos_gjsbuilder_submissions WHERE form_id = ${formId}`)[0][0]);
}

/** Time trap: a person takes longer than FormSigner::MIN_SECONDS to fill in a form. */
const humanPause = (page: Page) => page.waitForTimeout(2200);

async function fill(page: Page, scope = page.locator('form.gjsbuilder-form__form').first(), name = `Ana ${run}`) {
  await scope.getByLabel('Full name').fill(name);
  await scope.getByLabel('Email').fill(`ana.${run}@example.test`);
  await scope.getByLabel('Topic').selectOption('support');
  await scope.getByLabel('Message').fill('Hello\nsecond line');
  await scope.getByLabel('I agree to be contacted').check();
}

async function guest(browser: Browser, javaScriptEnabled = true): Promise<Page> {
  const context = await browser.newContext({ javaScriptEnabled, ignoreHTTPSErrors: true, baseURL: test.info().project.use.baseURL });
  return context.newPage();
}

test.beforeAll(async ({ browser }) => {
  sql(`INSERT INTO jos_gjsbuilder_forms (uuid, title, alias, state, language, access, schema_json, schema_version, layout_html, settings_json, created, created_by)
       VALUES (UUID(), ${sqlString(`Enquiry ${run}`)}, ${sqlString(`enquiry-${run}`)}, 1, '*', 1, ${sqlString(JSON.stringify(schema))}, 1,
               ${sqlString(layout)}, ${sqlString(JSON.stringify(settings))}, NOW(), 0)`);
  formId = Number(sql(`SELECT id FROM jos_gjsbuilder_forms WHERE alias = ${sqlString(`enquiry-${run}`)}`)[0][0]);

  const page = await browser.newPage();
  await adminLogin(page);
  await newArticle(page, `Forms ${run}`);
  await withEditor(page, new Function('editor', `
    editor.addComponents('<h2>Contact ${run}</h2><div class="gjsbuilder-form" data-gjsbuilder-form="${formId}"></div><p>Between</p><div class="gjsbuilder-form" data-gjsbuilder-form="${formId}"></div>');
  `) as never);
  await save(page);
  articleUrl = `/index.php?option=com_content&view=article&id=${articleIdFromUrl(page)}`;
  await page.close();
});

test.afterAll(async () => {
  await setCaching(0);
  setPageCache(false);
  clearCache();
});

test('renders both embeds server-side with unique ids, honeypot, stamp and token', async ({ browser }) => {
  const page = await guest(browser);
  await page.goto(articleUrl);
  const forms = page.locator('form.gjsbuilder-form__form');
  await expect(forms).toHaveCount(2);

  const ids = await page.locator('[id]').evaluateAll((els) => els.map((e) => e.id));
  expect(ids.filter((id, i) => ids.indexOf(id) !== i), 'duplicate ids').toEqual([]);

  const first = forms.first();
  await expect(first.locator('input[name="tf[full_name]"]')).toHaveAttribute('autocomplete', 'name');
  await expect(first.locator('input[name="tf[full_name]"]')).toHaveAttribute('aria-describedby', /-error$/);
  await expect(first.locator('.gjsbuilder-hp input')).toHaveAttribute('name', /^hp_[0-9a-f]{10}$/);
  await expect(first.locator('input[name="stamp"]')).toHaveValue(/\./);
  expect(await first.locator('input[type="hidden"][value="1"]:not([name="form_id"])').getAttribute('name')).toMatch(/^[0-9a-f]{32}$/);
  // Layout placement: name and email share a row.
  await expect(page.locator('.t-row .t-col [data-field="email"]').first()).toBeVisible();
  await page.context().close();
});

test('with JavaScript: server errors per field, then success in place; stored and emailed', async ({ browser }) => {
  const page = await guest(browser);
  await page.goto(articleUrl);
  const form = page.locator('form.gjsbuilder-form__form').nth(1);

  await humanPause(page);
  await form.getByRole('button', { name: 'Send enquiry' }).click();
  await expect(form.locator('[data-field="full_name"] .invalid-feedback')).toHaveText('This field is required.');
  await expect(form.locator('[data-field="consent"] .invalid-feedback')).toHaveText('This field is required.');
  await expect(form.getByLabel('Full name')).toBeFocused();
  expect(submissions()).toBe(0);

  await fill(page, form);
  await form.getByRole('button', { name: 'Send enquiry' }).click();
  await expect(form.locator('.gjsbuilder-form__status')).toContainText(`Thanks ${run}, we will be in touch.`);
  await expect(form.getByLabel('Full name')).toBeHidden();
  expect(submissions()).toBe(1);

  const [[data, context]] = sql(`SELECT data_json, source_context FROM jos_gjsbuilder_submissions WHERE form_id = ${formId}`);
  expect(JSON.parse(data)).toMatchObject({
    full_name: { label: 'Full name', value: `Ana ${run}` },
    email: { value: `ana.${run}@example.test` },
    topic: { value: 'support' },
    message: { value: 'Hello\nsecond line' },
    consent: { value: '1' },
  });
  expect(context).toBe('com_content.article');

  await expect.poll(async () => (await findMail(`to:${inbox}`)).length).toBe(1);
  const [mail] = await findMail(`to:${inbox}`);
  expect(mail.Subject).toBe(`New enquiry from Ana ${run}`);
  expect(mail.ReplyTo.map((r) => r.Address)).toEqual([`ana.${run}@example.test`]);
  const html = await mailHtml(mail.ID);
  expect(html).toMatch(/Hello<br \/>\s*second line/);
  expect(html, 'option labels, not values').toContain('>Support</td>');
  await page.context().close();
});

test('tampering: an unlisted option is refused, unknown fields and a line break in a header are dropped', async ({ browser }) => {
  const page = await guest(browser);
  await page.goto(articleUrl);
  const form = page.locator('form.gjsbuilder-form__form').first();
  await fill(page, form, `Bea ${run}`);
  await form.evaluate((f, r) => {
    const select = f.querySelector<HTMLSelectElement>('select[name="tf[topic]"]')!;
    select.add(new Option('Hacked', 'hacked', true, true));
    const extra = document.createElement('input');
    extra.type = 'hidden';
    extra.name = 'tf[is_admin]';
    extra.value = '1';
    f.append(extra);
    // A text input can't hold a line break; a textarea with the same name can.
    const name = f.querySelector<HTMLInputElement>('input[name="tf[full_name]"]')!;
    const area = document.createElement('textarea');
    area.name = name.name;
    area.value = `Bea ${r}\r\nBcc: victim@example.test`;
    name.replaceWith(area);
  }, run);
  await humanPause(page);

  await form.getByRole('button', { name: 'Send enquiry' }).click();
  await expect(form.locator('[data-field="topic"] .invalid-feedback')).toHaveText('Choose one of the options given.');
  expect(submissions()).toBe(1);

  await form.locator('select[name="tf[topic]"]').selectOption('sales');
  await form.getByRole('button', { name: 'Send enquiry' }).click();
  await expect(form.locator('.gjsbuilder-form__status')).toContainText('we will be in touch');
  const [[data]] = sql(`SELECT data_json FROM jos_gjsbuilder_submissions WHERE form_id = ${formId} ORDER BY id DESC LIMIT 1`);
  expect(Object.keys(JSON.parse(data))).not.toContain('is_admin');
  expect(JSON.parse(data).full_name.value).toBe(`Bea ${run} Bcc: victim@example.test`);

  await expect.poll(async () => (await findMail(`to:${inbox}`)).length).toBe(2);
  expect((await findMail('to:victim@example.test')).length).toBe(0);
  // One line, and Joomla's MailHelper::cleanSubject also drops header-like text such as "Bcc:".
  const subject = (await findMail(`to:${inbox}`)).map((m) => m.Subject).find((s) => s.includes(`Bea ${run}`)) ?? '';
  expect(subject).toMatch(new RegExp(`^New enquiry from Bea ${run}`));
  expect(subject).not.toMatch(/[\r\n]/);
  await page.context().close();
});

test('spam: a filled honeypot or a too-fast submit looks successful but stores nothing', async ({ browser }) => {
  const page = await guest(browser);
  await page.goto(articleUrl);
  const form = page.locator('form.gjsbuilder-form__form').first();
  await fill(page, form, `Bot ${run}`);
  await form.locator('.gjsbuilder-hp input').evaluate((i: HTMLInputElement) => (i.value = 'http://spam.example'));
  await humanPause(page);
  await form.getByRole('button', { name: 'Send enquiry' }).click();
  await expect(form.locator('.gjsbuilder-form__status')).toContainText('we will be in touch');

  await page.goto(articleUrl);
  const fast = page.locator('form.gjsbuilder-form__form').first();
  await fill(page, fast, `Fast ${run}`);
  await fast.getByRole('button', { name: 'Send enquiry' }).click();
  await expect(fast.locator('.gjsbuilder-form__status')).toContainText('we will be in touch');

  expect(submissions()).toBe(2);
  await page.context().close();
});

test('a post without a valid token is refused', async ({ request }) => {
  const res = await request.post('/index.php?option=com_gjsbuilder&task=form.submit&format=json', {
    form: { form_id: String(formId), 'tf[full_name]': 'x' },
  });
  expect(res.status()).toBe(403);
  expect((await res.json()).ok).toBe(false);
});

for (const mode of ['conservative caching', 'page cache'] as const) {
  test(`without JavaScript, under ${mode}: errors on the form page, success back on the article, no leaks`, async ({ browser }) => {
    await setCaching(1);
    setPageCache(mode === 'page cache');
    clearCache();

    // Warm the cache as another guest, so the visitor below gets the cached copy.
    const warm = await guest(browser);
    await warm.goto(articleUrl);
    const warmStamp = await warm.locator('input[name="stamp"]').first().inputValue();
    const warmToken = await warm.locator('form.gjsbuilder-form__form input[type="hidden"][value="1"]:not([name="form_id"])').first().getAttribute('name');
    await warm.context().close();

    const page = await guest(browser, false);
    const response = await page.goto(articleUrl);
    expect(response?.status()).toBe(200);
    // The same rendering (stamp), with this visitor's own token swapped in: a cache hit.
    await expect(page.locator('input[name="stamp"]').first()).toHaveValue(warmStamp);
    expect(await page.locator('form.gjsbuilder-form__form input[type="hidden"][value="1"]:not([name="form_id"])').first().getAttribute('name')).not.toBe(warmToken);
    const before = submissions();

    // Errors: posted to the uncached form view with this visitor's values.
    const form = page.locator('form.gjsbuilder-form__form').first();
    await form.getByLabel('Full name').fill(`Cara ${run}`);
    await humanPause(page);
    await form.getByRole('button', { name: 'Send enquiry' }).click();
    await expect(page).toHaveURL(/view=form/);
    expect(await page.content(), 'error summary as a Joomla message').toContain('<div class="alert alert-danger">Please check the highlighted fields.');
    await expect(page.getByLabel('Full name')).toHaveValue(`Cara ${run}`);
    await expect(page.locator('[data-field="email"] .invalid-feedback')).toHaveText('This field is required.');

    // Nobody else sees them: neither on the cached article nor on the same form-page URL.
    const formPageUrl = page.url();
    const other = await guest(browser);
    for (const url of [articleUrl, formPageUrl, formPageUrl]) {
      await other.goto(url);
      await expect(other.locator('.is-invalid')).toHaveCount(0);
      await expect(other.locator(`input[value="Cara ${run}"]`)).toHaveCount(0);
      expect(await other.content()).not.toContain('Please check the highlighted fields.');
    }
    await other.context().close();

    // Fixed and sent: back on the article with the message in the template's message area.
    await fill(page, page.locator('form.gjsbuilder-form__form'), `Cara ${run}`);
    await humanPause(page);
    await page.getByRole('button', { name: 'Send enquiry' }).click();
    await expect(page).toHaveURL(new RegExp(`id=${articleUrl.split('id=')[1]}`));
    // Without JavaScript, Joomla prints messages in a <noscript> fallback, which the browser displays but
    // Playwright's selectors don't see as elements; check the page source instead.
    expect(await page.content()).toMatch(new RegExp(`<noscript><div class="alert alert-success">Thanks ${run}, we will be in touch\\.`));
    expect(submissions()).toBe(before + 1);

    // The success message was this visitor's alone.
    const after = await guest(browser, false);
    await after.goto(articleUrl);
    expect(await after.content()).not.toContain(`Thanks ${run}`);
    await after.context().close();
    await page.context().close();
  });

  test(`with JavaScript, under ${mode}: assets restored, fresh token, submit succeeds`, async ({ browser }) => {
    await setCaching(1);
    setPageCache(mode === 'page cache');
    clearCache();

    const warm = await guest(browser);
    await warm.goto(articleUrl);
    await warm.context().close();

    const page = await guest(browser);
    await page.goto(articleUrl);
    const form = page.locator('form.gjsbuilder-form__form').first();
    // forms.js came back with the cached page: the submit is handled in place.
    await expect(form).toHaveAttribute('data-gjsbuilder-bound', '1');
    const before = submissions();
    await fill(page, form, `Dee ${run}`);
    await humanPause(page);
    await form.getByRole('button', { name: 'Send enquiry' }).click();
    await expect(form.locator('.gjsbuilder-form__status')).toContainText(`Thanks ${run}`);
    expect(submissions()).toBe(before + 1);
    await page.context().close();
  });

  test(`form.token under ${mode}: never cached, a session per visitor`, async ({ playwright }) => {
    await setCaching(1);
    setPageCache(mode === 'page cache');
    clearCache();

    const tokens: string[] = [];
    for (let i = 0; i < 2; i++) {
      const request = await playwright.request.newContext({ ignoreHTTPSErrors: true, baseURL: test.info().project.use.baseURL });
      const res = await request.post(`/index.php?option=com_gjsbuilder&task=form.token&format=json&form_id=${formId}`);
      expect(res.status()).toBe(200);
      expect(res.headers()['set-cookie'] ?? '', 'session cookie').toMatch(/=/);
      tokens.push((await res.json()).token);
      // A GET is refused, so nothing can store a token response in a GET cache.
      expect((await request.get(`/index.php?option=com_gjsbuilder&task=form.token&format=json&form_id=${formId}`)).status()).toBe(405);
      await request.dispose();
    }
    expect(tokens[0]).toMatch(/^[0-9a-f]{32}$/);
    expect(tokens[1]).not.toBe(tokens[0]);
  });
}
