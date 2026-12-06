import { expect, type Page } from '@playwright/test';

export async function adminLogin(page: Page): Promise<void> {
  const user = process.env.TRELLIS_ADMIN_USER;
  const password = process.env.TRELLIS_ADMIN_PASSWORD;
  if (!user || !password) {
    throw new Error('Set TRELLIS_ADMIN_USER and TRELLIS_ADMIN_PASSWORD');
  }
  await page.goto('/administrator/');
  await page.fill('#mod-login-username', user);
  await page.fill('#mod-login-password', password);
  await page.click('#btn-login-submit');
  await expect(page.locator('#header')).toBeVisible();
}

/** Wait until the builder has mounted GrapesJS and loaded its content. */
export async function waitForBuilder(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const el = document.querySelector('trellis-editor') as (HTMLElement & { editor?: { getWrapper(): unknown } }) | null;
    return !!el?.editor?.getWrapper();
  });
}

import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const labDir = process.env.LAB_DIR ?? resolve(import.meta.dirname, '../../../joomla54-lab');

/** Run SQL against the lab database; returns rows as arrays of strings (tab-separated output). */
export function sql(query: string): string[][] {
  const out = execFileSync(
    'docker',
    ['compose', 'exec', '-T', 'db', 'mysql', '-uapp', '-papp', 'app', '-N', '-B', '-e', query],
    { cwd: labDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
  const body = out.replace(/\n$/, '');
  return body === '' ? [] : body.split('\n').map((line) => line.split('\t'));
}

/** Run a script in the builder page against the GrapesJS editor instance. */
export async function withEditor<T>(page: Page, fn: (editor: any, el: any) => T): Promise<T> {
  return page.evaluate(`(${fn.toString()})(document.querySelector('trellis-editor').editor, document.querySelector('trellis-editor'))`) as Promise<T>;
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
