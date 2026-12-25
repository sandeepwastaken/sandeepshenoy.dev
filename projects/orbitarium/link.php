<?php
// Shared by place.php and shot.php: which link this is, and where its picture is kept.
const LINK_KEYS = ['u', 'near', 'b', 'at', 'from', 'look', 'reach', 'post', 'in', 'as', 't'];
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
function link_name(array $p): string { return substr(hash('sha256', json_encode($p, JSON_UNESCAPED_UNICODE)), 0, 32); }
