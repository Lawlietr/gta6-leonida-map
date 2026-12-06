#!/bin/sh
# 組出預覽部署目錄：驗證頁 ＋ day tile（z0…z5）＋ landmarks.json。
# 來源 tile 在 .cache/gtadb-up/gtadb/（sparse checkout @ ab8ea60，gitignore、不入 repo）。
set -e
ROOT=$(git rev-parse --show-toplevel)
OUT="$ROOT/.cache/deploy-preview"
rm -rf "$OUT"
mkdir -p "$OUT/tiles/day" "$OUT/data"
# 版號：部署時間戳。index.html 的 css／js 引用與 landmarks.json fetch 都帶 ?v=，
# 避免瀏覽器快取舊版 JS（2026-12-06 踩過：舊 preview.js 不認新開關）。
V=$(date +%Y%m%d%H%M%S)
sed "s/__BUILD__/$V/g" "$ROOT/preview/index.html" > "$OUT/index.html"
sed "s|data/landmarks.json|data/landmarks.json?v=$V|" "$ROOT/preview/preview.js" > "$OUT/preview.js"
cp "$ROOT/preview/preview.css" "$OUT/preview.css"
cp "$ROOT/data/build/landmarks.json" "$OUT/data/landmarks.json"
cp -r "$ROOT/.cache/gtadb-up/gtadb/maps/tiles/6/day/." "$OUT/tiles/day/"
echo "files: $(find "$OUT" -type f | wc -l)  size: $(du -sh "$OUT" | cut -f1)"