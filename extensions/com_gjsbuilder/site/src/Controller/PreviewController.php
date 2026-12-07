<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Site\Controller;

use Joomla\CMS\MVC\Controller\BaseController;
use Joomla\CMS\Response\JsonResponse;
use Joomla\CMS\Uri\Uri;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormRenderer;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormRepository;
use AntzCode\Component\GjsBuilder\Administrator\Service\ModuleLoader;
use AntzCode\Component\GjsBuilder\Administrator\Service\PreviewToken;

\defined('_JEXEC') or die;

/**
 * Renders previews for the builder canvas in the site application, so modules get the site template's
 * chromes and overrides (docs/06). Authorised by a signed token from the admin builder, not the session.
 */
class PreviewController extends BaseController
{
    public function render(): void
    {
        $this->app->setHeader('X-Robots-Tag', 'noindex');
        $this->app->setHeader('Cache-Control', 'no-store');

        $claims = PreviewToken::verify($this->input->post->getString('token', ''));

        if (!$claims) {
            $this->app->setHeader('status', 403, true);
            $this->respond(['error' => 'invalid or expired token'], false);

            return;
        }

        $levels = array_map('intval', (array) ($claims['levels'] ?? [1]));
        $lang   = (string) ($claims['lang'] ?? '*');
        $loader = ModuleLoader::create();

        if ($claims['type'] === 'form') {
            $html = $this->renderForm((int) $claims['id'], $levels, $lang === '*' ? null : $lang);
        } else {
            $html = $claims['type'] === 'position'
                ? $loader->renderPosition((string) $claims['position'], (string) $claims['chrome'])
                : $loader->render((int) $claims['id'], (string) $claims['chrome'], (string) $claims['showtitle'], $levels, $lang === '*' ? null : $lang);
        }

        $this->respond(['html' => $html] + $this->assets());
    }

    /** A form as the site renders it (static in the canvas: no script runs there). */
    private function renderForm(int $id, array $levels, ?string $lang): string
    {
        $form = FormRepository::create()->findAvailable($id, $levels, $lang);

        if (!$form) {
            return '';
        }

        if ($form['css'] !== '') {
            $this->app->getDocument()->getWebAssetManager()->addInlineStyle($form['css']);
        }

        return FormRenderer::render($form, 'preview', ['context' => 'com_gjsbuilder.preview']);
    }

    /** Stylesheets and scripts the render asked for, as absolute URLs, for the canvas to load. */
    private function assets(): array
    {
        $wa     = $this->app->getDocument()->getWebAssetManager();
        $root   = rtrim(Uri::root(), '/');
        $styles = [];
        $inline = [];

        foreach ($wa->getAssets('style', true) as $asset) {
            $uri = $asset->getUri();

            if ($uri) {
                $styles[] = preg_match('#^(https?:)?//#', $uri) ? $uri : $root . '/' . ltrim(preg_replace('#^' . preg_quote(Uri::root(true), '#') . '#', '', $uri), '/');
            } elseif ($asset->getOption('inline')) {
                $inline[] = (string) $asset->getOption('content');
            }
        }

        return ['styles' => array_values(array_unique($styles)), 'inlineStyles' => $inline];
    }

    /** Output goes into the JSON document, so Joomla sends it with the headers set above. */
    private function respond(array $data, bool $success = true): void
    {
        echo new JsonResponse($data, null, !$success);
    }
}
