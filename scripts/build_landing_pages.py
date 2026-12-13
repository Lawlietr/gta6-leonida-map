#!/usr/bin/env python3
# 19 主分類 landing page＋sitemap.xml（SEO P1，2026-12-13）。
#
# 來源：data/build/landmarks.json（點位）＋ src/labels.js（分類對應，經 node 抽出
# CAT_ZH／TAG2CAT／TAGCAT_OVERRIDE——分類邏輯的單一真相源在前端 labels.js，不另抄一份）。
# 點位分類：p.cat 有效（19 類 keys）直接用；否則依 tags 經 TAG2CAT／override 推
# （與 app.js 的 catOf 同序：CAT_PRIORITY 先者贏）。無分類點（tags 空的原始點）不進頁。
#
# 產出：<out>/category/<slug>/index.html ×19、<out>/sitemap.xml（4 核心＋19 分類）。
# 每頁：h1＋敘述＋上限 N 條地點（named 優先、依 area 排序）、每條連 /?p=<id>（直開地點卡）、
# 19 分類互鏈、canonical 指向 lawatch 主域名。
# URL 一律帶尾斜杠（/category/<slug>/）：平台對目錄路徑 307 加斜杠，
# canonical／sitemap 給無斜杠版會多一跳（實測 2026-12-13）。
# 敘述文字自建（不搬第三方句子）；名稱用站內 name_zh（fallback name_en）。
import argparse
import datetime
import html
import json
import os
import subprocess
from urllib.parse import quote

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# 19 類的一句話敘述（自建、只講資料範圍，不描述遊戲內容細節）
DESC = {
    "mission": "主線與支線任務位置",
    "collectible": "全州收集品位置",
    "stunt": "特技挑戰位置",
    "robbery": "搶劫與犯罪活動位置",
    "vehicle": "載具相關位置",
    "weapon": "武器相關位置",
    "transit": "交通設施位置",
    "fuel": "加油與車輛服務位置",
    "lodging": "住宿設施位置",
    "gov": "政府與警察設施位置",
    "medical": "醫療設施位置",
    "shop": "購物設施位置",
    "food": "餐飲與飲食位置",
    "nightlife": "夜生活設施位置",
    "leisure": "休閒運動設施位置",
    "nature": "自然地景位置",
    "landmark": "地標位置",
    "building": "建築與住宅位置",
    "service": "公共服務設施位置",
}

CSS = """
  body { font-family: system-ui, sans-serif; max-width: 46rem; margin: 2rem auto; padding: 0 1rem; line-height: 1.6; color: #1a1a1a; }
  h1 { font-size: 1.5rem; }
  a { color: #0b62c9; }
  nav.cats { font-size: 0.9em; margin: 1rem 0; padding: 0.6rem 0.8rem; background: #f4f4f4; border-radius: 6px; }
  nav.cats a { margin-right: 0.6rem; text-decoration: none; }
  ol.places { padding-left: 1.4rem; }
  ol.places li { margin: 0.15rem 0; }
  ol.places .area { color: #666; font-size: 0.88em; margin-left: 0.4rem; }
  footer { margin-top: 2rem; font-size: 0.88em; color: #555; border-top: 1px solid #ddd; padding-top: 0.8rem; }
"""


def load_labels():
    js = (
        'global.window={};'
        'eval(require("fs").readFileSync(process.argv[1],"utf8"));'
        'const L=window.GT_LABELS;'
        'console.log(JSON.stringify({CAT_ZH:L.CAT_ZH,TAG2CAT:L.TAG2CAT,'
        'TAGCAT_OVERRIDE:L.TAGCAT_OVERRIDE,CAT_PRIORITY:L.CAT_PRIORITY}));'
    )
    out = subprocess.run(
        ["node", "-e", js, os.path.join(ROOT, "src", "labels.js")],
        capture_output=True, text=True, check=True,
    ).stdout
    return json.loads(out)


def cat_of(place, L):
    """與 app.js catOf 同序：p.cat 優先，否則 CAT_PRIORITY 先者贏（tag 順序在其次）。"""
    c = place.get("cat")
    if c in L["CAT_ZH"]:
        return c
    t2c, ov = L["TAG2CAT"], L["TAGCAT_OVERRIDE"]
    tags = place.get("tags") or []
    for cat in L["CAT_PRIORITY"]:
        for tag in tags:
            if (ov.get(tag) or t2c.get(tag)) == cat:
                return cat
    return None


def disp_name(p):
    n = (p.get("name_zh") or "").strip() or (p.get("name_en") or "").strip()
    if not n or n == "?":
        return None
    return n


def build_page(slug, zh, items, total, shown, site, today):
    name_html = []
    for p in items:
        nm = html.escape(disp_name(p))
        area = html.escape((p.get("area_zh") or "").strip())
        area_html = f'<span class="area">{area}</span>' if area else ""
        name_html.append(
            f'<li><a href="/?p={quote(p["id"])}">{nm}</a>{area_html}</li>'
        )
    desc = DESC[slug]
    meta_desc = (
        f"GTA 6（俠盜獵車手6）雷歐奈達州{desc}，共 {total:,} 處。"
        f"名稱對應遊戲內繁中 UI，資料 CC BY 4.0（gtadb.org）。"
    )
    if total > shown:
        note = f"本頁列出前 {shown} 處；地圖上的分類過濾可看全部 {total:,} 處。"
    else:
        note = f"本頁列出全部 {shown} 處。"
    return f"""<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GTA 6 {zh}位置清單（繁中）— {total:,} 處｜GTAVI-MAPS</title>
<meta name="description" content="{html.escape(meta_desc)}">
<link rel="canonical" href="{site}/category/{slug}/">
<style>{CSS}</style>
</head>
<body>
<h1>GTA 6 {zh}位置清單（繁中）</h1>
<p>GTA 6（俠盜獵車手6）雷歐奈達州（Leonida）{desc}，共 {total:,} 處。{note}</p>
<nav class="cats">
""" + nav_html(slug) + f"""
</nav>
<ol class="places">
{chr(10).join(name_html)}
</ol>
<footer>
資料：gtadb.org「GTA VI Landmarks Data」（CC BY 4.0）· <a href="/">回地圖首頁</a> ·
<a href="/credits">出處與授權</a> · 更新：{today}
</footer>
</body>
</html>
"""


def nav_html(slug, L=None):
    parts = []
    for s, z in CAT_ORDER:
        if s == slug:
            parts.append(f"<strong>{html.escape(z)}</strong>")
        else:
            parts.append(f'<a href="/category/{s}/">{html.escape(z)}</a>')
    return "\n".join(parts)


CAT_ORDER = []  # (slug, zh)，main() 填


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--site", default="https://maps-gtavi.lawatch.dpdns.org")
    ap.add_argument("--cap", type=int, default=120)
    args = ap.parse_args()

    L = load_labels()
    CAT_ORDER = [(s, L["CAT_ZH"][s]) for s in L["CAT_ZH"]]
    globals()["CAT_ORDER"] = CAT_ORDER

    lm = json.load(open(os.path.join(ROOT, "data", "build", "landmarks.json")))
    places = lm["places"]

    groups = {s: [] for s in L["CAT_ZH"]}
    unc = 0
    for p in places:
        c = cat_of(p, L)
        if c:
            groups[c].append(p)
        else:
            unc += 1

    today = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
    urls = []
    for slug, zh in CAT_ORDER:
        items = groups[slug]
        named = [p for p in items if disp_name(p)]
        named.sort(key=lambda p: ((p.get("area_zh") or "").strip(), disp_name(p)))
        shown = min(args.cap, len(named))
        page = build_page(slug, zh, named[:shown], len(items), shown, args.site, today)
        d = os.path.join(args.out, "category", slug)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
            f.write(page)
        urls.append(f"{args.site}/category/{slug}/")
        print(f"{slug:12s} {zh:8s} total={len(items):5d} shown={shown}")

    # sitemap：4 核心＋19 分類
    core = [
        (f"{args.site}/", "1.0", "weekly"),
        (f"{args.site}/credits", "0.5", None),
        (f"{args.site}/docs/", "0.6", None),
        (f"{args.site}/pricing", "0.3", None),
    ]
    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for loc, pri, freq in core:
        extra = f'<changefreq>{freq}</changefreq>' if freq else ""
        lines.append(f"  <url><loc>{loc}</loc><lastmod>{today}</lastmod>{extra}<priority>{pri}</priority></url>")
    for u in urls:
        lines.append(f"  <url><loc>{u}</loc><lastmod>{today}</lastmod><priority>0.7</priority></url>")
    lines.append("</urlset>")
    with open(os.path.join(args.out, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print(f"uncategorized skipped: {unc}; pages: {len(urls)}; sitemap urls: {len(urls)+len(core)}")


if __name__ == "__main__":
    main()