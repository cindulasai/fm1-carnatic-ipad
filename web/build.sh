#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Build the iPad web app into web/dist (what GitHub Pages serves). Needs emscripten.   web/build.sh
set -eu
cd "$(dirname "$0")/.."
OUT=web/dist; D=core/firmware/src/dsp
rm -rf "$OUT"; mkdir -p "$OUT/licenses"
emcc -O3 -std=gnu99 -ffp-contract=off -DEN_HOST -w -Icore -Icore/firmware/src -I$D -Icore/firmware/gen \
    web/wasm.c core/fm1_native.c $D/cm.c $D/composer.c $D/raga.c $D/tala.c $D/voices.c \
    --no-entry -sSTANDALONE_WASM -sINITIAL_MEMORY=33554432 -sSTACK_SIZE=1048576 -o "$OUT/fm1.wasm"
cp web/app/* "$OUT/"
cp core/LICENSE "$OUT/licenses/GPL-3.0.txt"; cp core/LICENSING.md core/SOURCE core/licenses/* "$OUT/licenses/"
cp web/LICENSE-fm1-emu.txt web/LICENSE-fm1droid.txt "$OUT/licenses/"
# the offline copy is named by what is in it, so a new build replaces it whole
V="$(cd "$OUT" && find . -type f ! -name sw.js | LC_ALL=C sort | xargs cat | shasum -a 256 | cut -c1-16)"
FILES="$(cd "$OUT" && find . -type f ! -name sw.js | LC_ALL=C sort | sed 's/.*/"&"/' | paste -sd, -)"
sed -i.bak "s|__VERSION__|$V|; s|__FILES__|$FILES|" "$OUT/sw.js" && rm "$OUT/sw.js.bak"
touch "$OUT/.nojekyll"
echo "built $OUT ($V)"
