#!/usr/bin/env python3
# 檢查 src/i18n-zhcn.js 是否涵蓋 zh 字典的所有 key。
# zh 字典来源：src/i18n.js 的 UI_ZH 常數 ＋ src/i18n-app.js 的 addDict("zh", {...})。
# 字典加了新 key 而簡體沒補 → 這裡會列出來（執行期 t() 會無聲退回繁體，
# 所以靠本腳本當守門，不靠肉眼）。
# 用法：python3 scripts/check_zhcn_dict.py（非零 exit＝有缺 key）
import re
import sys


def extract_block(text, start_marker):
    i = text.find(start_marker)
    if i < 0:
        return ""
    j = text.find("{", i)
    depth = 0
    for p in range(j, len(text)):
        if text[p] == "{":
            depth += 1
        elif text[p] == "}":
            depth -= 1
            if depth == 0:
                return text[j:p + 1]
    return ""


def keys_of(block):
    return re.findall(r"'([A-Za-z0-9._]+)':", block)


i18n = open("src/i18n.js", encoding="utf-8").read()
iapp = open("src/i18n-app.js", encoding="utf-8").read()
zhcn = open("src/i18n-zhcn.js", encoding="utf-8").read()

zh_keys = []
zh_keys += keys_of(extract_block(i18n, "const UI_ZH"))
zh_keys += keys_of(extract_block(iapp, 'addDict("zh"'))
zh_keys = list(dict.fromkeys(zh_keys))

cn_keys = set(keys_of(extract_block(zhcn, "GT_I18N_ZHCN")))

missing = [k for k in zh_keys if k not in cn_keys]
extra = sorted(k for k in cn_keys if k not in set(zh_keys))

print(f"zh keys: {len(zh_keys)} | zh-cn keys: {len(cn_keys)}")
if missing:
    print("MISSING in zh-cn:", missing)
if extra:
    print("EXTRA in zh-cn (old keys?):", extra)
sys.exit(1 if (missing or extra) else 0)
