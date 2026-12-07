<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Administrator\Controller;

use Joomla\CMS\Factory;
use Joomla\CMS\MVC\Controller\BaseController;
use Joomla\CMS\Response\JsonResponse;
use Joomla\Database\DatabaseInterface;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormRepository;
use AntzCode\Component\GjsBuilder\Administrator\Service\ModuleLoader;
use AntzCode\Component\GjsBuilder\Administrator\Service\PreviewToken;

\defined('_JEXEC') or die;

/**
 * JSON endpoints for the builder (docs/09). Called with an X-CSRF-Token header.
 */
class BuilderController extends BaseController
{
    /** Site modules, positions and chromes for the block panel. */
    public function modules(): void
    {
        $this->checkToken('get');

        $loader = ModuleLoader::create();

        $this->respond([
            'modules'   => $loader->listForBuilder($this->input->getString('search', '')),
            'positions' => $loader->positions(),
            'chromes'   => ModuleLoader::chromes($this->siteTemplate()),
        ]);
    }

    /** Forms for the page builder's "Joomla forms" blocks. */
    public function forms(): void
    {
        $this->checkToken('get');

        $this->respond(FormRepository::create()->listForBuilder());
    }

    /** A signed token for the site preview renderer, carrying this user's access levels. */
    public function sign(): void
    {
        $this->checkToken('get');

        $user   = $this->app->getIdentity();
        $type   = $this->input->getCmd('type', 'module');
        $claims = [
            'type'      => \in_array($type, ['module', 'position', 'form'], true) ? $type : 'module',
            'id'        => $this->input->getInt('id'),
            'position'  => $this->input->getCmd('position', ''),
            'chrome'    => $this->input->getCmd('chrome', 'none'),
            'showtitle' => $this->input->getCmd('showtitle', 'inherit'),
            'lang'      => $this->input->getString('lang', '*'),
            'levels'    => array_values(array_unique(array_map('intval', $user->getAuthorisedViewLevels()))),
            'uid'       => (int) $user->id,
        ];

        $this->respond(['token' => PreviewToken::sign($claims)]);
    }

    /** Output goes into the JSON document (format=json), so Joomla sends it with proper headers. */
    private function respond(array $data): void
    {
        $this->app->setHeader('Cache-Control', 'no-store');
        echo new JsonResponse($data);
    }

    private function siteTemplate(): string
    {
        $db    = Factory::getContainer()->get(DatabaseInterface::class);
        $query = $db->getQuery(true)
            ->select($db->quoteName('template'))
            ->from($db->quoteName('#__template_styles'))
            ->where($db->quoteName('client_id') . ' = 0')
            ->where($db->quoteName('home') . ' = ' . $db->quote('1'));

        return preg_replace('/[^a-z0-9_-]/i', '', (string) $db->setQuery($query)->loadResult()) ?: 'cassiopeia';
    }
}
