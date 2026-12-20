#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
npm run tauri -- build --bundles app
app="$PWD/src-tauri/target/release/bundle/macos/Harbor.app"

codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
mkdir -p dist/Tauri
# Older builds bundled a Swift helper. Keep it out of the new signed bundle.
legacy="$PWD/dist/Tauri/Harbor.app/Contents/MacOS/harbor-git"
if [[ -f "$legacy" ]]; then
  mkdir -p src-tauri/bin
  mv "$legacy" "src-tauri/bin/harbor-git-legacy"
fi
ditto "$app" "$PWD/dist/Tauri/Harbor.app"
app="$PWD/dist/Tauri/Harbor.app"
codesign --verify --deep --strict "$app"
ditto -c -k --keepParent "$app" dist/Harbor-Tauri.zip
[[ "${1:-}" != --build ]] || exit 0
open -n "$app"
if [[ "${1:-}" == --verify ]]; then sleep 2; pgrep -f "^$app/Contents/MacOS/harbor"; fi
