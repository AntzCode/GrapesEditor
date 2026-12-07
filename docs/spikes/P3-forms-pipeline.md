# P3 slice: Forms pipeline (no editor UI yet)

- **Date:** 2026-12-07
- **Site:** Joomla 5.4.12 lab, with Mailpit as the mail catcher
- **Tests:**
  - [`tests/e2e/forms.spec.ts`](../../tests/e2e/forms.spec.ts) (11 passing)
  - [`tests/php/form-schema.test.php`](../../tests/php/form-schema.test.php) (`npm run test:php`)

A form is defined by a hand-written schema, layout and settings in `#__gjsbuilder_forms` (the form mode in the editor comes next). It is embedded twice in an article with `<div class="gjsbuilder-form" data-gjsbuilder-form="ID"></div>`, and goes through render, submit, validation, storage and email.

## What works

| Step | Implementation | Verified |
|---|---|---|
| Embed | `plg_content_gjsbuilder` expands form placeholders. Only in HTML documents, never in Smart Search (`com_finder*`) contexts. | Two instances on one page, no duplicate ids |
| Render | `FormRenderer`: field placeholders in `layout_html` become the JLayouts `com_gjsbuilder` `field.<type>` (Bootstrap 5 markup; templates can override). Unplaced fields are appended. | Fields placed in a `.t-row`, labels, `aria-describedby`, autocomplete |
| Instance ids | `FormSigner::instanceKey` is an HMAC of form, context, item and occurrence: the same in every cached copy, unique per page. | ✓ |
| Spam | The honeypot (an HMAC-named input) and the time trap (a signed render stamp, at least 2 s). Spam gets a normal success answer, and nothing is stored or sent. | ✓ both |
| CSRF | `HTMLHelper::_('form.token')`, printed exactly as Joomla's cache workarounds expect (S7). The script fetches a fresh token from `task=form.token` (**POST only**; a GET gets 405) before each submit. | Forged/missing token gives 403 JSON; two cookie-less visitors get different tokens and each a session cookie, under both cache modes |
| Validation | `FormSchema`, against the stored schema only. Unknown posted fields are ignored; choice values must be listed options. Control characters are stripped (line breaks only kept in textareas). | Unit tests + tampering e2e |
| Store | One transaction: `#__gjsbuilder_submissions` (snapshot `data_json`, source context and item from the signed stamp, anonymised IP) plus `#__gjsbuilder_submission_values`. | ✓ |
| Email | `FormMailer` through Joomla's mailer. Subject placeholders; reply-to from a validated email field; HTML table with escaped values and option labels. A mail failure never loses the submission. | Arrives in Mailpit; injected `Bcc:` is not a recipient |
| With JS | `forms.js`: fetch submit, per-field errors from the server, success message in place. | ✓ with caching off, conservative, and page cache (script restored from the cache) |
| Without JS | Post-redirect-get: errors go to the `com_gjsbuilder` `view=form` page with the visitor's values and a queued error message; success goes back to the article with a Joomla message. | ✓ under conservative caching and the page cache. The visitor provably got the cached article (same render stamp, own token). A second guest sees neither the errors (on the article **or** the same form-page URL) nor the success message. |

## Design decisions from the slice

1. **No per-visitor state in content, ever.** Content output is cached and served to everyone (S7). Errors, old values and success messages therefore never render inside the article:
   - errors and values go to `view=form`;
   - success messages go to the template's message area.

   **"Not cachable" isn't enough for the page cache.** The System - Page Cache plugin ignores the component's `$cachable = false` and `Cache-Control: no-store`. It stores every guest GET whose message queue is empty. The first version of `view=form` was stored with one visitor's errors and served to the next guest who opened that URL. A test caught it. The two fixes:
   - Any response with per-visitor data carries a queued message. The error summary is a Joomla message, and the plugin neither serves nor stores a request with a non-empty queue.
   - The token endpoint is POST-only, which the plugin never handles.

   The plugin's intended hook is a `pagecache` plugin (`onPageCacheIsExcluded`). v1 should add one for `option=com_gjsbuilder` as a second line of defence.
2. **The render stamp vs cached pages.** The script fetches a fresh stamp with the token, dated back by the seconds since page load (capped at 1 h). The time trap therefore still measures the visitor.
   - A bot that runs JavaScript can claim any elapsed time, so the time trap only stops plain HTTP posters.
   - The honeypot and (v1) captcha and rate limiting cover the rest.
3. **On a page-cache hit, a no-JS visitor's submit succeeds.** Joomla's `getWorkarounds` swaps in the visitor's own token, and the visitor gets a session cookie. The test confirms the hit: the same render stamp as the warming guest, but a different token.
4. **Storage errors are logged, not shown.** The first run leaked a database exception into the JSON answer, so the controller now catches it.

## Findings about Joomla

- `insertObject()` takes its object **by reference**, so pass a variable, not an inline `(object) [...]`.
- `MailHelper::cleanSubject` (used by the mailer's `setSubject`) also strips header-like text such as `Bcc:` from subjects, on top of our line-break filter.
- Without JS, system messages are only in a `<noscript>` copy inside `#system-message-container`.
- The "Welcome" guided tour can auto-start in the admin and navigate away. The e2e login turns `allowTourAutoStart` off for the test user.

## Not done yet (P3 continues)

- Form mode in the editor (field blocks, traits, schema extraction), the form block in pages with preview, and the com_gjsbuilder admin for forms and submissions.
- Form CSS: `css` is printed as an inline style but not yet sanitised or scoped like document CSS. Only Super Users write it for now (fixture).
- `layout_html` is trusted as admin-authored. Once the editor writes it, the same text-filter rules as article content apply.
- Per-IP rate limiting, captcha, retention and privacy plugin (v1).
