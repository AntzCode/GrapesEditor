# 01 — Scope and goals

## Goals

1. **Visual page building inside Joomla's normal content model.** Articles stay the primary host, so the following keep working:
   - workflow, versions, ACL and checkout
   - multilingual associations, tags and custom fields
   - Smart Search and SEO
2. **Drag-and-drop Joomla modules** into any layout position on a page. The module renders server-side, with an approximate live preview in the canvas.
3. **First-class Joomla links:**
   - menu items, articles, categories, contacts and media files are picked from native Joomla modals
   - links are stored as non-SEF URLs, so they survive SEF and alias changes
4. **Native media:** browse, upload and insert from `com_media`, including non-local filesystem adapters.
5. **A flexible form builder** for what typical sites need:
   - free layout: fields mixed with any content block
   - server-side validation, stored submissions and templated emails
   - captcha, privacy tooling and export
6. **No inline scripts or styles in stored content.** Behavior and CSS are attached at render time (see [02](02-architecture.md)).
7. **Extensibility.** Third-party developers can register blocks, form field types and submission actions through Joomla plugin events and a JS registration API.

## Non-goals (v1)

- Template or theme building, such as headers and footers. The Joomla template keeps owning the page chrome.
- Payments, quotes and calculations in forms. These come later and are plugin-driven.
- Real-time multi-user co-editing. Joomla checkout is the concurrency model.
- Arbitrary PHP scripts in form events. Developers use plugin events instead.
- A pixel-perfect editor preview of every template. See [11](11-limitations-and-risks.md).

## Feature matrix

Legend: **P** = built in the proof of concept; **1**, **2** = designed but not built (1 sooner than 2); **—** = not planned.

### Page building

| Capability | Phase | Notes |
|---|---|---|
| Drag-and-drop sections, rows and columns | P | Own layout primitives using CSS grid/flex. Bootstrap classes are optional. |
| Responsive per-device styling | P | GrapesJS Device Manager. Breakpoints match Bootstrap 5. |
| Text, heading, image, button, icon, divider, spacer | P | |
| Video (embed and local) | 1 | iframe embeds need text-filter care ([10](10-security.md)). |
| Module block | P | Picks by module or by position. See [06](06-modules.md). |
| Articles list (dynamic) | 1 | Rendered server-side through the com_content model. |
| Tabs, accordion, carousel, gallery, lightbox | 1 | Behaviors loaded at render time. Tabs use the core `joomla-tab` web component where possible. |
| Saved sections and library | 1 | `#__gjseditor_library` |
| Global (linked) sections | 2 | A server-rendered reference, like a module. |
| Standalone pages with their own menu item type | 1 | A thin site view that renders an article without article chrome. See [02](02-architecture.md#page-hosting). |
| Frontend editing | 2 | The editor plugin works on the site side too, but the UX needs work. |
| Templates and layout packs | 2 | Content only. |
| Animations and parallax | 2 | |
| AI page generation | — | Out of scope. |

### Forms

| Capability | Phase | Notes |
|---|---|---|
| Free-layout form design | P | Same GrapesJS canvas. |
| Text, email, textarea, select, radio, checkbox, hidden, submit | P | |
| Number, tel, date, consent | 1 | |
| File upload | 1 | Stored outside the webroot, or in a protected folder. |
| Captcha (Joomla captcha plugins) | 1 | Joomla's `Captcha` API: reCAPTCHA, hCaptcha plugins and so on. |
| Honeypot and time trap | P | |
| Server-side validation | P | Against the stored schema, never against the markup. |
| Conditional show/hide | 1 | The same rules are evaluated in JS and in PHP. |
| Multi-page (wizard) | 1 | |
| Admin and user emails with placeholders | P / 1 | P: one admin email. 1: several emails, conditions, attachments. |
| Submissions list, view, export to CSV | P / 1 | P: list and view. 1: filters, CSV, bulk delete. |
| AJAX submit with no-JS fallback | P | |
| Thank-you message or redirect | P | |
| Multilingual forms | 1 | One form per language at first. See [07](07-forms.md#multilingual). |
| Privacy (com_privacy export and remove), retention purge | 1 | |
| Calculations and payments | — / 2 | |
| Mapping submissions to DB tables, Joomla users or articles | 2 | Plugin-driven submission actions. |
| Webhooks | 1 | Built-in "POST JSON" action. |
