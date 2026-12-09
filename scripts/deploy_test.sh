#!/usr/bin/env bash
# 測試站部署（2026-12-09）：build＋deploy 到 gtavi-maps-testing
# （域名 testing-maps-gtavi.lawatch.dpdns.org）。
# 正式站（maps-gtavi.lawatch.dpdns.org／gtavi-maps）不走这里：
#   ./scripts/build_pages.sh && npx wrangler deploy -c wrangler.prod.jsonc
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
"$ROOT/scripts/build_pages.sh"
cd "$ROOT"
npx wrangler deploy -c wrangler.test.jsonc