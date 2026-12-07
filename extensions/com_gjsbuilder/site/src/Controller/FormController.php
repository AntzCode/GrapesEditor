<?php

/**
 * @package     GjsBuilder
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 */

namespace AntzCode\Component\GjsBuilder\Site\Controller;

use Joomla\CMS\Language\Text;
use Joomla\CMS\Log\Log;
use Joomla\CMS\MVC\Controller\BaseController;
use Joomla\CMS\Router\Route;
use Joomla\CMS\Session\Session;
use Joomla\CMS\Uri\Uri;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormMailer;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormRenderer;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormRepository;
use AntzCode\Component\GjsBuilder\Administrator\Service\FormSigner;

\defined('_JEXEC') or die;

/**
 * The submission pipeline (docs/07). format=json answers the forms script; without it the visitor is
 * redirected (post-redirect-get): to the page they came from with a message on success, or to the
 * uncached form view with their errors and values.
 */
class FormController extends BaseController
{
    public function submit(): void
    {
        $this->app->setHeader('Cache-Control', 'no-store');
        $this->app->getLanguage()->load('com_gjsbuilder', JPATH_SITE);

        $formId   = $this->input->post->getInt('form_id');
        $instance = preg_replace('/[^a-f0-9]/', '', $this->input->post->getString('instance', ''));
        $return   = $this->returnUrl();

        if (!Session::checkToken()) {
            $this->fail(403, Text::_('COM_GJSBUILDER_FORM_SESSION_EXPIRED'), $return);

            return;
        }

        $user = $this->app->getIdentity();
        $form = FormRepository::create()->findAvailable($formId, $user->getAuthorisedViewLevels(), $this->app->getLanguage()->getTag());

        if (!$form) {
            $this->fail(404, Text::_('COM_GJSBUILDER_FORM_UNAVAILABLE'), $return);

            return;
        }

        $stamp = FormSigner::verifyStamp($this->input->post->getString('stamp', ''));

        if (!$stamp || $stamp['f'] !== $formId || time() - $stamp['t'] > FormSigner::MAX_AGE) {
            $this->fail(400, Text::_('COM_GJSBUILDER_FORM_SESSION_EXPIRED'), $return);

            return;
        }

        $message = (string) ($form['settings']['message'] ?? '') ?: Text::_('COM_GJSBUILDER_FORM_THANK_YOU');

        // Honeypot filled or submitted faster than a person can: look successful, store and send nothing.
        if ($this->input->post->getString(FormSigner::honeypotName($formId), '') !== '' || time() - $stamp['t'] < FormSigner::MIN_SECONDS) {
            $this->succeed($message, $return);

            return;
        }

        $posted = $this->input->post->get('tf', [], 'array');
        $result = $form['schema']->validate(\is_array($posted) ? $posted : []);

        if ($result['errors']) {
            $this->invalid($form, $instance, $result, $return);

            return;
        }

        // "0"/false from the admin form means off; anything else (including unset) stores.
        $store = filter_var($form['settings']['store'] ?? true, FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE) ?? true;
        $id    = 0;

        if ($store) {
            $ip = (string) $this->input->server->getString('REMOTE_ADDR', '');

            try {
                $id = FormRepository::create()->storeSubmission($form, $result['values'], [
                    'context'  => $stamp['c'],
                    'item'     => $stamp['i'],
                    'url'      => $return,
                    'ip'       => FormRepository::anonymiseIp($ip),
                    'language' => $this->app->getLanguage()->getTag(),
                    'user'     => (int) $user->id,
                ]);
            } catch (\Throwable $e) {
                // Details go to the log, never to the visitor.
                Log::add('Grapes Builder form ' . $formId . ' could not store a submission: ' . $e->getMessage(), Log::ERROR, 'gjsbuilder');
                $this->fail(500, Text::_('COM_GJSBUILDER_FORM_STORE_FAILED'), $return);

                return;
            }
        }

        FormMailer::send($form, $result['values'], $id);
        $this->succeed($message, $return);
    }

    /**
     * A fresh CSRF token and render stamp, for forms on cached pages (docs/07, "Page cache vs CSRF").
     * Starting the session here also gives a visitor of a cached page their session cookie.
     *
     * The stamp is dated when the page was loaded (the script sends the seconds since, capped at an hour),
     * so the time trap still measures how long the visitor took. A bot running the script can claim any
     * elapsed time up to the cap: against those the time trap is no defence, only against plain posters.
     * The source (context, item) of the page's own stamp is carried over when it verifies.
     */
    public function token(): void
    {
        $this->app->setHeader('Cache-Control', 'no-store');

        // POST only: the page cache stores guest GET responses, and a token response must never be shared.
        if ($this->input->getMethod() !== 'POST') {
            $this->app->setHeader('Allow', 'POST');
            $this->json(['ok' => false], 405);

            return;
        }

        $formId  = $this->input->getInt('form_id');
        $elapsed = max(0, min(3600, $this->input->getInt('elapsed', 0)));
        $old     = FormSigner::verifyStamp($this->input->getString('stamp', ''));
        $source  = $old && $old['f'] === $formId ? $old : ['c' => '', 'i' => 0];

        $this->json([
            'token' => Session::getFormToken(),
            'stamp' => FormSigner::stamp($formId, $source['c'], $source['i'], time() - $elapsed),
        ]);
    }

    private function invalid(array $form, string $instance, array $result, string $return): void
    {
        $errors = [];

        foreach ($result['errors'] as $name => $error) {
            $errors[$name] = FormRenderer::errorText($error, (array) $form['schema']->field($name));
        }

        if ($this->isJson()) {
            $this->json(['ok' => false, 'message' => Text::_('COM_GJSBUILDER_FORM_HAS_ERRORS'), 'errors' => $errors], 422);

            return;
        }

        // The summary goes to the message queue on purpose: a queued message is what stops the System -
        // Page Cache plugin from storing (or serving) the form page that shows this visitor's values.
        $this->app->enqueueMessage(Text::_('COM_GJSBUILDER_FORM_HAS_ERRORS'), 'error');
        $this->app->setUserState('com_gjsbuilder.form.' . $form['id'] . '.' . $instance, [
            'values' => $result['values'],
            'errors' => $result['errors'],
            'return' => $return,
        ]);
        $this->setRedirect(Route::_('index.php?option=com_gjsbuilder&view=form&id=' . $form['id'] . '&instance=' . $instance, false));
    }

    private function succeed(string $message, string $return): void
    {
        if ($this->isJson()) {
            $this->json(['ok' => true, 'message' => $message]);

            return;
        }

        // The message goes to the template's message area, not into the (cached) content, and a queued
        // message also stops the page cache from serving this visitor a stored copy.
        $this->app->enqueueMessage(strip_tags($message), 'success');
        $this->setRedirect($return);
    }

    private function fail(int $status, string $message, string $return): void
    {
        if ($this->isJson()) {
            $this->json(['ok' => false, 'message' => $message], $status);

            return;
        }

        $this->app->enqueueMessage($message, 'error');
        $this->setRedirect($return);
    }

    /** Only internal URLs; anything else goes to the home page. */
    private function returnUrl(): string
    {
        $url = (string) base64_decode($this->input->post->getBase64('return', ''), true);

        return $url !== '' && Uri::isInternal($url) ? $url : Uri::root();
    }

    private function isJson(): bool
    {
        return $this->input->getCmd('format') === 'json';
    }

    /** Output goes into the JSON document (format=json), which Joomla sends with the status set here. */
    private function json(array $data, int $status = 200): void
    {
        if ($status !== 200) {
            $this->app->setHeader('status', $status, true);
        }

        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}
