# Spike S7: Grapes Builder output under Joomla caching

- **Date:** 2026-12-07
- **Site:** Joomla 5.4.12 lab, file cache handler
- **Test:** [`tests/e2e/s7-caching.spec.ts`](../../tests/e2e/s7-caching.spec.ts), passing

## Result: works with both cache types; inline CSS delivery stands

On a cache hit `onContentPrepare` doesn't run, so whatever it adds to the page must come back from the cache.

| Mode | Second guest hit | Document CSS (inline WebAsset style) | Base stylesheet | Module output |
|---|---|---|---|---|
| Caching off | rendered | ✓ | ✓ | ✓, current |
| Conservative (com_content view cache) | **from cache** | ✓ | ✓ | ✓, cached |
| System - Page Cache | **from cache** | ✓ | ✓ | ✓, cached |

The test proves each hit came from the cache: the module's content changes in the database between the two requests. A cached second response still shows the old text; with caching off it shows the new text.

## Why it works

- The view cache stores the document's **head data** alongside the output (`Cache::setWorkarounds`), and `HtmlDocument::getHeadData()` includes the **WebAssetManager state**, inline styles too. On a hit, `getWorkarounds` merges the head back in, so `addInlineStyle` survives.
- The page cache stores the finished page.

## Findings

1. **The site cache lives in `administrator/cache`** (`JPATH_CACHE` since Joomla 4), not `/cache`.
2. **Module output is cached with the article.** Editing a module embedded by Grapes Builder doesn't show until the com_content cache group (or the page cache) is cleared. Core `{loadmodule}` has the same behavior, so it isn't a regression. v1 should clean the `com_content` and `page` groups when a module that Grapes Builder embeds is saved (`onExtensionAfterSave`), or document the behavior.
3. **Forms:** both cache paths run `Cache::getWorkarounds`, which replaces a cached CSRF token only when it is **exactly** `<input type="hidden" name="<32 hex>" value="1">`. That is `HTMLHelper::_('form.token')` with no extra attributes. Forms must print the token that way. Whether a guest on a page-cached page gets a working session cookie is still to check in the forms slice. `docs/10` already plans a `form.token` refresh endpoint as the fallback.
4. **Test traps:**
   - The enabled-plugin list is itself cached (group `com_plugins`), so enabling a plugin through SQL is invisible until that group is cleared.
   - `opcache.revalidate_freq=2` serves the old `configuration.php` for up to 2 s after an edit.
