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
import os
import difflib
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "data/build"
IN = BUILD / "landmarks.json"
OUT = BUILD / "names.json"
MT_AREAS = ROOT / "data/translations/area-zh.json"
LABELS_MT = ROOT / "data/translations/labels-mt.json"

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
# 通用名詞（不是地名）：單獨出現時不進表（landmark 點名會帶來這類）
GENERIC_DENY = {"游泳池", "監獄", "燈塔", "賭場", "公園", "廣場", "碼頭", "機場", "車站", "海灘"}
# 即使上游區域欄位有這個段也不配当地名的通用詞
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
# 街道／道路（不是行政區）：另归 street 層，只在深 zoom 顯
STREET_EN = re.compile(r"(^|\s)(St|Ave|Blvd|Dr|Rd|Hwy|Pkwy|Way|Ter|Ln|Ct|Cir|Expy)\b|\b(Route|Interstate|Hwy)\s?\d")
STREET_ZH = re.compile(r"(號州際公路|公路|大道|大街|街|路|橋|陸橋|隧道|大橋)$")

# 水域／自然體詞尾（只在「單獨一段」的名字上使用；複合路徑已先切段，街名不會命中）
WATER_TAIL = re.compile(r"(海灣|海峽|大洋|群島|礁島群|礁島|礁|灣|島|湖|河|池|州立公園|公園)$")
# 明顯不是自然體的後綴（沙滩／大道／街／橋 等）就算含「灣」也不進此層
NOT_WATER = re.compile(r"(沙灘|海灘|大道|路|街|區|港邊|棧橋|碼頭|橋)$")
SEP = re.compile(r"[・，,、/]")


def nk(s):
    """正規化鍵：去變音（只對拉丁字母）、小寫、只留英數字與中文。
    注意順序：不能先編成 ASCII——中文會被整批丟光（實測踩過：所有中文名
    共用空字串鍵，彼此「同名去重」，結果只剩 29 筆）。"""
    s = unicodedata.normalize("NFKD", s or "")
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = s.lower()
    return "".join(ch for ch in s if ch.isalnum() or "一" <= ch <= "龥")


def segments(v):
    """把一個區域字串切成由外到內的段（去掉空白段）。"""
    if not v:
        return []
    return [s.strip() for s in SEP.split(v) if s.strip()]


# 設施類（不是行政區）：归 POI 層，只在深 zoom 顯。區域級公園（國家／州立）例外。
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
        # b. 機翻細地區（只取單獨段；複合段留給 a 處理）
        fz = p.get("area_zh_fine")
        if fz and not SEP.search(fz):
            add(ALIAS_ZH.get(fz, fz), x, y, "mt")
        # c. landmark 點名本身就是地名
        if p.get("cat") == "landmark" and is_landmark_place_name(p.get("name_zh")):
            add(ALIAS_ZH.get(p["name_zh"], p["name_zh"]), x, y, "landmark", nen)
    return cand


def label_point(pts):
    """標籤點＝medoid：離質心最近的那個真實點。
    用平均座標會把水域／不規則區的標籤放到區外（這是舊實作的錯位來源）。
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
        # 加權：偏好外框中心（geometric center），權重隨距離遞減
        gx, gy = (min(bx) + max(bx)) / 2, (min(by) + max(by)) / 2
        sx, sy = max(w, 1), max(h, 1)
        best = min(pts, key=lambda q: ((q[0] - gx) / sx) ** 2 + ((q[1] - gy) / sy) ** 2)
    else:
        best = min(pts, key=lambda q: (q[0] - mx) ** 2 + (q[1] - my) ** 2)
    return best


def expand_footprints(cand, places):
    """用「點名稱裡提到這個地方」擴大外框。
    例：州立監獄的建築、瞭望塔、警長辦公室在區域欄位上常被標成周達的地區
    （哈姆雷特／凱利郡），只用區域欄位會讓外框只剩一小塊 → 範圍規則把它推到
    很深 zoom，看上去就是「一整片區域沒地名」。
    只接受：名字來自區域欄位的候選（上游 area_en 有這個段）、長度>=2、
    且新點在既有外框放大 800 m 內（避免拉到同名的遠處）。"""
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
# 標籤優先序：OL 的 declutter 按畫序取捨，畫序由 style zIndex 決定。
# 沒這個時同屏取捨就是插入序 → 隨機小店可能把重要地標頂掉。
# 優先序＝標籤互相閃避（declutter）時誰留下。路名比小型店名重要：
# 實測 street 34 低於 poi 40–58，z6 的「SW 4th St」被一圈店名挤掉、屏上完全看不到路名。
KIND_PRI = {"state": 100, "county": 95, "water": 90, "district": 80, "park": 78,
            "ground": 74, "road": 72, "street": 66, "neighborhood": 60, "poi": 40}
POI_CAT_PRI = {"landmark": 58, "building": 50, "transit": 46, "leisure": 44,
               "shop": 42, "food": 40, "service": 38}
CHAIN_CELL = 1456  # 連鎖判定格子邊（m）
CHAIN_MAX = 4      # 同一名字出現在超過 CHAIN_MAX 個格子 → 連鎖／通用設施，不標


def brand_of(nm):
    """取品牌段：去掉「（附註）」與「・分店」尾巴。
    上游很多店名是「希羅食品超市・鹿皮沼澤」這種形。之前整串含「・」就排除
    → 市中心幾乎沒商店與餐飲標籤（587 個點被丟）。
    尾端編號也要去掉（「籃球框 63」）：不去的话每個變體看起來都是獨立名字，
    連鎖判定數不到它（實測：100 個籃球框全進了標籤，變成一片雜訊）。"""
    n = re.sub(r"（[^）]*）", "", nm)
    n = SEP.split(n)[0].strip()
    n = re.sub(r"\s*[#\-]?\s*\d{1,3}\s*$", "", n)   # 尾巴的 63 / #3
    n = re.sub(r"[\s\-]*[A-Z]$", "", n)              # 尾巴的單字母分支 A/B
    return n.strip()


def mine_pois(places):
    """具名場所（商店／設施／地標／車站）進地名表，填補 z5+ 的空白。
    **按地點進，不按名字全域去重**：同一名字在不同地點各自一條 record。
    之前按名字去重→標籤只留在被留的那一點，其他地點就變成「應該出現的地名沒出現」
    （實測：機場 1.46 km 視窗內 37 個具名場所，表內只剩 9 筆）。
    同一地點（200 m 格）內的同名點只留一條。
    排除：未命名；收集品／特技／載具／任務／搶劫（不是地名）；
    出現在超過 CHAIN_MAX 個格子的連鎖名（公車站／加油站／停車場／倉庫／街頭小吃攤…）。"""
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
        # 連鎖/通用判定用「所有類別」來數格子：加油站常被判成 vehicle、倉庫常被判成
        # building，只看保留類別會讓它們看起來不像連鎖。
        cells[b].add((int(p["x"] // CHAIN_CELL), int(p["y"] // CHAIN_CELL)))
        hits[b] += 1
        if p.get("cat") not in KEEP_POI_CATS:
            continue
        rows.append((b, p))
    out = {}
    for b, p in rows:
        # 兩條都算連鎖/通用：點多（倉庫、加油站、公車站這種通用詞在地圖上讲不出一個地方）
        # 或地名分佈廣（同一個名字散落各處）。
        if len(cells[b]) > CHAIN_MAX or hits[b] > CHAIN_MAX:
            continue
        key = nk(b) + "@%d,%d" % (int(p["x"] // 200), int(p["y"] // 200))
        if key in out:
            continue
        out[key] = {"zh": b, "en": p.get("name_en"), "pts": [(p["x"], p["y"])],
                    "n": 1, "cat": p.get("cat"), "tags": list(p.get("tags") or [])}
    return out


# 部分名（場域內的次級構造）：這些名字不該單獨進標籤，用場域名蓋住它們
PART_WORD = re.compile(r"(建築|主樓|塔|正門|大門|入口|圍牆|崗|哨|瞭望|辦公室|倉庫|車庫|停車場|入口處)")


def suppress_sub_buildings(pois, regions):
    """同一場域內的次建築不單獨標（作圖常規：監獄不會標出「監獄塔 1」、
    「監獄建築」這種部分名）。两條都成立才丟：
      1. 點落在某個較大記錄的外框（放 300 m）內；
      2. 名字是部分名（含 PART_WORD）且詞幹（前三/前兩字）出現在該記錄名裡，
         或一方包含另一方。
    只在同塊地上判，所以不會誤刪另一塊地上的同名詞，也不會砍掉獨立的重要場所。
    2027-01-02（feat/en-dedup）：同 en（身分錨）也算命中——landmark 層改名後，
    場域自己的 place 點（例 Cplace.maroon-key）的 POI 候選與場域記錄 zh 不同字，
    舊的containment 比對抓不到，會多出一筆重疊標籤；en 相同＝同一地物，照樣壓掉。"""
    dropped = 0
    for key in list(pois.keys()):
        c = pois[key]
        x, y = c["pts"][0]
        nm = c["zh"]
        pen = nk(c["en"]) if c.get("en") else ""
        is_part = bool(PART_WORD.search(nm))
        for rz, ren, rx0, ry0, rx1, ry1 in regions:
            if not (rx0 - 300 <= x <= rx1 + 300 and ry0 - 300 <= y <= ry1 + 300):
                continue
            hit = nm in rz or rz in nm or (pen and pen == nk(ren or ""))
            if not hit and is_part:
                # 共享一個 2 字詞幹（例：州立監獄主樓 / 雷歐奈達監獄 → 「監獄」）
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
    不彙併的結果：短名被當通用詞踢掉後，整個場域沒標籤。"""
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


def merge_by_en(cand):
    """同 en（身分錨）的候選併成一筆（2027-01-02，feat/en-dedup）。

    背景：landmark 層改名後，oplay／landmark 兩來源的候選 zh 分裂，
    同字鍵去重抓不到，會產生同名雙記錄（Maroon Key 實測：Cplace.maroon-key
    改名後 栗紅礁／馬龍礁島 變兩筆）。en 是地物身分錨：same en＝same feature。
    勝者留點數多者（與同名去重同一規則）、pts／srcs 取聯集；勝者 en 為空時
    採敗者 en。實測：現行資料多候選 en 群組＝0（對現行表零爆炸半徑）；
    若未來通用英文名（如 "Cove"）相撞，在此加停列。
    """
    groups = {}
    for zh, c in cand.items():
        en = c["en"] or EN_OF_ZH.get(zh)
        if en:
            groups.setdefault(nk(en), []).append(zh)
    n = 0
    for g in groups.values():
        if len(g) < 2:
            continue
        g.sort(key=lambda z: (-cand[z]["n"], z))
        w = cand[g[0]]
        for z in g[1:]:
            l = cand.pop(z)
            w["n"] += l["n"]
            w["pts"] = w["pts"] + l["pts"]
            w["srcs"] = w["srcs"] + l["srcs"]
            if not w["en"] and l["en"]:
                w["en"] = l["en"]
            n += 1
    return n


def extent_min_zoom(bbox, target_px=200):
    """外框範圍 → 開始該顯的 zoom（標準作圖規：一個地方要大到螢幕上约占
    target_px 像素才配得上地區標籤）。我們 res(z) = 32/2^z m/px，
    所以 z >= log2(target_px*32/W)。"""
    w = max(bbox[2] - bbox[0], bbox[3] - bbox[1])
    if w <= 0:
        return 9
    return int(math.ceil(math.log2(max(target_px * 32.0 / w, 1.0))))


# 地形／場域級詞尾（中文）：這些名字是「一塊地」，不是一間店。
# 之前它們被當成 poi → 要 z5 才出現，結果鄉野在 z4 一整片沒名字（audit [4] 那幾格）。
TERRAIN_ZH = re.compile(r"(山|嶺|峰|谷|峽谷|沼澤|平原|草原|森林|丘陵|高原|濕地|崖|瀑布|岬|"
                        r"莊園|海灘|沙洲|湖|池|河|島|礁|角|灣|港)$")
TERRAIN_CATS = {None, "landmark", "building", "nature", "leisure", "agriculture", "service"}

MIN_N = 3  # 沒有明確層級的地區名：點數少於此不進表（避免上千個街名）

# 大範圍地名（灣、礁島群、大地區、道路）沿岸／沿路重複：一個點撐不住一個視窗。
# 參考站與上游燒入樣式都是同一個名字出現多次。
# GAP_BY_KIND = 同一名字兩個標籤之間的最小距離（m）。
# 我們的 res(z5)=1 m/px，1280 px 視窗＝1.28 km：gap 設 1.1 km 時 z5 拖曳
# 會看到名字出現 1–2 次（不會一片重複）。道路要更疏，否則一條街满屏名字。
# 同一個名字兩個標籤之間的最小間距（m）。實測定的：1.2 km 的格子內要保證有一個名字，
# 所以基礎間距不能超過 1.2 km；再靠 ANCHOR_TIERS 的深度分層在 z6/z7 排得更密。
GAP_BY_KIND = {"water": 1000, "state": 1800, "county": 1500, "district": 1100,
               "park": 1200, "ground": 1100, "neighborhood": 1000, "street": 900, "road": 1200}
ANCHOR_MAX = 6
# 重複分層：同一個名字在更深的 zoom 排得更密（其他地圖站也是這樣：z5 一屏一個名字，
# z7 每隔兩三百公尺再看得到同一個名字）。tier0 用 GAP_BY_KIND 的間距，
# tier1 是半距、tier2 是 1/4 距，每層各自帶自己的開始層級（azooms）。
ANCHOR_TIERS = 3
# 每個名字最多幾個錨點：道路要能一路重複（一條 3 km 的路在 z7 每隔兩三百公尺
# 就要再看一次路名），地區／水域不需要那麼密。
ANCHOR_CAP = {"road": 16, "street": 14}
ANCHOR_CAP_DEFAULT = int(os.environ.get("NAME_CAP", "16"))
VIEW_W_PX = 1280  # 桌面視窗寬（px）。res(z)=32/2^z → 視窗寬 = 1280*32/2^z 公尺
MAX_VIEW_ZOOM = 8  # 前端 view 最深到 z8
# 重複要出現的時機：看「同名兩標籤的間距」對上「視窗寬」，不是看這個地方有多大。
# 只用跳度會出包：蓋爾霍恩港跳度 3.07 km、gap 1.1 km → base z4，結果 z4 一屏畫了
# 3 個同名、z5 畫 4 個（使用者回報「z3、z4 都有重複名稱」；z3 的元兇是凱利郡畫 3 次）。
# 規則：視窗寬 <= 該層間距時才準出現 → 一屏最多兩個同名（主標籤算在內）。
REPEAT_F = float(os.environ.get("NAME_REPEAT_F", "1.0"))  # 視窗寬 <= F×間距 時才準出現重複


def repeat_azoom(gap_m):
    """這個間距的重複從第幾層 zoom 才开始出現（視窗寬 <= gap_m）。"""
    z = math.log2(VIEW_W_PX * 32.0 * REPEAT_F / max(gap_m, 1.0))
    return max(3, min(MAX_VIEW_ZOOM, int(math.ceil(z))))


def _axis(pts):
    """支撐點的主軸：回傳 (角度 rad, 單位向量 ux/uy, 軸上的跨度, 長寬比)。
    用協方差主軸，不用 bbox 對角線（bbox 對角線會被離群點拉歪）。"""
    n = len(pts)
    mx = sum(p[0] for p in pts) / n
    my = sum(p[1] for p in pts) / n
    sxx = sum((p[0] - mx) ** 2 for p in pts) / n
    syy = sum((p[1] - my) ** 2 for p in pts) / n
    sxy = sum((p[0] - mx) * (p[1] - my) for p in pts) / n
    th = 0.5 * math.atan2(2 * sxy, sxx - syy)
    ux, uy = math.cos(th), math.sin(th)
    ts = [(p[0] - mx) * ux + (p[1] - my) * uy for p in pts]
    d = math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy)
    lam1 = (sxx + syy) / 2 + d
    lam2 = max((sxx + syy) / 2 - d, 1e-6)
    return th, ux, uy, (max(ts) - min(ts)), math.sqrt(lam1 / lam2)


SEP_F = float(os.environ.get("NAME_SEP", "0.8"))


def area_anchors(pts, primary, kind):
    """大範圍地名的額外錨點（同一個名字沿岸／沿路重複）。
    做法：把支撐點投到主軸上，在主軸上等距設幾個目標位置，每個位置選「離該位置
    最近的真實支撐點」當錨點。為什麼不用 bbox 幾何位置：那會把「灣」的名字放到
    陸地上、把路名放到路外。為什麼不直接挑最遠的點：主標籤在外框中心，最遠的支撐點
    只有半徑距離（半徑 < 跳度），用「離已選點 >= gap」的條件大地區永遠拿不到錨點
    （實測踩過：哈姆雷特跳度 1.5 km、341 個支撐點，錨點 0 個）。
    回傳 (錨點座標清單, 主軸跳度)；錨點不含主標籤點。"""
    gap = GAP_BY_KIND.get(kind)
    if gap is None or kind == "poi":
        return [], 0.0
    if len(pts) < (3 if kind in ("street", "road") else 6):
        return [], 0.0
    th, ux, uy, span_along, ratio = _axis(pts)
    if span_along < gap * 0.9:
        return [], 0.0
    # 一個名字每 gap 公尺一個標籤：跳度 1.5 km、gap 1.2 km → 额外 1 個；
    # 跳度 3.5 km → 额外 3 個。主標籤在中心，所以额外數就是 allow。
    # 分層：tier t 的間距是 gap/2^t。這一層只有在「跳度裝得下兩段」時才生，
    # 否則同一個地方會被同一個名字蓋两次。
    cap = ANCHOR_CAP.get(kind, ANCHOR_CAP_DEFAULT)
    tier_allow = []
    for t in range(ANCHOR_TIERS):
        g = gap / (2 ** t)
        tier_allow.append(min(cap, max(1, int(round(span_along / g))))
                          if span_along >= g * 1.6 else 0)
    mx = sum(p[0] for p in pts) / len(pts)
    my = sum(p[1] for p in pts) / len(pts)
    proj = [((p[0] - mx) * ux + (p[1] - my) * uy, p) for p in pts]
    tmin = min(t for t, _ in proj)
    tmax = max(t for t, _ in proj)

    # 哪些 kind 可以沿主軸插點（沒有真實支撐點時）。道路／地區的主軸就是那塊地的
    # 延伸方向，插點不會跑偏；水域／行政區不行（主軸可能跨過陸地，把「灣」放到山上）。
    interp_ok = kind not in ("water", "state")
    bx0 = min(p[0] for p in pts) - 120
    bx1 = max(p[0] for p in pts) + 120
    by0 = min(p[1] for p in pts) - 120
    by1 = max(p[1] for p in pts) + 120

    if kind in ("road", "street"):
        # 道路：直接沿主軸等距放點。為什麼不貼真實支撐點：三層都會貼到同一個點，
        # 第二、三層就被「兩個標籤要隔開」的條件丟掉 → 一條路一屏只出現一次名字
        # （實測踩過）。道路的主軸就是那條路的方向，插點不會跑到路外。
        def snap(tgt, g):
            px, py = mx + ux * tgt, my + uy * tgt
            if not (bx0 <= px <= bx1 and by0 <= py <= by1):
                return None
            return (px, py)
    else:
        def snap(tgt, g):
            """主軸上 tgt 位置的標籤點：先取最近的真實支撐點（灣名要在水中、
            地區名要在地上）；真的離太遠時才退到主軸上的插值點。"""
            best, bd = None, None
            for t, p in proj:
                if abs(t - tgt) > g * 0.6 or abs((p[0] - mx) * -uy + (p[1] - my) * ux) > max(g * 0.6, 500):
                    continue
                d = abs(t - tgt)
                if bd is None or d < bd:
                    best, bd = p, d
            if best is not None:
                return best
            if not interp_ok or abs(tgt) > abs(tmax) + g:
                return None
            px, py = mx + ux * tgt, my + uy * tgt
            if not (bx0 <= px <= bx1 and by0 <= py <= by1):
                return None
            return (px, py)

    # 候選順序：先內側的分點（這樣新標籤會插在「主標籤與兩端之間」，而不是把整個
    # 跳度切成兩大塊）。實測對比：華森灣跳度 2.5 km，先取兩端 → 3 個標籤間距 1.25 km，
    # z5 一屏常常只有 1 個；先取四分點 → 間距 600–1250 m，一屏 2–3 個。
    # 回傳 [(點, tier)]：tier 決定這個錨點從第幾層 zoom 開始出現（見 azooms）。
    sel = []
    if kind in ("road", "street"):
        # 道路：沿主軸等距放點（路本來就是一維）。見上面註解。
        for t in range(ANCHOR_TIERS):
            if tier_allow[t] <= 0:
                continue
            g = gap / (2 ** t)
            near2 = (g * SEP_F) ** 2
            nslot = max(1, min(cap * 2, int(round(span_along / g))))
            fracs = sorted([(i + 1.0) / (nslot + 1) for i in range(nslot)], key=lambda f: abs(f - 0.5))
            cands = [snap(tmin + (tmax - tmin) * f, g) for f in fracs]
            for p in [q for q in cands if q]:
                if (p[0] - primary[0]) ** 2 + (p[1] - primary[1]) ** 2 < near2:
                    continue
                if any((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 < near2 for q, _tt in sel):
                    continue
                sel.append((p, t))
                if len(sel) >= cap:
                    break
            if len(sel) >= cap:
                break
        return sel, span_along

    # 非道路（地區／水域／場域／郡）：二維撒點。
    # 為什麼不用主軸分點：地區是「一塊地」，錨點只沿一根軸排 → 軸外的角落永遠
    # 看不到這個名字（實測：蓋爾霍恩港 z5 只有 37% 的視窗位置看得到自己郡區的名）。
    # 做法＝farthest-point sampling：從主標籤出發，每輪挑「離已選點最遠」的支撐點，
    # 只要它離已選點 >= 這一層的間距就收下；收不下表示這塊地已覆蓋完，換下一層
    # （間距減半）再填。支撐點本身就是這個名字的成員點，所以錨點一定落在地上。
    if len(pts) > 240:  # 支撐點太密：先做網格粗採（每格留一點），否則下面 O(n^2) 會慢
        cell = max(gap / 4.0, 120.0)
        grid = {}
        for p in pts:
            grid.setdefault((int(p[0] / cell), int(p[1] / cell)), p)
        pts2 = list(grid.values())
    else:
        pts2 = pts
    placed = [(primary[0], primary[1])]  # 已放好的標籤點（含主標籤）
    for t in range(ANCHOR_TIERS):
        g = gap / (2 ** t)
        need2 = (g * SEP_F) ** 2
        while len(sel) < cap:
            best, bd = None, -1.0
            for p in pts2:
                d = min((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 for q in placed)
                if d > bd:
                    best, bd = p, d
            if best is None or bd < need2:
                break
            sel.append((best, t))
            placed.append(best)
    return sel, span_along


# ---- 道路層----
# 路名只在「地區路徑」裡出現：上游 area_en 與 oplay 的 area_zh（例：
# "Westbrook Dr・索頓・罪惡市"）。遊戲內路牌是英文，所以路名保留英文、
# 不標 zh_pending（那是老實寫法，不是未譯）。
ROAD_TOKEN = re.compile(r"(^|\s)(St|Ave|Blvd|Dr|Rd|Hwy|Pkwy|Way|Ter|Ln|Ct|Cir|Expy|Sq)\b"
                        r"|\b(Route|Interstate|Hwy|US|SR|Historic)\s?\d", re.I)
ROAD_NUM = re.compile(r"\b(Route|Interstate|Hwy|US|SR)\s?(\d+[A-Za-z]?)", re.I)
# 上游也有中文路名（"404 號州際公路"）：數字就是盾牌上的編號
ROAD_NUM_ZH = re.compile(r"(\d+)\s*號(州際公路|公路|大道|街|路)")
ROAD_KIND_PRI = {"road": 55, "street": 34}


def mine_roads(places):
    """道路名 → 記錄。支撐點＝所有「地址在這條路上」的點，
    所以標籤點與沿路重複的錨點都落在路上，不會把路名放到路外。"""
    pts = defaultdict(list)
    for p in places:
        seen = set()
        for fld in ("area_en", "area_zh"):
            for seg in SEP.split(p.get(fld) or ""):
                seg = seg.strip()
                if not seg or not ROAD_TOKEN.search(seg):
                    continue
                k = nk(seg)
                if k in seen:
                    continue
                seen.add(k)
                pts[seg].append((p["x"], p["y"]))
    out = {}
    for name, pl in pts.items():
        if len(pl) < 2:      # 只出現一次＝單點地址，撐不起一條路的名字
            continue
        xs = [q[0] for q in pl]
        ys = [q[1] for q in pl]
        span = max(max(xs) - min(xs), max(ys) - min(ys))
        if span < 120:
            continue
        num = ROAD_NUM.search(name)
        kind = "road" if num else "street"
        out[nk(name)] = {"zh": name, "en": name, "pts": pl, "n": len(pl), "kind": kind,
                         "shield": ({"num": num.group(2), "type": num.group(1).lower()} if num else None)}
    return out


def dedupe_street_variants(recs):
    """同一條路的兩種拼法（上游有錯字）：留點數多者。
    條件：都是道路、中心距 < 200 m、名字相似度 >= 0.86。"""
    roads = [r for r in recs if r["kind"] in ("street", "road")]
    drop = set()
    for i, a in enumerate(roads):
        for b in roads[i + 1:]:
            if id(b) in drop:
                continue
            ca = ((a["bbox"][0] + a["bbox"][2]) / 2, (a["bbox"][1] + a["bbox"][3]) / 2)
            cb = ((b["bbox"][0] + b["bbox"][2]) / 2, (b["bbox"][1] + b["bbox"][3]) / 2)
            if math.hypot(ca[0] - cb[0], ca[1] - cb[1]) >= 200:
                continue
            if difflib.SequenceMatcher(None, nk(a["zh"]), nk(b["zh"])).ratio() < 0.86:
                continue
            loser, keeper = (a, b) if a["n"] < b["n"] else (b, a)
            drop.add(id(loser))
            keeper["bbox"] = [min(keeper["bbox"][0], loser["bbox"][0]), min(keeper["bbox"][1], loser["bbox"][1]),
                              max(keeper["bbox"][2], loser["bbox"][2]), max(keeper["bbox"][3], loser["bbox"][3])]
    return [r for r in recs if id(r) not in drop], len(drop)


def mark_short_streets(recs):
    """只有少數點落在短短一段上的路：不丟，但延後到 z7 才出現。
    丟掉的後果是「放大到街口卻完全沒有路名」（使用者要的正是這一層）；
    留著但延後＝z5／z6 不擠，z7 街口讀得到。"""
    n = 0
    for r in recs:
        span = max(r["bbox"][2] - r["bbox"][0], r["bbox"][3] - r["bbox"][1])
        if r["kind"] == "street" and span < 150:
            r["short"] = True
            n += 1
    return recs, n


def principal_rotation(pts, max_deg=35, min_pts=8, min_span=600):
    """狹長區域（礁島群、海峽、長條灣）與道路的標籤旋轉角（rad，OL canvas 座標系）。
    只在兩條件都成立時才旋：長寬比 >= 2、與水平夹角 <= max_deg（文字近垂直很難讀）。
    道路放寬到 60°：我們的路網轉了 ≒45°（SW 4th St 的主軸 46°），不旋就和路斜交。
    我們的 CRS y 軸朝上、canvas y 軸朝下 → 取負號。回傳 0 表示不旋。"""
    if len(pts) < min_pts:
        return 0.0
    th, _ux, _uy, span_along, ratio = _axis(pts)
    if ratio < 2.0 or span_along < min_span:
        return 0.0
    deg = math.degrees(th)
    while deg > 90:
        deg -= 180
    while deg < -90:
        deg += 180
    if abs(deg) > max_deg:
        return 0.0
    return -math.radians(deg)


# 上游 place_labels.json 的 kind → （我們的 kind, level）。上游自用標記，
# 對照我方層級定義（0 州／1 郡／2 水域／3 地區／4 細地區／5 POI）映射。
PL_KIND = {
    "water": ("water", 2), "major water": ("water", 2),
    "area": ("district", 3), "district": ("district", 3), "municipality": ("district", 3),
    "locality": ("neighborhood", 4), "neighborhood": ("neighborhood", 4),
    "natural": ("ground", 4),
    "property": ("poi", 5),
}


def merge_place_labels(recs, places, mt_map=None):
    """上游 CC BY 地名層（leonida/data/place_labels.json）併入（2026-12-25）。

    上游自己的 gazetteer 有 245 筆，我方挖掘管線收不到的有 111 筆
    （水域、子地區、自然地形、房產）。這一步把它補進來。

    zh 依序取：oplay 衍生層（遊戲內官方繁中）→ landmarks 的 name_zh → 保留英文
    （2026-12-14 裁定：找不到來源不直譯）。保留英文者標 zh_pending、降 pri，
    與主迴圈同一規則。只補不蓋：英文名或中文name已存在就跳過。
    landmarks 的 zh 要過 GENERIC_ZH 黑名單：上游有 50 個點叫「橋」、18 個叫「酒吧」
    這種純分類詞，直接拿去當地名會把「塔拉洛哥河」標成「河」。
    """
    # 純分類詞不是地名（上游 landmark 點的 name_zh 有這類值）。
    GENERIC_ZH = {"河", "橋", "湖", "溪", "灣", "島", "公園", "倉庫", "教堂",
                  "水塔", "出租", "待租", "工地", "儲槽", "酒吧", "飯店", "商店"}
    p = ROOT / "data/upstream/gtadb/place_labels.json"
    if not p.is_file():
        return recs
    labels = json.loads(p.read_text(encoding="utf-8")).get("labels") or []
    # 同一英文名可能有多個點（例：Tallaloko River 同時有「河」與「塔拉洛哥河」）：
    # 非通用詞優先，通用詞只在完全沒有非通用值時當備用。
    lm_zh, lm_zh_generic = {}, {}
    for pl in places:
        en, zh = pl.get("name_en"), pl.get("name_zh")
        if not (en and zh and zh != "?" and not zh.startswith("未命名")):
            continue
        k = nk(en)
        if zh in GENERIC_ZH:
            lm_zh_generic.setdefault(k, zh)
        else:
            lm_zh.setdefault(k, zh)
    for k, v in lm_zh_generic.items():
        lm_zh.setdefault(k, v)
    op_zh = {}
    opf = ROOT / "data/upstream/oplay-derived/points.json"
    if opf.is_file():
        for o in json.loads(opf.read_text(encoding="utf-8")):
            z = o.get("z")
            if z and not z.startswith("未命名"):
                op_zh.setdefault(nk(o.get("n")), z)
    have_en = {nk(r.get("en")) for r in recs if r.get("en")}
    have_zh = {r["zh"] for r in recs}
    # 同一個座標已經有一個標籤就不再加（否則兩層標籤重疊、declutter 會藏掉一個）。
    have_xy = {(round(r["x"]), round(r["y"])) for r in recs}
    n_add = n_en = 0
    for lb in labels:
        name = (lb.get("name") or "").strip()
        meta = PL_KIND.get(lb.get("kind"))
        pt = lb.get("point")
        if not name or not meta or not pt:
            continue
        k = nk(name)
        if k in have_en:
            continue
        kind, level = meta
        ozh = op_zh.get(k)
        lzh = lm_zh.get(k)
        if lzh in GENERIC_ZH:
            lzh = None
        mt_draft = (not ozh and not lzh) and mt_map and name in mt_map
        zh = mt_map[name] if mt_draft else (ozh or lzh or name)
        if zh in have_zh:
            continue
        if (round(pt[0]), round(pt[1])) in have_xy:
            continue
        src = "mt" if mt_draft else ("oplay" if ozh else ("landmark" if lzh else "upstream"))
        pri = KIND_PRI.get(kind, 50)
        row = {
            "id": f"pl@{k}",
            "zh": zh, "en": name, "kind": kind, "level": level,
            "x": pt[0], "y": pt[1], "n": 1, "cat": None, "tags": [],
            "bbox": [pt[0], pt[1], pt[0], pt[1]],
            "zh_src": src, "verified": False,
            "min_zoom": max(0, min(9, round(lb.get("minZoom") or 0))),
            "max_zoom": 9, "pri": pri,
        }
        if src == "upstream":
            row["zh_pending"] = True
            row["pri"] = max(20, pri - 15)
            n_en += 1
        elif src == "mt":
            row["zh_pending"] = True
        # 大水域多錨點：上游只有一個 point 與 boxArea（無多邊形／bbox）。
        # 以 sqrt(boxArea)/2 為半徑撈附近的真實 landmark 點當支撐點，
        # 再走與挖掘管線同一套 area_anchors（farthest-point、只挑真實點）。
        # 半徑取一半是保守：錨點落在主點附近的岸／沿岸，不沿主軸插點猜位置。
        # 小水域（sqrt(boxArea) < ~900 m）支撐點 span 不到 gap，area_anchors
        # 本身會回空＝維持單點，不硬加。
        if kind == "water" and lb.get("boxArea"):
            rad = math.sqrt(lb["boxArea"]) / 2.0
            supp = [(p["x"], p["y"]) for p in places if p.get("x") is not None
                    and not p.get("reallife")
                    and math.hypot(p["x"] - pt[0], p["y"] - pt[1]) <= rad]
            apts, _span = area_anchors(supp, (pt[0], pt[1]), "water")
            if apts:
                row["anchors"] = [p for p, _t in apts]
                gap = GAP_BY_KIND["water"]
                row["azooms"] = [max(row["min_zoom"], repeat_azoom(gap / (2 ** t)))
                                 for _p, t in apts]
                row["azoom"] = min(row["azooms"])
        recs.append(row)
        have_en.add(k)
        have_zh.add(zh)
        have_xy.add((round(pt[0]), round(pt[1])))
        n_add += 1
    if n_add:
        print(f"上游地名層併入：+{n_add} 筆（其中保留英文 {n_en}）place_labels.json")
    return recs


def merge_extra(recs):
    """策展補標籤（data/labels-extra.json，2026-12-10）：挖掘管線未收的具名
    landmark＋水域名＋場域群深層錨點。add 以 zh 去重（已存在則跳過）、
    override 依 zh 改欄位。寫表前合併、不影響挖掘邏輯本身。"""
    p = ROOT / "data/labels-extra.json"
    if not p.is_file():
        return recs
    extra = json.loads(p.read_text(encoding="utf-8"))
    have = {r["zh"] for r in recs}
    n_add = 0
    for a in extra.get("add", []):
        zh = a["zh"]
        if zh in have:
            continue
        recs.append({
            "id": f"{zh}@{a['x']},{a['y']}",
            "zh": zh,
            "en": a.get("en", zh),
            "kind": a.get("kind", "poi"),
            "level": a.get("level", 5),
            "x": a["x"], "y": a["y"], "n": 1,
            "cat": a.get("cat"), "tags": [],
            "bbox": [a["x"], a["y"], a["x"], a["y"]],
            "zh_src": "self", "verified": False,
            "min_zoom": a.get("min_zoom", 5), "max_zoom": 9,
            # pri 未指定時依 cat 推導（不能用死值 40）：merge_extra 在 pri 計算
            # （KIND_PRI／POI_CAT_PRI）之後跑，吃死值會绕過那張表。
            # 2026-12-15 實測：15 筆 add 全部沒寫 pri → 14 筆 cat=landmark
            # 拿到 40、與 351 筆 food 並列，擁擠畫面裡地標被餐廳頂掉。
            "pri": a.get("pri") or POI_CAT_PRI.get(a.get("cat"), KIND_PRI["poi"]),
        })
        have.add(zh)
        n_add += 1
    n_ovr = 0
    for zh, fields in extra.get("override", {}).items():
        for r in recs:
            if r["zh"] == zh:
                r.update(fields)
                n_ovr += 1
    if n_add or n_ovr:
        print(f"策展補標籤：+{n_add} 筆新增、{n_ovr} 筆覆蓋（labels-extra.json）")
    return recs


def main():
    d = json.loads(IN.read_text(encoding="utf-8"))
    places = [p for p in d["places"] if p.get("x") is not None]
    mt_en2zh = {}
    if MT_AREAS.is_file():
        mt_en2zh = json.loads(MT_AREAS.read_text(encoding="utf-8")).get("translations", {})
    labels_mt = {}
    if LABELS_MT.is_file():
        labels_mt = json.loads(LABELS_MT.read_text(encoding="utf-8")).get("translations", {})

    cand = mine(places)
    # en 合併要在外框擴展之前：先併回同一地物，擴展才認得全份點
    # （否則被吸收者的擴展點數回不來，Maroon Key 實測 n 13→12）。
    n_en_merged = merge_by_en(cand)
    n_grew = expand_footprints(cand, places)
    n_merged = merge_short_variants(cand)
    area_keys = {nk(n) for n in cand}
    by_key = {}  # 正規化鍵 → record（建表階段就去重）
    dropped = Counter()
    for zh, c in cand.items():
        srcs = c["srcs"]
        # 地區／細地區只承認「從區域欄位來」的名字：landmark 點名不能單獨造出
        # 一個行政區（否則 燈塔、游泳池、賭場 這種 POI 名會變成地區標籤）。
        from_area = bool(srcs.get("oplay") or srcs.get("area") or srcs.get("mt"))
        lvl, kind = classify(zh)
        if kind == "deny":
            # 區域欄位真的把它當成一個區塊（上游 area_en 有這個段）時不踢：
            # 踢掉的結果是整個場域（例：州立監獄）在中間 zoom 完全沒標籤。
            if not (from_area and c["n"] >= MIN_N) or zh in GENERIC_AREA_DENY:
                dropped["通用名詞與設施名"] += 1
                continue
            lvl, kind = (3, "district") if c["n"] >= 40 else (4, "ground")
        # 兩字名：只有「不是從區域欄位來」的才當通用名擋掉
        # （實測踩過：無條件擋兩字會誤刪 珍珠、岩脊、灣濱、索頓 這些真地區名）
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
        # 純英文地名（district／neighborhood／water／ground）的 mt 草稿：找不到官方繁中時用草稿，標 mt、未核對。
        mt_en = None
        if kind in ("district", "neighborhood", "water", "ground") and not any("一" <= ch <= "鿿" for ch in zh) and zh in labels_mt:
            mt_en = zh
            zh = labels_mt[zh]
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
        apts, aspan = area_anchors(c["pts"], (x, y), kind)
        atiers = [t for _p, t in apts]
        apts = [p for p, _t in apts]
        zh_src = "mt" if mt_en or (kind in ("neighborhood", "district") and not srcs.get("oplay")) else (
            "landmark" if srcs.get("landmark") and not srcs.get("oplay")
            else "oplay")
        en = c["en"] or mt_en or EN_OF_ZH.get(zh)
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
            "anchorPts": apts,
            "anchorTiers": atiers,
            "aspan": round(aspan),
            "rot": principal_rotation(c["pts"], 60 if kind == "street" else 35),
            "verified": zh in COUNTY_ZH or zh == STATE_ZH,
        }

    recs = list(by_key.values())
    # 道路名：地區那輪已收過的名字不重複收。之前 street 只有 31 筆（只有 classify()
    # 认得的幾條），這一輪補齊，並沿路重複（一條路在深 zoom 要出現多次才讀得到）。
    n_road_dup = 0
    for key, c in mine_roads(places).items():
        if key in by_key:
            n_road_dup += 1
            r0 = by_key[key]
            if c["shield"] and not r0.get("shield"):
                r0["shield"] = c["shield"]
                r0["kind"] = "road"
                r0["level"] = 5
            continue
        x, y = label_point(c["pts"])
        if x is None:
            continue
        bx = [q[0] for q in c["pts"]]
        by = [q[1] for q in c["pts"]]
        apts, aspan = area_anchors(c["pts"], (x, y), c["kind"])
        atiers = [t for _p, t in apts]
        apts = [p for p, _t in apts]
        recs.append({
            "id": "road@" + key, "zh": c["zh"], "en": c["en"], "kind": c["kind"], "level": 5,
            "x": round(x), "y": round(y), "n": c["n"], "shield": c["shield"],
            "bbox": [round(min(bx)), round(min(by)), round(max(bx)), round(max(by))],
            "zh_src": "road", "verified": False,
            "anchorPts": apts, "anchorTiers": atiers, "aspan": round(aspan),
            "rot": principal_rotation(c["pts"], 60, min_pts=3, min_span=250),
        })

    # 中文編號路名補盾牌；拼寫變體（Mirimar Dr / Miramar Dr 同一條路）合到點數多者；
    # 跨不到 150 m 又只有幾個點的小巷不進表（那種路名在螢幕上只是一個點）。
    for r in recs:
        if r["kind"] in ("street", "road") and not r.get("shield"):
            mz = ROAD_NUM_ZH.search(r["zh"])
            if mz:
                r["shield"] = {"num": mz.group(1), "type": "interstate" if mz.group(2) == "州際公路" else "route"}
                r["kind"] = "road"
    recs, n_street_var = dedupe_street_variants(recs)
    recs, n_street_short = mark_short_streets(recs)

    regions = [(r["zh"], r.get("en"), r["bbox"][0], r["bbox"][1], r["bbox"][2], r["bbox"][3])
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
            "tags": c["tags"],
            "bbox": [round(min(bx)), round(min(by)), round(max(bx)), round(max(by))],
            "zh_src": "oplay", "verified": False,
        })
    recs.sort(key=lambda r: (r["level"], -r["n"]))
    # min_zoom 由 kind 決定（不是由點數）；kind 預設可被外框範圍提前
    KIND_MINZ = {"state": 0, "county": 0, "water": 1, "district": 3, "park": 3,
                 "ground": 4, "neighborhood": 5, "poi": 5, "road": 4, "street": 6}
    for r in recs:
        # 由點名進表的具名場所＝單點 POI；由區域欄位進表的 POI 級名字
        # （上游 area_en 有這個段，例："Prison, Hamlet"）＝大地域，用 ground 層。
        if r["kind"] == "poi_point":
            r["kind"] = "poi"
        elif r["kind"] == "poi":
            r["kind"] = "ground"
            r["level"] = 4
        # 地形名（楓糖山、鹿皮沼澤、佩利肯谷）：升成場域級，z4 就要看得到。
        if r["kind"] == "poi" and r.get("cat") in TERRAIN_CATS and TERRAIN_ZH.search(r["zh"]):
            r["kind"] = "ground"
            r["level"] = 4
            r["terrain"] = True
        kind_min = KIND_MINZ.get(r["kind"], 5)
        # 單點的具名場所外框為 0 → extent_min_zoom 給 9 → 結果就是 kind 預設值；
        # 大的場域（機場、賽道、監獄）則會被外框提前。
        # 外框大的地方可以比 kind 預設更早出現（但不會更晚）：修正
        # 「佔地 1–2 km 的場域被當成小 POI、要 z6 才看得到」。
        if r["kind"] in ("street", "road"):
            # 路名的顯示層級＝這條路在螢幕上估多少像素，但有條地板：
            # 小巷不該在 z3 就出現（整屏只剩幾條路名）。編號道路是區域級設施，
            # 地板放到 z3。
            ez = extent_min_zoom(r["bbox"], 200)
            floor_z = 5 if r["kind"] == "street" else 3
        else:
            ez = extent_min_zoom(r["bbox"])
            floor_z = 0 if r["level"] <= 2 else 1
        r["min_zoom"] = max(floor_z, min(kind_min, ez))
        r["max_zoom"] = 9
        r["pri"] = (POI_CAT_PRI.get(r.get("cat"), KIND_PRI["poi"]) if r["kind"] == "poi"
                    else KIND_PRI.get(r["kind"], 50))
        # 未譯（上游中文名就是英文）：降低優先序，讓同屏的中文標籤贏過它。
        # 不踢掉：這些確實是上游給的名字，踢了那個地方就完全沒標籤。
        # 路名在遊戲內就是英文（路牌沒有中文版）→ 不算「未譯」，不扣優先序。
        if any(ch.isascii() and ch.isalpha() for ch in r["zh"]) and r.get("zh_src") != "road" and r["kind"] not in ("street", "road"):
            r["zh_pending"] = True
            r["pri"] = max(20, r["pri"] - 15)
        if r.get("anchorPts"):
            r["anchors"] = r.pop("anchorPts")
            tiers = r.pop("anchorTiers", [0] * len(r["anchors"]))
            r.pop("aspan", None)
            gap = GAP_BY_KIND.get(r["kind"], 1200)
            # 每個錨點按「它那一層的間距」決定何時出現：tier t 的間距是 gap/2^t，
            # 間距越小代表要放到越深的 zoom（見 repeat_azoom 註解）。
            azs = []
            for t in tiers:
                g = gap / (2 ** t)
                azs.append(max(r["min_zoom"], repeat_azoom(g)))
            r["azooms"] = azs
            r["azoom"] = min(azs)
        else:
            r.pop("anchorPts", None)
            r.pop("anchorTiers", None)
            r.pop("aspan", None)
        if not r.get("rot"):
            r.pop("rot", None)
        if r.get("short"):
            # 只有幾個點落在短短一段上的路：等視窗小到街口層級（z7）再出現
            r["min_zoom"] = max(r["min_zoom"], 7)
            r.pop("short", None)
    recs = merge_extra(recs)
    recs = merge_place_labels(recs, places, labels_mt)
    out = {
        "attribution": d["attribution"],
        "license": d["license"],
        "note": "地名由 landmarks.json 的區域欄位與 landmark 點名彙整，"
                "另併上游 CC BY 地名層 place_labels.json；"
                "zh_src=mt 者為機翻草稿（未核對）、oplay 者走 audit.html 核對流程。",
        "levels": {0: "州", 1: "郡", 2: "水域/島嶼", 3: "地區", 4: "細地區", 5: "POI"},
        "count": len(recs),
        "names": recs,
    }
    # 地名 zh_cn（i18n S6c）：gta6map 主陣列英文名全等注入官方簡體（如 Vice City→罪恶城）。
    import re as _re
    def _nc(x):
        return _re.sub(r"[^0-9a-z\u4e00-\u9fff]", "", (x or "").lower())
    g6f = ROOT / "data/upstream/gta6map-derived/locations.json"
    if g6f.is_file():
        by_en, by_en_tw = {}, {}
        for v in json.loads(g6f.read_text(encoding="utf-8")).values():
            if v.get("en") and v.get("zh_cn"):
                by_en.setdefault(_nc(v["en"]), set()).add(v["zh_cn"])
            if v.get("en") and v.get("zh_tw"):
                by_en_tw.setdefault(_nc(v["en"]), set()).add(v["zh_tw"])
        n = k = 0
        for r in out["names"]:
            if not r.get("en"):
                continue
            got = by_en.get(_nc(r["en"]))
            if got and len(got) == 1:
                r["zh_cn"] = got.pop()
                n += 1
            got2 = by_en_tw.get(_nc(r["en"]))
            if got2 and len(got2) == 1:
                r["zh_tw"] = got2.pop()
                if r.get("zh"):
                    r["zh_cross"] = ("ok" if _nc(r["zh_tw"]) == _nc(r["zh"]) else "diff")
                k += 1
        print("地名 zh_cn 注入:", n, "| zh_tw 注入:", k)

    def _fill_zh():
            # ── 地名層簡體補齊（2026-12-10，使用者實測：地圖地名標籤大量維持繁體）──
            # 四個來源，全部「只填缺 zh_cn 的記錄」：
            # ① region 頁六大區（頁面自帶英文名對照，信心最高）
            # ② 手動裁定（g6 簡體名實證，見各條註解）
            # ③ 從 g6 簡體點名抽地區詞（方向前綴對齊＋一致性 ≥80% 且 ≥2 票）
            # ④ POI 從 landmark 層回填（同一英文名、點已有官方簡體）
            filled = 0
            def _fill(en_key, val):
                nonlocal filled
                for r in out["names"]:
                    if r.get("en") and _nc(r["en"]) == en_key and not r.get("zh_cn") and val:
                        r["zh_cn"] = val
                        filled += 1

            regf = ROOT / "data/upstream/gta6map-derived/regions.json"
            if regf.is_file():
                for it in json.loads(regf.read_text(encoding="utf-8")).get("regions", []):
                    _fill(_nc(it["en"]), it["zh_cn"])
            # ② 手動裁定（證據＝gta6map 簡體頁原文）：
            MANUAL_CN = {
                "Kelly County": "凯利郡",        # 南凯莉郡 ×2
                "Mariana County": "马里亚纳郡",   # 马里亚纳小馆
                "Leonida": "雷奥奈达州",          # 雷奥奈达湖／礁岛群
                "Vice-Dale County": "罪恶戴尔郡", # 西（西）罪恶戴尔郡去方向詞
                # Lummox／Leonard 兩郡不填：他們簡體頁大部分保留英文郡名
                # （Lummox County Airfield），無一致簡體證據→留待實機核對。
            }
            for en_key, val in MANUAL_CN.items():
                _fill(_nc(en_key), val)
            # ③ 地區詞抽取
            DIR_EN = {"East": "东", "West": "西", "South": "南", "North": "北",
                      "NE": "东北", "NW": "西北", "SE": "东南", "SW": "西南"}
            need = {}
            for r in out["names"]:
                if (r.get("en") and not r.get("zh_cn")
                        and r.get("kind") in ("county", "water", "district", "neighborhood", "ground", "state")):
                    need.setdefault(_nc(r["en"]), r["en"])
            pairs = {}
            for v in json.loads(g6f.read_text(encoding="utf-8")).values():
                en, zh = v.get("en") or "", v.get("zh_cn") or ""
                if not en or not zh:
                    continue
                for sep_en in (": ", ":", " - "):
                    if sep_en in en:
                        tail_en = en.split(sep_en, 1)[1]
                        break
                else:
                    continue
                for sep_zh in ("：", "・", ":"):
                    if sep_zh in zh:
                        tail_zh = zh.split(sep_zh, 1)[1].strip()
                        break
                else:
                    continue
                for nk, raw_en in need.items():
                    te = tail_en.strip()
                    pref = ""
                    words = te.split()
                    if words and words[0] in DIR_EN:
                        pref = DIR_EN[words[0]]
                        te = " ".join(words[1:])
                    if te == raw_en or (len(raw_en) > 4 and raw_en in te):
                        tok = pref + tail_zh
                        if tok[0] == tok[1] and tok[0] in "东南西北":
                            tok = tok[1:]  # 「西西…」叠字修正
                        if re.search(r"(北部|南部|湖|天线塔|机场|管道|度假村|河畔|大桥|桥)$", tok):
                            continue
                        pairs.setdefault(nk, Counter())[tok] += 1
            for nk, cnt in pairs.items():
                top, votes = cnt.most_common(1)[0]
                if votes >= 2 and votes / sum(cnt.values()) >= 0.8:
                    _fill(nk, top)
            # ④ POI 從 landmark 層回填
            lmf = ROOT / "data/build/landmarks.json"
            if lmf.is_file():
                en2cn = {}
                for r in json.loads(lmf.read_text(encoding="utf-8")).get("places", []):
                    if r.get("zh_cn") and r.get("name_en"):
                        en2cn.setdefault(_nc(r["name_en"]), set()).add(r["zh_cn"])
                for r in out["names"]:
                    if r.get("kind") == "poi" and not r.get("zh_cn") and r.get("en"):
                        got = en2cn.get(_nc(r["en"]))
                        if got and len(got) == 1:
                            r["zh_cn"] = next(iter(got))
                            filled += 1
            print("地名簡體補齊（region／手動／抽取／POI 回填）:", filled)
    _fill_zh()
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")

    lv = Counter(r["level"] for r in recs)
    kd = Counter(r["kind"] for r in recs)
    print(f"地名表：{len(recs)} 筆 → {OUT.relative_to(ROOT)}")
    print("層級分佈:", {k: lv[k] for k in sorted(lv)})
    print("種類分佈:", dict(kd))
    print("丟棄:", dict(dropped))
    print("短名彙併到官方長名:", n_merged, "| 外框擴展點數:", n_grew, "| 同 en 合併:", n_en_merged)
    print("具名場所筆數:", sum(1 for r in recs if r["kind"] == "poi"), "| 場域級 ground:",
          sum(1 for r in recs if r["kind"] == "ground"), "| 次建築丟:", n_sub)
    print("機翻草稿筆數:", sum(1 for r in recs if r["zh_src"] == "mt"))
    na = sum(len(r["anchors"]) for r in recs if r.get("anchors"))
    ndeep = sum(1 for r in recs if r.get("anchors") for z in r.get("azooms", []) if z >= 6)
    print("道路名:", sum(1 for r in recs if r["kind"] in ("street", "road")),
          "筆（其中編號道路", sum(1 for r in recs if r.get("shield")), "條）; 與地區層同名而未收:", n_road_dup,
          "| 拼寫變體合掉:", n_street_var, "| 短路延後到 z7:", n_street_short)
    print("地形名升成場域級（z4 可見）:", sum(1 for r in recs if r.get("terrain")),
          "筆｜場域級 ground 共:", sum(1 for r in recs if r["kind"] == "ground"))
    print(f"沿岸/沿路重複錨點: {sum(1 for r in recs if r.get('anchors'))} 個地名、共 {na} 個额外錨點（其中 z6+ 才出現的深層錨點 {ndeep} 個）"
          f"| 旋轉標籤: {sum(1 for r in recs if r.get('rot'))} 個")
    print("未譯（上游中文名就是英文）:", sum(1 for r in recs if r.get("zh_pending")),
          "→ 優先序已降 15")


if __name__ == "__main__":
    main()
