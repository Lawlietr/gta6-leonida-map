#!/usr/bin/env bash
# 從 gtadb.org 官方 repo 取 landmarks.json 快照，放進 data/upstream/gtadb/。
# 走官方 repo 的 sparse checkout，不下完整 history、不碰 gtadb.org 線上資料。
#
# 用法：
#   scripts/fetch_upstream.sh              # 取 MANIFEST.json 裡 pin 的那個 commit
#   scripts/fetch_upstream.sh --latest     # 取 main 最新，並把 SHA 寫回 MANIFEST.json
#
# 取完會比對 MANIFEST.json 裡的 sha256。不一致會報出來：那代表上游改了資料，
# 要重新看 `scripts/build_data.py` 的報告再決定要不要升。
set -euo pipefail
cd "$(dirname "$0")/.."

UPSTREAM=https://github.com/rolux/gtadb.org.git
DIR=data/upstream/gtadb
PINNED_PATH=map/data/6/landmarks.json
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

if [[ "${1:-}" == --latest ]]; then
  SHA=$(git ls-remote "$UPSTREAM" HEAD | cut -f1)
else
  SHA=$(python3 -c 'import json;print(json.load(open("'"$DIR"'/MANIFEST.json"))["upstream_commit"])')
fi

echo "upstream commit: $SHA"
git clone --quiet --filter=blob:none --no-checkout --single-branch "$UPSTREAM" "$WORK/repo"
git -C "$WORK/repo" sparse-checkout set --no-cone "$PINNED_PATH" >/dev/null
git -C "$WORK/repo" checkout --quiet "$SHA"

SRC="$WORK/repo/$PINNED_PATH"
echo "downloaded bytes: $(wc -c <"$SRC")"
sha_new=$(sha256sum "$SRC" | cut -d" " -f1)
sha_pinned=$(python3 -c 'import json;print(json.load(open("'"$DIR"'/MANIFEST.json"))["sha256"])')
echo "sha256: $sha_new"
if [[ "$sha_new" != "$sha_pinned" ]]; then
  echo "NOTE: sha256 differs from MANIFEST ($sha_pinned)"
  if [[ "${1:-}" == --latest ]]; then
    BYTES=$(wc -c <"$SRC")
    CDATE=$(git -C "$WORK/repo" log -1 --format=%cI "$SHA")
    CMSG=$(git -C "$WORK/repo" log -1 --format=%s "$SHA")
    FETCHED=$(date -u +%Y-%m-%dT%H:%M:%SZ)
    python3 - "$DIR/MANIFEST.json" "$SHA" "$sha_new" "$BYTES" "$CDATE" "$CMSG" "$FETCHED" <<'PY'
import json, sys
p, sha, digest, nbytes, cdate, cmsg, fetched = sys.argv[1:8]
m = json.load(open(p, encoding="utf-8"))
m["upstream_commit"], m["sha256"] = sha, digest
m["upstream_commit_date"], m["upstream_commit_message"] = cdate, cmsg
m["fetched_at"], m["bytes"] = fetched, int(nbytes)
json.dump(m, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("MANIFEST.json updated")
PY
  else
    echo "refusing to replace the local copy: pin mismatch. Re-run with --latest to accept."
    exit 1
  fi
fi
cp "$SRC" "$DIR/landmarks.json"
echo "wrote $DIR/landmarks.json"
python3 scripts/build_data.py
