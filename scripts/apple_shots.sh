#!/bin/sh
# Starts the built app in a simulator and takes pictures of it, into build/shots.
#   scripts/apple_shots.sh ios-sim|tvos-sim
set -eu
cd "$(dirname "$0")/.."
target="$1"; shots="build/shots"; mkdir -p "$shots"
case "$target" in ios-sim) want="iPhone 16 Pro (" ;; *) want="Apple TV" ;; esac
xcrun simctl list devices available > "$shots/devices.txt"
id=$(grep -F "$want" "$shots/devices.txt" | head -1 | sed -E 's/.*\(([0-9A-F-]{36})\).*/\1/')
xcrun simctl boot "$id"
xcrun simctl bootstatus "$id" > /dev/null
xcrun simctl install "$id" "build/apple/$target/Bleam.app"
xcrun simctl launch --stdout="$PWD/$shots/out.txt" --stderr="$PWD/$shots/err.txt" "$id" app.bleam.client
sleep 8
xcrun simctl io "$id" screenshot "$shots/start.png"
xcrun simctl spawn "$id" launchctl list | grep bleam || echo "the app is not running"
find "$HOME/Library/Logs/DiagnosticReports" -name 'Bleam*' -exec cp {} "$shots/" \; 2>/dev/null || true
cat "$shots/err.txt" || true
