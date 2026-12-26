#!/usr/bin/env bash
# 輕量檢查 gtadb 上游是否有更新：只比 HEAD 與 tree／blob SHA，不下載 blob、
# 不 checkout、不改 MANIFEST、不跑 build_data。
# 目的：取代人工 `git ls-remote`＋GitHub contents API 的零散比對（playbook 九、2）。
#
# 用法：./scripts/check_upstream.sh
#
# 檢查內容：
#   1. 本地 data/upstream/gtadb/landmarks.json、place_labels.json 的 sha256 是否
#      與 MANIFEST.json 一致（本地副本完整性）。
#   2. 上游 HEAD 是否等於 MANIFEST 的 upstream_commit。
#   3. HEAD 的 leonida/data/place_labels.json git blob SHA 是否等於
#      MANIFEST.place_labels.git_blob_sha。
#   4. HEAD 的 maps/tiles、maps/tiles/6/day、maps/tiles/6/yanis,18、
#      maps/tiles/6/yanis,15 的 tree SHA 是否等於 tile_commit（ab8ea60）。
#      上游 tile 若未動，重抓 tile／yanis 沒有意義。
#
# 退出碼：0＝與 pin 一致（無需更新）；1＝上游有變動（需按 playbook 九處理）；
#         2＝無法驗證（本地副本不符、網路或 git 失敗）。
# 全部檢查都跑完才決定退出碼，讓一次執行看見所有差異。
set -euo pipefail
cd "$(dirname "$0")/.."

UPSTREAM=https://github.com/rolux/gtadb.org.git
DIR=data/upstream/gtadb
MANIFEST="$DIR/MANIFEST.json"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

manifest_get() {
  python3 -c 'import json,sys; print(json.load(open(sys.argv[1],encoding="utf-8")).get(sys.argv[2],""))' "$MANIFEST" "$1"
}

PINNED=$(manifest_get upstream_commit)
PINNED_SHA256=$(manifest_get sha256)
TILE_COMMIT=$(manifest_get tile_commit)
PLACE_GIT_BLOB=$(python3 -c 'import json; print(json.load(open("'"$MANIFEST"'",encoding="utf-8")).get("place_labels",{}).get("git_blob_sha",""))')
PLACE_SHA256=$(python3 -c 'import json; print(json.load(open("'"$MANIFEST"'",encoding="utf-8")).get("place_labels",{}).get("sha256",""))')

if [[ -z "$PINNED" || -z "$TILE_COMMIT" ]]; then
  echo "ERROR: MANIFEST 缺 upstream_commit 或 tile_commit" >&2
  exit 2
fi

UPDATED=0
ERROR=0

# 1. 本地副本完整性（只讀本地檔）
if [[ -f "$DIR/landmarks.json" ]]; then
  local_sha=$(sha256sum "$DIR/landmarks.json" | cut -d' ' -f1)
  if [[ "$local_sha" == "$PINNED_SHA256" ]]; then
    echo "OK  local landmarks.json sha256 與 MANIFEST 一致"
  else
    echo "ERROR local landmarks.json sha256 不符：$local_sha != $PINNED_SHA256" >&2
    ERROR=1
  fi
else
  echo "ERROR local landmarks.json 缺檔" >&2
  ERROR=1
fi
if [[ -n "$PLACE_SHA256" && -f "$DIR/place_labels.json" ]]; then
  local_place_sha=$(sha256sum "$DIR/place_labels.json" | cut -d' ' -f1)
  if [[ "$local_place_sha" == "$PLACE_SHA256" ]]; then
    echo "OK  local place_labels.json sha256 與 MANIFEST 一致"
  else
    echo "ERROR local place_labels.json sha256 不符：$local_place_sha != $PLACE_SHA256" >&2
    ERROR=1
  fi
elif [[ -n "$PLACE_SHA256" ]]; then
  echo "ERROR local place_labels.json 缺檔" >&2
  ERROR=1
fi

# 2. 上游 HEAD（不下載任何內容）
if ! HEAD=$(git ls-remote "$UPSTREAM" HEAD | cut -f1); then
  echo "ERROR git ls-remote 失敗" >&2
  exit 2
fi
if [[ -z "$HEAD" ]]; then
  echo "ERROR git ls-remote 沒有回傳 HEAD" >&2
  exit 2
fi
echo "upstream HEAD: $HEAD"
if [[ "$HEAD" == "$PINNED" ]]; then
  echo "OK  HEAD == pin ($PINNED)：landmarks／place_labels 無新 commit"
else
  echo "CHANGED HEAD != pin：$HEAD != $PINNED（需按 playbook 九：先 export_zh_byid，再 fetch_upstream --latest）"
  UPDATED=1
fi

# 3. blob-less、depth 1 clone：只取 commit／tree，不取 blob（tile 本體不下載）。
# HEAD 已由 clone 帶入；再取 tile_commit 的單一 commit 以比對 tree SHA。
if ! git clone --quiet --filter=blob:none --no-checkout --single-branch --depth 1 "$UPSTREAM" "$WORK/repo"; then
  echo "ERROR git clone (blob-less) 失敗" >&2
  exit 2
fi
if ! git -C "$WORK/repo" fetch --quiet --filter=blob:none --depth 1 origin "$TILE_COMMIT"; then
  echo "ERROR git fetch tile_commit ($TILE_COMMIT) 失敗：無法驗證 tile 樹" >&2
  exit 2
fi

tree_sha() {
  if git -C "$WORK/repo" rev-parse "$1:$2" >/dev/null 2>&1; then
    git -C "$WORK/repo" rev-parse "$1:$2"
  else
    echo "MISSING"
  fi
}

compare() {
  local label="$1" path="$2"
  local head_sha base_sha
  head_sha=$(tree_sha "$HEAD" "$path")
  base_sha=$(tree_sha "$TILE_COMMIT" "$path")
  echo "$label: HEAD $head_sha vs tile_commit $base_sha"
  if [[ "$head_sha" == "MISSING" || "$base_sha" == "MISSING" ]]; then
    echo "WARN $label：某側路徑缺失（$path），無法比對"
    return
  fi
  if [[ "$head_sha" == "$base_sha" ]]; then
    echo "OK  $label 未動"
  else
    echo "CHANGED $label：tile 樹變動（需評估重抓；不要只憑 HEAD 更新就重抓）"
    UPDATED=1
  fi
}

# 3. place_labels git blob（以 HEAD 比對；tile_commit 當時沒有此檔，不比對）
if [[ -n "$PLACE_GIT_BLOB" ]]; then
  place_head=$(tree_sha "$HEAD" "leonida/data/place_labels.json")
  echo "place_labels git blob: HEAD $place_head vs MANIFEST $PLACE_GIT_BLOB"
  if [[ "$place_head" == "MISSING" ]]; then
    echo "WARN place_labels：HEAD 缺 leonida/data/place_labels.json"
  elif [[ "$place_head" == "$PLACE_GIT_BLOB" ]]; then
    echo "OK  place_labels git blob 一致"
  else
    echo "CHANGED place_labels：git blob 變動（需隨 fetch_upstream --latest 同輪取回）"
    UPDATED=1
  fi
fi

# 4. tile 樹（day／yanis,18／yanis,15）
compare "maps/tiles" "maps/tiles"
compare "day" "maps/tiles/6/day"
compare "yanis,18" "maps/tiles/6/yanis,18"
compare "yanis,15" "maps/tiles/6/yanis,15"

if [[ "$ERROR" -ne 0 ]]; then
  echo "結論：ERROR（本地副本或驗證失敗）"
  exit 2
fi
if [[ "$UPDATED" -ne 0 ]]; then
  echo "結論：UPSTREAM CHANGED（按 playbook 九處理；tile 樹未變的項目不要重抓）"
  exit 1
fi
echo "結論：UP TO DATE（pin 與 tile 樹皆未動，無需 fetch／部署）"
exit 0
