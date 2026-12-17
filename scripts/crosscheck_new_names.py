#!/usr/bin/env python3
"""新名字的官方譯名對照（只產清單、不改資料）。

上游 `landmarks.json` 會解出新的英文名（把 `?` 變成真名、或新增點）。
這些名字的繁中名要嘛來自官方來源，要嘛保留英文（2026-12-14 裁定：找不到來源保留原文、
不得直譯）。這支腳本把「本輪新解出名字、但仍缺繁中名」的點，對照**已 commit 的官方來源**：

- oplay.cc 衍生層：`data/upstream/oplay-derived/points.json`（欄 `z` ＝遊戲內繁中名）
- gta6map.io 衍生層：`data/upstream/gta6map-derived/locations.json`（`zh_tw`／`zh_cn`）

配對用兩個信號，兩個都過才算 candidate：英文名正規化後相同（或一方包含另一方），
**且**座標距離 ≤ `MAXD`。只靠名字會誤配（上游與 oplay 的一條目對多點，見
doc/multilingual.md 五），所以座標守門是必要的。

產物：`data/audit/new-names-crosscheck.json`
      { id: {name_en, area_en, x, y, oplay_zh, oplay_dist, g6_zh_tw, g6_zh_cn, g6_dist, status} }
status：`official_zh`＝oplays 或 gta6map 兩家之一有繁中名；`none`＝兩家都沒有。

用法：
    python3 scripts/crosscheck_new_names.py            # 對照上一版 commit 的上游（git show HEAD^）
    python3 scripts/crosscheck_new_names.py <舊 landmarks.json 路徑>
本腳本不写 data/build、不改譯名。要採納哪個名字由使用者裁定後再進表。
"""
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/audit/new-names-crosscheck.json"
OPLAY = ROOT / "data/upstream/oplay-derived/points.json"
G6 = ROOT / "data/upstream/gta6map-derived/locations.json"
MAXD = 150.0  # 配對容許的座標距離（遊戲內單位≈公尺）
PLACEHOLDER = re.compile(r"^\?(?:\s*\([A-Za-z]\))?$")


def norm(s):
    """英文名正規化：全形→半形、去变音、小写、只留字母數字與空格。"""
    s = unicodedata.normalize("NFKD", s or "")
    s = s.encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-z0-9]+", " ", s.lower())
    return " ".join(s.split())


def names_compatible(a, b):
    na, nb = norm(a), norm(b)
    if not na or not nb:
        return False
    return na == nb or na in nb or nb in na


def first_seg(title):
    return (title or "").split(",")[0].strip()


def usable(name):
    return bool(name) and not PLACEHOLDER.match(name) and name != "?"


def pair(v):
    return isinstance(v, list) and len(v) == 2 and all(isinstance(x, (int, float)) for x in v)


def dist(a, b):
    return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5


def load_prev_upstream(argv):
    """舊版上游快照：預設取 git 裡**上一次改這份檔之前**的那個版本。
    用 merge 後的 HEAD~1 會拿到同一份新版（升 upstream 與 merge 同輪），所以要先找出
    動過這份檔的 commit 清單，取第二新的那個 blob。
    """
    if len(argv) > 1:
        return json.loads(Path(argv[1]).read_text(encoding="utf-8"))
    r = subprocess.run(
        ["git", "-C", str(ROOT), "log", "--format=%H", "-n", "3", "--",
         "data/upstream/gtadb/landmarks.json"],
        capture_output=True, text=True,
    )
    commits = [c for c in r.stdout.split() if c]
    if len(commits) < 2:
        raise SystemExit("git 歷史裡只有一份 landmarks.json：給舊檔路徑當第一個參數")
    ref = commits[1]
    try:
        blob = subprocess.run(
            ["git", "-C", str(ROOT), "show", f"{ref}:data/upstream/gtadb/landmarks.json"],
            capture_output=True, text=True, check=True,
        ).stdout
    except subprocess.CalledProcessError:
        raise SystemExit(f"取不到 {ref} 的 landmarks.json")
    old = json.loads(blob)
    print(f"上游基準＝{ref[:9]}（{len(old)} 筆）")
    return old


def main():
    prev = load_prev_upstream(sys.argv)
    cur_up = json.loads((ROOT / "data/upstream/gtadb/landmarks.json").read_text(encoding="utf-8"))
    built = {
        p["id"]: p
        for p in json.loads((ROOT / "data/build/landmarks.json").read_text(encoding="utf-8"))["places"]
        if p.get("src") == "gtadb"
    }
    opoints = json.loads(OPLAY.read_text(encoding="utf-8"))
    g6locs = json.loads(G6.read_text(encoding="utf-8"))

    # 候選＝本輪新解出可用名字、但內建產物裡還沒有繁中名的 gtadb 點
    cands = []
    for lid, row in cur_up.items():
        name = first_seg(row[0] if row else "")
        if not usable(name):
            continue
        old = prev.get(lid)
        old_name = first_seg(old[0] if old else "")
        if old is not None and usable(old_name):
            continue
        rec = built.get(lid)
        if rec is None or rec.get("name_zh"):
            continue
        cands.append((lid, rec))
    print(f"本輪新解出名字、仍缺繁中名：{len(cands)} 筆")

    out = {}
    n_off = 0
    for lid, rec in cands:
        xy = (rec.get("x"), rec.get("y"))
        if not (isinstance(xy[0], (int, float)) and isinstance(xy[1], (int, float))):
            xy = None
        ent = {
            "name_en": rec.get("name_en"),
            "area_en": rec.get("area_en"),
            "tags": rec.get("tags") or [],
        }
        best_o = None
        for p in opoints:
            if not names_compatible(p.get("n"), rec.get("name_en")):
                continue
            if xy and dist((p.get("x"), p.get("y")), xy) > MAXD:
                continue
            z = (p.get("z") or "").strip()
            if not z:
                continue
            d = dist((p.get("x"), p.get("y")), xy) if xy else None
            if best_o is None or (d is not None and d < best_o[0]):
                best_o = (d if d is not None else 0.0, p.get("id"), z)
        if best_o:
            ent["oplays"] = {"id": best_o[1], "zh": best_o[2], "dist": round(best_o[0], 1)}

        best_g = None
        for mid, g in g6locs.items():
            if not names_compatible(g.get("en"), rec.get("name_en")):
                continue
            if xy and dist((g.get("x"), g.get("y")), xy) > MAXD:
                continue
            tw = (g.get("zh_tw") or "").strip()
            cn = (g.get("zh_cn") or "").strip()
            if not (tw or cn):
                continue
            d = dist((g.get("x"), g.get("y")), xy) if xy else None
            if best_g is None or (d is not None and d < best_g[0]):
                best_g = (d if d is not None else 0.0, mid, tw, cn)
        if best_g:
            ent["g6map"] = {"mid": best_g[1], "zh_tw": best_g[2], "zh_cn": best_g[3], "dist": round(best_g[0], 1)}

        ent["status"] = "official_zh" if (best_o or best_g) else "none"
        if ent["status"] == "official_zh":
            n_off += 1
        out[lid] = ent

    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "note": "上游新解出的英文名 × 官方來源對照（未採納、供裁定）。來源與守門見 scripts/crosscheck_new_names.py",
        "max_dist": MAXD,
        "count": len(out),
        "with_official_zh": n_off,
        "points": out,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"有官方繁中名 {n_off}／{len(out)} 筆，無官方名 {len(out)-n_off} 筆")
    print(f"寫入 {OUT.relative_to(ROOT)}")
    both = sum(1 for e in out.values() if "oplays" in e and "g6map" in e)
    diff = sum(
        1
        for e in out.values()
        if "oplays" in e and "g6map" in e and e["oplays"]["zh"] != (e["g6map"]["zh_tw"] or e["oplays"]["zh"])
    )
    print(f"兩家都配到 {both} 筆（其中繁中名不同 {diff} 筆，要人工裁）")


if __name__ == "__main__":
    main()
