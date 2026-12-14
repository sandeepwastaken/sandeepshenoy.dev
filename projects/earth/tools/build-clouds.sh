#!/usr/bin/env bash
# Cloud textures from NASA's Blue Marble 2002 cloud layer (Visible Earth 57747): two
# 21600×21600 halves at ~0.93 km/px. Produces the base maps and the 1 km tiles the viewer
# streams near the camera (src/detail.js), so base and detail show the same cloud field.
#   textures/clouds_{8k,4k}.jpg       whole globe
#   tiles/clouds/6/{row}/{col}.jpg    GIBS EPSG:4326 level 6 grid: 80×40 tiles of 512 px, 4.5°
# The halves have a brightness step at their joins; run tools/deseam-clouds.py on them first
# and point this script at its output.
# Requires ImageMagick 7 and curl (~420 MB download).   bash tools/build-clouds.sh [src-dir]
set -euo pipefail
cd "$(dirname "$0")/.."
SRC=${1:-$(mktemp -d)}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
U=https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57747
for h in W E; do
  f="$SRC/cloud.$h.2001210.21600x21600.png"
  [ -s "$f" ] || curl -sf --retry 3 -o "$f" "$U/cloud.$h.2001210.21600x21600.png"
done

# Resizing the halves separately leaves a visible seam at 0° and ±180° (each resize treats
# its edge as the end of the image). Pad each half with a strip of its neighbours first, so
# the joins are resampled as continuous image, then crop the padding back off. 1350 px of
# source is exactly 256 px at the 8k base size and 1280 px at tile resolution.
PAD=1350
W="$SRC/cloud.W.2001210.21600x21600.png"; E="$SRC/cloud.E.2001210.21600x21600.png"
magick "$E" -crop ${PAD}x21600+$((21600 - PAD))+0 +repage "$TMP/e_tail.miff"
magick "$E" -crop ${PAD}x21600+0+0 +repage "$TMP/e_head.miff"
magick "$W" -crop ${PAD}x21600+$((21600 - PAD))+0 +repage "$TMP/w_tail.miff"
magick "$W" -crop ${PAD}x21600+0+0 +repage "$TMP/w_head.miff"
magick "$TMP/e_tail.miff" "$W" "$TMP/e_head.miff" +append "$TMP/W.miff"     # wraps at -180°
magick "$TMP/w_tail.miff" "$E" "$TMP/w_head.miff" +append "$TMP/E.miff"     # wraps at +180°

half() {   # half → width per half (padding scaled with it), cropped
  local in=$1 w=$2 out=$3 pad=$(( $2 * PAD / 21600 ))
  magick -limit memory 6GiB "$in" -resize $((w + 2 * pad))x${w}! -crop ${w}x${w}+${pad}+0 +repage "$out"
}

echo "base maps…"
half "$TMP/W.miff" 4096 "$TMP/w8.miff"
half "$TMP/E.miff" 4096 "$TMP/e8.miff"
magick "$TMP/w8.miff" "$TMP/e8.miff" +append -quality 93 textures/clouds_8k.jpg
magick textures/clouds_8k.jpg -resize 4096x2048 -quality 93 textures/clouds_4k.jpg

echo "level-6 tiles…"
L=6; COLS=80; TPX=512
for h in W E; do
  c0=$([ $h = W ] && echo 0 || echo $((COLS / 2)))
  # each half spans 180°×180° = 40×40 tiles
  half "$TMP/$h.miff" $((40 * TPX)) "$TMP/$h-full.miff"
  magick "$TMP/$h-full.miff" -crop ${TPX}x${TPX} +repage -quality 82 -define jpeg:dct-method=float "$TMP/$h-%04d.jpg"
  rm -f "$TMP/$h-full.miff"
  for i in $(seq 0 1599); do
    r=$((i / 40)); c=$((c0 + i % 40))
    mkdir -p "tiles/clouds/$L/$r"
    mv "$TMP/$h-$(printf %04d $i).jpg" "tiles/clouds/$L/$r/$c.jpg"
  done
done
du -sh tiles/clouds
