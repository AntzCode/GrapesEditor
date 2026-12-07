# Spike S3: canvas fidelity

- **Date:** 2026-12-07
- **Site:** Joomla 5.4.12 lab, Cassiopeia (default style: `colors_standard`, no font scheme)
- **Test:** [`tests/e2e/s3-fidelity.spec.ts`](../../tests/e2e/s3-fidelity.spec.ts), passing. `S3_SHOTS=1` writes the screenshots below.

## Result: the canvas matches the site for Cassiopeia

The test builds one document: a section with a styled heading, a paragraph, a 1/3 + 2/3 row with an image and a button, and a form block. It saves the document, then measures the same elements in the canvas and on the published page:

- typography: font family, size, weight, line height;
- colours: text and background;
- box: border radius, padding, margin, alignment;
- width: layout elements as a share of their container; images and buttons in pixels.

Every value matches. That includes the scoped document CSS (the heading's colour and centring) and Bootstrap's form styling in the form preview.

| Canvas | Site |
|---|---|
| ![Canvas](img/s3-canvas.png) | ![Site](img/s3-site.png) |

## What the canvas loads

The editor plugin discovers these from the default site template style. It uses the plugin's "Canvas styles" setting instead when that is set:

1. `media/templates/site/<template>/css/template.min.css`
2. **The style's colour and font sheets** (`css/global/<colorName>.min.css`, `<useFontScheme>.min.css`). These were missing before this spike: Cassiopeia defines its colour variables there, and without them buttons rendered transparent.
3. `css/user.css`, if the site has one
4. Font Awesome
5. Grapes Builder's base layout CSS and the forms CSS

## Gaps

1. **Content width.** The canvas is as wide as the editor. The site's content column is narrower: Cassiopeia's container, minus any sidebars. A section's 1200px container is centred in the canvas but fills the column on the site. Proportions match; absolute widths don't. The device buttons (tablet, mobile) show narrower widths. **v1:** add a "Site" device whose width is the template's content width, set in the plugin options.
2. **Template rules scoped to page structure.** Template CSS written for `.com-content-article__body p`, `main h2` or sidebar positions doesn't match in the canvas, because the canvas has no template page around the document. Cassiopeia has no such rules for content, so this didn't show up here. **v1:** an option to wrap the canvas body in the template's article classes.
3. **Only the default template style.** A page shown with another style (menu item assignment, another colour scheme) is previewed with the default style's sheets.
4. **No template JavaScript** in the canvas, by design. Anything a template builds with script (sliders, sticky headers) shows unstyled or static.
5. **Module and form previews are static HTML** rendered by the site. They can't be interacted with, and a module whose output depends on the current page (breadcrumbs, menus with an active item) previews as it would on the home page.
6. **Third-party templates are not tested.** The same test works with any template: install it, make it the default, run `S3_SHOTS=1 ./scripts/e2e-lab.sh s3-fidelity`, and read the reported gaps.
