#!/usr/bin/env python3
# R2 桶用量檢查（2026-12-09）：列物件加总储存量、對 10 GB-month 免費層報 margin。
# List 呼叫每次约 9 回（1000／頁）＝Class A 操作；每月跑一次可忽略（免費層 100 萬／月）。
# 用法：python3 scripts/r2_usage_check.py　（阈值 80% 時 exit 1 供 CI／cron 警報）
import os, sys, json, urllib.request, urllib.error, urllib.parse

AID = os.environ.get("CLOUDFLARE_ACCOUNT_ID")
TOK = os.environ.get("CLOUDFLARE_TOKEN_HOME_IP") or os.environ.get("CLOUDFLARE_API_TOKEN")
if not AID or not TOK:
    sys.exit("缺 CLOUDFLARE_ACCOUNT_ID / token")
BUCKET = "gtavi-maps-assets"
FREE_GB = 10.0
WARN_AT = 0.80

def get(url):
    req = urllib.request.Request(url)
    req.add_header("Authorization", f"Bearer {TOK}")
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)

total = 0
count = 0
cursor = ""
while True:
    url = f"https://api.cloudflare.com/client/v4/accounts/{AID}/r2/buckets/{BUCKET}/objects?per_page=1000"
    if cursor:
        url += f"&cursor={urllib.parse.quote(cursor)}"
    try:
        d = get(url)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            print("桶尚未建立（R2 未啟用或未建桶）——跳過本次檢查")
            sys.exit(0)
        sys.exit(f"API {e.code}: {e.read()[:200]}")
    objs = d.get("result") or []
    for o in objs:
        total += o.get("size") or 0
        count += 1
    info = d.get("result_info") or {}
    cursor = info.get("cursor") or ""
    if not cursor or not objs:
        break

gb = total / 1024 ** 3
pct = gb / FREE_GB
print(f"objects={count} storage={gb:.3f} GB / {FREE_GB} GB free = {pct*100:.2f}%")
if pct >= WARN_AT:
    print(f"警告：已用免費層 {pct*100:.0f}%（阈值 {WARN_AT*100:.0f}%）——考虑清桶或升級")
    sys.exit(1)
print("margin ok")