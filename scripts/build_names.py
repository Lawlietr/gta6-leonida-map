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
import math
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
# 即使上游區域欄位有這個段也不配当地名的通用词
GENERIC_AREA_DENY = {"游泳池", "廣場", "海灘", "碼頭", "車站", "機場"}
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


def expand_footprints(cand, places):
    """用「點名稱裡提到這個地方」扩大外框。
    例：州立監獄的建築、瞭望塔、警長辦公室在區域欄位上常被標成周達的地區
    （哈姆雷特／凱利郡），只用區域欄位会让外框只剩一小塊 → 範圍規則把它推到
    很深 zoom，看上去就是「一整片區域没地名」。
    只接受：名字来自區域欄位的候选（上游 area_en 有這個段）、長度>=2、
    且新點在既有外框放大 800 m 内（避免拉到同名的遠處）。"""
    from_area = {n: bool(c["srcs"].get("oplay") or c["srcs"].get("area") or c["srcs"].get("mt"))
                 for n, c in cand.items()}
    keys = [n for n, ok in from_area.items() if ok and len(n) >= 2]
    grew = 0
    for p in places:
        x, y = p.get("x"), p.get("y")
        if x is None or y is None:
            continue
        nm = p.get("name_zh") or ""
        if not nm:
            continue
        for n in keys:
            if n not in nm:
                continue
            c = cand[n]
            pts = c["pts"]
            if pts:
                bx = [q[0] for q in pts]
                by = [q[1] for q in pts]
                if not (min(bx) - 800 <= x <= max(bx) + 800 and min(by) - 800 <= y <= max(by) + 800):
                    continue
            pts.append((x, y))
            c["n"] += 1
            c["srcs"]["mention"] += 1
            grew += 1
    return grew


KEEP_POI_CATS = {"landmark", "building", "service", "shop", "food", "leisure", "transit"}
# 標籤優先序：OL 的 declutter 按画序取捨，画序由 style zIndex 决定。
# 没這個時同屏取捨就是插入序 → 隨機小店可能把重要地標顶掉。
KIND_PRI = {"state": 100, "county": 95, "water": 90, "district": 80, "park": 78,
            "ground": 70, "neighborhood": 60, "poi": 40, "street": 30}
POI_CAT_PRI = {"landmark": 58, "building": 50, "transit": 46, "leisure": 44,
               "shop": 42, "food": 40, "service": 38}
CHAIN_CELL = 1456  # 連鎖判定格子邊（m）
CHAIN_MAX = 4      # 同一名字出现在超过 CHAIN_MAX 個格子 → 連鎖／通用設施，不標


def brand_of(nm):
    """取品牌段：去掉「（附註）」與「・分店」尾巴。
    上游很多店名是「希羅食品超市・鹿皮沼澤」這種形。之前整串含「・」就排除
    → 市中心幾乎沒商店與餐飲標籤（587 個點被丢）。
    尾端編號也要去掉（「籃球框 63」）：不去的话每個變體看起來都是獨立名字，
    連鎖判定数不到它（實測：100 個籃球框全進了標籤，變成一片雜訊）。"""
    n = re.sub(r"（[^）]*）", "", nm)
    n = SEP.split(n)[0].strip()
    n = re.sub(r"\s*[#\-]?\s*\d{1,3}\s*$", "", n)   # 尾巴的 63 / #3
    n = re.sub(r"[\s\-]*[A-Z]$", "", n)              # 尾巴的單字母分支 A/B
    return n.strip()


def mine_pois(places):
    """具名場所（商店／設施／地標／車站）進地名表，填補 z5+ 的空白。
    **按地點進，不按名字全域去重**：同一名字在不同地點各自一條 record。
    之前按名字去重→標籤只留在被留的那一點，其他地點就變成「應該出现的地名没出现」
    （實測：機場 1.46 km 視窗内 37 個具名場所，表内只剩 9 筆）。
    同一地點（200 m 格）内的同名點只留一條。
    排除：未命名；收集品／特技／载具／任務／搶劫（不是地名）；
    出现在超过 CHAIN_MAX 個格子的連鎖名（公車站／加油站／停車場／倉庫／街頭小吃攤…）。"""
    cells = defaultdict(set)
    hits = defaultdict(int)
    rows = []
    for p in places:
        nm = (p.get("name_zh") or "").strip()
        if p.get("unnamed") or not nm or nm.startswith("未命名"):
            continue
        if p.get("cat") in {"collectible", "stunt", "mission", "robbery"}:
            continue
        b = brand_of(nm)
        if not (2 <= len(b) <= 16):
            continue
        # 連鎖/通用判定用「所有類別」來数格子：加油站常被判成 vehicle、倉庫常被判成
        # building，只看保留類別会让它们看起来不像連鎖。
        cells[b].add((int(p["x"] // CHAIN_CELL), int(p["y"] // CHAIN_CELL)))
        hits[b] += 1
        if p.get("cat") not in KEEP_POI_CATS:
            continue
        rows.append((b, p))
    out = {}
    for b, p in rows:
        # 兩條都算連鎖/通用：点多（倉庫、加油站、公車站這種通用词在地圖上讲不出一個地方）
        # 或地名分佈廣（同一個名字散落各處）。
        if len(cells[b]) > CHAIN_MAX or hits[b] > CHAIN_MAX:
            continue
        key = nk(b) + "@%d,%d" % (int(p["x"] // 200), int(p["y"] // 200))
        if key in out:
            continue
        out[key] = {"zh": b, "en": p.get("name_en"), "pts": [(p["x"], p["y"])],
                    "n": 1, "cat": p.get("cat")}
    return out


# 部分名（場域内的次級構造）：這些名字不该单独進標籤，用場域名盖住它們
PART_WORD = re.compile(r"(建築|主樓|塔|正門|大門|入口|圍牆|崗|哨|瞭望|辦公室|倉庫|車庫|停車場|入口處)")


def suppress_sub_buildings(pois, regions):
    """同一場域内的次建築不单独標（作圖常規：監獄不會標出「監獄塔 1」、
    「監獄建築」這種部分名）。两条都成立才丢：
      1. 點落在某個較大記錄的外框（放 300 m）内；
      2. 名字是部分名（含 PART_WORD）且词干（前三/前兩字）出現在該記錄名裡，
         或一方包含另一方。
    只在同塊地上判，所以不會误删另一塊地上的同名词，也不会砍掉獨立的重要場所。"""
    dropped = 0
    for key in list(pois.keys()):
        c = pois[key]
        x, y = c["pts"][0]
        nm = c["zh"]
        is_part = bool(PART_WORD.search(nm))
        for rz, rx0, ry0, rx1, ry1 in regions:
            if not (rx0 - 300 <= x <= rx1 + 300 and ry0 - 300 <= y <= ry1 + 300):
                continue
            hit = nm in rz or rz in nm
            if not hit and is_part:
                # 共享一個 2 字词干（例：州立監獄主樓 / 雷歐奈達監獄 → 「監獄」）
                grams = {nm[i:i + 2] for i in range(len(nm) - 1)}
                hit = any(g in rz for g in grams)
            if hit:
                dropped += 1
                del pois[key]
                break
    return dropped


def merge_short_variants(cand):
    """區域欄位裡的短通用名（例：監獄）彙併到同一塊地上較長的官方名
    （例：雷歐奈達監獄，name_en Leonida Penitentiary）。
    兩邊指同一個地方：上游 area_en 就叫 "Prison, Hamlet"，遊戲內標題是長名。
    不彙併的结果：短名被當通用词踢掉後，整個場域没標籤。"""
    lm = {n: c for n, c in cand.items() if c["srcs"].get("landmark") and len(n) >= 3}
    merged = 0
    for name in list(cand):
        if name not in GENERIC_DENY or len(cand[name]["pts"]) < 3:
            continue
        c = cand[name]
        bx = [p[0] for p in c["pts"]]
        by = [p[1] for p in c["pts"]]
        pad = 400
        best = None
        for ln, lc in lm.items():
            if ln == name or name not in ln:
                continue
            if any(min(bx) - pad <= x <= max(bx) + pad and min(by) - pad <= y <= max(by) + pad
                   for x, y in lc["pts"]):
                best = ln
                break
        if not best:
            continue
        t = cand[best]
        t["n"] += c["n"]
        t["pts"].extend(c["pts"])
        for k, v in c["srcs"].items():
            t["srcs"][k] += v
        del cand[name]
        merged += 1
    return merged


def extent_min_zoom(bbox, target_px=200):
    """外框範圍 → 開始该显的 zoom（標準作圖規：一個地方要大到螢幕上约占
    target_px 像素才配得上地區標籤）。我們 res(z) = 32/2^z m/px，
    所以 z >= log2(target_px*32/W)。"""
    w = max(bbox[2] - bbox[0], bbox[3] - bbox[1])
    if w <= 0:
        return 9
    return int(math.ceil(math.log2(max(target_px * 32.0 / w, 1.0))))


MIN_N = 3  # 沒有明確層級的地區名：點數少於此不進表（避免上千個街名）


def main():
    d = json.loads(IN.read_text(encoding="utf-8"))
    places = [p for p in d["places"] if p.get("x") is not None]
    mt_en2zh = {}
    if MT_AREAS.is_file():
        mt_en2zh = json.loads(MT_AREAS.read_text(encoding="utf-8")).get("translations", {})

    cand = mine(places)
    n_grew = expand_footprints(cand, places)
    n_merged = merge_short_variants(cand)
    area_keys = {nk(n) for n in cand}
    by_key = {}  # 正規化鍵 → record（建表階段就去重）
    dropped = Counter()
    for zh, c in cand.items():
        srcs = c["srcs"]
        # 地區／細地區只承認「從區域欄位來」的名字：landmark 點名不能单独造出
        # 一個行政區（否則 燈塔、游泳池、賭場 這種 POI 名会變成地區標籤）。
        from_area = bool(srcs.get("oplay") or srcs.get("area") or srcs.get("mt"))
        lvl, kind = classify(zh)
        if kind == "deny":
            # 區域欄位真的把它當成一個區塊（上游 area_en 有這個段）時不踢：
            # 踢掉的結果是整個場域（例：州立監獄）在中間 zoom 完全没標籤。
            if not (from_area and c["n"] >= MIN_N) or zh in GENERIC_AREA_DENY:
                dropped["通用名詞與設施名"] += 1
                continue
            lvl, kind = (3, "district") if c["n"] >= 40 else (4, "ground")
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

    # 具名場所（z5+）：填中間 zoom 的空白；同屏只留放得下的交給前端 declutter
    recs = list(by_key.values())
    regions = [(r["zh"], r["bbox"][0], r["bbox"][1], r["bbox"][2], r["bbox"][3])
               for r in by_key.values()]
    pois = mine_pois(places)
    n_sub = suppress_sub_buildings(pois, regions)
    for key, c in pois.items():
        x, y = label_point(c["pts"])
        if x is None:
            continue
        bx = [q[0] for q in c["pts"]]
        by = [q[1] for q in c["pts"]]
        recs.append({
            "id": key, "zh": c["zh"], "en": c["en"], "kind": "poi_point", "level": 5,
            "x": round(x), "y": round(y), "n": c["n"], "cat": c["cat"],
            "bbox": [round(min(bx)), round(min(by)), round(max(bx)), round(max(by))],
            "zh_src": "oplay", "verified": False,
        })
    recs.sort(key=lambda r: (r["level"], -r["n"]))
    # min_zoom 由 kind 決定（不是由點數）；kind 預設可被外框範圍提前
    KIND_MINZ = {"state": 0, "county": 0, "water": 1, "district": 3, "park": 3,
                 "ground": 4, "neighborhood": 5, "poi": 5, "street": 6}
    for r in recs:
        # 由點名進表的具名場所＝單點 POI；由區域欄位進表的 POI 級名字
        # （上游 area_en 有這個段，例："Prison, Hamlet"）＝大地域，用 ground 層。
        if r["kind"] == "poi_point":
            r["kind"] = "poi"
        elif r["kind"] == "poi":
            r["kind"] = "ground"
            r["level"] = 4
        kind_min = KIND_MINZ.get(r["kind"], 5)
        # 單點的具名場所外框為 0 → extent_min_zoom 给 9 → 结果就是 kind 預設值；
        # 大的場域（機場、賽道、監獄）则会被外框提前。
        # 外框大的地方可以比 kind 預設更早出现（但不会更晚）：修正
        # 「佔地 1–2 km 的場域被當成小 POI、要 z6 才看得到」。
        ez = 9 if r["kind"] == "street" else extent_min_zoom(r["bbox"])
        floor_z = 0 if r["level"] <= 2 else 1
        r["min_zoom"] = max(floor_z, min(kind_min, ez))
        r["max_zoom"] = 9
        r["pri"] = (POI_CAT_PRI.get(r.get("cat"), KIND_PRI["poi"]) if r["kind"] == "poi"
                    else KIND_PRI.get(r["kind"], 50))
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
    print("短名彙併到官方長名:", n_merged, "| 外框擴展點數:", n_grew)
    print("具名場所筆數:", sum(1 for r in recs if r["kind"] == "poi"), "| 場域級 ground:",
          sum(1 for r in recs if r["kind"] == "ground"), "| 次建築丢:", n_sub)
    print("機翻草稿筆數:", sum(1 for r in recs if r["zh_src"] == "mt"))


if __name__ == "__main__":
    main()
