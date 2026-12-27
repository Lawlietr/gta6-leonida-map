#!/usr/bin/env python3
"""從 .cache/redbull/gtascoop-missions.html 萃取 91 主線任務編號＋英文名
→ data/upstream/chapters-draft.json（入 repo，預填草稿）。

章節歸屬＝共識章界：1–22 第一章、23–33 第二章、34–59 第三章、
60–84 第四章、85–91 第五章（Red Bull／Game8／gta.wiki 分章一致；
wiki 多算的 Pool Day／Blood Sweat and Gear／Honest Abe 不入主線）。
只取任務名與章節兩種事實，不抄文案。標 verified:false，實機核對後定稿。
"""
import html
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / ".cache/redbull/gtascoop-missions.html"
OUT = ROOT / "data/upstream/chapters-draft.json"

CHAPTERS = [(1, 22, 1, "Just Like Paradise"), (23, 33, 2, "Paradise Lost"),
            (34, 59, 3, "TADM, welcome to Vice City"), (60, 84, 4, "Vice City, Baby"),
            (85, 91, 5, "Top of the World, Ma")]


def main():
    text = html.unescape(re.sub(r'<[^>]+>', '\n', SRC.read_text(encoding='utf-8', errors='replace')))
    lines = [l.strip() for l in text.splitlines() if l.strip()]
    missions = []
    for i, line in enumerate(lines):
        m = re.match(r'Mission (\d+)', line)
        if m and i + 1 < len(lines):
            num = int(m.group(1))
            en = lines[i + 1]
            ch = next((c for c in CHAPTERS if c[0] <= num <= c[1]), None)
            if ch:
                missions.append({"num": num, "en": en, "chapter": ch[2],
                                 "chapter_title": ch[3], "verified": False})
    payload = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "source": "gtascoop.com/guides/gta-6-missions-list (任務名＋章節事實）",
        "counts": {"total": len(missions),
                   **{f"chapter_{c[2]}": sum(1 for x in missions if x["chapter"] == c[2])
                      for c in CHAPTERS}},
        "missions": missions,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding='utf-8')
    print(json.dumps(payload["counts"], ensure_ascii=False))


if __name__ == "__main__":
    main()
