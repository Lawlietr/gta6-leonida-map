#!/usr/bin/env bash
# 測試站部署（2026-12-09）：build＋deploy 到 gtavi-maps-testing
# （域名 dev-maps-gtavi.lawatch.dpdns.org）。
# 正式站（maps-gtavi.lawatch.dpdns.org／gtavi-maps）不走这里：
#   ./scripts/build_pages.sh && npx wrangler deploy -c wrangler.prod.jsonc
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# R2 接入暂缓（2026-12-09 裁示：先不开）：yanis 照旧进包；启用 R2 时 export BUILD_SKIP_YANIS=1 再部署。
"$ROOT/scripts/build_pages.sh"
cd "$ROOT"
npx wrangler deploy -c wrangler.test.jsonc