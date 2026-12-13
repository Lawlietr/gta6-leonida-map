#!/bin/sh
# 組出 Cloudflare Pages 部署目錄 dist/：
#   index.html／audit.html／app.js／audit.js／labels.js／style.css／config.js（生成、路徑改站內）／vendor／data／tiles／credits.html
# 來源：src/（前端）、data/build/（正規化資料）、.cache/gtadb-up/（tile，gitignore、不入 repo）。
# dist/ 已 gitignore；每次部署前重跑。
set -e
ROOT=$(git rev-parse --show-toplevel)
OUT="$ROOT/dist"
rm -rf "$OUT"
mkdir -p "$OUT/vendor" "$OUT/data" "$OUT/tiles/day"

# 版號：asset 引用帶 ?v=，避免瀏覽器快取舊 JS（preview 踩過）。
#  改：原本用 date，但同一次建置（或短時間內兩次）會產生同一個 URL，
# 結果是邊緣／瀏覽器把上一版的 app.js 當新的送來（實測：新代碼沒執行、又沒報錯）。
# 現在用 commit SHA ＋ 未提交改動的雜湊：內容變就變號，內容不變就不變（省重複下載）。
SHA=$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo nogit)
# 雜湊要含資料檔：只有 names.json／landmarks.json 變（前端碼沒動）時，版號也要變。
# 2026-12-10 踩過：只改地名表就部署，瀏覽器拿 ?v= 沒變的 data/names.json →
# 拿到上一版（實測：改了錨點層級，線上還是舊的重複行為）。
DIRTY=$( { git -C "$ROOT" status --porcelain -- src scripts data 2>/dev/null; cat "$ROOT"/src/app.js "$ROOT"/src/i18n-zhcn.js "$ROOT"/src/i18n.js "$ROOT"/src/i18n-app.js "$ROOT"/src/labels.js "$ROOT"/src/style.css 2>/dev/null; md5sum "$ROOT"/data/build/*.json 2>/dev/null; } | md5sum | cut -c1-8)
V="${SHA}-${DIRTY}"
# 地圖版本（2026-12-09 裁示修訂；2026-12-31 升 0.1.2）：版本＋編譯日期 mmddhhmmyy
BVER="0.1.2+$(date +%m%d%H%M%y)"
sed \
  -e "s|__BUILD_VERSION__|$BVER|g" \
  -e "s|href=\"style.css\"|href=\"style.css?v=$V\"|" \
  -e "s|href=\"credits.html\"|href=\"credits.html?v=$V\"|" \
  -e "s|href=\"audit.html\"|href=\"audit.html?v=$V\"|" \
  -e "s|src=\"config.js\"|src=\"config.js?v=$V\"|" \
  -e "s|src=\"icons-data.js\"|src=\"icons-data.js?v=$V\"|" \
  -e "s|src=\"i18n-zhcn.js\"|src=\"i18n-zhcn.js?v=$V\"|" \
  -e "s|src=\"i18n.js\"|src=\"i18n.js?v=$V\"|" \
  -e "s|src=\"i18n-app.js\"|src=\"i18n-app.js?v=$V\"|" \
  -e "s|src=\"labels.js\"|src=\"labels.js?v=$V\"|" \
  -e "s|src=\"vendor/ol.js\"|src=\"vendor/ol.js?v=$V\"|" \
  -e "s|src=\"app.js\"|src=\"app.js?v=$V\"|" \
  "$ROOT/src/index.html" > "$OUT/index.html"
sed \
  -e "s|href=\"style.css\"|href=\"style.css?v=$V\"|" \
  -e "s|src=\"config.js\"|src=\"config.js?v=$V\"|" \
  -e "s|src=\"icons-data.js\"|src=\"icons-data.js?v=$V\"|" \
  -e "s|src=\"labels.js\"|src=\"labels.js?v=$V\"|" \
  -e "s|src=\"audit.js\"|src=\"audit.js?v=$V\"|" \
  "$ROOT/src/audit.html" > "$OUT/audit.html"
cp "$ROOT/src/app.js" "$ROOT/src/audit.js" "$ROOT/src/labels.js" "$ROOT/src/i18n-zhcn.js" "$ROOT/src/i18n.js" "$ROOT/src/i18n-app.js" "$ROOT/src/style.css" "$ROOT/src/icons-data.js" "$OUT/"
cp "$ROOT/src/vendor/ol.js" "$OUT/vendor/ol.js"
cp "$ROOT/src/credits.html" "$OUT/credits.html"
# Google Search Console 驗證檔（2026-12-13）：內容是固定字串、不帶 ?v=。
cp "$ROOT/src/google4d2693946fe3c55c.html" "$OUT/"
cp "$ROOT/src/llms.txt" "$ROOT/src/llms-full.txt" "$ROOT/src/llms-data.txt" "$ROOT/src/llms-audit.txt" "$ROOT/src/pricing.md" "$OUT/"
mkdir -p "$OUT/docs" "$OUT/api" "$OUT/guides"
cp "$ROOT/src/docs/llms.txt" "$OUT/docs/"
cp "$ROOT/src/api/llms.txt" "$OUT/api/"
cp "$ROOT/src/guides/llms.txt" "$OUT/guides/"
cp "$ROOT/src/docs/index.html" "$OUT/docs/index.html"
cp "$ROOT/src/pricing.html" "$OUT/pricing.html"
# _headers（2026-12-09）：index.html 不快取（entry 檔快取會讓用戶拿到舊 ?v= 指向舊 app.js）
cat > "$OUT/_headers" <<'EOF'
# / 與 /index.html 要分開寫：Pages 的 _headers 依請求路徑匹配，/ 不會
# 命中 /index.html 規則（實測 / 拿到預設 cache-control、Link 也不送）。
/
  Cache-Control: no-cache
  Link: </llms.txt>; rel="alternate"; type="text/plain"
  Link: </docs/>; rel="section"
  Link: </sitemap.xml>; rel="sitemap"

/index.html
  Cache-Control: no-cache
  Link: </llms.txt>; rel="alternate"; type="text/plain"
  Link: </docs/>; rel="section"
  Link: </sitemap.xml>; rel="sitemap"

/app.js
  Cache-Control: no-cache

/style.css
  Cache-Control: no-cache

# 附屬 HTML 頁同樣不快取（S5 實測：改了 credits.html 後，瀏覽器仍吃舊檔——
# 只有 index 有 no-cache 時，附屬頁的更新對回訪使用者不可見）。
/credits.html
  Cache-Control: no-cache

/audit.html
  Cache-Control: no-cache

/pricing.html
  Cache-Control: no-cache

/docs/
  Cache-Control: no-cache

/docs/index.html
  Cache-Control: no-cache

# 資料檔也要每次驗證：它們的 URL 帶 ?v=，但 v 只含到 build 當下的雜湊，
# 邊緣/瀏覽器仍可能拿到同 URL 的舊檔（2026-12-10 踩過）。no-cache 只多一次
# If-None-Match 往復（沒變就是 304，不重傳位元組）。
/data/*
  Cache-Control: no-cache

# llms 檔明確標 charset：Pages 預設 text/plain 不帶 charset、瀏覽器猜編碼會亂碼
# （2026-12-10 使用者實測 avpclub.uk/llms.txt 亂碼）。
/llms.txt
  Content-Type: text/plain; charset=utf-8

/llms-full.txt
  Content-Type: text/plain; charset=utf-8
EOF

# Link headers（發現性）：爬蟲/agent 第一次訪問首頁就被指到 llms.txt、docs、sitemap。
# （同一 path 不重复块，Link 合并进上方的 /index.html 块（Cache-Control 同一块））

# sitemap.xml＋robots.txt（搜尋發現）：canonical 用主域名 lawatch。
SITE="https://maps-gtavi.lawatch.dpdns.org"
TODAY=$(date -u +%Y-%m-%d)
cat > "$OUT/sitemap.xml" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>$SITE/</loc><lastmod>$TODAY</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>
  <url><loc>$SITE/credits.html</loc><lastmod>$TODAY</lastmod><priority>0.5</priority></url>
  <url><loc>$SITE/docs/</loc><lastmod>$TODAY</lastmod><priority>0.6</priority></url>
  <url><loc>$SITE/pricing</loc><lastmod>$TODAY</lastmod><priority>0.3</priority></url>
</urlset>
EOF
cat > "$OUT/robots.txt" <<EOF
User-agent: *
Allow: /

Sitemap: $SITE/sitemap.xml
EOF
cp "$ROOT/src/favicon.svg" "$ROOT/src/favicon-32.png" "$ROOT/src/favicon-180.png" "$ROOT/src/favicon-512.png" "$ROOT/src/favicon.ico" "$OUT/"
# config.js：tile／data 路徑改站內；tile 檔名逗號改連字號（見下）
sed \
  -e 's|../.cache/gtadb-up/gtadb/maps/tiles/6/day/|tiles/day/|' \
  -e 's|../.cache/gtadb-up/gtadb/maps/tiles/6/yanis,18/|tiles/yanis18/|' \
  -e 's|{z}/{z},{y},{x}.jpg|{z}/{z}-{y}-{x}.jpg|' \
  -e 's|{z}-{y}-{x}.jpg"|{z}-{y}-{x}.jpg?v=e1"|' \
  -e 's|../data/build/landmarks.json|data/landmarks.json|' \
  -e 's|../data/build/quests.json|data/quests.json|' \
  -e 's|../data/build/names.json|data/names.json|' \
  -e 's|../.cache/gtadb-up/gtadb/map/photos/6/{id},ig.jpg|assets/img/gtadb/{id}-ig.jpg|' \
  -e 's|../data/build/tags-zh.json|data/tags-zh.json|' \
  -e 's|../data/build/tags-zhcn.json|data/tags-zhcn.json|' \
  -e "s|\"data/\([a-z-]*\.json\)\"|\"data/\1?v=$V\"|" \
  "$ROOT/src/config.js" > "$OUT/config.js"
cp "$ROOT/data/build/landmarks.json" "$OUT/data/landmarks.json"
cp "$ROOT/data/build/tags-zh.json" "$OUT/data/tags-zh.json"
cp "$ROOT/data/build/tags-zhcn.json" "$OUT/data/tags-zhcn.json"
cp "$ROOT/data/build/quests.json" "$OUT/data/quests.json"
cp "$ROOT/data/build/names.json" "$OUT/data/names.json"
# tile 檔名上游用逗號（{z},{ty},{tx}.jpg）；Workers assets 會把逗號
# percent-encode 成 307 redirect（每 tile 多一跳）。組包時改連字號。
# .cache 裡的上游原件不動。
# 亮度／飽和修正（2026-12-09）：build 期處理 tile（scripts/enhance_tiles.py）；
# CSS filter 做不到只影響底圖（OL 單 canvas、圖示同畫）。
python3 "$ROOT/scripts/enhance_tiles.py" \
  "$ROOT/.cache/gtadb-up/gtadb/maps/tiles/6/day" \
  "$ROOT/.cache/tiles-enhanced/day"
# yanis,18 不做亮度修正（社群圖本身鮮艷）；只改檔名逗號→連字號進包。
# A+B 裁定：z4 進包（跳 z4 會讓該層掉回 day 樣式、盾牌與燒入名稱不見）；z5 仍跳
# （下面 SKIP={'5'}）。原註解誤寫「全收 z0–z5＝8,830 檔」與日期，依程式碼實際
# 行為修正：yanis 進包 z0–z4＝2,273 檔。
# BUILD_SKIP_YANIS=1（測試站 R2 接入）：yanis 完全不進包，改由 R2 桶供給（含 z4）。
if [ "${BUILD_SKIP_YANIS:-0}" = "1" ]; then
  echo "yanis tiles skipped (R2 bucket serves them)"
else
python3 - "$ROOT" "$OUT" <<'PY'
import os, shutil, sys
root, out = sys.argv[1], sys.argv[2]
src = os.path.join(root, ".cache/gtadb-up/gtadb/maps/tiles/6/yanis,18")
dst = os.path.join(out, "tiles/yanis18")
SKIP = {"5"}   # z5 不進包也不請求：z5 一律用 day（完整清晰）；z4 進包，否則 z4 會掉回 day 樣式
n = 0
if os.path.isdir(src):
    for dirpath, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in SKIP]
        if os.path.basename(dirpath) in SKIP:
            continue
        rel = os.path.relpath(dirpath, src)
        for f in files:
            if not f.endswith(".jpg"):
                continue
            sub = os.path.join(dst, rel) if rel != "." else dst
            os.makedirs(sub, exist_ok=True)
            shutil.copyfile(os.path.join(dirpath, f),
                            os.path.join(sub, f.replace(",", "-")))
            n += 1
print(f"yanis tiles copied: {n}")
PY
fi
# 標記層截圖（2026-12-09 v1）：.cache/mark/img → dist/assets/mark/img（沒就跳過）
if [ -d "$ROOT/data/mark/img" ]; then
  mkdir -p "$OUT/assets/mark/img"
  cp -f "$ROOT/data/mark/img/"*.jpg "$OUT/assets/mark/img/" 2>/dev/null || true
  echo "mark images copied: $(ls "$OUT/assets/mark/img" | wc -l)"
fi
python3 - "$ROOT" "$OUT" <<'PY'
import os, shutil, sys
root, out = sys.argv[1], sys.argv[2]
# day = 預設底圖，必須完整 z0–z5（7,840 檔）。 第二次修正：
# 上一版把 day 被 yanis 蓋住的格子拿掉（省 6,676 檔），後果是 yanis 一關掉（使用者本機偏好
# 本來就是關的）那些格子就 404，OL 改用上一層 tile 放大補 →「zoom in 沒幾級就糊」。
# 兩套樣式都完整是 21,328 檔，爆 Pages 20,000 上限，所以改由 yanis 退 z5（見上面的 SKIP）。
src = os.path.join(root, ".cache/tiles-enhanced/day")
dst = os.path.join(out, "tiles/day")
n = 0
for dirpath, _, files in os.walk(src):
    rel = os.path.relpath(dirpath, src)
    os.makedirs(os.path.join(dst, rel), exist_ok=True)
    for fn in files:
        shutil.copy2(os.path.join(dirpath, fn), os.path.join(dst, rel, fn))
        n += 1
print(f"day tiles copied: {n}（完整 z0–z5）")
PY
# 照片：gtadb ig 照片（CC BY 4.0）進包；檔名逗號改連字號（同 tile 的理由）。
python3 - "$ROOT" "$OUT" <<'PY'
import os, shutil, sys
root, out = sys.argv[1], sys.argv[2]
src = os.path.join(root, ".cache/gtadb-up/gtadb/map/photos/6")
dst = os.path.join(out, "assets/img/gtadb")
os.makedirs(dst, exist_ok=True)
n = 0
for fn in os.listdir(src):
    if not fn.endswith(".jpg"):
        continue
    shutil.copy2(os.path.join(src, fn), os.path.join(dst, fn.replace(",", "-")))
    n += 1
print(f"photos copied: {n}")
rl = 0
for fn in os.listdir(src):
    if fn.endswith(",rl.jpg"):
        shutil.copy2(os.path.join(src, fn), os.path.join(dst, fn.replace(",", "-")))
        rl += 1
print(f"rl photos copied: {rl}")
PY
# 兩套目錄：gtadb（CC BY）附署名檔。gtabase 圖未採用（調查見 doc/gtabase-investigation.md），空殼目錄已移除。
{ echo "GTA VI in-game photos — GTA VI Landmarks Data (CC BY 4.0)"; echo "Source: https://github.com/rolux/gtadb.org (map/photos/6)"; echo "Upstream commit: d24c2e687b8b605ca5f11693baca96fdba3554d9"; echo "License: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)"; } > "$OUT/assets/img/gtadb/CREDITS.txt"

echo "files: $(find "$OUT" -type f | wc -l)  size: $(du -sh "$OUT" | cut -f1)"