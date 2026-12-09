#!/usr/bin/env bash
# 抓 oplay GTA6 map 頁（含內嵌繁中任務名地圖）→ .cache/oplay/gta6_map.html。
# 速率自律：單執行緒、sleep 2、不排程（同 fetch_assets.sh 的 oplay 自律）。
set -euo pipefail
UA="Mozilla/5.0 (compatible; GTAVI-MAPS-research)"
OUT=".cache/oplay/gta6_map.html"
mkdir -p .cache/oplay
curl -s -A "$UA" https://oplay.cc/gta6/map -o "$OUT"
sleep 2
echo "saved $OUT ($(wc -c < "$OUT") bytes)"
