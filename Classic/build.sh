#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
stage=$(mktemp -d "${TMPDIR:-/private/tmp}/movie-writer-build.XXXXXX")
trap 'rm -rf "$stage"' EXIT
app="$stage/Movie Writer.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" build/module-cache
ditto --norsrc --noextattr Info.plist "$app/Contents/Info.plist"
ditto --norsrc --noextattr Resources "$app/Contents/Resources"
ditto --norsrc --noextattr Notices "$app/Contents/Resources/Notices"
swiftc -module-cache-path build/module-cache -target arm64-apple-macos14.0 Sources/*.swift -o "$app/Contents/MacOS/Movie Writer"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
ditto --norsrc --noextattr "$app" "build/Movie Writer.app"
