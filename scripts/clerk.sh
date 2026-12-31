#!/bin/sh
# Compile the optional verifier beside the server and pin this instance's public keys.
set -eu
cd "$(dirname "$0")/.."
if [ "$#" -ne 2 ]; then
    echo 'usage: scripts/clerk.sh PUBLISHABLE_KEY ORIGIN' >&2
    exit 2
fi
mkdir -p build
(cd clerk && go build -trimpath -o ../build/vein-clerk .)
config=$(build/vein-clerk configure "$1" "$2")
printf '%s\n' "$config" > build/clerk.json
echo "Clerk configured for $2 in build/clerk.json"
