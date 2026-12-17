#!/bin/sh
# Makes assets/icon.icns from assets/icon.svg. Needs rsvg-convert (brew install librsvg).
set -e
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
set="$tmp/icon.iconset"
mkdir "$set"
for size in 16 32 128 256 512; do
  double=$((size * 2))
  rsvg-convert -w "$size" -h "$size" assets/icon.svg -o "$set/icon_${size}x${size}.png"
  rsvg-convert -w "$double" -h "$double" assets/icon.svg -o "$set/icon_${size}x${size}@2x.png"
done
iconutil --convert icns --output assets/icon.icns "$set"
