#!/usr/bin/env python3
# 解析貼上格式提交（data/mark/inbox/submission.txt＋可選 pt-N.jpg）→
# 併入 data/mark/results.json 與 data/mark/img/（2026-12-09）。
# 格式見 doc/mark-tool.md「貼上格式」。
import json, sys, pathlib, hashlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
INBOX = ROOT / "data/mark/inbox"
IMGOUT = ROOT / "data/mark/img"
RES = ROOT / "data/mark/results.json"
CAP = 800 * 1024

def parse(text):
    lines = [l.rstrip() for l in text.splitlines()]
    if not lines or not lines[0].startswith("GTAVI-MAPS MARK"):
        raise ValueError("缺 header：GTAVI-MAPS MARK v1")
    lic, pts, cur = None, [], None
    for l in lines[1:]:
        s = l.strip()
        if s.startswith("#"):
            continue
        if s.startswith("license:"):
            lic = s.split(":", 1)[1].strip()
        elif s == "point:":
            cur = {}
        elif s == "---":
            if cur:
                pts.append(cur)
            cur = None
        elif cur is not None and ":" in s:
            k, v = s.split(":", 1)
            cur[k.strip()] = v.strip()
    if cur:
        pts.append(cur)
    return lic, pts

def main():
    files = sorted(INBOX.glob("*.txt"))
    if not files:
        sys.exit("data/mark/inbox/ 沒有 submission.txt")
    lic, pts = None, []
    for f in files:
        l, p = parse(f.read_text(encoding="utf-8"))
        lic = l or lic
        pts.extend(p)
    if lic != "CC BY 4.0":
        sys.exit(f"license 行必須是 CC BY 4.0（讀到：{lic!r}）")
    IMGOUT.mkdir(parents=True, exist_ok=True)
    res = json.loads(RES.read_text(encoding="utf-8")) if RES.is_file() else {"version": 1, "points": []}
    byid = {p["id"]: p for p in res["points"]}
    added = upd = 0
    for p in pts:
        name, cat, x, y = p.get("name"), p.get("cat"), p.get("x"), p.get("y")
        if not name or not cat or x is None or y is None:
            sys.exit(f"point 缺欄位（name/cat/x/y）：{p}")
        pid = "m" + hashlib.sha256(f"{name}|{cat}|{x}|{y}".encode()).hexdigest()[:12]
        imgname = p.get("img")
        if imgname:
            src = INBOX / imgname
            if not src.is_file():
                sys.exit(f"{pid} 宣告 img {imgname} 但 inbox 找不到該檔")
            raw = src.read_bytes()
            if len(raw) > CAP:
                sys.exit(f"{pid} 截圖 {len(raw)//1024}KB 超過上限 {CAP//1024}KB")
            (IMGOUT / f"{pid}.jpg").write_bytes(raw)
        rec = {"id": pid, "x": float(x), "y": float(y), "name_zh": name, "cat": cat,
               "note": p.get("note", ""), "photo_mark": bool(imgname)}
        if pid in byid:
            byid[pid].update(rec)
            upd += 1
        else:
            byid[pid] = rec
            added += 1
    res["points"] = sorted(byid.values(), key=lambda q: q["id"])
    RES.parent.mkdir(parents=True, exist_ok=True)
    RES.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"parsed: added={added} updated={upd} total={len(res['points'])}")

if __name__ == "__main__":
    main()