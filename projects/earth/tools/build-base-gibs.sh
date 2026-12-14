#!/usr/bin/env bash
# Rebuilds the base (whole-globe) textures from NASA GIBS, the same sources the viewer streams
# its high-resolution detail tiles from at runtime, so base and detail match in colour:
#   albedo  BlueMarble_NextGeneration (500 m, Aug 2004)   → RGB; alpha = water mask
#   water   OSM_Land_Water_Map (250 m set)                 → alpha (1 = water)
#   lights  VIIRS_Black_Marble 2016 (500 m)                → warm/bright pixels (lights only)
# Ocean colour and sea-ice handling are done in the shader, identically for base and detail.
# Requires ImageMagick 7, cwebp and curl.   bash tools/build-base-gibs.sh
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=textures
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
B=https://gibs.earthdata.nasa.gov/wmts/epsg4326/best
L=4; COLS=20; ROWS=10          # EPSG:4326 500m/250m sets: level 4 = 20×10 tiles of 512 px, 18° each

fetch() {   # layer path-prefix ext dir
  local layer=$1 ext=$2 dir=$3
  mkdir -p "$dir"
  for r in $(seq 0 $((ROWS - 1))); do for c in $(seq 0 $((COLS - 1))); do
    printf '%s/%s/%d/%d/%d.%s %s/%02d_%02d.%s\n' "$B" "$layer" $L "$r" "$c" "$ext" "$dir" "$r" "$c" "$ext"
  done; done | xargs -P 8 -n 2 sh -c 'curl -sf --retry 3 -m 60 -o "$1" "$0"'
}

mosaic() {  # dir ext out
  local dir=$1 ext=$2 out=$3 rows=()
  for r in $(seq -f '%02g' 0 $((ROWS - 1))); do
    magick "$dir/${r}"_*."$ext" +append "$TMP/row_$r.miff"; rows+=("$TMP/row_$r.miff")
  done
  magick "${rows[@]}" -append "$out"
}

echo "fetching tiles…"
fetch BlueMarble_NextGeneration/default/default/500m jpeg "$TMP/bm"
fetch OSM_Land_Water_Map/default/default/250m png "$TMP/wm"
fetch VIIRS_Black_Marble/default/2016-01-01/500m png "$TMP/bk"

echo "mosaics…"
mosaic "$TMP/bm" jpeg "$TMP/bm.miff"
mosaic "$TMP/wm" png "$TMP/wm.miff"
mosaic "$TMP/bk" png "$TMP/bk.miff"
# OSM land/water: land ≈ grey 75, water ≈ grey 128 (anti-aliased between) → 0..1 water
magick "$TMP/wm.miff" -colorspace Gray -level 29.4%,50.2% "$TMP/water.miff"
# Black Marble bakes in moonlit terrain (bluish; desert and ice get fairly bright). Lights are
# warm: keep pixels that are bright in red, or clearly redder than blue. The viewer applies
# the same rule to streamed detail tiles (src/detail.js).
LIGHTS_FX='max(clamp((r-0.25)/0.75), clamp((r-b)*3)*r)'

for size in 8192 4096; do
  tag=$([ $size = 8192 ] && echo 8k || echo 4k)
  magick "$TMP/bm.miff" -resize ${size}x$((size/2))! \
    \( "$TMP/water.miff" -resize ${size}x$((size/2))! \) -alpha off -compose CopyOpacity -composite \
    "$TMP/albedo_$tag.png"
  cwebp -quiet -exact -q 92 -alpha_q 100 -m 6 "$TMP/albedo_$tag.png" -o "$OUT/albedo_$tag.webp"
  magick "$TMP/bk.miff" -resize ${size}x$((size/2))! -fx "$LIGHTS_FX" -colorspace Gray -quality 92 "$OUT/lights_$tag.jpg"
done
ls -la "$OUT"
