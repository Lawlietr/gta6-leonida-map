#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""地名表（gazetteer）產生器。

為什麼要有這個檔案：地圖上的地名不能由 pin 的欄位臨時推斷。之前實作把
landmarks.json 的 area_zh / area_zh_fine / name_zh 三個欄位各自分組取質心，
造成三類錯誤（少／重複／要放到最深 zoom 才看到）。原因：
  - 同一個地名會從三個欄位各來一筆，落在不同質心 → 重複。
  - 顯示層級由「哪個欄位剛好裝了它」決定，不是由這個地方是什麼決定。
  - area_en 對收集品點不是地區路徑，是集合名稱（例：Key Lento Candy）。
這裡改成：一個地名一筆 record，建表時就去重，層級與標籤點明確記錄，
前端只照 record 渲染，不再推斷。

層級（我們的定義）：
  0 州名  1 郡名  2 水域／島嶼（礁島、群島、灣、海峽）
  3 地區（城／鎮／大區）  4 細地區（neighborhood）  5 重要 POI（機場等）

輸出 data/build/names.json（前端唯一的地名來源）。
"""
import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "data/build"
IN = BUILD / "landmarks.json"
OUT = BUILD / "names.json"
MT_AREAS = ROOT / "data/translations/area-zh.json"

# 明確名稱表（不用後綴 regex 決定層級；水域用詞尾是例外，見 classify 註解）。
STATE_ZH = "雷歐納達州"
COUNTY_ZH = {
    "凱利郡", "路莫斯郡", "雷奧納郡", "馬里亞納郡", "罪惡戴爾郡",
}
# 州／郡的英文名（上游 gtadb CC BY 的英文名，供 record 的 en 欄）
EN_OF_ZH = {
    STATE_ZH: "Leonida",
    "凱利郡": "Kelly County",
    "路莫斯郡": "Lummox County",
    "雷奧納郡": "Leonard County",
    "馬里亞納郡": "Mariana County",
    "罪惡戴爾郡": "Vice-Dale County",
    "華森灣": "Watson Bay",
    "孔雀灣": "Peacock Bay",
    "蘭托礁島": "Key Lento",
    "加泰蘭礁島": "Catalan Key",
    "葛羅利安納礁島": "Gloriana Key",
    "包坎礁島": "Bobcat Key",
    "深淵礁": "Abismo Key",
    "海盜礁島": "Corsair Key",
    "栗紅礁": "Maroon Key",
    "帕米特礁島": "Permit Keys",
    "瑞克薩斯礁島": "Riquezas Keys",
    "里阿爾托群島": "Rialto Islands",
    "弗蘭普頓群島": "Frampton Islands",
    "庫德群島": "Crude Islands",
    "西風群島": "West Wind Islands",
    "費瑟斯通群島": "Featherstone Islands",
    "聖艾塔維群島": "Saint Attaway Islands",
    "德雷珀島": "Draper Island",
    "海德島": "Hyde Island",
    "小哈丁島": "Little Hardin Island",
    "海星島": "Starfish Island",
    "道爾頓島": "Dalton Island",
    "加泰蘭灣": "Catalan Bay",
    "博卡馬灣": "Boca Ma Bay",
    "遊隼灣": "Peregrine Bay",
    "小海灣": "Little Bay",
    "雷歐奈達海灣": "Leonida Bay",
    "雷歐奈達海峽": "Leonida Strait",
    "蓋爾霍恩港": "Gellhorn Port",
    "罪惡市": "Vice City",
    "罪惡城": "Vice City",
}
# POI 層（重要地標級別，不是行政區）：明確清單
POI_ZH = {"罪惡市國際機場", "港口", "火車站"}
# 通用名詞（不是地名）：单独出現時不進表（landmark 點名會帶來這類）
GENERIC_DENY = {"游泳池", "監獄", "燈塔", "賭場", "公園", "廣場", "碼頭", "機場", "車站", "海灘"}
# 同一地點的不同譯名變體 → 正規名（把筆數與點彙併到正規名，避免同屏雙名）。
# 根據 bbox 重疊判定為同一區（實測：凱利縣⊂凱利郡、盧莫克斯縣⊂路莫斯郡 等）。
ALIAS_ZH = {
    "凱利縣": "凱利郡",
    "馬里亞納縣": "馬里亞納郡",
    "列奧納德縣": "雷奧納郡",
    "列奧納郡": "雷奧納郡",
    "盧莫克斯縣": "路莫斯郡",
    "罪惡-戴爾縣": "罪惡戴爾郡",
    "罪惡戴爾縣": "罪惡戴爾郡",
    "達爾頓島": "道爾頓島",
    "馬里亞納郡蘭托礁島": "蘭托礁島",
    "雷歐奈達": STATE_ZH,
    "雷歐納達": STATE_ZH,
}
# 街道／道路（不是行政區）：另归 street 層，只在深 zoom 显
STREET_EN = re.compile(r"(^|\s)(St|Ave|Blvd|Dr|Rd|Hwy|Pkwy|Way|Ter|Ln|Ct|Cir|Expy)\b|\b(Route|Interstate|Hwy)\s?\d")
STREET_ZH = re.compile(r"(號州際公路|公路|大道|大街|街|路|橋|陸橋|隧道|大橋)$")

# 水域／自然體詞尾（只在「單獨一段」的名字上使用；複合路徑已先切段，街名不会命中）
WATER_TAIL = re.compile(r"(海灣|海峽|大洋|群島|礁島群|礁島|礁|灣|島|湖|河|池|州立公園|公園)$")
# 明顯不是自然體的後綴（沙滩／大道／街／橋 等）就算含「灣」也不進此層
NOT_WATER = re.compile(r"(沙灘|海灘|大道|路|街|區|港邊|棧橋|碼頭|橋)$")
SEP = re.compile(r"[・，,、/]")


def nk(s):
    """正規化鍵：去變音（只對拉丁字母）、小寫、只留英数字與中文。
    注意順序：不能先編成 ASCII——中文会被整批丢光（實測踩過：所有中文名
    共用空字串鍵，彼此「同名去重」，結果只剩 29 筆）。"""
    s = unicodedata.normalize("NFKD", s or "")
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = s.lower()
    return "".join(ch for ch in s if ch.isalnum() or "一" <= ch <= "龥")


def segments(v):
    """把一個區域字串切成由外到内的段（去掉空白段）。"""
    if not v:
        return []
    return [s.strip() for s in SEP.split(v) if s.strip()]


# 設施類（不是行政區）：归 POI 層，只在深 zoom 显。區域級公園（國家／州立）例外。
FACILITY_TAIL = re.compile(r"(賽道|動物園|球場|體育館|劇院|大學|學院|市場|商場|機場|火車站|燈塔|監獄|渡假村|度假區|遊樂場|墓園|公園)$")
REGIONAL_PARK = re.compile(r"(國家公園|州立公園)$")


def classify(name):
    """回傳 (level, kind)；kind=="deny"＝不進表。
    層級由明確表決定（不是由「哪個欄位装了它」決定）。"""
    if name == STATE_ZH:
        return (0, "state")
    if name in COUNTY_ZH:
        return (1, "county")
    if name in POI_ZH:
        return (5, "poi")
    if name in GENERIC_DENY:
        return (None, "deny")
    if STREET_EN.search(name) or STREET_ZH.search(name):
        return (5, "street")
    if REGIONAL_PARK.search(name):
        return (3, "park")
    if FACILITY_TAIL.search(name):
        return (5, "poi")
    if WATER_TAIL.search(name) and not NOT_WATER.search(name):
        return (2, "water")
    return (None, None)


def is_landmark_place_name(name):
    """landmark 點的名字若短、不含分隔符＝本身是地名（例：庫德群島、隱藏狗島）。"""
    return bool(name) and len(name) <= 10 and not SEP.search(name) and not name.startswith("未命名")


def mine(places):
    """從我們的資料裡挖地名候選 → {zh: {en?, n, xs, ys, srcs}}。

    三個來源（都只取「單獨一段」的區域名，不取整條複合路徑）：
      a. area_zh 的段（oplay 暫用層的地區路徑）
      b. area_zh_fine 的段（機翻草稿）
      c. cat==landmark 的點名（本身是地名，例：庫德群島）
    """
    cand = defaultdict(lambda: {"n": 0, "pts": [], "srcs": Counter(), "en": None})

    def add(name, x, y, src, en=None):
        if not name:
            return
        c = cand[name]
        c["n"] += 1
        if x is not None and y is not None:
            c["pts"].append((x, y))
        c["srcs"][src] += 1
        if en and not c["en"]:
            c["en"] = en

    for p in places:
        x, y = p.get("x"), p.get("y")
        # 實景（real-world）紀錄不能當遊戲內地名：reallife 有值、或 landmark 的
        # name_en 不含拉丁字母（實測：巴伊亞宏達州立公園／邁阿密海灣公園）→ 跳過。
        nen = p.get("name_en") or ""
        if p.get("reallife") or (p.get("cat") == "landmark" and not any("a" <= c.lower() <= "z" for c in nen)):
            continue
        # a. area_zh 路徑的每一段
        for seg in segments(p.get("area_zh")):
            add(ALIAS_ZH.get(seg, seg), x, y, p.get("zh_src") or "area")
        # b. 機翻細地區（只取單獨段；複合段留给 a 處理）
        fz = p.get("area_zh_fine")
        if fz and not SEP.search(fz):
            add(ALIAS_ZH.get(fz, fz), x, y, "mt")
        # c. landmark 點名本身就是地名
        if p.get("cat") == "landmark" and is_landmark_place_name(p.get("name_zh")):
            add(ALIAS_ZH.get(p["name_zh"], p["name_zh"]), x, y, "landmark", nen)
    return cand


def label_point(pts):
    """標籤點＝medoid：離質心最近的那個真實點。
    用平均座標会把水域／不規則區的標籤放到區外（這是舊實作的錯位來源）。
    沒有點時回傳 None（該筆不進表，前端就不會畫一個亂放的標籤）。
    """
    if not pts:
        return None, None
    mx = sum(x for x, _ in pts) / len(pts)
    my = sum(y for _, y in pts) / len(pts)
    bx = [x for x, _ in pts]
    by = [y for _, y in pts]
    w = max(bx) - min(bx)
    h = max(by) - min(by)
    if w > 0 and h > 0:
        # 加權：偏好外框中心（geometric center），權重随距離遞減
        gx, gy = (min(bx) + max(bx)) / 2, (min(by) + max(by)) / 2
        sx, sy = max(w, 1), max(h, 1)
        best = min(pts, key=lambda q: ((q[0] - gx) / sx) ** 2 + ((q[1] - gy) / sy) ** 2)
    else:
        best = min(pts, key=lambda q: (q[0] - mx) ** 2 + (q[1] - my) ** 2)
    return best


MIN_N = 3  # 沒有明確層級的地區名：點數少於此不進表（避免上千個街名）


def main():
    d = json.loads(IN.read_text(encoding="utf-8"))
    places = [p for p in d["places"] if p.get("x") is not None]
    mt_en2zh = {}
    if MT_AREAS.is_file():
        mt_en2zh = json.loads(MT_AREAS.read_text(encoding="utf-8")).get("translations", {})

    cand = mine(places)
    by_key = {}  # 正規化鍵 → record（建表階段就去重）
    dropped = Counter()
    for zh, c in cand.items():
        srcs = c["srcs"]
        # 地區／細地區只承認「從區域欄位來」的名字：landmark 點名不能单独造出
        # 一個行政區（否則 燈塔、游泳池、賭場 這種 POI 名会變成地區標籤）。
        from_area = bool(srcs.get("oplay") or srcs.get("area") or srcs.get("mt"))
        lvl, kind = classify(zh)
        if kind == "deny":
            dropped["通用名詞與設施名"] += 1
            continue
        # 兩字名：只有「不是從區域欄位來」的才當通用名挡掉
        # （實測踩過：无条件挡兩字會误删 珍珠、岩脊、灣濱、索頓 這些真地區名）
        if len(zh) <= 2 and not from_area:
            dropped["通用名詞與設施名"] += 1
            continue
        if lvl is None:
            if not from_area or c["n"] < MIN_N:
                dropped["點數不足或非區域欄位"] += 1
                continue
            lvl, kind = (3, "district") if c["n"] >= 40 else (4, "neighborhood")
        elif kind == "water" and len(zh) < 3:
            dropped["名稱太generic"] += 1
            continue
        if len(zh) > 14:
            dropped["名稱過長"] += 1
            continue
        key = nk(zh)
        if key in by_key:
            # 同名的另一個候選：留點數多者（重複在資料層就消失，不靠前端過濾）
            if c["n"] <= by_key[key]["n"]:
                dropped["同名去重"] += 1
                continue
            dropped["同名去重"] += 1
        x, y = label_point(c["pts"])
        if x is None:
            dropped["無座標"] += 1
            continue
        zh_src = "mt" if kind in ("neighborhood", "district") and not srcs.get("oplay") else (
            "landmark" if srcs.get("landmark") and not srcs.get("oplay")
            else "oplay")
        en = c["en"] or EN_OF_ZH.get(zh)
        bx = [q[0] for q in c["pts"]]
        by = [q[1] for q in c["pts"]]
        by_key[key] = {
            "id": key,
            "zh": zh,
            "en": en,
            "kind": kind,
            "level": lvl,
            "x": round(x),
            "y": round(y),
            "n": c["n"],
            "bbox": [round(min(bx)), round(min(by)), round(max(bx)), round(max(by))],
            "zh_src": zh_src,
            "verified": zh in COUNTY_ZH or zh == STATE_ZH,
        }

    recs = sorted(by_key.values(), key=lambda r: (r["level"], -r["n"]))
    # min_zoom 由層級決定（不是由點數）；rank 供同層級内的優先序
    MINZ = {0: 0, 1: 0, 2: 1, 3: 3, 4: 5, 5: 6}
    for r in recs:
        r["min_zoom"] = MINZ[r["level"]]
        r["max_zoom"] = 9
    out = {
        "attribution": d["attribution"],
        "license": d["license"],
        "note": "地名由 landmarks.json 的區域欄位與 landmark 點名彙整；"
                "zh_src=mt 者為機翻草稿（未核對）、oplay 者走 audit.html 核對流程。",
        "levels": {0: "州", 1: "郡", 2: "水域/島嶼", 3: "地區", 4: "細地區", 5: "POI"},
        "count": len(recs),
        "names": recs,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")

    lv = Counter(r["level"] for r in recs)
    kd = Counter(r["kind"] for r in recs)
    print(f"地名表：{len(recs)} 筆 → {OUT.relative_to(ROOT)}")
    print("層級分佈:", {k: lv[k] for k in sorted(lv)})
    print("種類分佈:", dict(kd))
    print("丟棄:", dict(dropped))
    print("機翻草稿筆數:", sum(1 for r in recs if r["zh_src"] == "mt"))


if __name__ == "__main__":
    main()
