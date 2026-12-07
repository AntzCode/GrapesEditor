<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Plugin\Content\GjsBuilder\Extension;

use Joomla\CMS\Event\Content\ContentPrepareEvent;
use Joomla\CMS\Event\Model\AfterSaveEvent;
use Joomla\CMS\Event\Model\BeforeSaveEvent;
use Joomla\CMS\Plugin\CMSPlugin;
use Joomla\Event\SubscriberInterface;
use AntzCode\Component\GjsBuilder\Administrator\Service\CssSanitiser;
use AntzCode\Component\GjsBuilder\Administrator\Service\DocumentStore;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormRenderer;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormRepository;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormSigner;
use AntzCode\Component\GjsBuilder\Administrator\Service\ModuleLoader;

\defined('_JEXEC') or die;

/**
 * Stores builder documents when content is saved, and attaches their CSS when content is shown.
 */
final class GjsBuilder extends CMSPlugin implements SubscriberInterface
{
    /** Contexts whose saves carry builder documents, mapped to the item property holding the text. */
    private const SAVE_CONTEXTS = [
        'com_content.article' => 'articletext',
        'com_content.form'    => 'articletext',
    ];

    private const MAX_PROJECT_BYTES = 5 * 1024 * 1024;
    private const MAX_CSS_BYTES     = 1024 * 1024;

    /** @var array<string, array{uuid: string, project: string, css: string}> Validated documents awaiting the item id. */
    private array $pending = [];

    /** @var array<string, true> Documents whose CSS is already on the page. */
    private array $attached = [];

    public static function getSubscribedEvents(): array
    {
        return [
            'onContentBeforeSave' => 'onContentBeforeSave',
            'onContentAfterSave'  => 'onContentAfterSave',
            'onContentPrepare'    => 'onContentPrepare',
        ];
    }

    public function onContentBeforeSave(BeforeSaveEvent $event): void
    {
        $context = $event->getContext();

        if (!isset(self::SAVE_CONTEXTS[$context])) {
            return;
        }

        $field = self::SAVE_CONTEXTS[$context];
        $input = $this->getApplication()->getInput()->post->get('gjsbuilder', [], 'raw');
        $data  = \is_array($input[$field] ?? null) ? $input[$field] : null;

        if (!$data) {
            return;
        }

        $uuid    = (string) ($data['uuid'] ?? '');
        $project = (string) ($data['project'] ?? '');
        $css     = (string) ($data['css'] ?? '');

        if (
            !preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/', $uuid)
            || \strlen($project) > self::MAX_PROJECT_BYTES
            || \strlen($css) > self::MAX_CSS_BYTES
            || !\is_array(json_decode($project, true))
        ) {
            return;
        }

        $this->pending[$context] = [
            'uuid'    => $uuid,
            'project' => $project,
            'css'     => CssSanitiser::sanitise($css, $uuid),
        ];
    }

    public function onContentAfterSave(AfterSaveEvent $event): void
    {
        $context = $event->getContext();
        $doc     = $this->pending[$context] ?? null;

        if (!$doc) {
            return;
        }

        unset($this->pending[$context]);

        $item = $event->getItem();
        $text = (string) ($item->introtext ?? '');

        if (!empty($item->fulltext)) {
            $text .= '<hr id="system-readmore">' . $item->fulltext;
        }

        // Only keep documents the saved text still refers to (the filter or the user may have removed it).
        if (!\in_array($doc['uuid'], DocumentStore::findUuids($text), true)) {
            return;
        }

        $store    = DocumentStore::create();
        $existing = $store->find($doc['uuid']);

        // Save as Copy posts the source's document: give the copy its own, so the source keeps its styles.
        if ($existing && (int) $existing->item_id > 0 && (int) $existing->item_id !== (int) $item->id) {
            $doc  = $this->forkDocument($doc, $item);
            $text = (string) $item->introtext . (empty($item->fulltext) ? '' : '<hr id="system-readmore">' . $item->fulltext);
        }

        $store->save(
            $doc['uuid'],
            'com_content.article',
            (int) $item->id,
            self::SAVE_CONTEXTS[$context],
            $doc['project'],
            $doc['css'],
            $text,
            (int) $this->getApplication()->getIdentity()?->id,
            '0.1.0'
        );
    }

    /**
     * Render module and position placeholders (docs/06, "Placeholder format"). Placeholders are always empty
     * elements, so a simple pattern finds them; the opening tag is kept so document styles still apply.
     */
    private function expandPlaceholders(string $text): string
    {
        if (!str_contains($text, 'data-gjsbuilder-module') && !str_contains($text, 'data-gjsbuilder-position')) {
            return $text;
        }

        $loader   = ModuleLoader::create();
        $levels   = $this->getApplication()->getIdentity()?->getAuthorisedViewLevels() ?? [1];
        $language = ModuleLoader::currentLanguage();

        return preg_replace_callback(
            '#(<div\b[^>]*\bdata-gjsbuilder-(module|position)="([^"]*)"[^>]*>)\s*</div>#',
            function (array $m) use ($loader, $levels, $language): string {
                $attrs  = $m[1];
                $chrome = preg_match('/\bdata-gjsbuilder-chrome="([a-zA-Z0-9_-]*)"/', $attrs, $c) ? $c[1] : 'none';

                if ($m[2] === 'position') {
                    $html = $loader->renderPosition(preg_replace('/[^a-zA-Z0-9_-]/', '', $m[3]), $chrome);
                } else {
                    $title = preg_match('/\bdata-gjsbuilder-showtitle="(show|hide|inherit)"/', $attrs, $t) ? $t[1] : 'inherit';
                    $html  = $loader->render((int) $m[3], $chrome, $title, $levels, $language);
                }

                return $attrs . $html . '</div>';
            },
            $text
        ) ?? $text;
    }

    /**
     * Replace form placeholders (<div class="gjsbuilder-form" data-gjsbuilder-form="ID"></div>) with the rendered
     * form. Only for HTML pages, and never while Smart Search indexes content. The output is the same for
     * every visitor (no errors, values or messages), because content output is cached (S7).
     */
    private function expandForms(string $text, string $context, int $itemId): string
    {
        if (!str_contains($text, 'data-gjsbuilder-form') || str_starts_with($context, 'com_finder')) {
            return $text;
        }

        $doc = $this->getApplication()->getDocument();

        if (!$doc || $doc->getType() !== 'html') {
            return $text;
        }

        $app        = $this->getApplication();
        $levels     = $app->getIdentity()?->getAuthorisedViewLevels() ?? [1];
        $language   = $app->getLanguage()->getTag();
        $repository = FormRepository::create();
        $seen       = [];

        return preg_replace_callback(
            '#(<div\b[^>]*\bdata-gjsbuilder-form="(\d+)"[^>]*>)\s*</div>#',
            function (array $m) use ($repository, $levels, $language, $context, $itemId, &$seen): string {
                $formId = (int) $m[2];
                $form   = $repository->findAvailable($formId, $levels, $language);

                if (!$form) {
                    return $m[1] . '</div>';
                }

                $seen[$formId] = ($seen[$formId] ?? 0) + 1;
                $instance      = FormSigner::instanceKey($formId, $context, $itemId, $seen[$formId]);

                if ($form['css'] !== '' && !isset($this->attached['form:' . $formId])) {
                    $this->attached['form:' . $formId] = true;
                    $this->getApplication()->getDocument()->getWebAssetManager()->addInlineStyle($form['css']);
                }

                return $m[1] . FormRenderer::render($form, $instance, ['context' => $context, 'item' => $itemId]) . '</div>';
            },
            $text
        ) ?? $text;
    }

    /**
     * Move a document to a new UUID: rewrite the item's stored text and the CSS scope to match.
     *
     * @param  array{uuid: string, project: string, css: string}  $doc
     *
     * @return array{uuid: string, project: string, css: string}
     */
    private function forkDocument(array $doc, object $item): array
    {
        $old     = $doc['uuid'];
        $new     = DocumentStore::newUuid();
        $replace = [
            'data-gjsbuilder-doc="' . $old . '"'      => 'data-gjsbuilder-doc="' . $new . '"',
            CssSanitiser::scopeClass($old) . '"'   => CssSanitiser::scopeClass($new) . '"',
            CssSanitiser::scopeClass($old) . ' '   => CssSanitiser::scopeClass($new) . ' ',
        ];

        $item->introtext = strtr((string) $item->introtext, $replace);
        $item->fulltext  = strtr((string) ($item->fulltext ?? ''), $replace);

        DocumentStore::create()->updateItemText('#__content', (int) $item->id, $item->introtext, $item->fulltext);

        return [
            'uuid'    => $new,
            'project' => $doc['project'],
            'css'     => str_replace('.' . CssSanitiser::scopeClass($old), '.' . CssSanitiser::scopeClass($new), $doc['css']),
        ];
    }

    public function onContentPrepare(ContentPrepareEvent $event): void
    {
        $item = $event->getItem();

        if (!isset($item->text) || !\is_string($item->text)) {
            return;
        }

        // {gjsbuilder-form 5} in any content (TinyMCE articles, custom modules) is a form placeholder too.
        if (str_contains($item->text, '{gjsbuilder-form')) {
            $item->text = preg_replace(
                '#(?:<p>\s*)?\{gjsbuilder-form\s+(\d+)\s*\}(?:\s*</p>)?#',
                '<div class="gjsbuilder-form" data-gjsbuilder-form="$1"></div>',
                $item->text
            );
        }

        if (!str_contains($item->text, 'data-gjsbuilder-')) {
            return;
        }

        if ($this->getApplication()->isClient('site')) {
            $item->text = $this->expandPlaceholders($item->text);
            $item->text = $this->expandForms($item->text, (string) $event->getContext(), (int) ($item->id ?? 0));
        }

        $uuids = array_filter(
            DocumentStore::findUuids($item->text),
            fn (string $uuid) => !isset($this->attached[$uuid])
        );

        if (!$uuids) {
            return;
        }

        $doc = $this->getApplication()->getDocument();

        if (!$doc || $doc->getType() !== 'html') {
            return;
        }

        $wa = $doc->getWebAssetManager();

        if (!$wa->assetExists('style', 'plg_content_gjsbuilder.base')) {
            $wa->registerStyle('plg_content_gjsbuilder.base', 'plg_content_gjsbuilder/gjsbuilder.css', ['version' => '0.1.0']);
        }

        $wa->useStyle('plg_content_gjsbuilder.base');

        foreach (DocumentStore::create()->cssFor($uuids) as $uuid => $css) {
            $this->attached[$uuid] = true;

            if ($css !== '') {
                $wa->addInlineStyle($css, ['name' => 'plg_content_gjsbuilder.doc.' . $uuid], [], ['plg_content_gjsbuilder.base']);
            }
        }
    }
}
