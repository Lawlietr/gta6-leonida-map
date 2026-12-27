#!/usr/bin/env python3
"""g6 未配對 random-event 對照清單（2026-12-31）。

純本地、零請求：重跑 xcheck_random_events.py 的配對邏輯（英文全等／互含、
最近鄰 ≤40、名稱守門 sim≥0.5），對 70 筆 g6 未配對逐筆診斷原因：
  - name_guard：最近鄰 ≤40，但英文名不相容且相似度 <0.5（守門擋下，可能是
    近點不是同一事件，或兩家刷點座標不同）；
  - nearest_gt40：最近鄰 >40（無近點：我方缺點，或座標差距大）；
  - exact_en_gt40：英文全等候選存在，但最近的也 >40；
  - used：最近鄰 ≤40 且名稱相容，但已被前面 g6 配走。
輸出 data/audit/g6-random-unmatched.json（入 repo）與
data/audit/g6-random-unmatched.md（人類可讀，同一診斷）。
用法：python3 scripts/g6_random_unmatched.py（先跑 build_data.py 與
xcheck_random_events.py）。
"""
import difflib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from build_data import norm_cmp

BUILD = ROOT / "data/build/landmarks.json"
G6 = ROOT / "data/upstream/gta6map-derived/locations.json"
OUT_JSON = ROOT / "data/audit/g6-random-unmatched.json"
OUT_MD = ROOT / "data/audit/g6-random-unmatched.md"


def dist(r, g):
    if r.get("x") is None or g.get("x") is None:
        return None
    return ((r["x"] - g["x"]) ** 2 + (r["y"] - g["y"]) ** 2) ** 0.5


def name_ok(a, b):
    a, b = norm_cmp(a or ""), norm_cmp(b or "")
    return bool(a) and bool(b) and (a == b or a in b or b in a)


def sim(a, b):
    return difflib.SequenceMatcher(None, norm_cmp(a or ""), norm_cmp(b or "")).ratio()


def nearest(ours, g, used):
    c = [(dist(r, g), r) for r in ours if r["id"] not in used and dist(r, g) is not None]
    return min(c, key=lambda t: t[0]) if c else (None, None)


def main() -> int:
    places = json.loads(BUILD.read_text(encoding="utf-8"))["places"]
    g6 = json.loads(G6.read_text(encoding="utf-8"))
    ours = [r for r in places if "random-event" in (r.get("tags") or [])]
    gre = {gid: g for gid, g in g6.items() if g.get("cat") == "random-event"}
    by_en = {}
    for r in ours:
        if r.get("name_en"):
            by_en.setdefault(norm_cmp(r["name_en"]), []).append(r)

    used = set()
    rows = []
    for gid, g in sorted(gre.items()):
        hit = None
        cands = [r for r in by_en.get(norm_cmp(g.get("en") or ""), []) if r["id"] not in used]
        if len(cands) == 1:
            hit = cands[0]
        elif cands:
            c2 = [(r, dist(r, g)) for r in cands if dist(r, g) is not None]
            if c2:
                r, d = min(c2, key=lambda t: t[1])
                hit = r if d <= 40 else None
        if hit is None:
            d, r = nearest(ours, g, used)
            if r is not None and d <= 40 and (name_ok(r.get("name_en"), g.get("en")) or sim(r.get("name_en"), g.get("en")) >= 0.5):
                hit = r
        if hit is not None:
            used.add(hit["id"])
            continue
        # 未配對：診斷（用未用池的最近鄰）
        d, r = nearest(ours, g, used)
        exact = [x for x in by_en.get(norm_cmp(g.get("en") or ""), []) if x["id"] not in used]
        if r is None:
            reason, nd = "no_candidate", None
        elif d <= 40 and (name_ok(r.get("name_en"), g.get("en")) or sim(r.get("name_en"), g.get("en")) >= 0.5):
            reason, nd = "used", d  # 最近鄰相容卻未配：說明配對邏輯已在前面用掉它
        elif exact and min(dist(x, g) for x in exact if dist(x, g) is not None) > 40:
            reason, nd = "exact_en_gt40", d
        elif d <= 40:
            reason, nd = "name_guard", d
        else:
            reason, nd = "nearest_gt40", d
        exact_nearest = None
        if exact:
            ex = min(exact, key=lambda x: dist(x, g))
            exact_nearest = {"id": ex["id"], "en": ex.get("name_en"),
                             "d": round(dist(ex, g), 1) if dist(ex, g) is not None else None}
        rows.append({
            "g6_id": gid, "en": g.get("en"), "zh_tw": g.get("zh_tw"),
            "x": g.get("x"), "y": g.get("y"), "reason": reason,
            "nearest": None if r is None else {
                "id": r["id"], "en": r.get("name_en"), "zh": r.get("name_zh"),
                "d": round(d, 1), "sim": round(sim(r.get("name_en"), g.get("en")), 2),
                "name_ok": name_ok(r.get("name_en"), g.get("en")),
            },
            "exact_nearest": exact_nearest,
        })

    from collections import Counter
    counts = Counter(r["reason"] for r in rows)
    out = {
        "kind": "g6-random-unmatched",
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "sources": {"ours": "data/build/landmarks.json", "g6": "data/upstream/gta6map-derived/locations.json"},
        "counts": dict(counts), "total": len(rows), "rows": rows,
    }
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    lines = ["# g6 未配對 random-event 對照清單", "",
             f"共 {len(rows)} 筆：{dict(counts)}。", "",
             "| g6_id | 英文名 | zh_tw | 原因 | 最近鄰 |",
             "|---|---|---|---|---|"]
    for r in rows:
        n = r["nearest"]
        ns = f"{n['id']}（{n['en']}，d={n['d']}，sim={n['sim']}）" if n else "無"
        lines.append(f"| {r['g6_id']} | {r['en']} | {r['zh_tw']} | {r['reason']} | {ns} |")
    OUT_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"unmatched {len(rows)}: {dict(counts)}")
    print(f"→ {OUT_JSON.relative_to(ROOT)} / {OUT_MD.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
