<?php
// The same page as index.html, for links that say where one is. Whoever is shown a preview of the link reads only this
// text and runs no scripts, so the picture of the place is written in here. Everything else on the card stays as it is.
require __DIR__ . '/link.php';
header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: no-store');
$page = file_get_contents(__DIR__ . '/index.html');
$p = link_parts();
if (isset($p['at']) || isset($p['u']) || isset($p['sky'])) {
    $safe = fn($s) => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $names = link_names($p);
    $find = function (array $names) { clearstatcache(); foreach ($names as $n) if (is_file(SHOTS . "/$n")) return $n; return null; };
    // A link pasted the moment it was copied can get here before its picture does.
    if (preg_match('/bot|facebookexternalhit|whatsapp|telegram|slack|preview|crawler|embed/i', $_SERVER['HTTP_USER_AGENT'] ?? '')) for ($i = 0; $i < 10 && !$find(array_slice($names, 0, 2)); $i++) usleep(250_000);
    // Pictures from before the cards had words on them.
    $old = SHOTS . '/' . substr(hash('sha256', json_encode($p, JSON_UNESCAPED_UNICODE)), 0, 32) . '.jpg';
    if (!$find(array_slice($names, 0, 1)) && is_file($old) && function_exists('imagecreatefromjpeg') && ($img = @imagecreatefromjpeg($old))) keep_card($img, $names);
    $shot = $find($names);
    $base = 'https://sandeepshenoy.dev/projects/orbitarium/';
    $swap = ['og:url' => $base . '?' . http_build_query($p)];
    if ($shot) { $swap['og:image'] = $base . 'shots/' . $shot . '?v=' . filesize(SHOTS . "/$shot"); @touch(SHOTS . "/$shot"); }
    foreach ($swap as $k => $v) {
        $tag = '<meta property="' . $k . '" content="' . $safe($v) . '">';
        $page = preg_replace_callback('/<meta property="' . preg_quote($k, '/') . '" content="[^"]*">/', fn() => $tag, $page, 1);
    }
}
echo $page;
