#!/usr/bin/env python3
"""把 audit.html 匯出的核對代碼併入 data/audit/results.json。

用法：
  scripts/audit_merge.py 代碼檔案        # 代碼（base64）存成檔案
  pbpaste | scripts/audit_merge.py -     # 從剪貼簿／stdin

語意：逐 id「at 較新者勝」。結果檔是我们自己的核對記錄、入 repo；
build_data.py 讀它套 verified／名稱蓋掉（語意見 build_data.apply_audit）。
"""
import base64
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data/audit/results.json"


def djb2(s: str) -> int:
    h = 5381
    for ch in s:
        h = ((h << 5) + h + ord(ch)) & 0xFFFFFFFF
    return h


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    arg = sys.argv[1]
    code = sys.stdin.read() if arg == "-" else Path(arg).read_text(encoding="utf-8")
    code = code.strip()
    try:
        snap = json.loads(base64.b64decode(code).decode("utf-8"))
    except Exception as e:
        print(f"解碼失敗：{e}")
        return 1
    if snap.get("kind") != "audit" or not isinstance(snap.get("results"), dict):
        print("這不是核對代碼（kind≠audit）")
        return 1
    if djb2(json.dumps(snap["results"], ensure_ascii=False, separators=(",", ":"))) != snap.get("checksum"):
        # 匯出端是 JS 的 JSON.stringify（預設無空格）；再試一次無確保 ascii
        print("checksum 不符（代碼被截斷或改過）")
        return 1

    results = {}
    if OUT.is_file():
        results = json.loads(OUT.read_text(encoding="utf-8")).get("results", {})
    added = updated = 0
    for pid, a in snap["results"].items():
        cur = results.get(pid)
        if cur is None:
            results[pid] = a
            added += 1
        elif (a.get("at") or "") > (cur.get("at") or ""):
            if a.get("v") in ("match", "mismatch"):
                results[pid] = a
                updated += 1
            else:
                del results[pid]
                updated += 1

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {
                "kind": "audit-results",
                "v": 1,
                "updated": datetime.now(timezone.utc).isoformat(),
                "note": "人工核對記錄（audit.html 匯出→本腳本併入）。語意見 build_data.apply_audit。",
                "results": results,
            },
            ensure_ascii=False,
            indent=1,
        )
        + "\n",
        encoding="utf-8",
    )
    n_match = sum(1 for a in results.values() if a.get("v") == "match")
    n_mis = sum(1 for a in results.values() if a.get("v") == "mismatch")
    print(f"併入完成：新增 {added}、更新 {updated}；總記錄 {len(results)}（match {n_match}／mismatch {n_mis}）")
    print("下一步：python3 scripts/build_data.py 重建資料")
    return 0


if __name__ == "__main__":
    sys.exit(main())
