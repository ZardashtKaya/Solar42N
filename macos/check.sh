#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
daisy=macos/vendor/DaisySP
xcrun clang++ -O3 -fno-math-errno -std=c++17 -fobjc-arc -framework Foundation \
    -I"$daisy" -I"$daisy/Utility" macos/Check.mm \
    "$daisy"/{Control/adsr,Synthesis/oscillator,Utility/dcblock}.cpp -o "$temp/check"
"$temp/check" "$@"
