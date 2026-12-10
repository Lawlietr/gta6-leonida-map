#!/usr/bin/env bash
# 雙 repo 推送（2026-12-09 裁示；2026-12-10 修正：公開鏡像改「歷史重放」）。
#   origin ＝完整同步點（code＋data＋agent 文件）。
#   github ＝公開開源鏡像：重放 main 的**完整歷史**——每個 commit 的 tree
#             扣掉 EXCLUDE 路徑後重建，保留訊息／作者／日期／合併結構。
#             force-push（排除清單變更時整個歷史會重寫，屬預期行為）。
#   舊做法是單 commit 凈化快照（無歷史）；2026-12-10 使用者指出問題，改此法。
# 排除清單（給 agent 用的文件、不上 github）：要改清單改這一行。
# 2026-12-10 使用者裁示：docker/ 本地部署方案只留本地 repo；放行時把 docker 移除。
set -euo pipefail
cd "$(dirname "$0")/.."
EXCLUDE=(AGENTS.md TODO.md doc docker scripts/build_docker_dist.sh src/llms.txt src/llms-full.txt
           scripts/fetch_gta6map.py scripts/parse_gta6map.py)

git push -q origin main testing

declare -A MAP
n=0
while read -r c; do
  idx=$(mktemp /tmp/pub_idx.XXXX)
  GIT_INDEX_FILE="$idx" git read-tree "$c"
  GIT_INDEX_FILE="$idx" git rm -q -f --cached -r --ignore-unmatch -- "${EXCLUDE[@]}"
  tree=$(GIT_INDEX_FILE="$idx" git write-tree)
  rm -f "$idx"
  meta=$(git log -1 --format='%an%x1f%ae%x1f%aI%x1f%cn%x1f%ce%x1f%cI%x1f%P' "$c")
  IFS=$'\x1f' read -r an ae ai cn ce ci parents <<< "$meta"
  pargs=()
  for p in $parents; do
    [ -n "${MAP[$p]:-}" ] && pargs+=(-p "${MAP[$p]}")
  done
  msg=$(git log -1 --format=%B "$c")
  [ -n "$msg" ] || msg="public mirror"
  new=$(printf '%s' "$msg" | \
    GIT_AUTHOR_NAME="$an" GIT_AUTHOR_EMAIL="$ae" GIT_AUTHOR_DATE="$ai" \
    GIT_COMMITTER_NAME="$cn" GIT_COMMITTER_EMAIL="$ce" GIT_COMMITTER_DATE="$ci" \
    git commit-tree "$tree" "${pargs[@]}" -F -)
  MAP[$c]=$new
  n=$((n+1))
done < <(git rev-list --reverse --topo-order main)
final=${MAP[$(git rev-parse main)]}
git push -q --force github "$final":refs/heads/main
echo "pushed: origin=main | github ${final:0:7}（${n} commits 歷史重放）"
