#!/usr/bin/env python3
# 標記層併入（2026-12-09 v1）：讀 mark 模式匯出檔（mark-export-*.json），
# 圖→.cache/mark/img/<id>.jpg（不進 repo）、metadata→data/mark/results.json（進 repo）。
# 用法：python3 scripts/mark_merge.py path/to/mark-export-2026-12-09.json
import json, sys, base64, hashlib, pathlib

if len(sys.argv) != 2:
    sys.exit("usage: python3 scripts/mark_merge.py export.json")
src = pathlib.Path(sys.argv[1])
d = json.loads(src.read_text(encoding="utf-8"))
if not d.get("license"):
    sys.exit("匯出檔缺 license:true（提交者須授予站方 CC BY 4.0）")
points = d.get("points") or []
checksum = hashlib.sha256(
    json.dumps(points, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
).hexdigest()
if d.get("checksum") != checksum:
    sys.exit(f"checksum 不符：檔內 {d.get('checksum')} vs 算出 {checksum}")

imgdir = pathlib.Path(__file__).resolve().parent.parent / "data/mark/img"
imgdir.mkdir(parents=True, exist_ok=True)
CAP = 800 * 1024  # 單檔上限：超過拒收（repo 肥大防呆）
res_path = pathlib.Path("data/mark/results.json")
res_path.parent.mkdir(parents=True, exist_ok=True)
res = json.loads(res_path.read_text(encoding="utf-8")) if res_path.is_file() else {"version": 1, "points": []}
byid = {p["id"]: p for p in res["points"]}
added = upd = 0
for p in points:
    b64 = p.pop("img_b64", None)
    if b64:
        raw = base64.b64decode(b64)
        if len(raw) > CAP:
            sys.exit(f"{p['id']} 截圖 {len(raw)//1024}KB 超過上限 {CAP//1024}KB")
        (imgdir / f"{p['id']}.jpg").write_bytes(raw)
    if p["id"] in byid:
        byid[p["id"]].update(p)
        upd += 1
    else:
        byid[p["id"]] = p
        added += 1
res["points"] = sorted(byid.values(), key=lambda q: q["id"])
res_path.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"merged: added={added} updated={upd} total={len(res['points'])}")