#!/bin/sh
# Builds the server and its web client into build/.
#   scripts/build.sh          everything, optimized
#   scripts/build.sh --dev    everything, quick to build and slower to run
#   scripts/build.sh web      only the web client, or `server` for only the server
set -eu
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
dev=""; what="all"
for a in "$@"; do case "$a" in --dev) dev="--dev" ;; web|server) what="$a" ;; *) echo "usage: scripts/build.sh [web|server] [--dev]" >&2; exit 2 ;; esac; done
mkdir -p build/web
web() {
    (cd web && blood build circulate.web $dev --target wasm32-unknown-unknown --emit cdylib -o ../build/web/circulate.wasm)
    cp web/static/* build/web/
    # The server hands these to browsers that take gzip.
    for f in circulate.wasm shim.js site.css index.html icon.svg; do gzip -9 -n -c "build/web/$f" > "build/web/$f.gz"; done
}
server() { (cd server && blood build circulate.server.main $dev -o ../build/circulate); }
case "$what" in
    web) web ;;
    server) server ;;
    all) web & w=$!; server; wait "$w" ;;
esac
