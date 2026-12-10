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
import json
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
TAG_ALIAS = {"curiosities": "curiosity"}

# oplay 顯示名（z 欄）殘留修正 map（id → 修正值）：已知殘留英文普通名詞者
# （oplay 名是暫用對照值、未核對；"sports car" 非遊戲內名稱）。顯式覆蓋、不改上游
# raw snapshot（.cache 優先、derived 為換機 fallback）。
OPLAY_ZH_OVERRIDE = {
    "Bvehicle-spawn-003": "Pfister 跑車（載具刷新點）",
    "L1920": "卡拉加河",  # oplay 點名只有類型字「河」、蓋掉自譯卡拉加河（2026-12-10）
}


def norm_tags(raw):
    """tag 解析：# 前綴正規化＋別名整併（見 TAG_ALIAS）。"""
    out = []
    for t in (raw or []):
        t = t.lstrip("#")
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
    # oplay 顯示名 artifact 修正（見 OPLAY_ZH_OVERRIDE；置於 audit 前——audit 若核對過遊戲內名則 audit 優先）
    for r in out:
        ov = OPLAY_ZH_OVERRIDE.get(r["id"])
        if ov:
            r["name_zh"] = ov
            r["zh_src"] = "self"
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
        (BUILD / "quests.json").write_text(quests_src.read_text(encoding="utf-8"), encoding="utf-8")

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
        "zh_xmatch": n_xmatch,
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
