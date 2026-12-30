#!/usr/bin/env python3
"""把對照清單裡**有官方繁中名**的點匯出成採納表（id → 名稱）。

輸入＝`scripts/crosscheck_new_names.py` 產的 `data/audit/new-names-crosscheck.json`。
輸出＝`data/translations/zh-official-byid.json`，給 `build_data.apply_zh_official()` 套。

規則（2026-12-17 使用者裁定「採 28 筆、L952 與 L5271 不採」）：

- 名稱一律取 oplays 衍生層的 `z`（其繁中名與遊戲內一致）；gta6map 的 `zh_tw` 只當**互證**。
- 兩家只差分隔符（・／-）視為同一個名字。
- `EXCLUDE` 列出不採的 id 與理由，要採就拿掉该行重跑。
- 產物標 `zh_src:"oplay"`＋`verified:false`：仍走 `audit.html` 抽查核對，兩家互證的另標 `cross:"g6"`。

用法：
    python3 scripts/crosscheck_new_names.py     # 先產對照清單
    python3 scripts/export_zh_official.py       # 再產採納表
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data/audit/new-names-crosscheck.json"
OUT = ROOT / "data/translations/zh-official-byid.json"

# 不採的點（id → 理由）。採納時刪除該行、重跑本腳本。
EXCLUDE = {
    "L952": "一個 pin 燒了三個店名，oplays 與 gta6map 選的不是同一間店（創意亞洲廚房 vs 珍珠屋髮廊）；點已拆遷",
    "L5271": "配對不可信：play 給「遊艇碼頭」（語意是碼頭、不是店），距離 69 單位、超過通常的 ≤40 帶",
    "L6748": "2026-12-18 裁定：dist 129 過遠，「咖啡與外帶」疑似分類描述非店名；gta6map 只給泛名 Cafe",
    "L6772": "2026-12-18 裁定：同 L6748（dist 86、配到同一個 oplay 名「咖啡與外帶」），保留英文",
    "L2199": "2026-12-18 裁定：點是 Akio Hotel 停車庫、配對名是飯店本體「安吉大飯店」（dist 92、單源），與 L5271 同型",
    # 2026-12-20 輪：
    "L2393": "2026-12-20：配對到武器名「黑鵰進口卡林加 .50」（oplays weapon spawn 點）與 gta6map 保險箱標籤「辦公室保險箱：黑鵰」，都不是地點名；保留英文",
    "L2566": "2026-12-20：配到 oplay 地區級條目「小古巴」（Cplace.little-cuba、dist 122.3 過遠），是地區名不是雪茄店；保留英文",
    # 2026-12-19 輪：12 筆 Peacock Bay 新點配到 oplay 佔位名「未命名飯店」（非店名、dist 78–136 過遠），
    # 與 L6748/L6772 同型＝不採、保留英文。
    "L6980": "2026-12-19：配到 oplay 佔位名「未命名飯店」（dist 135.5），非店名，保留英文",
    "L6981": "2026-12-19：配到 oplay 佔位名「未命名飯店」（dist 127.8），非店名，保留英文",
    "L6982": "2026-12-19：配到 oplay 佔位名「未命名飯店」（dist 122.3），非店名，保留英文",
    "L6985": "2026-12-19：配到 oplay 佔位名「未命名飯店」（dist 98.0），非店名，保留英文",
    "L6986": "2026-12-19：配到 oplay 佔位名「未命名飯店」（dist 93.4），非店名，保留英文",
    "L6992": "2026-12-19：配到 oplay 佔位名「未命名飯店」（dist 79.3），非店名，保留英文",
    "L6993": "2026-12-19：配到 oplay 佔位名「未命名飯店」（dist 80.4），非店名，保留英文",
    "L6994": "2026-12-19：配到 oplay 佔位名「未命名飯店」（dist 78.0），非店名，保留英文",
    "L6995": "2026-12-19：配到 oplay 佔位名「未命名飯店」（dist 79.5），非店名，保留英文",
    "L6996": "2026-12-19：配到 oplay 佔位名「未命名飯店」（dist 81.7），非店名，保留英文",
    "L6998": "2026-12-19：配到 oplay 佔位名「未命名飯店」（dist 85.7），非店名，保留英文",
    "L6999": "2026-12-19：配到 oplay 佔位名「未命名飯店」（dist 88.7），非店名，保留英文",
    # 2026-12-21 輪：
    "L5047": "2026-12-21 裁定：點是地區名 Balsero，配到 oplay 拖車實驗室（dist 98.6）與 g6 任務標籤古柯鹼紅鶴（dist 115.7），兩家都過遠且非地點名；保留英文",
    "L5289": "2026-12-21 裁定：配到地區名愛瑪洛泉（dist 28.1），非禮品店名；保留英文",
    "L5290": "2026-12-21 裁定：同 L5289 型（配到地區名愛瑪洛泉、dist 88.6 過遠）；保留英文",
    "L7123": "2026-12-21 裁定：同 L5289 型（配到地區名愛瑪洛泉、dist 146.9）；保留英文",
    "L7131": "2026-12-21 裁定：配到地區名愛瑪洛泉（dist 57.8），非教育中心的點名；保留英文",
    "L7204": "2026-12-21 裁定：配到地區名包坎礁島南側（dist 3.1），非橋名；保留英文",
    "L7205": "2026-12-21 裁定：同 L7204 型（配到地區名包坎礁島中央）；保留英文",
    "L5264": "2026-12-21 裁定：僅 gta6map 單源自理繁中「海牛汽車旅館」（非官方繁中，zh_tw 只當互證）；保留英文，可走 audit 實機核",
    "L7203": "2026-12-21 裁定：同 L5264 型（僅 g6 單源「海妖寶箱」、非官方繁中）；保留英文",
    # 2026-12-25 輪（上游 6761fd06 → b0bf84bf，＋280 新點）：13 筆不採。
    "L1702": "2026-12-25：配到武器配件名「一眼瞬瞄」（Quickscope 是瞄具、非店名），與 L2393 同型；保留英文",
    "L5279": "2026-12-25：點是 Howe Dairy 牧場本體，配到牧場上的地標名「豪氏乳品牧場的大牛乳房」（dist 57.0）；該名已由 L5278 採走；保留英文",
    "L3743": "2026-12-25：dist 99.7 過遠（與 L2199 dist 92、L2566 dist 122 同型）；g6 另給「橋下飛行：」特技標籤；保留英文",
    "L7236": "2026-12-25：配到 oplay 佔位名「未命名住宅」（dist 10.3），與 L6980 群同型；保留英文",
    "L1374": "2026-12-25：配到 oplay 佔位名「P（建築）」（dist 22.3），非店名；保留英文",
    "L7350": "2026-12-25：配到地區名「愛瑪洛泉」（Emerald Springs，dist 22.8），與 L5289／L7123 同型；保留英文",
    "L3986": "2026-12-25：配到載具名「水上摩托車（拖車）」（dist 128.7），非地點名；保留英文",
    "L3987": "2026-12-25：同 L3986 型（載具名，dist 117.2）；保留英文",
    "L3988": "2026-12-25：同 L3986 型（載具名，dist 120.1）；保留英文",
    "L3989": "2026-12-25：同 L3986 型（載具名，dist 87.5）；保留英文",
    "L7486": "2026-12-25：同 L3986 型（載具名，dist 108.1）；保留英文",
    "L969": "2026-12-25：同 L3986 型（載具名，dist 140.9）；保留英文",
    "L5328": "2026-12-25：僅 gta6map 單源自理繁中「靈媒麗塔」（zh_tw 只當互證），與 L5264／L7203 同型；保留英文",
    # 2026-12-30 輪（上游 bc04e550 → 2bee6fac）：1 筆不採。
    "L4292": "2026-12-30：配到載具名「丁卡天菜旅行家」（Dinka She's All That Blista，dist 25.8），與 L3986 群同型；點是髮廊，保留英文",
}

# 手動採納（使用者裁定）：oplays 配對無效（武器名等）但 gta6map 名可用的情形。
# id →（繁中名，理由）。這類不走「一律取 oplays」路，src="g6map"。
MANUAL = {
    "L1771": ("扣扳機少年$-卡瑪戴文社區中心",
              "2026-12-30 裁定：遊戲內是「扣扳機少年」的中譯幫派名，採 gta6map 鏈名（oplay 只給中心名「卡瑪戴文社區中心」）"),
    "L3175": ("給點顏色噴漆店 - 蘭托礁島",
              "2026-12-21 裁定：oplays 配到武器名「Girardi ES9 手槍（噴漆店辦公室）」（無效）；"
              "採 gta6map 鏈名；與 L6222／L7206 的「給點顏色噴漆店」互證"),
}

SEP = re.compile(r"[・・\-–—\s]+")


def bare(s):
    """去掉分隔符與空白後的字面，用来判斷兩家是否同一個名字。"""
    return SEP.sub("", s or "")


def main():
    if not SRC.is_file():
        raise SystemExit(f"找不到 {SRC.relative_to(ROOT)}：先跑 scripts/crosscheck_new_names.py")
    data = json.loads(SRC.read_text(encoding="utf-8"))
    pts = data["points"]

    table = {}
    # 合併舊採納表：前輪已採的点留在表裡（名稱不隨本輪對照清單退場）；
    # 本輪候選同 id 覆蓋（冪等）。前輪的點已由 carryover 快照保護，
    # 這裡保留的是採納記錄本身。
    if OUT.is_file():
        try:
            table = json.loads(OUT.read_text(encoding="utf-8")).get("points", {})
        except (json.JSONDecodeError, OSError):
            table = {}
    # EXCLUDE 裡的 id 從合并结果剔除（前輪採過、本輪改不採時，重跑要拿掉）。
    for pid in EXCLUDE:
        table.pop(pid, None)
    n_old = len(table)
    skipped = []
    for pid, ent in pts.items():
        if ent.get("status") != "official_zh":
            continue
        if pid in EXCLUDE:
            skipped.append((pid, ent.get("name_en"), EXCLUDE[pid]))
            continue
        g = ent.get("g6map") or {}
        if pid in MANUAL:
            zh, why = MANUAL[pid]
            row = {"zh": zh, "src": "g6map", "note": why}
            if g.get("dist") is not None:
                row["dist"] = g["dist"]
            table[pid] = row
            continue
        o = ent.get("oplays")
        if not o or not (o.get("zh") or "").strip():
            continue
        row = {"zh": o["zh"].strip(), "src": "oplay", "oplays_id": o.get("id")}
        tw = (g.get("zh_tw") or "").strip()
        if tw:
            row["cross"] = "same" if bare(tw) == bare(o["zh"]) else "diff"
            if row["cross"] == "diff":
                row["g6_zh_tw"] = tw
        if g.get("dist") is not None:
            row["dist"] = g["dist"]
        elif o.get("dist") is not None:
            row["dist"] = o["dist"]
        table[pid] = row

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {
                "note": "上游新名字的官方繁中採納表（id→名）。來源＝oplays 衍生層，gta6map 只當互證。"
                        "生成方式見 scripts/export_zh_official.py；name 未核對，走 audit.html 抽查。",
                "count": len(table),
                "excluded": EXCLUDE,
                "points": table,
            },
            ensure_ascii=False,
            indent=1,
        )
        + "\n",
        encoding="utf-8",
    )
    n_same = sum(1 for r in table.values() if r.get("cross") == "same")
    n_diff = sum(1 for r in table.values() if r.get("cross") == "diff")
    n_none = sum(1 for r in table.values() if "cross" not in r)
    print(f"採納 {len(table)} 筆（舊表 {n_old}＋本輪新增 {len(table) - n_old}；"
          f"gta6map 互證相同 {n_same}／不同 {n_diff}／僅 oplays {n_none}）")
    for pid, name, why in skipped:
        print(f"不採 {pid} {name}：{why}")
    print(f"寫入 {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
