<?php
// Shared by place.php and shot.php: which link this is, and where its picture is kept.
const LINK_KEYS = ['u', 'near', 'b', 'at', 'from', 'look', 'reach', 'post', 'in', 'as', 'zoom', 'sky', 'az', 'alt', 'fov', 'loc', 'lat', 'lon', 'target', 'dive', 't'];
const SHOTS = __DIR__ . '/shots';

/** The parts of the address that say where one is, always in the same order. */
function link_parts(): array {
    $out = [];
    foreach (LINK_KEYS as $k) {
        $v = $_GET[$k] ?? null;
        if (is_string($v) && $v !== '' && strlen($v) <= 420 && mb_check_encoding($v, 'UTF-8')) $out[$k] = $v;
    }
    return $out;
}
/** The names its picture may go by, best first: this very moment, the same view at another time, and the same thing from anywhere. */
function link_names(array $p): array {
    $name = fn(string $kind, array $of) => $kind . substr(hash('sha256', json_encode($of, JSON_UNESCAPED_UNICODE)), 0, 32) . '.jpg';
    $out = [$name('v', $p), $name('p', array_diff_key($p, ['t' => 1]))];
    if (isset($p['near'])) $out[] = $name('o', array_intersect_key($p, ['u' => 1, 'near' => 1, 'b' => 1]));
    return $out;
}
/** Keep a picture under these names, with the title and the words over it, so that every card looks the same. */
function keep_card(GdImage $img, array $names): bool {
    if ($words = @imagecreatefrompng(__DIR__ . '/assets/card.png')) { imagealphablending($img, true); imagecopy($img, $words, 0, 0, 0, 0, 1200, 630); }
    $tmp = tempnam(SHOTS, '.new');
    if (!$tmp || !imagejpeg($img, $tmp, 88)) return false;
    chmod($tmp, 0644);
    $file = SHOTS . '/' . array_shift($names);
    rename($tmp, $file);
    // The newest picture also stands for the same view at other times, and for the same thing seen from elsewhere.
    foreach ($names as $n) { @unlink(SHOTS . "/$n"); if (!function_exists('link') || !@link($file, SHOTS . "/$n")) @copy($file, SHOTS . "/$n"); }      // some hosts turn link() off
    return true;
}
