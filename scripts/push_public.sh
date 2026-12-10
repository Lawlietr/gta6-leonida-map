#!/usr/bin/env bash
# 雙 repo 推送（2026-12-09 裁示）：
#   origin ＝完整同步點（code＋data＋agent 文件）。
#   github ＝公開開源鏡像，只收**凈化快照**：tree＝main 扣掉排除清單，
#             單 commit、force-push（公開鏡像無協作者拉取，history 保持一筆乾淨快照）。
# 排除清單（給 agent 用的文件、不上 github）：要改清單改這一行。
# 2026-12-10 使用者裁示：docker/ 本地部署方案只留本地 repo、準許前不上公開鏡像；
# 放行時把 docker 從這行移除。
set -euo pipefail
cd "$(dirname "$0")/.."
EXCLUDE=(AGENTS.md TODO.md doc docker scripts/build_docker_dist.sh src/llms.txt src/llms-full.txt
           scripts/fetch_gta6map.py scripts/parse_gta6map.py)

git push -q origin main testing

IDX=$(mktemp /tmp/push_public_idx.XXXX)
GIT_INDEX_FILE="$IDX" git read-tree main
for x in "${EXCLUDE[@]}"; do
  GIT_INDEX_FILE="$IDX" git rm -q --cached -r --ignore-unmatch -- "$x"
done
TREE=$(GIT_INDEX_FILE="$IDX" git write-tree)
rm -f "$IDX"
COMMIT=$(git commit-tree "$TREE" -m "public: sanitized snapshot of $(git rev-parse --short main)")
git push -q --force github "$COMMIT":refs/heads/main
echo "pushed: origin=main+testing | github=main sanitized ${COMMIT:0:7}"