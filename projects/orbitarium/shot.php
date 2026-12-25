<?php
// Takes the picture that goes with a link. The page sends it when someone shares where they are.
// Pictures are never kept as sent: each is decoded and drawn again here at one fixed size, so what is stored is only ever a photo.
require __DIR__ . '/link.php';
header('Content-Type: application/json');
header('Cache-Control: no-store');
function done(int $code, string $why = ''): never { http_response_code($code); echo json_encode($why === '' ? ['ok' => true] : ['error' => $why]); exit; }

const MOST_BYTES = 700_000, MOST_KEPT = 9000, PER_HOUR = 240;
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') done(405, 'POST only');
$origin = parse_url($_SERVER['HTTP_ORIGIN'] ?? '', PHP_URL_HOST);
if (!$origin || $origin !== parse_url('//' . ($_SERVER['HTTP_HOST'] ?? ''), PHP_URL_HOST)) done(403, 'wrong origin');
if (!function_exists('imagecreatefromjpeg')) done(501, 'no image library');
$p = link_parts();
if (!(isset($p['at'], $p['look']) || isset($p['u']) || isset($p['sky'], $p['az'], $p['alt']))) done(400, 'no place');
if (!is_dir(SHOTS) && !mkdir(SHOTS, 0755, true)) done(500, 'no room');
$names = link_names($p);
$file = SHOTS . '/' . $names[0];
if (is_file($file)) done(200);      // the first picture of a place stays

// A limit for each visitor. Addresses are kept only as a hash that changes daily.
$who = SHOTS . '/.rate-' . substr(hash('sha256', ($_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? '') . gmdate('Ymd') . __DIR__), 0, 24);
$h = fopen($who, 'c+');
if (!$h || !flock($h, LOCK_EX)) done(503, 'busy');
[$hour, $n] = array_map('intval', explode(' ', stream_get_contents($h) ?: '0 0') + [0, 0]);
$now = intdiv(time(), 3600);
$n = $hour === $now ? $n + 1 : 1;
ftruncate($h, 0); rewind($h); fwrite($h, "$now $n"); fclose($h);
if ($n > PER_HOUR) done(429, 'too many');

$raw = file_get_contents('php://input', false, null, 0, MOST_BYTES + 1);
if ($raw === false || strlen($raw) < 1000 || strlen($raw) > MOST_BYTES) done(413, 'wrong size');
$is = @getimagesizefromstring($raw);
if (!$is || $is[2] !== IMAGETYPE_JPEG || $is[0] !== 1200 || $is[1] !== 630) done(415, 'not a 1200 by 630 JPEG');
$img = @imagecreatefromstring($raw);
if (!$img) done(415, 'unreadable');
if (!keep_card($img, $names)) done(500, 'not saved');

// Now and then, clear out those that have gone longest without being shown to anyone.
if (random_int(1, 40) === 1) {
    $all = glob(SHOTS . '/*.jpg') ?: [];
    if (count($all) > MOST_KEPT) { usort($all, fn($a, $b) => filemtime($a) <=> filemtime($b)); foreach (array_slice($all, 0, count($all) - MOST_KEPT) as $old) @unlink($old); }
    foreach (glob(SHOTS . '/.rate-*') ?: [] as $old) if (filemtime($old) < time() - 172800) @unlink($old);
}
done(201);
