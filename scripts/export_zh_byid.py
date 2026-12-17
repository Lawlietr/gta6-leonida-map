#!/usr/bin/env python3
"""匯出「id → 繁中譯名」快照到 data/translations/zh-byid.json。

為什麼要這份表：譯名 Normally 是按 name_en 查表（build_data.py 的 zh_map、
apply_oplay 的 name_key 配對）。上游改了英文名時，那些點的查表就會失敗、
譯名就這樣消失。2026-12-17 上游一次改了 252 筆名稱，其中 50 筆會這樣丟名。

本腳本在每次升上游前跑一次，把當時建好的譯名按 id 存下來。
build_data.py 的 apply_zh_carryover 之後按 id 掛回去，不受改名影響。

用法：
    python3 scripts/export_zh_byid.py            # 從 data/build/landmarks.json 匯出
換上游版之前先跑這一支，再跑 scripts/fetch_upstream.sh --latest。
升完重建後可以再跑一次，讓表跟著最新一版更新。
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data/build/landmarks.json"
OUT = ROOT / "data/translations/zh-byid.json"

FIELDS = ("zh_src", "verified")


def main():
    data = json.loads(SRC.read_text(encoding="utf-8"))
    places = data.get("places") or []
    out = {}
    for p in places:
        zh = (p.get("name_zh") or "").strip()
        pid = p.get("id")
        if not pid or not zh:
            continue
        row = {"zh": zh, "name_en": p.get("name_en") or ""}
        for f in FIELDS:
            if p.get(f):
                row[f] = p[f]
        out[pid] = row

    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "note": "id → 繁中譯名快照。升上游前匯出，讓改名不丟譯名"
        "（見 build_data.apply_zh_carryover 與 doc/multilingual.md）。",
        "source_build": "data/build/landmarks.json",
        "upstream": data.get("upstream"),
        "count": len(out),
        "ids": out,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(out)} 筆（places {len(places)}）")


if __name__ == "__main__":
    main()
