<?php
// The same page as index.html, for links that say where one is. Whoever is shown a preview of the link reads only this
// text and runs no scripts, so the name of the place and its picture are written in here.
require __DIR__ . '/link.php';
header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: no-store');
$page = file_get_contents(__DIR__ . '/index.html');
$p = link_parts();
if (isset($p['at']) || isset($p['u'])) {
    $safe = fn($s) => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $near = trim(preg_replace('/[^\p{L}\p{N} .,·+\-−*\'’()]/u', '', mb_substr($p['near'] ?? '', 0, 60)));
    $u = mb_substr(preg_replace('/[^a-z0-9-]/', '', $p['u'] ?? ''), 0, 40);
    $title = $near !== '' ? $near : ($u !== '' ? "Universe $u" : 'Somewhere in the universe');
    $about = $u !== '' ? ($near !== '' ? "In universe $u. " : '') . 'Open the link to stand right there, in Orbitarium.' : 'Open the link to stand right there, in Orbitarium.';
    $base = 'https://sandeepshenoy.dev/projects/orbitarium/';
    $swap = ['og:title' => "$title · Orbitarium", 'og:description' => $about, 'og:url' => $base . '?' . http_build_query($p), 'og:image:alt' => "The view from this place: $title"];
    $shot = link_name($p) . '.jpg';
    if (is_file(SHOTS . '/' . $shot)) $swap['og:image'] = $base . 'shots/' . $shot;
    foreach ($swap as $k => $v) {
        $tag = '<meta property="' . $k . '" content="' . $safe($v) . '">';
        $page = preg_replace_callback('/<meta property="' . preg_quote($k, '/') . '" content="[^"]*">/', fn() => $tag, $page, 1);
    }
}
echo $page;
