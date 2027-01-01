#!/bin/bash
# tests/run/run.sh: checks what is staged for commit, on the website and in a test copy of the Mac app, off screen and silent.
# Run before every push. About a minute. Prints FAIL lines and exits 1 if anything is wrong.
set -uo pipefail
H=$(cd "$(dirname "$0")" && pwd); R=$(cd "$H/../.." && pwd); T=${TMPDIR:-/tmp}/mw-tests; P=8831
mkdir -p "$T/src" "$T/out"; rm -rf "$T/src/moviewriter" "$T/src/mac" "$T/out/"*; git -C "$R" checkout-index -a -f --prefix="$T/src/"
[ "$T/view" -nt "$H/view.swift" ] || swiftc -suppress-warnings "$H/view.swift" -o "$T/view" || exit 1
(cd "$T/src" && bash mac/build.sh > "$T/out/build.log" 2>&1) || { echo "FAIL the Mac app does not build"; grep error "$T/out/build.log"; exit 1; }
python3 "$H/testapp.py" "$T" > "$T/out/testapp.log" 2>&1 || { echo "FAIL the test copy does not build"; tail -5 "$T/out/testapp.log"; exit 1; }
(cd "$T/src/moviewriter" && exec node "$H/serve.mjs" $P) >/dev/null 2>&1 & S=$!; trap 'kill $S 2>/dev/null' EXIT; sleep 1
mac(){ local d="$T/mac/data-$1"; rm -rf "$d"; mkdir -p "$d"; MWT_DATA=$d MWT_JS=$3 MWT_PNG=$T/out/$1.png MWT_SIZE=$2 perl -e 'alarm 90; exec {$ARGV[0]} @ARGV' "$T/mac/MWTest.app/Contents/MacOS/MOVIE WRITER" > "$T/out/$1.txt" 2>&1; }
web(){ "$T/view" "http://localhost:$P/" "$3" "$T/out/$1.png" ${2/x/ } > "$T/out/$1.txt" 2>&1; }
code(){ python3 -c "import random;print('-'.join(''.join(random.choice('abcdefghjkmnpqrstuvwxyz23456789') for _ in range(4)) for _ in range(3)))"; }
for w in mac web; do o=$([ $w = mac ] && echo web || echo mac); c=$(code); for k in "host $w" "join $o"; do set -- $k; { echo "const WHO='$2';"; sed "s/CODE/$c/" "$H/together-$1.js"; } > "$T/out/$w-invites-$1.js"; done; done
p=(); go(){ "$@" & p+=($!); }
go mac mac-invites-host 1440x900 "$T/out/mac-invites-host.js"; go web mac-invites-join 1440x900 "$T/out/mac-invites-join.js"
go web web-invites-host 1440x900 "$T/out/web-invites-host.js"; go mac web-invites-join 1440x900 "$T/out/web-invites-join.js"; go mac mac-logo 1440x900 "$H/logo.js"; go web web-logo 1440x900 "$H/logo.js"; wait "${p[@]}"
p=(); for z in 1440x900 1060x700 820x560; do go mac mac-bar-$z $z "$H/bar.js"; go web web-bar-$z $z "$H/bar.js"; done
for h in 0 1; do sed "s#/\*P\*/0#$h#" "$H/../old-settings.js" > "$T/out/old-$h.js"; go web web-old-settings-$h 1440x900 "$T/out/old-$h.js"; done; go mac mac-sheets 1060x700 "$H/sheets.js"; go web web-sheets 1440x900 "$H/sheets.js"; go mac mac-pictures 1440x900 "$H/pictures.js"; go web web-pictures 1440x900 "$H/pictures.js"; go mac mac-exports 1440x900 "$H/exports.js"; go web web-exports 1440x900 "$H/exports.js"; go mac mac-sides 1440x900 "$H/sides.js"; go web web-sides 1440x900 "$H/sides.js"; go web web-sides-phone 390x844 "$H/sides.js"; go mac mac-links 1060x700 "$H/links.js"; go web web-links 1440x900 "$H/links.js"; go mac mac-tape 1440x900 "$H/tape.js"; go web web-tape 1440x900 "$H/tape.js"; go web web-tape-phone 390x800 "$H/tape.js"; go mac mac-send 1060x700 "$H/send.js"; go web web-send 1440x900 "$H/send.js"; go mac mac-rooms 1440x900 "$H/rooms.js"; go web web-rooms 1440x900 "$H/rooms.js"; go web web-rooms-phone 390x844 "$H/rooms.js"; go mac mac-old-settings 1440x900 "$H/../old-settings.js"; wait "${p[@]}"
# these time the first load, type and watch things move, so they get the computer mostly to themselves
p=(); go web web-load 1024x768 "$H/load.js"; go web web-load-phone 390x844 "$H/load.js"; go web web-welcome 1440x900 "$H/welcome.js"; go web web-welcome-phone 390x844 "$H/welcome.js"; go web web-welcome-small 820x620 "$H/welcome.js"; go mac mac-focus 1440x900 "$H/focus.js"; go web web-focus 1440x900 "$H/focus.js"; go mac mac-typewriter 1440x900 "$H/typewriter.js"; go web web-typewriter 1440x900 "$H/typewriter.js"; go mac mac-menus 1200x780 "$H/menus.js"; go web web-menus 1200x780 "$H/menus.js"; wait "${p[@]}"
bad=0; (cd "$R" && python3 "$H/styles.py") || bad=1
for f in "$T"/out/*.txt; do n=$(basename "$f" .txt); k=$(grep -c '^ok' "$f"); x=$(grep -E '^FAIL|^ERR|TIMEOUT' "$f")
  [ "$k" -gt 0 ] || x=${x:-"no checks ran: $(head -c 200 "$f")"}
  if [ -n "$x" ]; then bad=1; echo "FAIL $n"; echo "$x" | cut -c1-300; else echo "ok   $n ($k)"; fi; done
for w in mac web; do a=$(grep -h ^COPY "$T/out/$w-invites-host.txt"); b=$(grep -h ^COPY "$T/out/$w-invites-join.txt"); [ -n "$a" ] && [ "$a" = "$b" ] && echo "ok   $w invites: both copies the same" || { bad=1; echo "FAIL $w invites: copies differ: $a / $b"; }; done
d=$T/mac/data-mac-exports; n=0; for f in "$d"/*.pdf "$d"/*.csv "$d"/*.fdx "$d"/*.fountain; do [ "$(stat -f %z "$f" 2>/dev/null || echo 0)" -gt 1500 ] && { [ "${f##*.}" != pdf ] || [ "$(head -c 5 "$f")" = "%PDF-" ]; } && n=$((n+1)); done
[ $n = 15 ] && echo "ok   mac exports: 15 real files" || { bad=1; echo "FAIL mac exports: $n real files of 15"; }
exit $bad
