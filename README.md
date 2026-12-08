# Grapes Editor for Joomla

> [!WARNING]
> **Experimental proof of concept. Do not use it on a production site.**
>
> This project tests whether [GrapesJS](https://grapesjs.com) can be integrated with Joomla as a page and form editor. It is published only to share the progress of that proof of concept.
>
> - It will not stay in its current state for long. It is likely either to change drastically, with **no upgrade path** for anything you build with it, or to be archived.
> - There is no plan yet to develop or support it for production use.
> - Anything you create with it (pages, forms, submissions) may become unreadable by a later version.
>
> If you try it, use a throwaway Joomla site.

Grapes Editor puts the GrapesJS visual editor into Joomla's editor fields, so articles and modules can be laid out by drag and drop. It also adds a form builder that uses the same editor. It is GPL-licensed, uses the open-source GrapesJS core only (BSD-3), and has no other runtime dependencies.

## What the proof of concept does

Tested on Joomla 5.4 with the Cassiopeia template, MySQL 8 and PHP 8.3:

- **Editor:** GrapesJS as a Joomla editor plugin, with sections, rows, columns, text, images, buttons, read more and a permission-gated HTML block. Styles are saved as classes scoped to each document. The editor's panels follow the administrator template's light or dark color scheme.
- **Joomla integration:** links to menu items, articles and other content through Joomla's own pickers; images through com_media; Joomla modules and module positions placed into a layout; the core editor buttons (Article, Image, Menu, Module, Read more).
- **Content safety:** saved content keeps working when Joomla's text filters apply to the user, and content changed outside the editor is picked up again.
- **Forms:** a form builder in the same editor, with server-side validation, stored submissions, an admin email, spam traps and a no-JavaScript fallback. Forms are placed in pages as a block or with `{gjseditor-form N}`.
- **Caching:** pages with forms and modules work with Joomla's page and view caching.
- **Uninstall:** removes everything, with an option to keep the data.

Not done:

- not tried on Joomla 6, on PostgreSQL, or with third-party templates
- no performance measurements
- saving a module embedded in a page does not clear that page from Joomla's cache (the same as core `{loadmodule}`)

The findings behind each part are in [docs/spikes](docs/spikes/).

## Documents

The design notes describe the intended architecture. They also cover features that are designed but not built (marked v1 or v2); there is no plan to build them.

| # | Document | What it covers |
|---|----------|----------------|
| 01 | [Scope](docs/01-scope-and-goals.md) | Goals, non-goals, feature list |
| 02 | [Architecture](docs/02-architecture.md) | Package contents, data flow, rendering pipeline, platform targets |
| 03 | [Editor integration](docs/03-editor-integration.md) | Joomla editor provider API, save round-trip, read more, fallback editor, fullscreen |
| 04 | [Links and menus](docs/04-links-and-menus.md) | Menu item, article, contact and file links; SEF; multilingual |
| 05 | [Media](docs/05-media.md) | Bridge from the GrapesJS Asset Manager to com_media, image conventions |
| 06 | [Modules](docs/06-modules.md) | Module blocks, server rendering, canvas preview |
| 07 | [Forms](docs/07-forms.md) | Form builder, schema, submission pipeline, emails, privacy |
| 08 | [Blocks catalogue](docs/08-blocks-catalogue.md) | Block set, behaviors, extension SDK |
| 09 | [Data model](docs/09-data-model.md) | Tables, endpoints, events |
| 10 | [Security](docs/10-security.md) | Text filters, CSS/HTML sanitising, ACL, CSRF, uploads |
| 11 | [Limitations and risks](docs/11-limitations-and-risks.md) | Known limitations and risks |
| — | [Spike reports](docs/spikes/) | What was tested, and what was found |

Statements marked **(verify)** in the design notes were not confirmed against primary sources when they were written.

## Conventions

- Code, comments and documentation use US English.
- User-facing strings use British/NZ spelling (for example "colour", "organise"), in the `en-GB` language files.

## Development

Requirements: Node 22+ and Docker. The end-to-end tests also need a Joomla 5.4+ test site running in Docker Compose, with a `db` service (MySQL) and a `web` service, and with its site files in `public/`.

| Command | What it does |
|---|---|
| `npm run build` | Bundle the editor (`editor/src`) into `extensions/plg_editors_gjseditor/media` |
| `npm test` | Unit tests (Vitest) |
| `npm run test:php` | PHP unit tests for the pure services (plain asserts, in a `php:8.3-cli` container) |
| `npm run typecheck` | TypeScript check |
| `npm run package` | Build, then zip everything into `dist/pkg_gjseditor-<version>.zip` |
| `npm run deploy:lab` | Package and install into the test site with Joomla's CLI |
| `npm run e2e` | Playwright tests against the test site |
| `scripts/uninstall-check.sh [--keep-data]` | Uninstall from the test site, report anything left behind, reinstall and restore its data |

The scripts find the test site in `../joomla54-lab`, or in the folder given by `LAB_DIR`. The end-to-end tests read these environment variables:

| Variable | Meaning |
|---|---|
| `GJSEDITOR_BASE_URL` | The test site's URL (default `https://joomla54.localhost`) |
| `GJSEDITOR_ADMIN_USER`, `GJSEDITOR_ADMIN_PASSWORD` | A Super User account |
| `GJSEDITOR_TEST_PASSWORD` | The password of the per-group test accounts (`manager` and others) used by the filtered-user tests |
| `MAILPIT_URL` | A Mailpit API that receives the site's mail, for the form email tests |

Layout:

```
editor/src/              GrapesJS integration (TypeScript), built by Vite
extensions/
  com_gjseditor/         component: document storage, forms (admin, render, submit, store, email), editor endpoints
  plg_editors_gjseditor/ editor provider (GrapesJS in editor fields)
  plg_content_gjseditor/ saves documents with content, adds their CSS on the site
  pkg_gjseditor/         package manifest and installer script
spikes/                  throwaway scripts behind the spike reports in docs/spikes
tests/e2e/               Playwright tests
tests/php/               PHP unit tests (no PHPUnit dependency)
```

## License

GNU General Public License version 2 or later. See [LICENSE](LICENSE). GrapesJS is © its authors, under the BSD-3-Clause license.
