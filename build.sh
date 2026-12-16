#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
app="build/Movie Writer.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" build/module-cache
cp Info.plist "$app/Contents/Info.plist"
cp -R Resources/. "$app/Contents/Resources/"
cp -R Notices "$app/Contents/Resources/"
swiftc -module-cache-path build/module-cache -target arm64-apple-macos14.0 Sources/*.swift -o "$app/Contents/MacOS/Movie Writer"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
