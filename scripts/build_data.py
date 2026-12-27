#!/usr/bin/env python3
"""把 gtadb.org 的 upstream landmark 資料轉成前端用的正規化資料。

輸入：
  data/upstream/gtadb/landmarks.json   （CC BY 4.0，見 data/upstream/gtadb/MANIFEST.json）

輸出：
  data/build/landmarks.json    前端讀的地點陣列
  data/build/report.json       建置統計與上游欄位的填滿率
  data/build/tags.json         tag 頻率表，供自建分類表時參考

上游每筆是陣列，欄位順序固定。欄位語意見 doc/gtadb-source-notes.md 三。
"""
import difflib
import json
import math
import os
import re
import unicodedata
from pathlib import Path

CJK_RE = re.compile(r"[\u4e00-\u9fff]")


def clean_en_segs(segs):
    """area_en 只留拉丁段：oplay 的 s 欄 1,979 段夾帶簡體／繁體地區名（如
    '海濱銀行(沃森灣)'），繁中地區以 a 欄（area_zh）為準、這裡一律丟。"""
    return [s for s in segs if not CJK_RE.search(s)]

ROOT = Path(__file__).resolve().parent.parent
UPSTREAM = ROOT / "data/upstream/gtadb"
BUILD = ROOT / "data/build"
TRANSLATIONS = ROOT / "data/translations/names-zh.json"
# index-mt-9b 機翻草稿（2026-12-06 批次）：只供機器互證（zh_xmatch），不作名稱依據
TRANSLATIONS_MT9B = ROOT / "data/translations/names-zh-mt9b.json"
# id → 譯名快照（升上游前匯出，見 scripts/export_zh_byid.py）
ZH_BYID = ROOT / "data/translations/zh-byid.json"
ZH_OFFICIAL = ROOT / "data/translations/zh-official-byid.json"
PHOTO_DIR = ROOT / ".cache/gtadb-up/gtadb/map/photos/6"
# oplay 快照：本機 .cache 優先（上游原樣），沒有則退回 repo 內的衍生彙整檔
# （scripts/export_oplay_derived.py 產生；換機器重建不丟 oplay 層，2026-12-06）
OPLAY_CANDIDATES = [
    ROOT / ".cache/oplay/points.json",
    ROOT / "data/upstream/oplay-derived/points.json",
]
OPLAY = next((p for p in OPLAY_CANDIDATES if p.is_file()), OPLAY_CANDIDATES[0])
# 人工核對結果（audit.html 匯出 → scripts/audit_merge.py 併入；我們自己的記錄、入 repo）
AUDIT = ROOT / "data/audit/results.json"
MARK_RESULTS = ROOT / "data/mark/results.json"
MARK_IMG = ROOT / "data/mark/img"  # 使用者提交截圖：進 repo（2026-12-09 裁示）

# oplay 分類 slug → 前端分類鍵（圖示集 CAT_COLOR／CAT_ZH 的鍵）
CAT_OPLAY = {
    "building": "building", "collectible": "collectible", "mission": "mission",
    "crime": "robbery", "food": "food", "transit": "transit", "vehicle": "vehicle",
    "stunt": "stunt", "activity": "leisure", "shop": "shop", "place": "landmark",
    "public": "service", "weapon": "weapon", "property": "building",
}

# Tag 別名整併（2026-12-10）：上游同一物兩種寫法——curiosity（單數、舊資料）與
# curiosities（複數、新 pin 12a297d）；側欄皆譯「奇物」、出現兩個同名 chip。
# 整併到單數 curiosity（寫法較舊、點數較多），chip 變單條「奇物 6」。
# 複數寫法僅 L3844（Halloween House）一點。tags-zh.json 兩個 slug 都保留（無害）。
# racing→race（2026-12-18 升上游 9721278f）：上游新點 L1991 Hot Skidz Go-Carting
# 用 racing、既有競速點用 race；同義，整併到 race（譯名「競賽」）。
# gas-station→gas（2026-12-30）：oplay 玩法點用 gas-station、gtadb 地標用 gas，
# 側欄兩條都譯「加油站」；整併到 gas（gtadb 寫法），chip 變單條。
# 其餘同中文名對（2026-12-30 全站檢查）：oplay 的連字號／單數寫法整併到 gtadb 寫法，
# 側欄只剩一條：car-wash→carwash、mod-shop→modshop、pay-n-spray／paynspray→pay'n'spray、
# street-food→streetfood、tattoo→tattoos、transit→transportation、clothing→clothes、footwear→shoes。
TAG_ALIAS = {"curiosities": "curiosity", "racing": "race", "gas-station": "gas",
             "car-wash": "carwash", "mod-shop": "modshop", "pay-n-spray": "pay'n'spray",
             "paynspray": "pay'n'spray", "street-food": "streetfood", "tattoo": "tattoos",
             "transit": "transportation", "clothing": "clothes", "footwear": "shoes"}

# oplay 顯示名（z 欄）殘留修正 map（id → 修正值）：已知殘留英文普通名詞者
# （oplay 名是暫用對照值、未核對；"sports car" 非遊戲內名稱）。顯式覆蓋、不改上游
# raw snapshot（.cache 優先、derived 為換機 fallback）。
OPLAY_ZH_OVERRIDE = {
    "Bvehicle-spawn-003": "Pfister 跑車（載具刷新點）",
    "L1920": "卡拉加河",  # oplay 點名只有類型字「河」、蓋掉自譯卡拉加河（2026-12-10）
    # oplay 誤譯「泥石流技師」→「幫威曼發動老車」：依據＝oplay 自己的條目頁
    # https://oplay.cc/gta6/c/egg.wyman-car-trouble（名「幫威曼發動老車」、描述與我方條目完全一致：
    # 初星汽車旅館停車場、威曼修車、專注+3%、元交入帳$50）。2026-12-14 使用者裁定；
    # 前值「泥地競速技師」（同日上半輪的語境自創名）作廢。核對仍走 audit 流程、以核對結果為準。
    "Brandom-event-064": "幫威曼發動老車",
    # 2026-12-15 彩蛋交叉核對（/tmp/egg_diffs.csv 6 筆）：只改 1 筆。
    # 先決條件＝該條目是**單點條目**（頁上無刷點標記、唯一「在地圖上看」連結）。
    # 多點條目的標題是整組事件名、不是刷點名，不能用來命名單一刷點（查法與例子
    # 見 TODO.md 2026-12-15 段）。
    # https://oplay.cc/gta6/c/egg.marbelle-hotel —「瑪貝爾飯店的沉默之丘彩蛋」；
    # 單點（0 個刷點標記、唯一連結＝Beaster-egg-010），描述＝後門進廢棄飯店、
    # 一樓保險箱 955214 得名錶，與我方條目指同一事件。前值留英文 Marbelle、
    # 且「彩蛋・」前綴與分類重複。
    "Beaster-egg-010": "瑪貝爾飯店的沉默之丘彩蛋",
    # 不改的 5 筆（見 TODO.md）：egg.sewer-voice（4 個 pin 合一）、
    # egg.tractor-revenge（8 個刷點、連結是目的地豪氏乳品牧場 M1089685）、
    # egg.ufo-abduction（9 個刷點）、money.frampton-bunker 與
    # egg.paul-walker-eclipse（單點、屬譯法取捨）。
}


def strip_zh_artifacts(out):
    """剝掉與 tag 重複的名稱 artifact（2026-12-15 使用者裁定）。

    oplay 的地圖短名把「類型」寫進名稱，我方分類／tag 已經承載同一資訊。
    只在 tag 能佐證該類型時才剝——避免把名稱本體剝掉。回傳改動筆數。

    未動的同型前綴（保險箱・36／造型雜誌・26／直升機坪・33／熱點・36 等）：
    那些的前綴常是名稱本體（例「直升機坪・凱利郡」剝掉只剩郡名），
    需逐組判斷，見 TODO.md。
    """
    n = 0
    for r in out:
        tags = set(r.get("tags") or [])
        name = r.get("name_zh") or ""
        new = name
        if "easter-egg" in tags and new.startswith("彩蛋・"):
            new = new[len("彩蛋・"):]
        if "standout-vehicle" in tags and new.endswith("（與眾不同載具）"):
            new = new[: -len("（與眾不同載具）")]
        if new != name:
            r["name_zh"] = new
            n += 1
    return n


def norm_tags(raw):
    """tag 解析：# 前綴正規化＋別名整併（見 TAG_ALIAS）。

    上游 editor 註解 token（// 前綴，如 //fixme、//pink、//todo）不是分類，
    過濾掉（2026-12-18 升上游 9721278f 時發現：舊資料已漏入 36 種／121 筆，
    新資料更多；這些是上游標記者的工作註記，不該進 chip 與分類過濾）。
    """
    out = []
    for t in (raw or []):
        t = t.lstrip("#")
        if t.startswith("//"):
            continue
        out.append(TAG_ALIAS.get(t, t))
    return out


def apply_oplay(out):
    """併 oplay 點位（2026-12-06 使用者裁定：其名稱與遊戲內官方繁中一致→可用，
    附抽查核對流程；抓取記錄與速率自律見 .cache/oplay/FETCH-NOTES.md）。

    - 既有 id：名稱蓋自建譯並標 zh_src="oplay"；分類／地區繁中補上。
    - 新 id（玩法層：任務／收集品／特技／犯罪搶劫／載具／武器…）：新增記錄。
    """
    if not OPLAY.is_file():
        return 0, 0
    raw = json.loads(OPLAY.read_text(encoding="utf-8"))
    # 上游 raw snapshot 包一層 {"points": [...]}；衍生彙整檔直接是陣列
    pts = raw["points"] if isinstance(raw, dict) else raw
    by_id = {r["id"]: r for r in out}
    merged = added = 0
    for p in pts:
        pid = p.get("id")
        if not pid:
            continue
        zh = (p.get("z") or "").strip()
        area_zh = (p.get("a") or "").strip() or None
        cat = CAT_OPLAY.get(p.get("c"))
        r = by_id.get(pid)
        if r is not None:
            r["cat"] = cat
            r["area_zh"] = area_zh
            if zh:
                # 佔位譯名（未命名XX）不蓋已有 real name 的點（2026-12-18 升上游修正）：
                # oplay 的「未命名」是「oplay 沒有繁中名」、不是「遊戲內無名」；
                # gtadb 已有英文名時應保留英文（等官方譯名走 crosscheck 流程），
                # 否則佔位複核會把該點標成 unnamed、踢出搜尋（實測 504 筆受害，
                # 含本次上游新解出名字的 22 筆）。真unnamed 點的佔位照舊寫入。
                if zh.startswith("未命名") and not r.get("unnamed"):
                    pass
                else:
                    r["name_zh"] = zh
                    r["zh_src"] = "oplay"
            else:
                r.setdefault("zh_src", "self")
            merged += 1
            continue
        name = (p.get("n") or "").strip()
        rec = {
            "id": pid,
            "name_en": name,
            "name_key": norm_key(name),
            "area_en": " / ".join(clean_en_segs(p.get("s") or [])),
            "area_zh": area_zh,
            # oplay 與 gtadb 同一座標空間（in-game），實測 L1 兩者一致
            "x": p.get("x"),
            "y": p.get("y"),
            "tags": norm_tags(p.get("t")),
            "reallife": None,
            "photo_ig": False,
            "photo_rl": False,
            "image_source": None,
            "name_zh": zh or None,
            "zh_src": "oplay" if zh else None,
            "verified": False,
            "cat": cat,
            "src": "oplay",
            "ts": None,
        }
        rec["unnamed"] = not name
        rec["uncertain"] = False
        out.append(rec)
        by_id[pid] = rec
        added += 1
    return merged, added


def apply_zh_carryover(out):
    """按 id 把上一版的譯名掛回去。只填 name_zh 缺的點。

    為什麼需要：譯名 normally 是按 name_en 查表（zh_map）或按 name_key 配對
    （apply_oplay）。上游改了英文名，那些查表就失敗、譯名憑空消失。
    快照由 scripts/export_zh_byid.py 在升上游前匯出。
    已核對過遊戲內名的點（audit）不靠這裡：那是按 id 套的，在上面已經填過。
    回補上的筆數供 report。
    """
    if not ZH_BYID.is_file():
        return 0
    ids = json.loads(ZH_BYID.read_text(encoding="utf-8")).get("ids", {})
    n = 0
    for r in out:
        if r.get("name_zh") or r.get("unnamed"):
            continue
        c = ids.get(r["id"])
        if not c or not (c.get("zh") or "").strip():
            continue
        zh = c["zh"].strip()
        if zh.startswith("未命名"):
            continue  # 佔位譯名不 carryover（與 apply_oplay 同一理由）：
            # 能走到這裡的點已有 real name，保留英文等官方譯名
        r["name_zh"] = zh
        r["zh_src"] = c.get("zh_src") or "carryover"
        if c.get("verified"):
            r["verified"] = True
        n += 1
    return n


def apply_zh_official(out):
    """套採納表（data/translations/zh-official-byid.json）：上游新解出名字的點，
    從官方來源（oplay 層，gta6map 互證）拿到的繁中名。只填 name_zh 缺的點。

    來源鐵律：只用官方來源、不直譯（doc/multilingual.md 五）。這張表由
    scripts/crosscheck_new_names.py 對照後經 scripts/export_zh_official.py 產出。
    名稱仍標 verified：false，走 audit.html 抽查；兩家互證相同的另標 zh_xmatch_official。
    """
    if not ZH_OFFICIAL.is_file():
        return 0
    pts = json.loads(ZH_OFFICIAL.read_text(encoding="utf-8")).get("points", {})
    n = 0
    for r in out:
        if r.get("name_zh") or r.get("unnamed"):
            continue
        c = pts.get(r["id"])
        if not c or not (c.get("zh") or "").strip():
            continue
        r["name_zh"] = c["zh"].strip()
        r["zh_src"] = c.get("src") or "oplay"
        if c.get("cross") == "same":
            r["zh_xmatch_official"] = True
        n += 1
    return n


def apply_audit(out):
    """套人工核對結果（data/audit/results.json，由 audit.html 匯出經
    scripts/audit_merge.py 併入）。語意：
      match            → verified=True（名稱不變）
      mismatch＋新名  → name_zh 蓋成遊戲內名稱、zh_src="game"、verified=True
      mismatch無新名 → zh_mismatch=True（名稱保留但標待重譯）
    沒列在結果裡的點不動。回統計供 report。
    """
    stats = {"match": 0, "mismatch_renamed": 0, "mismatch_blank": 0, "unknown_id": 0}
    if not AUDIT.is_file():
        return stats
    results = json.loads(AUDIT.read_text(encoding="utf-8")).get("results", {})
    by_id = {r["id"]: r for r in out}
    for pid, a in results.items():
        r = by_id.get(pid)
        if r is None:
            stats["unknown_id"] += 1
            continue
        v = (a.get("v") or "").strip()
        newname = (a.get("n") or "").strip()
        if v == "match":
            r["verified"] = True
            stats["match"] += 1
        elif v == "mismatch":
            if newname and newname != r.get("name_zh"):
                r["name_zh"] = newname
                r["zh_src"] = "game"
                r["verified"] = True
                stats["mismatch_renamed"] += 1
            else:
                r["zh_mismatch"] = True
                stats["mismatch_blank"] += 1
    return stats


def apply_mark(out):
    """併入標記層（data/mark/results.json，經 scripts/mark_merge.py 由 mark 模式匯出檔併入）。
    圖檔在 .cache/mark/img/<id>.jpg（不進 repo）；存在時 photo_mark=True。"""
    if not MARK_RESULTS.is_file():
        return 0
    points = json.loads(MARK_RESULTS.read_text(encoding="utf-8")).get("points", [])
    ids = {r["id"] for r in out}
    n = 0
    for p in points:
        if p.get("id") in ids or p.get("x") is None:
            continue
        out.append({
            "id": p["id"],
            "name_en": None,
            "name_key": None,
            "area_en": None,
            "x": p["x"],
            "y": p["y"],
            "tags": [],
            "reallife": None,
            "photo_ig": False,
            "photo_rl": False,
            "photo_mark": (MARK_IMG / f"{p['id']}.jpg").is_file(),
            "image_source": "user-capture",
            "name_zh": p.get("name_zh"),
            "verified": True,
            "src": "mark",
            "cat": p.get("cat"),
            "uncertain": False,
            "ts": None,
        })
        n += 1
    out.sort(key=lambda r: r["id"])
    return n

def norm_cmp(s):
    """比對用正規化：NFKC、去空白標點、只留英數與漢字。"""
    import unicodedata

    s = unicodedata.normalize("NFKC", s or "")
    return "".join(ch for ch in s.lower() if ch.isalnum() or "一" <= ch <= "龥")


def mark_zh_suspect(out, zh_map):
    """機器初篩（只對高品質自譯）：我方 35B 自譯與 oplay 暫用名差異大
    （sim<0.55）→ zh_suspect（兩源真相左、人工裁定清單）。9b 機翻不入此表：
    機翻措辭差異不是有效信號（實測 72% 誤標）。回標記數。"""
    import difflib

    n = 0
    for r in out:
        if r.get("zh_src") != "oplay" or not r.get("name_zh") or not r.get("name_en"):
            continue
        selfzh = zh_map.get(r["name_en"]) or zh_map.get(r["name_en"].rstrip("?").strip())
        if not selfzh:
            continue
        r["zh_sim"] = round(difflib.SequenceMatcher(None, norm_cmp(selfzh), norm_cmp(r["name_zh"])).ratio(), 2)
        if r["zh_sim"] < 0.55:
            r["zh_suspect"] = True
            n += 1
    return n


def mark_zh_xmatch(out, mt_map):
    """機器互證：9b 機翻與 oplay 暫用名高度一致（sim≥0.8）→ zh_xmatch。
    兩條獨立路線給出同一名字＝該名稱較可信（不影響顯示，供核對工具排序用）。"""
    import difflib

    n = 0
    for r in out:
        if r.get("zh_src") != "oplay" or not r.get("name_zh") or not r.get("name_en"):
            continue
        mt = mt_map.get(r["name_en"]) or mt_map.get(r["name_en"].rstrip("?").strip())
        if not mt:
            continue
        sim = difflib.SequenceMatcher(None, norm_cmp(mt), norm_cmp(r["name_zh"])).ratio()
        if sim >= 0.8:
            r["zh_xmatch"] = True
            r.setdefault("zh_sim", round(sim, 2))
            n += 1
    return n


def apply_cat_accept(out, audit_results, min_n=10, min_match=0.95):
    """抽樣驗收推導：某分類的 audit 記錄 ≥min_n 筆且 match 率 ≥min_match
    → 該類其餘 oplay 名標 zh_sampled（視同抽樣通過，卡片不再逐筆標未核對）。
    mismatch（改名或空白）計入失敗率。回通過分類數。"""
    by_cat = {}
    for r in out:
        if r.get("zh_src") == "oplay" and r.get("name_zh") and r.get("cat"):
            by_cat.setdefault(r["cat"], []).append(r)
    passed = []
    for cat, recs in by_cat.items():
        judged = [r for r in recs if r["id"] in audit_results]
        if len(judged) < min_n:
            continue
        good = sum(1 for r in judged if audit_results[r["id"]].get("v") == "match")
        if good / len(judged) >= min_match:
            passed.append(cat)
            for r in recs:
                if r["id"] not in audit_results:
                    r["zh_sampled"] = True
    return len(passed)


def scan_photos():
    """掃 .cache 照片目錄決 photo_ig／photo_rl；目錄不存在則全 False。

    上游檔名 L<id>,ig.jpg／L<id>,rl.jpg。照片不入 repo（gitignore），
    所以旗標在建置時掃本地副本決定；沒掃到就是無圖，卡片不嵌圖。
    """
    ig, rl = set(), set()
    if PHOTO_DIR.is_dir():
        for fn in os.listdir(PHOTO_DIR):
            if fn.endswith(",ig.jpg"):
                ig.add(fn[: -len(",ig.jpg")])
            elif fn.endswith(",rl.jpg"):
                rl.add(fn[: -len(",rl.jpg")])
    return ig, rl

# 上游陣列的欄位序。idx 2、5、7 用途未確認，這裡不用。
F_TITLE = 0
F_COORDS = 1
F_REAL_ADDR = 3
F_REAL_LATLNG = 4
F_TAGS = 6
F_TIMESTAMPS = 8


def split_title(title):
    """上游名稱欄位形如 "Vice Regal, Washington Beach, Vice Beach"。

    第一段是地點名，其餘是地區名。回傳 (name, area)。
    """
    title = (title or "").strip()
    if not title:
        return "", ""
    parts = [p.strip() for p in title.split(",") if p.strip()]
    if not parts:
        return "", ""
    return parts[0], ", ".join(parts[1:])



G6_DERIVED = ROOT / "data/upstream/gta6map-derived"


def _grid(recs):
    """把點放進 64 單位格線，最近鄰查詢 O(1) 格。"""
    g = {}
    for r in recs:
        if r.get("x") is None:
            continue
        g.setdefault((int(r["x"] // 64), int(r["y"] // 64)), []).append(r)
    return g


def _near(grid, x, y, rad):
    best, bd = None, rad + 1.0
    cx, cy = int(x // 64), int(y // 64)
    span = int(rad // 64) + 1
    for dx in range(-span, span + 1):
        for dy in range(-span, span + 1):
            for r in grid.get((cx + dx, cy + dy), ()):
                d = ((r["x"] - x) ** 2 + (r["y"] - y) ** 2) ** 0.5
                if d < bd:
                    best, bd = r, d
    return best



def zh_cross_kind(tw, name_zh, area=""):
    """oplays 繁中 vs gta6map 繁中 的交叉判定（見 apply_g6cn 註解）。
    兩家命名模板不同：gta6map 帶「玩法：本體」前綴、oplays 帶「本體・地區」尾綴。
    先剝模板再比；核心互含＝弱互證 ok_core。"""
    a, b = norm_cmp(tw), norm_cmp(name_zh)
    if a == b:
        return "ok"
    zhchar = lambda x: any("\u4e00" <= c <= "\u9fff" for c in x)
    if not zhchar(a) or not zhchar(b):
        return "na"          # 其中一家保留英文原名
    if b in TAGZH_WORDS or name_zh.startswith("未命名"):
        return "na"          # oplays 以分類詞／佔位名代無名點
    core = re.sub(r"^[^：:]{1,24}[：:]", "", tw)          # 剝 g6 玩法／組名前綴
    coreb = name_zh
    if area and coreb.endswith("・" + area):
        coreb = coreb[: -len(area) - 1]                   # 剝 oplays 地區尾綴
    na_, nb_ = norm_cmp(core), norm_cmp(coreb)
    if na_ == nb_:
        return "ok"
    if min(len(na_), len(nb_)) >= 3 and (na_ in nb_ or nb_ in na_):
        return "ok_core"
    return "diff"


TAGZH_WORDS = set()


def load_tagzh_words():
    f = ROOT / "data/translations/tags-zh.json"
    if f.is_file():
        TAGZH_WORDS.update(json.loads(f.read_text(encoding="utf-8")).values())


def apply_g6cn(out):
    """gta6map id→官方簡體短名 配到我方點，填 rec['zh_cn']（＋rec['g6'] 溯源）。
    配對（2026-12-10 樣板實測 bus-stop 287/287）：
      1) name_en 全等且唯一；2) 同名多筆→座標最近（≤40）；
      3) 同 tag 最近鄰（≤40）；4) 跨 tag 全點≤12 且英文名兼容。
    兩邊座標系相同（gtadb 系，fit 殘差中位數 ~4）。"""
    loc_f = G6_DERIVED / "locations.json"
    if not loc_f.is_file():
        return 0
    g6 = json.loads(loc_f.read_text(encoding="utf-8"))
    by_en = {}
    by_tag = {}
    for r in out:
        if r.get("name_en"):
            by_en.setdefault(norm_cmp(r["name_en"]), []).append(r)
        for t in (r.get("tags") or []):
            by_tag.setdefault(t, []).append(r)
    grid = _grid(out)

    def name_ok(a, b):
        a, b = norm_cmp(a or ""), norm_cmp(b or "")
        return bool(a) and bool(b) and (a == b or a in b or b in a)

    n = 0
    for gid, g in sorted(g6.items()):
        zh = g.get("zh_cn")
        if not zh or not g.get("x"):
            continue
        cands = by_en.get(norm_cmp(g["en"]), [])
        hit = None
        if len(cands) == 1:
            hit = cands[0]
        elif cands:
            c2 = [r for r in cands if r.get("x") is not None]
            if c2:
                hit = min(c2, key=lambda r: ((r["x"] - g["x"]) ** 2 + (r["y"] - g["y"]) ** 2) ** 0.5)
                if ((hit["x"] - g["x"]) ** 2 + (hit["y"] - g["y"]) ** 2) ** 0.5 > 40:
                    hit = None
        if hit is None:
            pool = by_tag.get(g.get("cat") or "")
            if pool:
                bd = 40.1
                for r in pool:
                    if r.get("x") is None:
                        continue
                    d = ((r["x"] - g["x"]) ** 2 + (r["y"] - g["y"]) ** 2) ** 0.5
                    if d < bd:
                        hit, bd = r, d
                if bd > 40:
                    hit = None
                # random-event 名稱守門（2026-12-14 交叉核對）：隨機事件座標是刷點位置、
                # 兩家差距大，同 tag 最近鄰易錯配（實測 Swamp Monster↔Bigfoot Sighting）。
                # 此規則對 random-event 額外要求英文名相容（全等／互含）或相似度 ≥0.5，
                # 否則不配對（不產假 diff）。其他分類維持原樣（bus-stop 287/287 樣板不受影響）。
                if hit is not None and g.get("cat") == "random-event":
                    if not name_ok(hit.get("name_en"), g.get("en")) and difflib.SequenceMatcher(
                        None, norm_cmp(hit.get("name_en")), norm_cmp(g.get("en"))).ratio() < 0.5:
                        hit = None
        if hit is None:
            r2 = _near(grid, g["x"], g["y"], 12)
            if r2 is not None and name_ok(r2.get("name_en"), g["en"]):
                hit = r2
        if hit is not None:
            if not hit.get("zh_cn"):
                hit["zh_cn"] = zh
                hit["g6"] = gid
                n += 1
            tw = g.get("zh_tw")
            if tw:
                hit["zh_tw"] = tw
                # 交叉核對：我方 name_zh（oplays）vs gta6map 繁中——兩家獨立人工整理。
                # ok＝相同互證；diff＝兩邊都是譯名却不符（真疑點，人工優先抽查）；
                # na＝結構性不同（一邊保留英文原名／oplays 用分類詞或佔位名），非錯。
                if hit.get("name_zh"):
                    hit["zh_cross"] = zh_cross_kind(tw, hit["name_zh"], hit.get("area_zh") or "")
    return n


# g6map 真缺口補點（2026-12-10 使用者裁示：補 267 條、排除 random-event）。
# 新 tag → 主分類（前端既有 13 分類鍵；chip 圖示退 catHint，不需新圖示）。
G6_ADD_CAT = {"unique-weapon": "weapon", "ammunition": "weapon"}


def apply_g6_add(out):
    """gta6map 有、我方（gtadb＋oplay）沒有的點新增進 base。
    只補「真缺口」：離任何既有點 >12 單位（≤12 的 1,096 條是同一物的拆條，
    已由 apply_g6cn 配對吸收，不重複加點）。random-event（路上隨機遭遇）
    使用者裁示排除——不是固定地點。名稱：name_zh＝zh_tw（繁）、zh_cn＝簡，
    標 zh_src="gta6map"、verified=False（走既有抽查核對流程）。
    去重：既有點 >12、新點彼此之間也 >12（他們庫內同物拆條不雙收）。"""
    loc_f = G6_DERIVED / "locations.json"
    if not loc_f.is_file():
        return 0
    g6 = json.loads(loc_f.read_text(encoding="utf-8"))
    matched = {r.get("g6") for r in out if r.get("g6")}
    grid = _grid(out)
    added = 0
    for gid, g in sorted(g6.items()):
        if gid in matched or not g.get("x") or not g.get("en"):
            continue
        if g.get("cat") == "random-event":
            continue
        x, y = g["x"], g["y"]
        if _near(grid, x, y, 12) is not None:
            continue  # 我方既有點 12 單位內＝同一物拆條，不重複加點
        tw = g.get("zh_tw")
        cat = g.get("cat") or ""
        rec = {
            "id": "g6-" + gid,
            "name_en": g["en"],
            "name_key": norm_key(g["en"]),
            "area_en": None,
            "area_zh": None,
            "x": x,
            "y": y,
            "tags": [cat] if cat else [],
            "reallife": None,
            "photo_ig": False,
            "photo_rl": False,
            "image_source": None,
            "name_zh": tw or None,
            "zh_cn": g.get("zh_cn"),
            "zh_src": "gta6map" if (tw or g.get("zh_cn")) else None,
            "verified": False,
            "cat": G6_ADD_CAT.get(cat, "collectible"),
            "src": "g6map",
            "ts": None,
        }
        rec["unnamed"] = False
        rec["uncertain"] = False
        out.append(rec)
        grid.setdefault((int(x // 64), int(y // 64)), []).append(rec)
        added += 1
    return added


def apply_g6_add_quests(qd):
    """gta6map 任務清單擴充（2026-12-10 裁示）：我方沒有的支線／日常任務
    （買花／剪頭髮…）補進勾選清單。去重＝正規化繁中名互含（≥3 字），
    渡渡鳥起義！vs 渡渡鳥起義、蘭迪 vs 蘭迪的願望清單 同條不雙收。
    新條 id="g6.<mid>"、type="side"、zh_src="gta6map"、verified=False。
    三語：zh＝繁（zh_tw）、zh_cn＝簡、en 有的帶上（顯示層已有 en 分支）。"""
    mf = G6_DERIVED / "missions.json"
    if not mf.is_file():
        return qd
    g6m = json.loads(mf.read_text(encoding="utf-8"))
    ours = qd.get("quests", [])
    by_tail = {norm_cmp((q.get("id") or "").split(".")[-1]) for q in ours}
    names = [norm_cmp(q.get("zh") or "") for q in ours if q.get("zh")]

    def dup_of(zh, en):
        n = norm_cmp(zh or "") or norm_cmp(en or "")
        if len(n) < 3:
            return False
        for o in names:
            if len(o) >= 3 and (n in o or o in n):
                return True
        return False

    added = 0
    for mid, v in sorted(g6m.items()):
        if norm_cmp(mid) in by_tail or dup_of(v.get("zh_tw"), v.get("en")):
            continue
        q = {"id": "g6." + mid, "zh": v.get("zh_tw"), "char": None,
             "type": "side", "type_code": 2, "zh_src": "gta6map", "verified": False}
        if v.get("zh_cn"):
            q["zh_cn"] = v["zh_cn"]
            q["zh_cn_src"] = "gta6map"
        if v.get("en"):
            q["en"] = v["en"]
        if v.get("zh_tw"):
            q["zh_tw"] = v["zh_tw"]
            q["zh_cross"] = "ok"  # 繁簡同源同條，互證內建
        ours.append(q)
        names.append(norm_cmp(v.get("zh_tw") or ""))
        added += 1
    qd["counts"] = {"total": len(ours),
                    "main": sum(1 for q in ours if q.get("type") == "main"),
                    "side": sum(1 for q in ours if q.get("type") == "side")}
    qd["g6_added"] = added
    return qd


def apply_chapters(qd):
    """章節預填草稿（data/upstream/chapters-draft.json）→ 主線任務 chapter。
    配對＝英文名／id 尾段正規化（去標點撇號）全等；只掛主線，支線不掛。
    草稿標 verified:false，實機核對後定稿。"""
    src = ROOT / "data/upstream/chapters-draft.json"
    if not src.is_file():
        return qd
    draft = json.loads(src.read_text(encoding="utf-8"))
    by_slug = {}
    for m in draft.get("missions", []):
        by_slug.setdefault(norm_cmp(m.get("en")), m)
    n = 0
    for qz in qd.get("quests", []):
        if qz.get("type") != "main":
            continue
        hit = by_slug.get(norm_cmp((qz.get("id") or "").split(".")[-1]))
        if hit is None and qz.get("en"):
            hit = by_slug.get(norm_cmp(qz["en"]))
        if hit is not None:
            qz["chapter"] = hit["chapter"]
            qz["chapter_title"] = hit["chapter_title"]
            qz["chapter_verified"] = False
            n += 1
    qd["chapter_matched"] = n
    return qd


def apply_chapters_add_missing(qd):
    """章節草稿 91 主線中 quests 缺的補進（2026-12-27）：中文名取 gta6map
    missions.json（slug 對應，撇號去），缺則用英文名。id="g6.<slug>"、type main。
    前綴匹配（如 story.clonin-keys 對 Clonin' Keys）則掛章節到既有任務。"""
    import re as _re
    src = ROOT / "data/upstream/chapters-draft.json"
    if not src.is_file():
        return qd
    draft = json.loads(src.read_text(encoding="utf-8"))
    mf = G6_DERIVED / "missions.json"
    g6m = json.loads(mf.read_text(encoding="utf-8")) if mf.is_file() else {}
    def slug(en):
        return _re.sub(r'[^a-z0-9]+', '-', en.lower().replace("'", "")).strip('-')
    existing = qd.get("quests", [])
    tails = {norm_cmp((q.get("id") or "").split(".")[-1]): q for q in existing}
    added = 0
    for m in draft.get("missions", []):
        hit = tails.get(norm_cmp(m.get("en")))
        if hit is not None:
            # 既有任務（apply_g6_add_quests 預設 side 的 g6.*）提升為主線＋掛章節
            hit["chapter"] = m["chapter"]
            hit["chapter_title"] = m["chapter_title"]
            hit["chapter_verified"] = False
            if (hit.get("id") or "").startswith("g6."):
                hit["type"] = "main"
            if not hit.get("en") or hit["en"].isdigit():
                hit["en"] = m.get("en")
            added += 1
            continue
        # 前綴匹配：既有任務尾段是草稿英文名 norm 的前綴（≥5 字）
        hit = None
        for t, q in tails.items():
            if len(t) >= 5 and norm_cmp(m.get("en")).startswith(t):
                hit = q
                break
        if hit is not None:
            hit["chapter"] = m["chapter"]
            hit["chapter_title"] = m["chapter_title"]
            hit["chapter_verified"] = False
            added += 1
            continue
        g = g6m.get(slug(m.get("en")))
        q = {"id": "g6." + slug(m.get("en")), "en": m.get("en"),
             "zh": (g or {}).get("zh_tw") or (g or {}).get("zh") or m.get("en"),
             "type": "main", "type_code": 1, "zh_src": "chapters-draft",
             "verified": False, "chapter": m["chapter"],
             "chapter_title": m["chapter_title"], "chapter_verified": False}
        if g and g.get("zh_cn"):
            q["zh_cn"] = g["zh_cn"]
        if g and g.get("zh_tw"):
            q["zh_tw"] = g["zh_tw"]
        existing.append(q)
        tails[norm_cmp(slug(m.get("en")))] = q
        added += 1
    qd["chapter_added"] = added
    return qd


def apply_g6_missions(qd):
    """gta6map 任務官方簡體名 → quests zh_cn。配對＝id 尾段正規化全等，
    其次英文名正規化包含。配不上留繁體（顯示層退回）。"""
    mf = G6_DERIVED / "missions.json"
    if not mf.is_file():
        return qd
    g6m = json.loads(mf.read_text(encoding="utf-8"))
    by_tail = {}
    for mid, v in g6m.items():
        by_tail.setdefault(norm_cmp(mid), []).append(v)
    by_en = {}
    for mid, v in g6m.items():
        if v.get("en"):
            by_en.setdefault(norm_cmp(v["en"]), v)
    n = 0
    for qz in qd.get("quests", []):
        tail = norm_cmp((qz.get("id") or "").split(".")[-1])
        cands = by_tail.get(tail, [])
        hit = cands[0] if len(cands) == 1 else None
        if hit is None and qz.get("en"):
            hit = by_en.get(norm_cmp(qz["en"]))
        if hit is None and len(tail) >= 5:  # 太短的 id 尾段不做包含配（防誤配）
            for enk, v in by_en.items():
                if len(enk) >= 5 and (tail in enk or enk in tail):
                    hit = v
                    break
        if hit is not None:
            qz["zh_cn"] = hit["zh"]
            qz["zh_cn_src"] = "gta6map"
            if hit.get("zh_tw"):
                qz["zh_tw"] = hit["zh_tw"]
                qz["zh_cross"] = ("ok" if norm_cmp(hit["zh_tw"]) == norm_cmp(qz.get("zh") or "") else "diff")
            n += 1
    return qd


def norm_key(name):
    """把名稱化成可比對的鍵：小寫、去變音、壓縮空白。"""
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    s = s.lower()
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def get(row, idx):
    return row[idx] if len(row) > idx else None


def is_pair(v):
    return isinstance(v, list) and len(v) >= 2 and all(isinstance(x, (int, float)) for x in v[:2])


def main():
    raw = json.loads((UPSTREAM / "landmarks.json").read_text(encoding="utf-8"))
    manifest = json.loads((UPSTREAM / "MANIFEST.json").read_text(encoding="utf-8"))

    out = []
    tag_count = {}
    filled = [0] * 9
    skipped_no_name = 0
    skipped_no_coords = 0

    IG_IDS, RL_IDS = scan_photos()
    for lid, row in raw.items():
        for i in range(min(9, len(row))):
            v = row[i]
            if v not in (None, "", [], {}, 0):
                filled[i] += 1

        name, area = split_title(get(row, F_TITLE))
        coords = get(row, F_COORDS)
        if not name:
            skipped_no_name += 1
        if not is_pair(coords):
            skipped_no_coords += 1

        tags = norm_tags(get(row, F_TAGS))  # 正規化 # 前綴＋別名整併（#airbase 與 airbase 同義）
        for t in tags:
            tag_count[t] = tag_count.get(t, 0) + 1

        real_addr = get(row, F_REAL_ADDR) or ""
        real = get(row, F_REAL_LATLNG)
        reallife = None
        if real_addr or is_pair(real):
            reallife = {
                "addr": real_addr,
                # 上游是 [lat, lng]
                "lat": real[0] if is_pair(real) else None,
                "lng": real[1] if is_pair(real) else None,
            }

        out.append(
            {
                "id": lid,
                "name_en": name,
                "name_key": norm_key(name),
                "area_en": area,
                # 遊戲內座標（gtadb 的 in-game 空間，與 gtabase marker 同域）
                "x": coords[0] if is_pair(coords) else None,
                "y": coords[1] if is_pair(coords) else None,
                "tags": tags,
                "reallife": reallife,
                # 圖檔由 self-host 的 gtadb 照片決定，建置時掃 .cache 照片目錄
                "photo_ig": lid in IG_IDS,
                "photo_rl": lid in RL_IDS,
                "image_source": None,
                # 譯名未經遊戲內核對前一律 false
                "name_zh": None,
                "verified": False,
                "src": "gtadb",
                "ts": get(row, F_TIMESTAMPS),
            }
        )

    out.sort(key=lambda r: r["id"])

    # 名稱清洗（2026-12-06 定案規則）：
    # - 空名或佔位名（'?'、'? (N)'）：unnamed=true、label_en=null。
    #   UI 預設不讓這些點進搜尋／清單，用獨立圖層顯示（去留由使用者決定）。
    # - 結尾帶 '?' 的猜名（'Train Station?'）：uncertain=true，
    #   label 去掉 '?'；核對遊戲內前不轉譯。
    # - 同名群：label_en 加地區成「名稱 (地區)」。
    # - 同名＋同地區（或無地區）仍相撞：標 dup=true，UI 以座標區分，不編流水號。
    PLACEHOLDER = re.compile(r"^\?(?:\s*\([A-Za-z]\))?$")
    groups = {}
    for r in out:
        name = r["name_en"]
        r["unnamed"] = (not name) or bool(PLACEHOLDER.match(name))
        r["uncertain"] = (not r["unnamed"]) and name.endswith("?")
        if not r["unnamed"]:
            groups.setdefault(r["name_en"], []).append(r)
    unnamed = 0
    for r in out:
        if r["unnamed"]:
            unnamed += 1
            r["label_en"] = None
            r["dup"] = False
            continue
        base = r["name_en"].rstrip("?").strip() if r["uncertain"] else r["name_en"]
        r["dup"] = len(groups[r["name_en"]]) > 1
        r["label_en"] = (
            f"{base} ({r['area_en']})" if r["dup"] and r["area_en"] else base
        )
    label_groups = {}
    for r in out:
        if r["label_en"]:
            label_groups.setdefault(r["label_en"], []).append(r["id"])
    label_collisions = {k: v for k, v in label_groups.items() if len(v) > 1}

    # 草稿譯名（2026-12-06，Index-Translate）：只填 name_zh；verified 保持 false，
    # 直到使用者對遊戲內繁中 UI 逐筆核對。猜名（結尾 ?）先剝 ? 再查表。
    zh_map = {}
    if TRANSLATIONS.exists():
        zh_map = json.loads(TRANSLATIONS.read_text(encoding="utf-8")).get("translations", {})
    with_zh = 0
    for r in out:
        zh = zh_map.get(r["name_en"]) or zh_map.get(r["name_en"].rstrip("?").strip())
        if zh:
            r["name_zh"] = zh
            with_zh += 1

    # oplay 併入放在自建譯之後：oplay 名稱蓋草稿譯（使用者裁定）
    oplay_merged, oplay_added = apply_oplay(out)
    # 上游改名會弄丟按 name_en／name_key 查到的譯名：按 id 補回。
    # 必在 apply_oplay 之後（oplay 配對到的名字優先）、在佔位中文名複核之前。
    n_official = apply_zh_official(out)
    n_carry = apply_zh_carryover(out)
    if n_carry:
        print(f"zh carryover by id: {n_carry}")
    # oplay 顯示名 artifact 修正（見 OPLAY_ZH_OVERRIDE；置於 audit 前——audit 若核對過遊戲內名則 audit 優先）
    for r in out:
        ov = OPLAY_ZH_OVERRIDE.get(r["id"])
        if ov:
            r["name_zh"] = ov
            r["zh_src"] = "self"
    n_art = strip_zh_artifacts(out)
    print(f"name artifacts stripped: {n_art}")
    # 人工核對結果套用於所有名稱之上（最高權威：遊戲內名稱親手確認過）
    audit_stats = apply_audit(out)
    n_mark = apply_mark(out)
    print(f"mark points merged: {n_mark}")
    # 機器初篩（zh_suspect，只對高品質自譯）＋機器互證（zh_xmatch）＋抽樣驗收推導（zh_sampled）
    n_suspect = mark_zh_suspect(out, zh_map)
    mt9b = {}
    if TRANSLATIONS_MT9B.exists():
        mt9b = json.loads(TRANSLATIONS_MT9B.read_text(encoding="utf-8")).get("translations", {})
    n_xmatch = mark_zh_xmatch(out, {**mt9b, **zh_map})  # 高品質表優先於 9b
    try:
        audit_results = json.loads(AUDIT.read_text(encoding="utf-8")).get("results", {}) if AUDIT.is_file() else {}
    except Exception:
        audit_results = {}
    n_cat_accept = apply_cat_accept(out, audit_results)
    load_tagzh_words()
    n_g6 = apply_g6cn(out)  # gta6map 官方簡體名層（S6c，來源見 derived MANIFEST）
    # 兩家獨立繁中整理不符（gta6map zh_cross=diff）也是有效疑點信號：
    # 併入 audit ⚠ 清單（結構性差異已在 zh_cross_kind 排除）。
    # 必須在 apply_g6cn 之後跑——zh_cross 由該函式首次寫入；先前置於其前、
    # 永遠看不到值（zh_cross_diff_added 恒 0、通道死），2026-12-14 移位修正。
    n_g6diff = 0
    for r in out:
        if r.get("zh_cross") == "diff" and not r.get("zh_suspect"):
            r["zh_suspect"] = True
            n_g6diff += 1
    n_g6add = apply_g6_add(out)  # 真缺口補點（2026-12-10 裁示，排除 random-event）
    # 佔位中文名複核（2026-12-09）：name_zh 以「未命名」開頭＝佔位譯名（oplay 帶來），
    # 視同 unnamed（顯示層走未命名規則：不進搜索／清單標 [未命名] id）。
    # 必须在 apply_oplay 之後跑（name_zh 那時才填進來）。
    n_zhph = 0
    for r in out:
        if (r.get("name_zh") or "").startswith("未命名") and not r["unnamed"]:
            r["unnamed"] = True
            n_zhph += 1
    # 細地區繁中草稿（2026-12-09）：只填 area_zh 缺的點（避免與既有 141 地區衝突）；
    # 草稿檔＝data/translations/area-zh.json（機翻＋Normalization、未核對）。
    AREA_ZH_DRAFT = ROOT / "data/translations/area-zh.json"
    if AREA_ZH_DRAFT.exists():
        amap = json.loads(AREA_ZH_DRAFT.read_text(encoding="utf-8")).get("translations", {})
        n_fine = 0
        for r in out:
            if r.get("area_zh") or not r.get("area_en"):
                continue
            z = amap.get(r["area_en"])
            if z:
                r["area_zh_fine"] = z
                n_fine += 1
    # tag 衛生（2026-12-09）：oplay 把部分機場標 train-station（其資料瑕疵），
    # chip 取首 tag 會讓機場顯示「火車站」——共存時移掉 train-station。
    n_tagfix = 0
    for r in out:
        tags = r.get("tags") or []
        if "airport" in tags and "train-station" in tags:
            r["tags"] = [t for t in tags if t != "train-station"]
            n_tagfix += 1
    # 同址連結（2026-12-30）：oplay 玩法點與 gtadb 地標常是同一間店的兩種記錄
    # （距離 ≤15 單位、共用 tag、品牌 token 重疊且地區對上，或名稱完全相同）。
    # 距離單獨不足以證明同址（購物街相鄰店也 <15），故只掛 A 級：
    # 品牌＋地區雙證據，或名稱完全相同；其餘維持獨立。
    _generic = {"gas", "station", "oil", "mart", "fuel", "petroleum", "petrol",
                "gasoline", "the", "and", "&", "!", "247", "24/7", "24",
                "shop", "store", "restaurant", "cafe", "bar", "market", "mini", "express"}
    def _brand_tokens(name):
        return {t.lower() for t in re.split(r"[^A-Za-z0-9]", name or "")
                if t and t.lower() not in _generic and len(t) > 1}
    def _norm_name(name):
        return re.sub(r"[^A-Za-z0-9]", "", name or "").lower()
    _gt = [r for r in out if r.get("src") == "gtadb" and r.get("x") is not None and r.get("y") is not None]
    _op = [r for r in out if r.get("src") == "oplay" and r.get("x") is not None and r.get("y") is not None]
    n_same = 0
    for b in _op:
        _cand = [r for r in _gt if set(r.get("tags") or []) & set(b.get("tags") or [])]
        if not _cand:
            continue
        a = min(_cand, key=lambda r: math.hypot(r["x"] - b["x"], r["y"] - b["y"]))
        if math.hypot(a["x"] - b["x"], a["y"] - b["y"]) > 15:
            continue
        _area = (a.get("area_en") or "").split(",")[0].strip().lower()
        _suffix = (b.get("name_en") or "").split("-")[-1].strip().lower()
        _area_match = bool(_area and _area == _suffix)
        _brand_match = bool(_brand_tokens(a.get("name_en")) & _brand_tokens(b.get("name_en")))
        if (_brand_match and _area_match) or _norm_name(a.get("name_en")) == _norm_name(b.get("name_en")):
            a["same_site"] = b["id"]
            b["same_site"] = a["id"]
            n_same += 1
    print(f"same_site: {n_same} pairs (A-tier)")
    out.sort(key=lambda r: r["id"])

    BUILD.mkdir(parents=True, exist_ok=True)

    (BUILD / "landmarks.json").write_text(
        json.dumps(
            {
                "attribution": manifest["attribution"],
                "license": manifest["license"],
                "upstream": {
                    "repo": manifest["source"],
                    "path": manifest["path"],
                    "commit": manifest["upstream_commit"],
                    "commit_date": manifest["upstream_commit_date"],
                },
                "crs": "gtadb-in-game",
                "count": len(out),
                "places": out,
            },
            ensure_ascii=False,
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )

    (BUILD / "tags.json").write_text(
        json.dumps(
            sorted(tag_count.items(), key=lambda kv: (-kv[1], kv[0])),
            ensure_ascii=False,
            indent=1,
        ),
        encoding="utf-8",
    )

    # 標籤繁中譯名（自建譯）原封不動複製；前端缺項退回英文原文
    (BUILD / "tags-zh.json").write_text(
        (ROOT / "data/translations/tags-zh.json").read_text(encoding="utf-8"),
        encoding="utf-8",
    )
    (BUILD / "tags-zhcn.json").write_text(
        (ROOT / "data/translations/tags-zhcn.json").read_text(encoding="utf-8"),
        encoding="utf-8",
    )

    # 任務清單（主線／支線）直通：oplay-derived/quests.json → build/quests.json
    quests_src = ROOT / "data/upstream/oplay-derived/quests.json"
    if quests_src.is_file():
        qd = json.loads(quests_src.read_text(encoding="utf-8"))
        qd = apply_g6_missions(qd)
        qd = apply_g6_add_quests(qd)
        qd = apply_chapters(qd)
        qd = apply_chapters_add_missing(qd)
        (BUILD / "quests.json").write_text(json.dumps(qd, ensure_ascii=False), encoding="utf-8")

    dup = {}
    for r in out:
        if r["name_key"]:
            dup.setdefault(r["name_key"], []).append(r["id"])
    dup_groups = {k: v for k, v in dup.items() if len(v) > 1}

    report = {
        "upstream_records": len(raw),
        "built_records": len(out),
        "no_name": skipped_no_name,
        "no_in_game_coords": skipped_no_coords,
        "has_area": sum(1 for r in out if r["area_en"]),
        "has_reallife": sum(1 for r in out if r["reallife"]),
        "has_tags": sum(1 for r in out if r["tags"]),
        "distinct_tags": len(tag_count),
        "duplicate_name_groups": len(dup_groups),
        "largest_duplicate": sorted(dup_groups.items(), key=lambda kv: -len(kv[1]))[:5],
        "unnamed": unnamed,
        "name_zh_draft": with_zh,
        "oplay_merged": oplay_merged,
        "oplay_added": oplay_added,
        "oplay_source": str(OPLAY.relative_to(ROOT)) if OPLAY.is_file() else None,
        "audit": audit_stats,
        "zh_suspect": n_suspect,
        "zh_cross_diff_added": n_g6diff,
        "g6_added_points": n_g6add,
        "zh_xmatch": n_xmatch,
        "zh_carryover": n_carry,
        "zh_official": n_official,
        "zh_sampled_cats": n_cat_accept,
        "with_cat": sum(1 for r in out if r.get("cat")),
        "uncertain": sum(1 for r in out if r["uncertain"]),
        "label_collisions": len(label_collisions),
        "largest_label_collision": sorted(
            label_collisions.items(), key=lambda kv: -len(kv[1])
        )[:3],
        "upstream_field_fill": {str(i): filled[i] for i in range(9)},
    }
    (BUILD / "report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
