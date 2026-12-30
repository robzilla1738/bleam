#!/bin/sh
# Runs every test, Blood's linter and its search for unused code. This is what GitHub runs for each change.
#   scripts/check.sh            everything
#   scripts/check.sh tests|lint only that
set -eu
cd "$(dirname "$0")/.."
export PATH="$HOME/.blood/bin:$PATH"
what="${1:-all}"; bad=0
if [ "$what" != lint ]; then
    for p in api stage app page server; do
        echo "== $p"
        (cd "$p" && blood test .) || bad=1
    done
fi
if [ "$what" != tests ]; then
    # `vendor/objc` is kept as the Blood project has it, so what is said about it isn't counted.
    echo "== lint"
    if blood lint . 2>&1 | grep -E "^[a-z/_]+\.blood:[0-9]+" | grep -v "^vendor/"; then bad=1; else echo "ok"; fi
    echo "== unused code"
    if blood lint --dead --entry circulate.server.main --entry circulate.web --entry circulate.apple . 2>&1 | grep -E "^  (circulate|stage)\."; then bad=1; else echo "ok"; fi
fi
exit "$bad"
