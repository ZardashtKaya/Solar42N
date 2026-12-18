#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
icons="$temp/Studio.iconset"
mkdir "$icons"
for size in 16 32 128 256 512; do
  rsvg-convert -w "$size" -h "$size" Studio.svg -o "$icons/icon_${size}x${size}.png"
  rsvg-convert -w "$((size*2))" -h "$((size*2))" Studio.svg -o "$icons/icon_${size}x${size}@2x.png"
done
iconutil -c icns -o Studio.icns "$icons"
