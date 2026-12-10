#!/usr/bin/env python3
"""從 .cache/oplay/gta6_map.html 萃取主線／支線任務清單（繁中名稱）→
data/upstream/oplay-derived/quests.json（入 repo）。

來源：oplay.cc map 頁內嵌的名稱地圖（"story.x":["繁中名",0,0,"角色",type]）。
名稱＝暫用對照值（zh_src oplay、未核對），核對流程同其他 oplay 衍生層。
章節分組：v1 缺口（oplay 端點未取得），先以主線／支線分組。
"""
import html
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / ".cache/oplay/gta6_map.html"
OUT = ROOT / "data/upstream/oplay-derived/quests.json"

PAT = re.compile(r'"((?:story|mission)\.[a-z0-9-]+)":\["([^"]*)",(\d+),(\d+),"([^"]*)",(\d+)\]')


def main():
    text = html.unescape(SRC.read_text(encoding="utf-8"))
    quests = []
    for m in PAT.finditer(text):
        qid, zh, _a, _b, char, typ = m.groups()
        quests.append({
            "id": qid,
            "zh": zh,
            "char": char or None,
            "type": "main" if qid.startswith("story.") else "side",
            "type_code": int(typ),
            "zh_src": "oplay",
            "verified": False,
        })
    payload = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "source": "oplay.cc/gta6/map (embedded name map)",
        "counts": {"main": sum(1 for q in quests if q["type"] == "main"),
                   "side": sum(1 for q in quests if q["type"] == "side")},
        "quests": quests,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(payload["counts"], ensure_ascii=False))


if __name__ == "__main__":
    main()
