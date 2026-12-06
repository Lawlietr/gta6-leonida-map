#!/bin/sh
# 組出預覽部署目錄：驗證頁 ＋ day tile（z0…z5）＋ landmarks.json。
# 來源 tile 在 .cache/gtadb-up/gtadb/（sparse checkout @ ab8ea60，gitignore、不入 repo）。
set -e
ROOT=$(git rev-parse --show-toplevel)
OUT="$ROOT/.cache/deploy-preview"
rm -rf "$OUT"
mkdir -p "$OUT/tiles/day" "$OUT/data"
cp "$ROOT/preview/index.html" "$ROOT/preview/preview.js" "$ROOT/preview/preview.css" "$OUT/"
cp "$ROOT/data/build/landmarks.json" "$OUT/data/landmarks.json"
cp -r "$ROOT/.cache/gtadb-up/gtadb/maps/tiles/6/day/." "$OUT/tiles/day/"
echo "files: $(find "$OUT" -type f | wc -l)  size: $(du -sh "$OUT" | cut -f1)"