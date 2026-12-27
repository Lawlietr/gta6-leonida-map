#!/usr/bin/env bash
# 重抓上游 CC BY 資產進 .cache/gtadb-up/（換機器一條命令搞定）：
#   tile：maps/tiles/6/day 的 z0…z5（7,840 檔）
#   照片：map/photos/6 的 ,ig＋,rl（預期值讀 MANIFEST.photos）
#
# 走官方 repo 的 partial clone（blob:none）＋ non-cone sparse，只拉需要的 blob、
# 單次 pack（約 760 MB），不碰 gtadb.org 線上站（上游要求，見 doc/gtadb-source-notes.md）。
# pin 的 commit 讀 data/upstream/gtadb/MANIFEST.json；上游換版要先 fetch_upstream.sh --latest
# 並重看 report 再更新資產（上游會重編 tile）。
#
# 用法：
#   scripts/fetch_assets.sh            # tile＋照片都抓
#   scripts/fetch_assets.sh --tiles    # 只抓 tile（day）
#   scripts/fetch_assets.sh --yanis    # 只抓 yanis,18 社群 tile（切換層）
#   scripts/fetch_assets.sh --photos   # 只抓照片
#   scripts/fetch_assets.sh --tiles-z6 # 只抓 day z6（23,182 檔；只給本地 docker 部署）
set -euo pipefail
cd "$(dirname "$0")/.."

UPSTREAM=https://github.com/rolux/gtadb.org.git
SHA=$(python3 -c 'import json;print(json.load(open("data/upstream/gtadb/MANIFEST.json"))["upstream_commit"])')
DEST=.cache/gtadb-up/gtadb
# z6 的獨立落點：刻意不放在主 day 目錄裡（理由見下方 rsync 段的註解）
DEST_Z6=.cache/gtadb-z6
# tile 在 repo 的 maps/tiles/…（帶 s）；照片在 map/photos/…（不帶 s）——上游就是這樣
WHAT="${1:-all}"

PAT=""
case "$WHAT" in
  --tiles)  PAT="maps/tiles/6/day/*" ;;
  --yanis)  PAT="maps/tiles/6/yanis,18/*"
            # yanis 用 tile 釘選 SHA（與 day 同源），不用 upstream_commit
            SHA=$(python3 -c 'import json;print(json.load(open("data/upstream/gtadb/MANIFEST.json"))["tile_commit"])') ;;
  --photos) PAT="map/photos/6/*" ;;
  --tiles-z6) PAT="maps/tiles/6/day/6/*"
            SHA=$(python3 -c 'import json;print(json.load(open("data/upstream/gtadb/MANIFEST.json"))["tile_commit"])') ;;
  all)      PAT="maps/tiles/6/day/*
map/photos/6/*" ;;
  *) echo "用法：$0 [--tiles|--yanis|--photos|--tiles-z6]"; exit 2 ;;
esac

echo "upstream commit: $SHA（MANIFEST pin）"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

git clone --quiet --filter=blob:none --no-checkout --single-branch "$UPSTREAM" "$WORK/repo"
git -C "$WORK/repo" sparse-checkout set --no-cone $PAT >/dev/null
echo "checkout（單次 pack 下載，tile 約 90 MB＋照片約 670 MB）…"
git -C "$WORK/repo" checkout --quiet "$SHA"

# --tiles-z6 時跳過主 loop：sparse 只有 day/6，跑主 loop 會把 z6 寫進主 day 目錄。
mkdir -p "$DEST/map"
if [[ "$WHAT" != "--tiles-z6" ]]; then
  for rel in maps/tiles/6/day maps/tiles/6/yanis,18 map/photos/6; do
    if [[ -d "$WORK/repo/$rel" ]]; then
      mkdir -p "$DEST/$rel"
      rsync -a --delete "$WORK/repo/$rel/" "$DEST/$rel/"
      echo "$rel → $DEST/$rel"
    fi
  done
fi

# z6 只給本地 docker 部署（Pages 20,000 檔上限放不下 23,182 檔）。
# 落點與主 day 目錄分開：build_pages.sh 的 enhance 會 walk 主 day 目錄，
# z6 混進去會被併進 dist/、爆正式站檔案上限。
if [[ "$WHAT" == "--tiles-z6" ]]; then
  [[ -d "$WORK/repo/maps/tiles/6/day/6" ]] || { echo "ERROR: 上游沒有 maps/tiles/6/day/6"; exit 1; }
  mkdir -p "$DEST_Z6/6"
  rsync -a --delete "$WORK/repo/maps/tiles/6/day/6/" "$DEST_Z6/6/"
  echo "maps/tiles/6/day/6 → $DEST_Z6/6"
  Z=$(find "$DEST_Z6/6" -name '*.jpg' | wc -l)
  echo "z6: $Z（預期 23182＝上游 tileSetRanges day z6 的 x34–167 × y34–206）"
  [[ "$Z" -eq 23182 ]] || echo "WARN: z6 檔數與預期不符，查上游是否換版（crs-and-tiles.md 六）"
fi

# 計數驗證：tile 預期 7840（crs-and-tiles.md 六）；照片預期值讀 MANIFEST.photos 的 ig／rl。
# 照片只需增量時不要整套重抓：.cache/gtadb-up 本身就是 partial clone（blob:none），
# 直接 fetch＋sparse 只拉缺的 blob（2026-12-17 實測：620 檔約 140 MB，不是整套 700 MB）：
#   git -C .cache/gtadb-up fetch origin <新 SHA>
#   printf 'map/photos/6/*\n' > .cache/gtadb-up/.git/info/sparse-checkout
#   git -C .cache/gtadb-up checkout --force <新 SHA>
#   rsync -a --delete .cache/gtadb-up/map/photos/6/ "$DEST/map/photos/6/"
# --delete 會順手拿掉上游已刪的舊照（該輪有兩張：上游在 d9a1232 已删、我方 cache 還留著）。
# 升上游的完整順序見 doc/agent-playbook.md「升上游資料層」。
if [[ -d "$DEST/maps/tiles/6/day" ]]; then
  T=$(find "$DEST/maps/tiles/6/day" -name '*.jpg' | wc -l)
  echo "tiles: $T（預期 7840：z0…z5）"
  [[ "$T" -eq 7840 ]] || echo "WARN: tile 數與預期不符，查上游是否換版（crs-and-tiles.md 六）"
fi
if [[ -d "$DEST/map/photos/6" ]]; then
  # 檔名格式是 <id>,ig.jpg／<id>,rl.jpg，沒有空格
  IG=$(find "$DEST/map/photos/6" -name '*,ig.jpg' | wc -l)
  RL=$(find "$DEST/map/photos/6" -name '*,rl.jpg' | wc -l)
  EXPECT_IG=$(python3 -c 'import json; print(json.load(open("data/upstream/gtadb/MANIFEST.json"))["photos"]["ig"])')
  EXPECT_RL=$(python3 -c 'import json; print(json.load(open("data/upstream/gtadb/MANIFEST.json"))["photos"]["rl"])')
  echo "photos: ig=$IG（預期 $EXPECT_IG）rl=$RL（預期 $EXPECT_RL）"
  [[ "$IG" == "$EXPECT_IG" && "$RL" == "$EXPECT_RL" ]] || echo "WARN: 照片檔數與 MANIFEST.photos 預期不符，查上游是否換版"
fi
echo "完成。接著：python3 scripts/build_data.py && ./scripts/build_pages.sh"
