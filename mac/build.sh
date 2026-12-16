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
swiftc -module-cache-path "$BUILD/module-cache" -O -swift-version 5 main.swift Updates.swift StartupLibrary.swift WorkspacePanels.swift ReferenceLayouts.swift OriginalPDF.swift ProofComparison.swift Collaboration.swift NearbyWriting.swift -o "$APP/Contents/MacOS/MOVIE WRITER" -framework Cocoa -framework WebKit -target arm64-apple-macos13.0
cp AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
cp -R "$ROOT/Notices" "$APP/Contents/Resources/Notices"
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
  <key>CFBundleShortVersionString</key><string>1.3.5</string>
  <key>CFBundleVersion</key><string>50</string>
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
      <key>CFBundleTypeExtensions</key><array><string>moviewriter</string><string>fadein</string><string>fdx</string><string>fountain</string><string>spmd</string><string>highland</string></array></dict>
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
