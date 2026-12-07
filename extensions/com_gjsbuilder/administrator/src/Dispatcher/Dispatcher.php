<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\Dispatcher;

use Joomla\CMS\Access\Exception\NotAllowed;
use Joomla\CMS\Dispatcher\ComponentDispatcher;

\defined('_JEXEC') or die;

class Dispatcher extends ComponentDispatcher
{
    /**
     * The builder's endpoints serve anyone who can write content, not only users who manage Grapes Builder.
     */
    protected function checkAccess()
    {
        $task = $this->input->getCmd('task', '');

        if (str_starts_with($task, 'builder.')) {
            $user = $this->app->getIdentity();

            if ($user->authorise('core.manage', 'com_gjsbuilder') || $user->authorise('core.create', 'com_content')
                || $user->authorise('core.edit', 'com_content') || $user->authorise('core.edit.own', 'com_content')) {
                return;
            }

            throw new NotAllowed($this->app->getLanguage()->_('JERROR_ALERTNOAUTHOR'), 403);
        }

        parent::checkAccess();
    }
}
