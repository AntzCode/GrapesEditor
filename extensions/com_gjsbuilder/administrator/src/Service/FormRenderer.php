<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\Service;

use Joomla\CMS\Factory;
use Joomla\CMS\HTML\HTMLHelper;
use Joomla\CMS\Language\Text;
use Joomla\CMS\Layout\FileLayout;
use Joomla\CMS\Router\Route;
use Joomla\CMS\Uri\Uri;

\defined('_JEXEC') or die;

/**
 * Server-side form rendering (docs/07, "Site rendering"). The stored layout holds empty field placeholders
 * (<div data-gjsbuilder-field="email"></div>); each becomes the JLayout `field.<type>` of com_gjsbuilder, which
 * templates can override in html/layouts/com_gjsbuilder/field/.
 *
 * $state (errors and old values) is only passed by com_gjsbuilder' own, uncached form view. A form embedded
 * in content is always rendered without it, because content output is cached and shared (S7).
 */
final class FormRenderer
{
    /**
     * @param  array{context?: string, item?: int, return?: string}  $source
     * @param  array{values?: array<string, mixed>, errors?: array<string, array>}  $state
     */
    public static function render(array $form, string $instance, array $source = [], array $state = []): string
    {
        $app = Factory::getApplication();
        $app->getLanguage()->load('com_gjsbuilder', JPATH_SITE);

        /** @var FormSchema $schema */
        $schema  = $form['schema'];
        $prefix  = 'tf' . $form['id'] . '-' . $instance;
        $values  = (array) ($state['values'] ?? []);
        $errors  = (array) ($state['errors'] ?? []);
        $placed  = [];

        $renderField = static function (array $field) use ($prefix, $values, $errors): string {
            $name = $field['name'];

            return (new FileLayout('field.' . $field['type'], null, ['component' => 'com_gjsbuilder', 'client' => 0]))->render([
                'field' => $field,
                'id'    => $prefix . '-' . $name,
                'name'  => 'tf[' . $name . ']',
                'value' => \array_key_exists($name, $values) ? $values[$name] : ($field['default'] ?? ''),
                'error' => isset($errors[$name]) ? self::errorText($errors[$name], $field) : '',
            ]);
        };

        $layout = preg_replace_callback(
            FormLayout::PLACEHOLDER,
            static function (array $m) use ($schema, $renderField, &$placed): string {
                $name  = FormLayout::attributes($m[1])['data-gjsbuilder-field'] ?? '';
                $field = $schema->field($name);

                if (!$field || isset($placed[$name])) {
                    return '';
                }

                $placed[$name] = true;

                // The definitions in the placeholder are for the builder; visitors get its classes only.
                return FormLayout::publicOpeningTag($m[1]) . $renderField($field) . '</div>';
            },
            $form['layout_html']
        ) ?? '';

        // Fields the layout doesn't place still render, after it, so a form is never missing an input.
        foreach ($schema->fields() as $field) {
            if (!isset($placed[$field['name']])) {
                $layout .= $renderField($field);
                $placed[$field['name']] = true;
            }
        }

        if (!array_filter($schema->fields(), static fn (array $f) => $f['type'] === 'submit')) {
            $layout .= $renderField(['name' => 'submit', 'type' => 'submit', 'label' => Text::_('COM_GJSBUILDER_FORM_SUBMIT')]);
        }

        // The error summary for a no-JS visitor is a queued Joomla message (see FormController::invalid).
        $return  = $source['return'] ?? Uri::getInstance()->toString();
        $summary = '';
        $honeypot = FormSigner::honeypotName($form['id']);

        self::useAssets();

        return '<form class="gjsbuilder-form__form" id="' . $prefix . '" method="post" novalidate'
            . ' action="' . self::e(Route::_('index.php?option=com_gjsbuilder&task=form.submit', false)) . '"'
            . ' data-token-url="' . self::e(Route::_('index.php?option=com_gjsbuilder&task=form.token&format=json&form_id=' . $form['id'], false)) . '">'
            . '<div class="gjsbuilder-form__status" role="status" aria-live="polite" tabindex="-1">' . $summary . '</div>'
            . $layout
            . '<div class="gjsbuilder-hp" aria-hidden="true"><label>' . Text::_('COM_GJSBUILDER_FORM_HONEYPOT')
            . ' <input type="text" name="' . $honeypot . '" value="" tabindex="-1" autocomplete="off"></label></div>'
            . '<input type="hidden" name="form_id" value="' . $form['id'] . '">'
            . '<input type="hidden" name="instance" value="' . self::e($instance) . '">'
            . '<input type="hidden" name="stamp" value="' . self::e(FormSigner::stamp($form['id'], $source['context'] ?? '', (int) ($source['item'] ?? 0))) . '">'
            . '<input type="hidden" name="return" value="' . self::e(base64_encode($return)) . '">'
            // Printed exactly as Joomla's cache workarounds expect, so cached pages get the visitor's token (S7).
            . HTMLHelper::_('form.token')
            . '</form>';
    }

    /** @param array{0: string, 1?: mixed} $error */
    public static function errorText(array $error, array $field): string
    {
        $key = 'COM_GJSBUILDER_FORM_ERROR_' . strtoupper($error[0]);

        if ($error[0] === 'required' && !empty($field['requiredMessage'])) {
            return (string) $field['requiredMessage'];
        }

        return isset($error[1]) ? Text::sprintf($key, $error[1]) : Text::_($key);
    }

    private static function useAssets(): void
    {
        $doc = Factory::getApplication()->getDocument();

        if ($doc && $doc->getType() === 'html') {
            $wa = $doc->getWebAssetManager();
            $wa->getRegistry()->addExtensionRegistryFile('com_gjsbuilder');
            $wa->useStyle('com_gjsbuilder.forms')->useScript('com_gjsbuilder.forms');
            Text::script('COM_GJSBUILDER_FORM_NETWORK_ERROR');
            Text::script('COM_GJSBUILDER_FORM_SENDING');
        }
    }

    private static function e(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
}
