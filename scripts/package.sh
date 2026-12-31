#!/bin/sh
# Package this host's server and its static web files. Never include runtime data or local Clerk settings.
set -eu
cd "$(dirname "$0")/.."
case "$(uname -s)" in
    Darwin) platform=macos ;;
    Linux) platform=linux ;;
    *) echo "Package Vein on macOS or Linux." >&2; exit 1 ;;
esac
case "$(uname -m)" in
    arm64|aarch64) arch=arm64 ;;
    x86_64) arch=x86_64 ;;
    *) echo "Unsupported CPU." >&2; exit 1 ;;
esac
(cd clerk && go build -trimpath -o ../build/vein-clerk .)
archive="build/Vein-$platform-$arch.tar.gz"
blood="$HOME/.blood/toolchains/v0.0.27"
mkdir -p build/licenses/blood
cp "$blood/LICENSE" "$blood/THIRD-PARTY-NOTICES.md" "$blood/UNICODE-LICENSE.txt" build/licenses/blood/
# Only web assets and explicit build products belong in the archive.
set -- vein vein-clerk web/vein.wasm licenses/blood/LICENSE licenses/blood/THIRD-PARTY-NOTICES.md licenses/blood/UNICODE-LICENSE.txt
for file in web/static/*; do set -- "$@" "web/${file##*/}"; done
for file in vein.wasm shim.js site.css index.html icon.svg; do set -- "$@" "web/$file.gz"; done
COPYFILE_DISABLE=1 tar -czf "$archive" LICENSE NOTICE docs/REMOTE.md docs/HOSTING.md docs/CLERK.md docs/PLEX.md scripts/plex_import.py -C build "$@"
echo "$archive"
