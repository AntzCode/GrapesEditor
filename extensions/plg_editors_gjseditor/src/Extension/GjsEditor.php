<?php

/**
 * @package     GjsEditor
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Plugin\Editors\GjsEditor\Extension;

use Joomla\CMS\Event\Editor\EditorSetupEvent;
use Joomla\CMS\Plugin\CMSPlugin;
use Joomla\Event\SubscriberInterface;
use AntzCode\Plugin\Editors\GjsEditor\Provider\GjsEditorEditorProvider;

\defined('_JEXEC') or die;

final class GjsEditor extends CMSPlugin implements SubscriberInterface
{
    public static function getSubscribedEvents(): array
    {
        return ['onEditorSetup' => 'onEditorSetup'];
    }

    public function onEditorSetup(EditorSetupEvent $event): void
    {
        $this->loadLanguage();

        $event->getEditorsRegistry()->add(
            new GjsEditorEditorProvider($this->params, $this->getApplication(), $this->getDispatcher())
        );
    }
}
