#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""地名標籤的「密度體檢」：在几个固定取样的視窗裡，数一屏能看到幾個地名。

為什麼要有這個檔案：地名表的品質問題（少、重複、深 zoom 空白）光靠看圖举例会漏。
這裡把「一屏幾個名字」變成可重覆計量的數字，改動前後跑同一支腳本就能量出差多少。

用法：
  python3 scripts/label_density.py            # 讀 data/build/names.json
  python3 scripts/label_density.py <names.json>

視窗取樣＝自動挑點數最密的 N 格（市區）＋點數少的 N 格（鄉村），
所以市區的擠與鄉村的空白都會被量到。
"""
import json
import math
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CELL = 1500  # 取樣格邊（m）
N_URBAN = 4
N_RURAL = 3
VIEW_W, VIEW_H = 1280, 800  # 桌面視窗（px）

# 與前端 LABEL_KIND_PX 一致（改字級要兩邊一起改）
PX = {"state": 20, "county": 17, "water": 14, "district": 14, "park": 13,
      "ground": 14, "neighborhood": 12, "poi": 11, "street": 11, "road": 12}


def res_of(z):
    return 32.0 / 2 ** z


def font_px(kind, z):
    p = PX.get(kind, 11)
    if z >= 6 and p < 16:
        p += 1
    if z >= 7 and p < 17:
        p += 1
    return p


def flatten(names):
    """前端實際畫的東西：主標籤＋沿岸／沿路重複的錨點（錨點的開始層級是 azoom）。
    數密度不數錨點會低估：同一個名字在屏幕上可能出现 2–4 次。"""
    out = []
    for r in names:
        out.append({"r": r, "x": r["x"], "y": r["y"], "mz": r.get("min_zoom") or 0})
        azs = r.get("azooms") or []
        for i, (ax, ay) in enumerate(r.get("anchors") or []):
            out.append({"r": r, "x": ax, "y": ay, "mz": azs[i] if i < len(azs) else (r.get("azoom") or r.get("min_zoom") or 0)})
    return out


def avail(names, cx, cy, z, box=None, rad=None):
    """這個視窗／這個半徑内「有資格出现」的地名（min_zoom 到了）。
    box＝一屏範圍（能看到幾個）；rad＝方圓多少公尺内有名字（放大時周圍有没有名字）。
    兩個口徑都要：z7 一屏只有 320x160 m，只用一屏會把「這一带有沒有名字」誤判成 0。"""
    out = []
    for it in flatten(names):
        r = it["r"]
        if not (it["mz"] <= z <= (r.get("max_zoom") or 99)):
            continue
        if box is not None:
            hw, hh = box
            if abs(it["x"] - cx) > hw or abs(it["y"] - cy) > hh:
                continue
        else:
            if math.hypot(it["x"] - cx, it["y"] - cy) > rad:
                continue
        out.append(r)
    return out


def candidates(names, cx, cy, z):
    return avail(names, cx, cy, z, box=(VIEW_W * res_of(z) / 2, VIEW_H * res_of(z) / 2))


def fit_count(cands, cx, cy, z):
    """近似前端 declutter：依 pri 高→低放文字矩形，撞到就丢。回傳放得下的筆數。"""
    placed = []
    for r in sorted(cands, key=lambda r: -(r.get("pri") or 0)):
        p = font_px(r["kind"], z)
        w = len(r["zh"]) * p * 0.95 + 6
        h = p * 1.35 + 4
        x = (r["x"] - cx) / res_of(z) + VIEW_W / 2
        y = (cy - r["y"]) / res_of(z) + VIEW_H / 2
        x0, x1, y0, y1 = x - w / 2, x + w / 2, y - h / 2, y + h / 2
        if x0 < 0 or x1 > VIEW_W or y0 < 0 or y1 > VIEW_H:
            continue
        if any(not (x1 < q[0] or x0 > q[1] or y1 < q[2] or y0 > q[3]) for q in placed):
            continue
        placed.append((x0, x1, y0, y1))
    return len(placed)


def main():
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data/build/names.json"
    names = json.loads(path.read_text(encoding="utf-8"))["names"]
    places = json.loads((ROOT / "data/build/landmarks.json").read_text(encoding="utf-8"))["places"]
    cells = Counter()
    for p in places:
        if p.get("x") is None:
            continue
        cells[(int(p["x"] // CELL), int(p["y"] // CELL))] += 1
    ranked = cells.most_common()
    spots = [((k[0] + 0.5) * CELL, (k[1] + 0.5) * CELL, "市區 %d 點" % n) for k, n in ranked[:N_URBAN]]
    # 鄉村取樣＝5–40 點的格子（真的有人名可標的那種：聚落、場域、水域邊）。
    # 用最後幾格會抓到完全沒資料的荒漠／外洋，那樣的 0 沒有意義。
    rural = [(k, n) for k, n in ranked if 5 <= n <= 40]
    step = max(1, len(rural) // N_RURAL)
    spots += [((k[0] + 0.5) * CELL, (k[1] + 0.5) * CELL, "鄉村 %d 點" % n)
              for k, n in rural[::step][:N_RURAL]]

    print("地名表 %d 筆（%s）" % (len(names), path))
    print("種類:", dict(Counter(r["kind"] for r in names)))
    print("min_zoom 分佈:", dict(sorted(Counter(r["min_zoom"] for r in names).items())))
    print()
    print("%-14s %3s %8s %8s %10s   %s" % ("取樣格", "z", "一屏候選", "放得下", "方圓750m", "种类"))
    tot = {z: [0, 0, 0] for z in (4, 5, 6, 7, 8)}
    for cx, cy, tag in spots:
        for z in (4, 5, 6, 7, 8):
            c = candidates(names, cx, cy, z)
            f = fit_count(c, cx, cy, z)
            nb = avail(names, cx, cy, z, rad=750)
            tot[z][0] += len(c)
            tot[z][1] += f
            tot[z][2] += len(nb)
            kinds = Counter(r["kind"] for r in (c or nb)).most_common(3)
            print("%-14s %3d %8d %8d %10d   %s" % (tag, z, len(c), f, len(nb),
                                              ", ".join("%s %d" % kv for kv in kinds)))
        print()
    print("合計（%d 個視窗）：" % len(spots))
    for z in (4, 5, 6, 7, 8):
        a, b, c3 = tot[z]
        print("  z%d 一屏候選 %4d → 放得下 %4d ｜ 方圓 750 m 有名字 %4d（平均 %.1f / %.1f / %.1f）"
              % (z, a, b, c3, a / len(spots), b / len(spots), c3 / len(spots)))
    # 深 zoom 完全沒地名的密格：這一带有沒有名字（方圓 750 m，不是只看一屏）
    for z in (5, 6, 7, 8):
        bad = []
        for k, n in ranked[:40]:
            cx, cy = (k[0] + 0.5) * CELL, (k[1] + 0.5) * CELL
            if not avail(names, cx, cy, z, rad=750):
                bad.append((k, n))
        print("前 40 密格裡方圓 750 m 內 z%d 完全沒地名: %d 格" % (z, len(bad)), bad[:5])


if __name__ == "__main__":
    main()
