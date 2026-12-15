#!/usr/bin/env bash
# 重抓上游 CC BY 資產進 .cache/gtadb-up/（換機器一條命令搞定）：
#   tile：maps/tiles/6/day 的 z0…z5（7,840 檔）
#   照片：map/photos/6 的 ,ig（2,947）＋ ,rl（1,842）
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
set -euo pipefail
cd "$(dirname "$0")/.."

UPSTREAM=https://github.com/rolux/gtadb.org.git
SHA=$(python3 -c 'import json;print(json.load(open("data/upstream/gtadb/MANIFEST.json"))["upstream_commit"])')
DEST=.cache/gtadb-up/gtadb
# tile 在 repo 的 maps/tiles/…（帶 s）；照片在 map/photos/…（不帶 s）——上游就是這樣
WHAT="${1:-all}"

PAT=""
case "$WHAT" in
  --tiles)  PAT="maps/tiles/6/day/*" ;;
  --yanis)  PAT="maps/tiles/6/yanis,18/*"
            # yanis 用 tile 釘選 SHA（與 day 同源），不用 upstream_commit
            SHA=$(python3 -c 'import json;print(json.load(open("data/upstream/gtadb/MANIFEST.json"))["tile_commit"])') ;;
  --photos) PAT="map/photos/6/*" ;;
  all)      PAT="maps/tiles/6/day/*
map/photos/6/*" ;;
  *) echo "用法：$0 [--tiles|--yanis|--photos]"; exit 2 ;;
esac

echo "upstream commit: $SHA（MANIFEST pin）"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

git clone --quiet --filter=blob:none --no-checkout --single-branch "$UPSTREAM" "$WORK/repo"
git -C "$WORK/repo" sparse-checkout set --no-cone $PAT >/dev/null
echo "checkout（單次 pack 下載，tile 約 90 MB＋照片約 670 MB）…"
git -C "$WORK/repo" checkout --quiet "$SHA"

mkdir -p "$DEST/map"
for rel in maps/tiles/6/day maps/tiles/6/yanis,18 map/photos/6; do
  if [[ -d "$WORK/repo/$rel" ]]; then
    mkdir -p "$DEST/$rel"
    rsync -a --delete "$WORK/repo/$rel/" "$DEST/$rel/"
    echo "$rel → $DEST/$rel"
  fi
done

# 計數驗證（預期值 2026-12-15 依上游 d9a1232 的本地快照實測）
if [[ -d "$DEST/maps/tiles/6/day" ]]; then
  T=$(find "$DEST/maps/tiles/6/day" -name '*.jpg' | wc -l)
  echo "tiles: $T（預期 7840：z0…z5）"
  [[ "$T" -eq 7840 ]] || echo "WARN: tile 數與預期不符，查上游是否換版（crs-and-tiles.md 六）"
fi
if [[ -d "$DEST/map/photos/6" ]]; then
  # 檔名格式是 <id>,ig.jpg／<id>,rl.jpg，沒有空格
  IG=$(find "$DEST/map/photos/6" -name '*,ig.jpg' | wc -l)
  RL=$(find "$DEST/map/photos/6" -name '*,rl.jpg' | wc -l)
  echo "photos: ig=$IG（預期 2947）rl=$RL（預期 1842）"
fi
echo "完成。接著：python3 scripts/build_data.py && ./scripts/build_pages.sh"
