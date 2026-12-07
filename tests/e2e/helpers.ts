import { expect, type Page } from '@playwright/test';

/** Log in to the administrator: as the Super User, or as one of the lab's per-group test accounts. */
export async function adminLogin(page: Page, account?: string): Promise<void> {
  const user = account ?? process.env.GJSBUILDER_ADMIN_USER;
  const password = account ? process.env.GJSBUILDER_TEST_PASSWORD : process.env.GJSBUILDER_ADMIN_PASSWORD;
  if (!user || !password) {
    throw new Error('Set GJSBUILDER_ADMIN_USER and GJSBUILDER_ADMIN_PASSWORD');
  }
  // Joomla's guided tours can auto-start and navigate away from the page under test: off for this user.
  sql(`UPDATE jos_users SET params = JSON_SET(IF(JSON_VALID(params), params, '{}'), '$.allowTourAutoStart', '0') WHERE username = ${sqlString(user)}`);
  await page.goto('/administrator/');
  await page.fill('#mod-login-username', user);
  await page.fill('#mod-login-password', password);
  await page.click('#btn-login-submit');
  await expect(page.locator('#header')).toBeVisible();
}

/** Wait until the builder has mounted GrapesJS and loaded its content. */
export async function waitForBuilder(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const el = document.querySelector('gjsbuilder-editor') as (HTMLElement & { editor?: { getWrapper(): unknown } }) | null;
    return !!el?.editor?.getWrapper();
  });
}

import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { chmodSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const labDir = process.env.LAB_DIR ?? resolve(import.meta.dirname, '../../../joomla54-lab');

/** Run SQL against the lab database; returns rows as arrays of strings (tab-separated output). */
export function sql(query: string): string[][] {
  const out = execFileSync(
    'docker',
    ['compose', 'exec', '-T', 'db', 'mysql', '-uapp', '-papp', 'app', '-N', '-B', '-e', query],
    { cwd: labDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
  // No rows print nothing; a row holding one empty value prints a bare newline.
  if (out === '') {
    return [];
  }
  const body = out.replace(/\n$/, '');
  // Batch mode escapes \\, \n, \t and \0 inside values; undo that per field.
  const unescape = (field: string) => field.replace(/\\([\\nt0])/g, (_, c) => ({ n: '\n', t: '\t', '0': '\0' })[c as 'n'] ?? c);
  return body.split('\n').map((line) => line.split('\t').map(unescape));
}

/** Run a script in the builder page against the GrapesJS editor instance. */
export async function withEditor<T>(page: Page, fn: (editor: any, el: any) => T): Promise<T> {
  return page.evaluate(`(${fn.toString()})(document.querySelector('gjsbuilder-editor').editor, document.querySelector('gjsbuilder-editor'))`) as Promise<T>;
}

export async function newArticle(page: Page, title: string, alias?: string): Promise<void> {
  await page.goto('/administrator/index.php?option=com_content&task=article.add');
  await page.fill('#jform_title', title);
  if (alias) {
    await page.fill('#jform_alias', alias);
  }
  await waitForBuilder(page);
}

export async function save(page: Page): Promise<void> {
  await Promise.all([page.waitForNavigation(), page.click('joomla-toolbar-button#toolbar-apply button, #toolbar-apply button')]);
}

export function articleIdFromUrl(page: Page): number {
  return Number(new URL(page.url()).searchParams.get('id'));
}

// ---- Joomla caching in the lab (S7)

const configFile = resolve(labDir, 'public/configuration.php');
// Since Joomla 4 the site cache is JPATH_CACHE = administrator/cache too.
export const cacheDir = resolve(labDir, 'public/administrator/cache');

/** Edits configuration.php, then waits out opcache.revalidate_freq (2 s in the lab) so PHP sees it. */
export async function setCaching(level: 0 | 1 | 2): Promise<void> {
  chmodSync(configFile, 0o644);
  writeFileSync(configFile, readFileSync(configFile, 'utf8').replace(/public \$caching = \d;/, `public $caching = ${level};`));
  chmodSync(configFile, 0o444);
  await new Promise((r) => setTimeout(r, 3000));
}

/** Only the groups this spike creates; the rest (autoloader, media version) stays. */
export function clearCache(): void {
  for (const group of ['com_content', 'page', 'com_modules', 'com_plugins', 'mod_custom']) {
    rmSync(resolve(cacheDir, group), { recursive: true, force: true });
  }
}

export function setPageCache(enabled: boolean): void {
  sql(`UPDATE jos_extensions SET enabled = ${enabled ? 1 : 0} WHERE type = 'plugin' AND folder = 'system' AND element = 'cache'`);
}

// ---- Mailpit (the lab's mail catcher; MAILPIT_URL comes from scripts/e2e-lab.sh)

export interface MailSummary {
  ID: string;
  Subject: string;
  To: { Address: string }[];
  ReplyTo: { Address: string }[];
}

function mailpitUrl(path: string): string {
  const base = process.env.MAILPIT_URL;
  if (!base) {
    throw new Error('MAILPIT_URL is not set: add Mailpit to the lab, and run through scripts/e2e-lab.sh');
  }
  return base + path;
}

/** Messages matching a Mailpit search, e.g. `to:forms@example.test subject:"New enquiry"`. */
export async function findMail(query: string): Promise<MailSummary[]> {
  const res = await fetch(mailpitUrl(`/api/v1/search?query=${encodeURIComponent(query)}`));
  return (await res.json()).messages ?? [];
}

export async function mailHtml(id: string): Promise<string> {
  const res = await fetch(mailpitUrl(`/api/v1/message/${id}`));
  return (await res.json()).HTML ?? '';
}

/** Escape a string for a single-quoted MySQL literal. */
export function sqlString(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}
