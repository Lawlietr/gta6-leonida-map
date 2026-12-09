#!/usr/bin/env python3
# yanis,18 社群 tile（z0–z5＝8,830 檔）上傳 R2 桶 gtavi-maps-assets。
# 鍵格式與前端模板一致：tiles/yanis18/{z}/{z}-{ty}-{tx}.jpg
# 前置：CLOUDFLARE_API_TOKEN 須有 Account→R2 Edit 權限；CLOUDFLARE_ACCOUNT_ID 存在。
import os, sys, pathlib, urllib.request, urllib.error, concurrent.futures

AID = os.environ.get("CLOUDFLARE_ACCOUNT_ID")
TOK = os.environ.get("CLOUDFLARE_API_TOKEN")
if not AID or not TOK:
    sys.exit("缺 CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN")
SRC = pathlib.Path(".cache/gtadb-up/gtadb/maps/tiles/6/yanis,18")
BUCKET = "gtavi-maps-assets"
URL = f"https://api.cloudflare.com/client/v4/accounts/{AID}/r2/buckets/{BUCKET}/objects/"
files = sorted(SRC.rglob("*.jpg"))
print(f"uploading {len(files)} objects (16 workers)")

def put(f: pathlib.Path) -> int:
    z = f.parent.name
    key = f"tiles/yanis18/{z}/{f.name.replace(',', '-')}"
    req = urllib.request.Request(URL + key, data=f.read_bytes(), method="PUT")
    req.add_header("Authorization", f"Bearer {TOK}")
    req.add_header("Content-Type", "image/jpeg")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code

ok = err = 0
with concurrent.futures.ThreadPoolExecutor(16) as ex:
    for i, code in enumerate(ex.map(put, files), 1):
        if code == 200:
            ok += 1
        else:
            err += 1
            if err <= 5:
                print("ERR", code)
        if i % 500 == 0:
            print(f"{i}/{len(files)} ok={ok} err={err}")
print(f"done: ok={ok} err={err}")
sys.exit(0 if err == 0 else 1)