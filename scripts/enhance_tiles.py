#!/usr/bin/env python3
"""tile 底圖亮度／飽和修正（build 期、一次性）。

 why：對照站底圖是 Rockstar 官方地圖美術（自帶鮮艷）；gtadb 日間 tile
 是遊戲內選單地圖、本色偏灰。官方美術是紅線不可用，改在本機處理 tile
 拉近差距。CSS filter 做不了「只影響底圖」：OL 全圖只有一張 canvas
 （tile＋圖示同畫），CSS 會連圖示一起改（2026-12-09 實測 nCanvas=1）。
 參數：BRIGHT=1.16（亮度）、SAT=1.10（飽和）；2026-12-09 使用者微調裁示。
 增量：dst 比 src 新就跳過；要重跑刪 .cache/tiles-enhanced 即可。
"""
import os
import sys
from concurrent.futures import ProcessPoolExecutor

from PIL import Image, ImageEnhance

BRIGHT = 1.16
SAT = 1.10


def one(args):
    src, dst = args
    try:
        if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
            return 0
        im = Image.open(src).convert("RGB")
        im = ImageEnhance.Brightness(im).enhance(BRIGHT)
        im = ImageEnhance.Color(im).enhance(SAT)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        im.save(dst, quality=85, optimize=True)
        return 1
    except Exception as e:  # 單檔壞不中斷整批
        print("ERR", src, e, file=sys.stderr)
        return 0


def main():
    src_root, dst_root = sys.argv[1], sys.argv[2]
    jobs = []
    for dirpath, _, files in os.walk(src_root):
        rel = os.path.relpath(dirpath, src_root)
        for fn in files:
            s = os.path.join(dirpath, fn)
            d = os.path.join(dst_root, rel, fn.replace(",", "-"))
            jobs.append((s, d))
    with ProcessPoolExecutor() as ex:
        done = sum(ex.map(one, jobs, chunksize=64))
    print(f"enhanced: {done}/{len(jobs)}")


if __name__ == "__main__":
    main()