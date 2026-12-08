<?php
/**
 * @package     GjsEditor
 * @copyright   (C) 2026 AntzCode
 * @license     GNU General Public License version 2 or later; see LICENSE
 *
 * Spike S6: what does Joomla's text filter do to Grapes Editor markup, per user?
 *
 * Run inside the lab web container, from the Joomla root, with the script on stdin:
 *   docker compose exec -T -u www-data -w /var/www/html/public web php -- <username>... < filter-test.php
 *
 * Boots the site application, loads each user as the identity, and runs every sample through
 * ComponentHelper::filterText(), the same call com_content makes when saving article text.
 */

use Joomla\CMS\Component\ComponentHelper;
use Joomla\CMS\Factory;
use Joomla\CMS\User\UserFactoryInterface;

define('_JEXEC', 1);
define('JPATH_BASE', getcwd());
require JPATH_BASE . '/includes/defines.php';
require JPATH_BASE . '/includes/framework.php';

$container = Factory::getContainer();
$container->alias('session', 'session.cli')
    ->alias('JSession', 'session.cli')
    ->alias(\Joomla\CMS\Session\Session::class, 'session.cli')
    ->alias(\Joomla\Session\Session::class, 'session.cli')
    ->alias(\Joomla\Session\SessionInterface::class, 'session.cli');
$app = $container->get(\Joomla\CMS\Application\SiteApplication::class);
Factory::$application = $app;

$samples = [
    'doc wrapper'       => '<div class="gjseditor-doc gjseditor-d-7f3a9c" data-gjseditor-doc="7f3a9c2e-1111-2222-3333-444455556666"><p>Hi</p></div>',
    'module marker'     => '<div class="gjseditor-module" data-gjseditor-module="123" data-gjseditor-chrome="card" data-gjseditor-title="News &gt; latest &quot;x&quot;"></div>',
    'form marker'       => '<div class="gjseditor-form" data-gjseditor-form="5"></div>',
    'readmore hr'       => '<hr id="system-readmore">',
    'pagebreak hr'      => '<hr class="system-pagebreak" title="Page 2">',
    'anchor id'         => '<section id="about" class="t-section">x</section>',
    'style tag'         => '<style>.a{color:red}</style><p>x</p>',
    'style attribute'   => '<p style="color:red">x</p>',
    'script tag'        => '<script>alert(1)</script><p>x</p>',
    'onclick'           => '<a href="#" onclick="alert(1)">x</a>',
    'javascript href'   => '<a href="javascript:alert(1)">x</a>',
    'iframe'            => '<iframe src="https://www.youtube.com/embed/x"></iframe>',
    'form action'       => '<form action="index.php" method="post"><input name="a"></form>',
    'menu link'         => '<a href="index.php?Itemid=101" data-gjseditor-link="menu:101" data-gjseditor-link-title="About">About</a>',
    'image'             => '<img src="images/joomla_black.png" alt="Logo" width="225" height="50" loading="lazy" data-gjseditor-media="local-images:/joomla_black.png">',
    'custom element'    => '<gjseditor-x data-a="1">x</gjseditor-x>',
    'details/summary'   => '<details class="t-acc" data-gjseditor-behavior="accordion"><summary>Q</summary><p>A</p></details>',
    'inline svg'        => '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>',
    'figure'            => '<figure><img src="images/a.jpg" alt=""><figcaption>Cap</figcaption></figure>',
    'video'             => '<video controls preload="metadata" poster="images/p.jpg"><source src="images/v.mp4" type="video/mp4"></video>',
    'boolean attr'      => '<video controls="controls" muted="" playsinline></video>',
    'hidden attr'       => '<div hidden>x</div>',
    'camelCase attr'    => '<svg viewBox="0 0 10 10"></svg>',
    'aria + role'       => '<div role="presentation" aria-hidden="true" tabindex="-1">x</div>',
];

$users = array_slice($argv, 1) ?: ['admin'];
$factory = $container->get(UserFactoryInterface::class);
$results = [];

foreach ($users as $username) {
    $user = $factory->loadUserByUsername($username);
    if (!$user->id) {
        fwrite(STDERR, "no such user: $username\n");
        exit(1);
    }
    // Factory::getUser() reads the session user, so set both.
    $app->loadIdentity($user);
    $app->getSession()->set('user', $user);
    foreach ($samples as $name => $html) {
        $out = ComponentHelper::filterText($html);
        $results[$name][$username] = $out === $html ? 'kept' : $out;
    }
}

echo json_encode(['samples' => $samples, 'results' => $results], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), "\n";
