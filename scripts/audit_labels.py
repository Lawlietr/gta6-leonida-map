#!/usr/bin/env python3
"""地名標籤體檢：跑一輪就報出所有可計量的品質問題，不用靠舉例。

用法：python3 scripts/audit_labels.py
讀 data/build/landmarks.json 與 data/build/names.json（先跑 build_names.py）。
輸出六段，每段都是「數字＋例子」，對應 doc/place-labels.md 的體檢段。
"""
import json
import re
import sys
import collections
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "data/build"

# 地物／場域尾綴（classify() 目前只有 WATER_TAIL＋FACILITY_TAIL，這張更廣）
TERR_EN = re.compile(r"(Canyon|Valley|Marsh|Swamp|Plain|Prairie|Forest|Hills?|Mountains?|"
                     r"Ridge|Peak|Bluff|Cliff|Falls|Springs?|Basin|Wetlands?|Plantation|"
                     r"Manor|Preserve|Beach|Cape|Key|Island|Islets?|Lake|River|Canal|"
                     r"Park|Arena|Stadium|Theater|Tower|Mall|Airport|Airstrip)$")
LATIN = re.compile(r"[A-Za-z]")


def load():
    d = json.load(open(BUILD / "landmarks.json", encoding="utf-8"))
    names = json.load(open(BUILD / "names.json", encoding="utf-8"))["names"]
    return [p for p in d["places"] if p.get("x") is not None], names


def zh(p):
    return (p.get("name_zh") or "").strip()


def sweep_clusters(places, names, mz=4):
    """場域群（同一塊地上的一群點）附近有沒有 z<=mz 的地名標籤。"""
    deep = [r for r in names if r["min_zoom"] <= mz]
    stem = collections.defaultdict(list)
    for p in places:
        nm = zh(p)
        if len(nm) >= 3 and not nm.startswith("未命名"):
            stem[nm[:3]].append(p)
    ok = miss = 0
    misses = []
    for k, pts in stem.items():
        if len(pts) < 12:
            continue
        xs = [p["x"] for p in pts]
        ys = [p["y"] for p in pts]
        w, h = max(xs) - min(xs), max(ys) - min(ys)
        if not (400 <= w <= 2500 and 400 <= h <= 2500):
            continue
        cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
        if any(abs(r["x"] - cx) < 700 and abs(r["y"] - cy) < 700 for r in deep):
            ok += 1
        else:
            miss += 1
            misses.append((k, len(pts), zh(pts[0])))
    return ok, miss, misses


def landmark_gap(places, names):
    """cat==landmark 的具名點（本身就是地名）有多少沒進表。"""
    have = {r["zh"] for r in names}
    by = collections.defaultdict(list)
    for p in places:
        if p.get("cat") == "landmark" and not p.get("reallife") and zh(p):
            by[zh(p)].append(p)
    # 通用類型名（未命名＊、純類型字）不該進表、也不計缺口（2026-12-11）
    GENERIC = {"河", "湖", "海", "灣", "島", "礁", "池", "溪"}
    miss = {k: v for k, v in by.items()
            if k not in have and not k.startswith("未命名") and k not in GENERIC}
    return by, miss


def english(names):
    return [r for r in names if LATIN.search(r["zh"])]


def grid(places, names, cell=1200, min_pts=25, mz=4, use_anchors=False):
    cells = collections.defaultdict(list)
    for p in places:
        cells[(int(p["x"] // cell), int(p["y"] // cell))].append(p)
    sel = [r for r in names if r["min_zoom"] <= mz]
    # 錨點算不算：地圖上 z4+ 確實會在錨點位置再標一次同名（azoom 已考），
    # 所以 use_anchors 那一組就是前端實際看到的覆盤。
    if use_anchors:
        exp = []
        for r in sel:
            exp.append(r)
            azs = r.get("azooms") or [r.get("azoom", 99)] * len(r.get("anchors") or [])
            for i, (ax, ay) in enumerate(r.get("anchors") or []):
                az = azs[i] if i < len(azs) else 99
                if az <= mz:
                    exp.append({"x": ax, "y": ay, "min_zoom": az})
        sel = exp
    bad = []
    for (gx, gy), pts in cells.items():
        if len(pts) < min_pts:
            continue
        cx, cy = (gx + .5) * cell, (gy + .5) * cell
        if not any(abs(r["x"] - cx) < cell and abs(r["y"] - cy) < cell for r in sel):
            bad.append((len(pts), cx, cy, collections.Counter(p.get("cat") for p in pts).most_common(2)))
    return bad


def dup_report(names, view_w=1280, view_h=800):
    """[8] 同一屏同一名字出現幾次（使用者回報「蓋爾霍恩港在 z3、z4 都有重複名稱」）。
    一屏＝view_w × view_h px；res(z)=32/2^z m/px → 視窗公尺數＝px*res。
    算法：每個名字的合格實例（主標籤＋azoom<=z 的錨點）裡，以每個實例當窗口左上
    的候選，數窗口內装了幾個同名；取最大值。"""
    print("\n[8] 同一屏同一名字的實例數（>2 就是重複到看起來像 bug）")
    for z in range(2, 9):
        res = 32.0 / (2 ** z)
        hw, hh = view_w * res / 2.0, view_h * res / 2.0
        worst = []
        for r in names:
            if r["min_zoom"] > z:
                continue
            inst = [(r["x"], r["y"])]
            azs = r.get("azooms") or [r.get("azoom", 99)] * len(r.get("anchors") or [])
            for i, (ax, ay) in enumerate(r.get("anchors") or []):
                if (azs[i] if i < len(azs) else 99) <= z:
                    inst.append((ax, ay))
            if len(inst) < 2:
                continue
            best = 1
            for (px, py) in inst:
                n = sum(1 for (qx, qy) in inst if abs(qx - px) <= hw and abs(qy - py) <= hh)
                if n > best:
                    best = n
            if best >= 3:
                worst.append((best, r["zh"], r["kind"], len(inst)))
        worst.sort(key=lambda t: (-t[0], t[1]))
        view = "%dkm" % round(view_w * res / 1000.0) if res >= 1 else "%dm" % round(view_w * res)
        if not worst:
            print("     z%d 視窗 %s 寬：沒有名字超過 2 次" % (z, view))
        else:
            print("     z%d 視窗 %s 寬：%d 個名字會畫 3 次以上，最多 %d 次"
                  % (z, view, len(worst), worst[0][0]))
            for w in worst[:6]:
                print("        %d 次：%s（%s，合格實例 %d）" % w)


def tradeoff_report(names, view_w=1280, view_h=800, nx=9, ny=7):
    """[9] 重複次數 對 拖曳時看得到名字 的取捨（兩個都是使用者回報過的問題：
    「蓋爾霍恩港 z3/z4 重複」與「海灣都沒有名字」）。
    對每個有錨點的大地名，在它外框上撒 nx*ny 個視窗中心，數兩件事：
      看到名字的樣本比例（覆蓋）、一屏最多幾個同名（重複）。"""
    big = [r for r in names if (r.get("anchors"))][:24]
    print("\n[9] 重複 對 覆蓋（前 %d 個有錨點的地名，撒 %.0fx%.0f 個視窗中心）" % (len(big), nx, ny))
    for z in (4, 5, 6, 7):
        res = 32.0 / (2 ** z)
        hw, hh = view_w * res / 2.0, view_h * res / 2.0
        seen = tot = 0
        worst_c, worst_n = 0, ""
        for r in big:
            x0, y0, x1, y1 = r["bbox"]
            inst = [(r["x"], r["y"])] if r["min_zoom"] <= z else []
            azs = r.get("azooms") or [r.get("azoom", 99)] * len(r.get("anchors") or [])
            for i, (ax, ay) in enumerate(r.get("anchors") or []):
                if (azs[i] if i < len(azs) else 99) <= z:
                    inst.append((ax, ay))
            for i in range(nx):
                for j in range(ny):
                    cx = x0 + (x1 - x0) * (i + .5) / nx
                    cy = y0 + (y1 - y0) * (j + .5) / ny
                    n = sum(1 for (ax, ay) in inst if abs(ax - cx) <= hw and abs(ay - cy) <= hh)
                    tot += 1
                    if n:
                        seen += 1
                    if n > worst_c:
                        worst_c, worst_n = n, r["zh"]
        view = ("%dkm" % round(view_w * res / 1000.0)) if res >= 1 else ("%dm" % round(view_w * res))
        print("     z%d 視窗 %s：拖到哪看得到名字 %d%%｜一屏最多同名 %d 次（%s）" % (z, view, round(100.0 * seen / tot), worst_c, worst_n))


def anchor_stats(names):
    """沿岸／沿路重複與旋轉的覆蓋面，以及「無法重複」的筆數（單點撐起來的名字）。"""
    byk = collections.Counter(r["kind"] for r in names if r.get("anchors"))
    tot = sum(len(r["anchors"]) for r in names if r.get("anchors"))
    spanless = sum(1 for r in names if r["kind"] == "water" and r["n"] <= 2)
    return byk, tot, sum(1 for r in names if r.get("rot")), spanless


def poi_quality(names, places):
    first = {}
    for p in places:
        n = zh(p)
        if n and n not in first:
            first[n] = p.get("cat")
    poi = [r for r in names if r["kind"] == "poi"]
    cats = collections.Counter(first.get(r["zh"]) for r in poi)
    locs = collections.defaultdict(set)
    for p in places:
        n = zh(p)
        if n:
            locs[n].add((round(p["x"] / 200), round(p["y"] / 200)))
    generic = sorted(((k, len(v)) for k, v in locs.items() if len(v) >= 3),
                     key=lambda x: -x[1])[:8]
    return poi, cats, generic


def main():
    places, names = load()
    print("地名表 %d 筆｜資料點 %d 筆" % (len(names), len(places)))

    ok, miss, misses = sweep_clusters(places, names)
    print("\n[1] 場域群（同塊地 >=12 點、外框 0.4–2.5 km）：%d 個有 z<=4 標籤、%d 個沒有" % (ok, miss))
    for m in misses[:8]:
        print("     缺：%s n=%d 例名=%s" % m)

    by, miss = landmark_gap(places, names)
    terr = {k: v for k, v in miss.items() if TERR_EN.search((v[0].get("name_en") or ""))}
    print("\n[2] landmark 具名 %d 個（上游把這類的 name_en 當成地名），未進表 %d 個"
          "（其中 name_en 像地形/場域: %d）" % (len(by), len(miss), len(terr)))
    for k in list(miss)[:14]:
        print("     缺：%s（en=%s）" % (k, (miss[k][0].get("name_en") or "")[:26]))

    eng = english(names)
    print("\n[3] 未譯（含拉丁字母）標籤：%d 筆（%.1f%%），z<=5 就顯示的 %d 筆"
          % (len(eng), 100.0 * len(eng) / len(names),
             len([r for r in eng if r["min_zoom"] <= 5])))
    print("     例：%s" % ", ".join(r["zh"] for r in eng[:8]))

    for mz in (3, 4):
        bad = grid(places, names, mz=mz)
        print("\n[4] 1.2 km 細格（>=25 點）內沒有 min_zoom<=%d 標籤：%d 格" % (mz, len(bad)))
        for n, cx, cy, cats in sorted(bad, reverse=True)[:5]:
            print("     n=%d (%d,%d) 類別=%s" % (n, cx, cy, cats))

    poi, cats, generic = poi_quality(names, places)
    print("\n[5] 具名場所（poi）%d 筆，來源類別：%s" % (len(poi), dict(cats)))
    print("     mission/robbery（任務與搶劫名，不是地名）：%d 筆"
          % (cats.get("mission", 0) + cats.get("robbery", 0)))
    print("     資料裡同名 >=3 格的名字（連鎖／通用設施，已被 mine_pois 的連鎖判定踢掉，不進表）：%s"
          % ", ".join("%s×%d" % g for g in generic[:6]))

    print("\n[6] 核對狀態：%s" % dict(collections.Counter((r["zh_src"], r["verified"]) for r in names)))
    sh = [r for r in names if r["min_zoom"] <= 4]
    print("     min_zoom<=4：%d 筆，未核對 %d，機翻草稿 %d"
          % (len(sh), sum(1 for r in sh if not r["verified"]),
             sum(1 for r in sh if r["zh_src"] == "mt")))
    byk, nanchor, nrot, spanless = anchor_stats(names)
    print("\n[7] 沿岸／沿路重複：%d 個地名共 %d 個额外錨點 %s｜旋轉標籤 %d 個"
          % (sum(byk.values()), nanchor, dict(byk), nrot))
    print("     撑不起重複的水域名（支撐點 <=2、沒有 polygon 可用）：%d / %d 個"
          % (spanless, sum(1 for r in names if r["kind"] == "water")))
    dup_report(names)
    tradeoff_report(names)
    for mz in (3, 4, 5):
        a = grid(places, names, mz=mz)
        b = grid(places, names, mz=mz, use_anchors=True)
        print("     z%d 細格沒有標籤：主標籤 %d 格 → 算上錨點 %d 格" % (mz, len(a), len(b)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
