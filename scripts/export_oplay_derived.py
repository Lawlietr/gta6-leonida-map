#!/usr/bin/env python3
"""把 .cache/oplay/points.json 的**衍生彙整欄**寫進 data/upstream/oplay-derived/（入 repo）。

動機：.cache/ 與 data/build/ 都 gitignore，oplay 層（6,467 點）只活在 .cache——
換機器重建會丟 oplay 層與名称覆蓋。衍生檔＝build 實際讀到的字段（id,n,x,y,c,t,z,a,s），
不是上游 raw snapshot（snapshot 仍只留 .cache、永不 commit，见 AGENTS.md）。

用法：python3 scripts/export_oplay_derived.py
"""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / ".cache/oplay/points.json"
OUT_DIR = ROOT / "data/upstream/oplay-derived"
FIELDS = ("id", "n", "x", "y", "c", "t", "z", "a", "s")


def main() -> int:
    if not SRC.is_file():
        print(f"找不到上游快照：{SRC}（先照 .cache/oplay/FETCH-NOTES.md 手動重抓）")
        return 1
    pts = json.loads(SRC.read_text(encoding="utf-8"))["points"]
    derived = []
    for p in pts:
        rec = {}
        for k in FIELDS:
            if k in p and p[k] not in (None, "", []):
                rec[k] = p[k]
        derived.append(rec)
    derived.sort(key=lambda r: str(r.get("id", "")))

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_points = OUT_DIR / "points.json"
    body = json.dumps(derived, ensure_ascii=False, separators=(",", ":"))
    out_points.write_text(body, encoding="utf-8")
    sha = hashlib.sha256(body.encode("utf-8")).hexdigest()

    (OUT_DIR / "MANIFEST.json").write_text(
        json.dumps(
            {
                "kind": "oplay-derived",
                "v": 1,
                "exported": datetime.now(timezone.utc).isoformat(),
                "source_url": "https://oplay.cc/gta6/map",
                "fetched": "2026-12-06（單執行緒、檔間 sleep 2s，見 .cache/oplay/FETCH-NOTES.md）",
                "license_note": (
                    "上游無公開資料授權。依 2026-12-06 使用者裁定：座標／分類／遊戲內繁中短名稱可用"
                    "（短名稱通常不受著作權保護；名稱须经 audit.html 抽查核對才算定稿）。"
                    "此檔是 build 實際使用的衍生欄位（非上游 raw snapshot）；"
                    "snapshot 與 regions.json 只留 .cache、不 commit。"
                ),
                "fields": {
                    "id": "點 id（與主站 ?p= 一致）",
                    "n": "英文名",
                    "x": "in-game X（gtadb 坐標空間）",
                    "y": "in-game Y",
                    "c": "分类 slug（build 经 CAT_OPLAY 映射）",
                    "t": "tags（# 前缀已去除）",
                    "z": "繁體中文名称（暫定對照值，未核對）",
                    "a": "地区繁中",
                    "s": "地区英文段（部分點沒有）",
                },
                "count": len(derived),
                "sha256": sha,
            },
            ensure_ascii=False,
            indent=1,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"衍生檔：{len(derived)} 笔、{len(body.encode())} bytes、sha256 {sha[:16]}…")
    print(f"→ {out_points}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
