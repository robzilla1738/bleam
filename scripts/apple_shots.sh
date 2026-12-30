#!/bin/sh
# Opens the built app in a simulator against a server with the demo library, and takes pictures of its pages.
#   scripts/apple_shots.sh ios-sim|tvos-sim     pictures and logs go to build/shots
set -eu
cd "$(dirname "$0")/.."
target="$1"; shots="$PWD/build/shots"; port=8431; at="http://127.0.0.1:$port"
rm -rf "$shots" build/try; mkdir -p "$shots" build/try

# A server of its own, with an owner and three libraries.
[ -d build/demo/Films ] || build/circulate demo build/demo --minutes 1 > "$shots/demo.txt"
build/circulate serve --data build/try --port "$port" > "$shots/server.txt" 2>&1 & server=$!
trap 'kill $server 2>/dev/null || true' EXIT
for _ in 1 2 3 4 5 6 7 8 9 10; do curl -fs "$at/api/info" > /dev/null && break; sleep 1; done
token=$(curl -fsS "$at/api/setup" -d '{"server_name":"Lantern House","name":"Ada","password":"correct horse","device":"Mac"}' | python3 -c 'import json,sys; print(json.load(sys.stdin)["token"])')
auth="Authorization: Bearer $token"
for l in "Films:movies" "Shows:shows" "Home videos:videos"; do
    curl -fsS -H "$auth" "$at/api/libraries" -d "{\"name\":\"${l%%:*}\",\"kind\":\"${l##*:}\",\"paths\":[\"$PWD/build/demo/${l%%:*}\"]}" > /dev/null
done
for _ in $(seq 60); do
    curl -fsS -H "$auth" "$at/api/libraries" > "$shots/libraries.json"
    python3 -c 'import json,sys; l=json.load(open(sys.argv[1])); l=l if isinstance(l,list) else l["libraries"]; sys.exit(any(x.get("scanning") for x in l) or not all(x["count"] for x in l))' "$shots/libraries.json" && break
    sleep 1
done
curl -fsS -H "$auth" "$at/api/home" > "$shots/home.json"

xcrun simctl list devices available > "$shots/devices.txt"
case "$target" in ios-sim) want="iPhone 17 Pro (|iPhone 16 Pro (|iPhone 15 Pro (" ;; *) want="Apple TV 4K (3rd generation) (|Apple TV 4K (3rd generation) (at 1080p) (|Apple TV" ;; esac
id=""; rest="$want"
while [ -z "$id" ] && [ -n "$rest" ]; do
    id=$(grep -F "${rest%%|*}" "$shots/devices.txt" | head -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')
    case "$rest" in *"|"*) rest="${rest#*|}" ;; *) rest="" ;; esac
done
[ -n "$id" ] || { echo "No simulator for $target here." >&2; exit 1; }
xcrun simctl boot "$id" 2>/dev/null || true
xcrun simctl bootstatus "$id" > /dev/null
if [ "$target" = ios-sim ]; then
    xcrun simctl status_bar "$id" override --time 9:41 --batteryState charged --batteryLevel 100
    # A new simulator's keyboard starts with an introduction that covers the page.
    xcrun simctl spawn "$id" defaults write com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true
fi
xcrun simctl install "$id" "build/apple/$target/Circulate.app"

# Starts the app at a path, waits, and takes a picture: shot NAME PATH SECONDS [more arguments]
shot() {
    name="$1"; path="$2"; wait="$3"; shift 3
    xcrun simctl launch --terminate-running-process --stdout="$shots/$name.out.txt" --stderr="$shots/$name.err.txt" "$id" app.circulate.client -server "$at" -token "$token" -path "$path" "$@" > /dev/null
    sleep "$wait"
    xcrun simctl io "$id" screenshot "$shots/$name.png" 2> /dev/null
    xcrun simctl spawn "$id" launchctl list | grep -q app.circulate.client || echo "$name: the app stopped" | tee -a "$shots/stopped.txt"
}
pick() { curl -fsS -H "$auth" "$at/api/libraries/$1/items?sort=title&genre=&unwatched=0&offset=0&limit=60" | python3 -c 'import json,sys; print(json.load(sys.stdin)["items"][int(sys.argv[1])]["id"])' "$2"; }
film=$(pick 1 0); show=$(pick 2 0)
shot home / 9
shot title "/title/$film" 6
shot show "/title/$show" 6
shot library /library/1 6
shot search /search 5
shot server /server 5
shot play "/play/$film" 14
shot welcome / 5 -token "" -server ""

find "$HOME/Library/Logs/DiagnosticReports" -name 'Circulate*' -exec cp {} "$shots/" \; 2>/dev/null || true
xcrun simctl spawn "$id" log show --last 3m --predicate 'process == "Circulate" AND messageType >= 16' --style compact 2>/dev/null | tail -60 > "$shots/log.txt" || true
cat "$shots"/*.err.txt | sort | uniq -c | head -30
[ ! -f "$shots/stopped.txt" ]
