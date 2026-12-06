<?php

/**
 * @package     Trellis
 * @copyright   (C) 2026 Trellis contributors
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace Trellis\Plugin\Editors\Trellis\Extension;

use Joomla\CMS\Event\Editor\EditorSetupEvent;
use Joomla\CMS\Plugin\CMSPlugin;
use Joomla\Event\SubscriberInterface;
use Trellis\Plugin\Editors\Trellis\Provider\TrellisEditorProvider;

\defined('_JEXEC') or die;

final class Trellis extends CMSPlugin implements SubscriberInterface
{
    public static function getSubscribedEvents(): array
    {
        return ['onEditorSetup' => 'onEditorSetup'];
    }

    public function onEditorSetup(EditorSetupEvent $event): void
    {
        $this->loadLanguage();

        $event->getEditorsRegistry()->add(
            new TrellisEditorProvider($this->params, $this->getApplication(), $this->getDispatcher())
        );
    }
}
