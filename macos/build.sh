#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
name="Solar 42N Studio"
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
bundle="$build/$name.app"
resources="$bundle/Contents/Resources"
bin="$bundle/Contents/MacOS/Solar42NStudio"
mkdir -p "$resources/Instrument" "$(dirname "$bin")" dist
cp macos/Info.plist "$bundle/Contents/"
cp style.css grain.svg app.js panel.js "$resources/Instrument/"
# WebKit only draws the panel. Keep the browser-only worklet out of the app.
sed '/src="sound.js"/d' index.html > "$resources/Instrument/index.html"
cp macos/Studio.icns "$resources/"
daisy=macos/vendor/DaisySP
cp "$daisy/LICENSE" "$resources/DaisySP-LICENSE.txt"
for arch in arm64 x86_64; do
    target="$arch-apple-macos13.0"
    objects=()
    for src in macos/StudioAudio.mm "$daisy"/{Control/adsr,Synthesis/oscillator,Utility/dcblock}.cpp; do
        obj="$build/$arch-$(basename "$src").o"
        xcrun clang++ -target "$target" -std=c++17 -O3 -fobjc-arc -fno-math-errno \
          -I"$daisy" -I"$daisy/Utility" -c "$src" -o "$obj"
        objects+=("$obj")
    done
    xcrun swiftc -swift-version 6 -O -target "$target" -import-objc-header macos/StudioAudio.h \
      macos/main.swift macos/OutputRouting.swift "${objects[@]}" -lc++ -framework AVFoundation -framework AudioToolbox -framework CoreAudio -o "$build/$arch"
done
xcrun lipo -create "$build/arm64" "$build/x86_64" -output "$bin"
codesign --force --sign - --timestamp=none "$bundle"
codesign --verify --deep --strict "$bundle"
if [[ -e "dist/$name.app" ]]; then
    [[ $(plutil -extract CFBundleIdentifier raw "dist/$name.app/Contents/Info.plist") == local.solar42n.studio ]]
    mv "dist/$name.app" "$build/previous.app"
fi
mv "$bundle" dist/
ditto -c -k --keepParent --sequesterRsrc "dist/$name.app" "$build/$name.zip"
mv "$build/$name.zip" dist/
printf 'Built %s\n' "$PWD/dist/$name.app"
