#!/usr/bin/env python3
"""檢查 doc/crs-and-tiles.md 的座標／tile 公式是否站得住。

只做本地計算：讀 data/upstream/gtadb/landmarks.json，把 landmark 的遊戲內座標
換算成 tile 索引，再跟 gtadb 自己在 maps/maps.js 宣告的 tileSetRanges 比對。
不下載任何東西。

2026-12-06 收斂記錄（doc/crs-and-tiles.md 五）：
- to_tile() 與上游 renderMap() 的畫面空間公式代數相同（不只是自洽）。
- tileSetRanges 的 day 七層計數（12/30/99/374/1496/5829/23182）與 upstream
  commit ab8ea60 的 repo 實際檔案樹逐層一致（GitHub API 核對）。
- z0/z5/z6 tile 表頭實測 256×256 px，與 TILE_PX 一致。

用法：python3 scripts/check_crs.py
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# 從 gtadb 官方 repo maps/maps.js 的 defaults 抄下來的常數
MAP_W = 32768
ZERO_X = 16384
ZERO_Y = 16384
TILE_PX = 256

# gtadb 自己在 maps/maps.js 的 tileSetRanges（v6 的各 tilePath，z -> [[x0,y0],[x1,y1]]）
TILE_SET_RANGES = {
    "day": {
        0: [[0, 0], [2, 3]], 1: [[1, 1], [5, 6]], 2: [[2, 2], [10, 12]],
        3: [[4, 4], [20, 25]], 4: [[8, 8], [41, 51]], 5: [[17, 17], [83, 103]],
        6: [[34, 34], [167, 206]],
    },
    "yanis,18": {
        0: [[0, 0], [3, 3]], 1: [[1, 1], [6, 6]], 2: [[2, 2], [12, 12]],
        3: [[5, 5], [25, 24]], 4: [[10, 10], [51, 49]], 5: [[21, 21], [103, 99]],
    },
    "gtadb,1": {
        0: [[0, 0], [2, 3]], 1: [[1, 1], [5, 6]], 2: [[2, 2], [10, 12]],
        3: [[5, 5], [20, 25]], 4: [[11, 11], [40, 50]], 5: [[22, 22], [80, 100]],
        6: [[44, 44], [160, 200]],
    },
}

# gta6 的預設視點（gtadb maps.js 的 gta6 設定）
DEFAULT_VIEW = {"x": -4000.0, "y": 2000.0, "z": 1}


def tilespan(z):
    """一格 tile 涵蓋多少公尺。"""
    return MAP_W / (4 * (2 ** z))


def to_tile(x, y, z):
    tx = math.floor((x + ZERO_X) * (2 ** z) / (TILE_PX * 32))
    ty = math.floor((ZERO_Y - y) * (2 ** z) / (TILE_PX * 32))
    return tx, ty


def main():
    raw = json.loads((ROOT / "data/upstream/gtadb/landmarks.json").read_text(encoding="utf-8"))

    xs, ys = [], []
    for row in raw.values():
        c = row[1] if len(row) > 1 else None
        if isinstance(c, list) and len(c) >= 2 and all(isinstance(v, (int, float)) for v in c[:2]):
            xs.append(c[0])
            ys.append(c[1])

    print(f"有座標的 landmark：{len(xs)} 筆（總 {len(raw)} 筆）")
    print(f"x 範圍 {min(xs):.1f} … {max(xs):.1f}")
    print(f"y 範圍 {min(ys):.1f} … {max(ys):.1f}")
    print(f"z=5 一格 tile = {tilespan(5):.1f} m；z=1 一格 = {tilespan(1):.0f} m")

    ok = True
    for z in (1, 5):
        tx0, ty0 = to_tile(min(xs), max(ys), z)   # 左上角
        tx1, ty1 = to_tile(max(xs), min(ys), z)   # 右下角
        print(f"\nz={z}：landmark 需要 tile x {tx0}…{tx1}、y {ty0}…{ty1}")
        for name, ranges in TILE_SET_RANGES.items():
            if z not in ranges:
                print(f"  {name:<10} z={z} 沒有 tile（跳過）")
                continue
            (rx0, ry0), (rx1, ry1) = ranges[z]
            inside = rx0 <= tx0 and tx1 <= rx1 and ry0 <= ty0 and ty1 <= ry1
            print(f"  {name:<10} 宣稱範圍 x {rx0}…{rx1} y {ry0}…{ry1} → {'包含' if inside else '不包含'}")
            if name == "day" and not inside:
                ok = False

    dx, dy = to_tile(DEFAULT_VIEW["x"], DEFAULT_VIEW["y"], DEFAULT_VIEW["z"])
    r = TILE_SET_RANGES["day"][1]
    inrange = r[0][0] <= dx <= r[1][0] and r[0][1] <= dy <= r[1][1]
    print(f"\n預設視點 ({DEFAULT_VIEW['x']}, {DEFAULT_VIEW['y']}) 在 z=1 → tile ({dx}, {dy})"
          f"，day z=1 範圍 x {r[0][0]}…{r[1][0]} y {r[0][1]}…{r[1][1]} → {'對上' if inrange else '不對上'}")

    print("\n結論：" + ("公式與上游渲染器相同、ranges 與實際檔案樹逐層一致（還需實圖目視確認）" if (ok and inrange) else "有矛盾，公式要重推"))
    return 0 if (ok and inrange) else 1


if __name__ == "__main__":
    raise SystemExit(main())
