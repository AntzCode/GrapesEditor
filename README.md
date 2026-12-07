# Grapes Builder: a GrapesJS page and form builder for Joomla

## Goal

Build one open-source (GPL) extension package for page building and forms on our own Joomla sites, as a tool we fully control and can shape to our own editing workflow:

- **Page building:** visual drag-and-drop page building, including dropping Joomla modules into a layout.
- **Forms:** flexible forms with stored submissions, notification emails and export.

The package is built on [GrapesJS](https://grapesjs.com) (BSD-3, open-source core only). It does not use the commercial GrapesJS Studio SDK.

## Documents

| # | Document | What it covers |
|---|----------|----------------|
| 01 | [Scope and goals](docs/01-scope-and-goals.md) | Goals, non-goals, feature list |
| 02 | [Architecture](docs/02-architecture.md) | Package contents, data flow, rendering pipeline, platform targets |
| 03 | [Editor integration](docs/03-editor-integration.md) | Joomla editor provider API, save round-trip, readmore, fallback editor, fullscreen |
| 04 | [Links and menus](docs/04-links-and-menus.md) | Menu item, article, contact and file links; SEF; multilingual |
| 05 | [Media](docs/05-media.md) | Bridge from the GrapesJS Asset Manager to com_media, image conventions |
| 06 | [Modules](docs/06-modules.md) | Drag-and-drop module blocks, server rendering, canvas preview |
| 07 | [Forms](docs/07-forms.md) | Form builder, schema, submission pipeline, emails, privacy |
| 08 | [Blocks catalogue](docs/08-blocks-catalogue.md) | Block set, behaviors, extension SDK |
| 09 | [Data model](docs/09-data-model.md) | Tables, endpoints, events |
| 10 | [Security](docs/10-security.md) | Text filters, CSS/HTML sanitising, ACL, CSRF, uploads |
| 11 | [Limitations and risks](docs/11-limitations-and-risks.md) | Risk register with mitigations |

## Conventions

- Code, comments and documentation use US English.
- UI language: **NZ English** (British spelling, e.g. "colour", "organise") for all user-facing strings, in the `en-GB` language files.
- Statements marked **(verify)** were not confirmed against primary sources when they were written.
- Sources checked (2026-12): Joomla 5.4-dev source (editor API, ModuleHelper, LoadModule, SEF plugin, Session, modal select fields, media field), manual.joomla.org, and GrapesJS docs (storage, assets, components, symbols).

## Development

Requirements: Node 22+, Docker, and a Joomla 5.4+ test site. The lab site is an lpcp project in `../joomla54-lab`; set `LAB_DIR` to use
another folder.

| Command | What it does |
|---|---|
| `npm run build` | Bundle the editor (`editor/src`) into `extensions/plg_editors_gjsbuilder/media` |
| `npm test` | Unit tests (Vitest) |
| `npm run test:php` | PHP unit tests for the pure services (plain asserts, in a `php:8.3-cli` container) |
| `npm run typecheck` | TypeScript check |
| `npm run package` | Build, then zip everything into `dist/pkg_gjsbuilder-<version>.zip` |
| `npm run deploy:lab` | Package and install into the lab site with Joomla's CLI |
| `npm run e2e` | Playwright tests against the lab site (credentials come from the lab's `CREDENTIALS.md`; form emails are read from the lab's Mailpit) |
| `scripts/uninstall-check.sh [--keep-data]` | Uninstall from the lab, report anything left behind, reinstall and restore the lab's data |

Layout:

```
editor/src/            GrapesJS integration (TypeScript), built by Vite
extensions/
  com_gjsbuilder/         component: document storage, forms (admin, render, submit, store, email), builder endpoints
  plg_editors_gjsbuilder/ editor provider (the builder in editor fields)
  plg_content_gjsbuilder/ saves documents with content, adds their CSS on the site
  pkg_gjsbuilder/         package manifest and installer script
spikes/                throwaway scripts behind the spike reports in docs/spikes
tests/e2e/             Playwright tests
tests/php/             PHP unit tests (no PHPUnit dependency)
```
