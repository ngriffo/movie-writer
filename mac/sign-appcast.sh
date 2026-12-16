#!/bin/bash
# Run after build.sh with the final public installer. Publish the XML and DMG together.
set -euo pipefail
cd "$(dirname "$0")/.."
dmg=${1:?Pass the absolute path to the public MovieWriter release DMG}
app='dist/MOVIE WRITER.app'
plist="$app/Contents/Info.plist"
version=$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$plist")
build=$(/usr/libexec/PlistBuddy -c 'Print CFBundleVersion' "$plist")
name="MovieWriter-$version-AppleSilicon.dmg"
[[ "$(basename "$dmg")" == "$name" ]] || { echo "Expected $name" >&2; exit 1; }
tool=".build/sparkle-2.11.0/bin/sign_update"
if [[ ! -x "$tool" ]]; then
  tar -xf .build/sparkle-2.11.0/Sparkle-2.11.0.tar.xz -C .build/sparkle-2.11.0 ./bin/sign_update
fi
key_account=studio.moviewriter.workspace
signature=$("$tool" --account "$key_account" -p "$dmg")
"$tool" --account "$key_account" --verify "$dmg" "$signature"
length=$(stat -f %z "$dmg")
feed="$(dirname "$dmg")/appcast.xml"
cat > "$feed" <<XML
<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:sparkle="http://www.andymatuschak.org/xml-namespaces/sparkle">
  <channel>
    <title>Movie Writer</title>
    <item>
      <title>Movie Writer $version</title>
      <sparkle:version>$build</sparkle:version>
      <sparkle:shortVersionString>$version</sparkle:shortVersionString>
      <sparkle:minimumSystemVersion>13.0</sparkle:minimumSystemVersion>
      <enclosure url="https://github.com/ngriffo/movie-writer/releases/download/v$version/$name" type="application/octet-stream" length="$length" sparkle:edSignature="$signature"/>
    </item>
  </channel>
</rss>
XML
"$tool" --account "$key_account" "$feed"
"$tool" --account "$key_account" --verify "$feed"
