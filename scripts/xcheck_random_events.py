#!/usr/bin/env python3
"""隨機事件名稱交叉核對（2026-12-14 使用者裁定：gta6map zh-TW 當交叉參照）。

純本地、零請求：讀 data/build/landmarks.json（我方 random-event 點，名稱來自
oplay 暫用層）與 data/upstream/gta6map-derived/locations.json（cat=random-event，
115 條、含 zh_tw 繁中名），配对後比對兩家繁中名，產「不符」清單。

配對規則（與 build_data.apply_g6cn 對 random-event 的守門一致）：
  1) 英文名全等／互含且唯一 → 配（距離不限）；同名多筆 → 最近（≤40）；
  2) 同 tag 最近鄰 ≤40，且英文名相容（全等／互含）或相似度 ≥0.5——隨機事件
     座標是刷點位置、兩家差距大，無名稱守門會錯配（實測 Swamp Monster↔Bigfoot Sighting）。

判定：我方 name_zh 與 g6 zh_tw 相同→match；我方名是佔位（空／「隨機事件」）
→placeholder（g6 有名、audit 可採用的候選）；兩邊都有名且不同→diff；
g6 無 zh_tw→na。輸出 data/audit/random-events-crosscheck.json（我們自己的記錄、入 repo）。

用法：python3 scripts/xcheck_random_events.py（先跑 build_data.py 再跑本script）
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from build_data import norm_cmp  # 共用正規化，判定口徑一致

import difflib

BUILD = ROOT / "data/build/landmarks.json"
G6 = ROOT / "data/upstream/gta6map-derived/locations.json"
OUT = ROOT / "data/audit/random-events-crosscheck.json"


def is_placeholder(zh):
    return (not zh) or zh.startswith("未命名") or zh.strip() == "隨機事件"


def main() -> int:
    places = json.loads(BUILD.read_text(encoding="utf-8"))["places"]
    g6 = json.loads(G6.read_text(encoding="utf-8"))
    ours = [r for r in places if "random-event" in (r.get("tags") or [])]
    gre = {gid: g for gid, g in g6.items() if g.get("cat") == "random-event"}

    by_en = {}
    for r in ours:
        if r.get("name_en"):
            by_en.setdefault(norm_cmp(r["name_en"]), []).append(r)

    def dist(r, g):
        if r.get("x") is None or g.get("x") is None:
            return None
        return ((r["x"] - g["x"]) ** 2 + (r["y"] - g["y"]) ** 2) ** 0.5

    pairs, g6_unmatched = [], []
    used = set()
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
            c2 = [(r, dist(r, g)) for r in ours
                  if r["id"] not in used and dist(r, g) is not None and dist(r, g) <= 40]
            if c2:
                r, d = min(c2, key=lambda t: t[1])
                ok = (lambda a, b: bool(a) and bool(b) and (a == b or a in b or b in a))(
                    norm_cmp(r.get("name_en") or ""), norm_cmp(g.get("en") or ""))
                sim = difflib.SequenceMatcher(
                    None, norm_cmp(r.get("name_en") or ""), norm_cmp(g.get("en") or "")).ratio()
                if ok or sim >= 0.5:
                    hit = r
        if hit is None:
            g6_unmatched.append({"g6_id": gid, "en": g.get("en"), "zh_tw": g.get("zh_tw")})
            continue
        used.add(hit["id"])
        zh_ours = hit.get("name_zh") or ""
        zh_g6 = g.get("zh_tw") or ""
        if not zh_g6:
            status = "na"
        elif is_placeholder(zh_ours):
            status = "placeholder"
        elif zh_ours == zh_g6:
            status = "match"
        else:
            status = "diff"
        pairs.append({
            "id": hit["id"], "en": hit.get("name_en"), "zh": zh_ours,
            "g6_id": gid, "g6_en": g.get("en"), "zh_tw": zh_g6,
            "d": round(dist(hit, g), 1) if dist(hit, g) is not None else None,
            "sim": round(difflib.SequenceMatcher(
                None, norm_cmp(hit.get("name_en") or ""), norm_cmp(g.get("en") or "")).ratio(), 2),
            "status": status,
        })

    st = lambda s: [p for p in pairs if p["status"] == s]
    counts = {
        "ours": len(ours), "g6": len(gre), "paired": len(pairs),
        "match": len(st("match")), "diff": len(st("diff")),
        "placeholder": len(st("placeholder")), "na": len(st("na")),
        "ours_unpaired": len(ours) - len(pairs), "g6_unmatched": len(g6_unmatched),
    }
    out = {
        "kind": "random-events-crosscheck",
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "sources": {
            "ours": "data/build/landmarks.json（random-event tag；名稱＝oplay 暫用層）",
            "g6": "data/upstream/gta6map-derived/locations.json（cat=random-event，zh_tw 繁中）",
        },
        "counts": counts,
        "pairs": pairs,
        "g6_unmatched": g6_unmatched,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")

    print(f"paired {counts['paired']}/{counts['g6']}（我方 {counts['ours']}、未配 {counts['ours_unpaired']}）")
    print(f"match={counts['match']} diff={counts['diff']} placeholder={counts['placeholder']} na={counts['na']}")
    for p in st("diff")[:15]:
        print(f"  DIFF {p['id'][:24]:<26} {str(p['zh'])[:14]:<16}| {str(p['zh_tw'])[:16]:<18}| {p['en'][:24]} vs {p['g6_en'][:24]}")
    for p in st("placeholder")[:8]:
        print(f"  PLACE {p['id'][:24]:<26} （我方佔位）g6: {p['zh_tw']}")
    print(f"→ {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())