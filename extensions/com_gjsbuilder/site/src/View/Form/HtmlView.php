<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Site\View\Form;

use Joomla\CMS\Factory;
use Joomla\CMS\MVC\View\HtmlView as BaseHtmlView;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormRenderer;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormRepository;

\defined('_JEXEC') or die;

/**
 * A form on its own page. It is where a visitor without JavaScript lands when their submission has errors,
 * with those errors and their values; v1 also offers it as a menu item type.
 */
class HtmlView extends BaseHtmlView
{
    public string $html = '';

    public string $title = '';

    public function display($tpl = null)
    {
        $app      = Factory::getApplication();
        $id       = $app->getInput()->getInt('id');
        $instance = preg_replace('/[^a-f0-9]/', '', $app->getInput()->getString('instance', '')) ?: 'page';
        $form     = FormRepository::create()->findAvailable($id, $app->getIdentity()->getAuthorisedViewLevels(), $app->getLanguage()->getTag());

        if (!$form) {
            throw new \Exception($app->getLanguage()->_('COM_GJSBUILDER_FORM_UNAVAILABLE'), 404);
        }

        $key   = 'com_gjsbuilder.form.' . $id . '.' . $instance;
        $state = (array) $app->getUserState($key, []);
        $app->setUserState($key, null);

        $this->title = $form['title'];
        $this->html  = FormRenderer::render($form, $instance, ['context' => 'com_gjsbuilder.form', 'item' => $id, 'return' => $state['return'] ?? null], $state);

        $this->getDocument()->setTitle($form['title']);
        $this->getDocument()->setMetaData('robots', 'noindex, nofollow');

        if ($form['css'] !== '') {
            $this->getDocument()->getWebAssetManager()->addInlineStyle($form['css']);
        }

        parent::display($tpl);
    }
}
