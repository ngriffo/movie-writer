#!/bin/bash
# Builds "MOVIE WRITER.app" into ../dist from ../moviewriter (web) and main.swift (shell).
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
APP="$ROOT/dist/MOVIE WRITER.app"
BUILD="$ROOT/.build"
mkdir -p "$BUILD"

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
SPARKLE="$BUILD/sparkle-2.11.0"
ARCHIVE="$SPARKLE/Sparkle-2.11.0.tar.xz"
mkdir -p "$SPARKLE" "$APP/Contents/Frameworks"
if [[ ! -f "$ARCHIVE" ]]; then
  curl --fail --location --retry 2 https://github.com/sparkle-project/Sparkle/releases/download/2.11.0/Sparkle-2.11.0.tar.xz -o "$ARCHIVE.part"
  mv "$ARCHIVE.part" "$ARCHIVE"
fi
echo "34940e60a4f8a0b1c3bcbb8a6ecc15a0708b55d0b667e9a3bfc732df354bb89e  $ARCHIVE" | shasum -a 256 -c -
tar -xf "$ARCHIVE" -C "$SPARKLE" ./Sparkle.framework ./LICENSE
ditto "$SPARKLE/Sparkle.framework" "$APP/Contents/Frameworks/Sparkle.framework"
swiftc -F "$SPARKLE" -framework Sparkle -Xlinker -rpath -Xlinker '@executable_path/../Frameworks' -module-cache-path "$BUILD/module-cache" -O -swift-version 5 main.swift Updates.swift StartupLibrary.swift WorkspacePanels.swift ReferenceLayouts.swift OriginalPDF.swift ProofComparison.swift Collaboration.swift NearbyWriting.swift -o "$APP/Contents/MacOS/MOVIE WRITER" -framework Cocoa -framework WebKit -target arm64-apple-macos13.0
cp AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
cp -R "$ROOT/Notices" "$APP/Contents/Resources/Notices"
cp "$SPARKLE/LICENSE" "$APP/Contents/Resources/Notices/Sparkle.txt"
rsync -a --exclude '.*' "$ROOT/moviewriter/" "$APP/Contents/Resources/web/"

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>MOVIE WRITER</string>
  <key>CFBundleDisplayName</key><string>MOVIE WRITER</string>
  <key>CFBundleIdentifier</key><string>studio.moviewriter.workspace</string>
  <key>CFBundleExecutable</key><string>MOVIE WRITER</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.6.0</string>
  <key>SUFeedURL</key><string>https://github.com/ngriffo/movie-writer/releases/latest/download/appcast.xml</string>
  <key>SUPublicEDKey</key><string>M4Q7TOBQgQ47b2+lXlCqa7ebrYARTkwv8q1ydrydq6A=</string>
  <key>SUEnableAutomaticChecks</key><true/>
  <key>SUAutomaticallyUpdate</key><true/>
  <key>CFBundleVersion</key><string>63</string>
  <key>NSMicrophoneUsageDescription</key><string>Movie Actor listens for when you stop talking, and records the parts and self tapes you choose to record. Recordings stay on this Mac.</string>
  <key>NSCameraUsageDescription</key><string>Movie Actor films a self tape when you choose to record one. Takes stay on this Mac.</string>
  <key>NSLocalNetworkUsageDescription</key><string>Discover nearby Macs when you choose to host or join a shared writing session.</string>
  <key>NSBonjourServices</key><array><string>_mw-cowrite-v1._tcp</string><string>_mw-cowrite-v1._udp</string></array>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.productivity</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSHumanReadableCopyright</key><string>A screenwriting app.</string>
  <key>CFBundleDocumentTypes</key>
  <array>
    <dict><key>CFBundleTypeName</key><string>Fade In Script</string><key>CFBundleTypeRole</key><string>Viewer</string><key>LSHandlerRank</key><string>Alternate</string>
      <key>LSItemContentTypes</key><array><string>com.fadein.fadein</string></array></dict>
    <dict><key>CFBundleTypeName</key><string>Final Draft Script</string><key>CFBundleTypeRole</key><string>Viewer</string><key>LSHandlerRank</key><string>Alternate</string>
      <key>LSItemContentTypes</key><array><string>com.finaldraft.fdx</string></array></dict>
    <dict><key>CFBundleTypeName</key><string>Fountain Screenplay</string><key>CFBundleTypeRole</key><string>Editor</string><key>LSHandlerRank</key><string>Default</string>
      <key>LSItemContentTypes</key><array><string>io.fountain.fountain</string></array></dict>
    <dict><key>CFBundleTypeName</key><string>Highland Script</string><key>CFBundleTypeRole</key><string>Viewer</string><key>LSHandlerRank</key><string>Alternate</string>
      <key>LSItemContentTypes</key><array><string>com.quoteunquoteapps.highland</string></array></dict>
    <dict><key>CFBundleTypeName</key><string>Screenplay</string><key>CFBundleTypeRole</key><string>Viewer</string><key>LSHandlerRank</key><string>Alternate</string>
      <key>CFBundleTypeExtensions</key><array><string>moviewriter</string><string>fadein</string><string>fdx</string><string>fdxt</string><string>osf</string><string>fountain</string><string>spmd</string><string>highland</string><string>celtx</string><string>trelby</string></array></dict>
    <dict><key>CFBundleTypeName</key><string>Plain Text Script</string><key>CFBundleTypeRole</key><string>Viewer</string><key>LSHandlerRank</key><string>Alternate</string>
      <key>LSItemContentTypes</key><array><string>public.plain-text</string></array></dict>
  </array>
  <key>UTImportedTypeDeclarations</key>
  <array>
    <dict><key>UTTypeIdentifier</key><string>com.fadein.fadein</string><key>UTTypeDescription</key><string>Fade In Script</string>
      <key>UTTypeConformsTo</key><array><string>public.data</string></array>
      <key>UTTypeTagSpecification</key><dict><key>public.filename-extension</key><array><string>fadein</string></array></dict></dict>
    <dict><key>UTTypeIdentifier</key><string>com.finaldraft.fdx</string><key>UTTypeDescription</key><string>Final Draft Script</string>
      <key>UTTypeConformsTo</key><array><string>public.xml</string></array>
      <key>UTTypeTagSpecification</key><dict><key>public.filename-extension</key><array><string>fdx</string></array></dict></dict>
    <dict><key>UTTypeIdentifier</key><string>io.fountain.fountain</string><key>UTTypeDescription</key><string>Fountain Screenplay</string>
      <key>UTTypeConformsTo</key><array><string>public.plain-text</string></array>
      <key>UTTypeTagSpecification</key><dict><key>public.filename-extension</key><array><string>fountain</string><string>spmd</string></array></dict></dict>
    <dict><key>UTTypeIdentifier</key><string>com.quoteunquoteapps.highland</string><key>UTTypeDescription</key><string>Highland Script</string>
      <key>UTTypeConformsTo</key><array><string>public.data</string></array>
      <key>UTTypeTagSpecification</key><dict><key>public.filename-extension</key><array><string>highland</string></array></dict></dict>
  </array>
</dict></plist>
PLIST

codesign --force --deep -s - "$APP" >/dev/null 2>&1
echo "Built: $APP"
