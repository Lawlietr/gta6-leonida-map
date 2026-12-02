# data/ — 資料層

## 目錄

| 路徑 | 內容 | 版控 |
|---|---|---|
| `upstream/gtadb/landmarks.json` | gtadb.org 官方 landmark 資料快照（5,134 筆，**CC BY 4.0**） | commit |
| `upstream/gtadb/MANIFEST.json` | 上游來源、pin 的 commit SHA、sha256、抓取時間、授權與建議署名文字 | commit |
| `build/landmarks.json` | 前端要讀的地點陣列（正規化後） | **不 commit**（由腳本產出） |
| `build/tags.json` | tag 頻率表，自建分類表時用 | 不 commit |
| `build/report.json` | 建置統計與上游欄位填滿率 | 不 commit |

`build/` 已在 `.gitignore`，因為它是產物，要時時用 `scripts/build_data.py` 重建。

## 重建步驟

```bash
python3 scripts/build_data.py     # 產出 data/build/*
python3 scripts/check_crs.py      # 檢查座標／tile 公式是否自洽（exit 0 = 通過）
```

## 上游更新

1. 查 upstream 的最新 commit：
   `curl -s "https://api.github.com/repos/rolux/gtadb.org/commits?path=map/data/6/landmarks.json&per_page=1"`
2. 抓 `https://raw.githubusercontent.com/rolux/gtadb.org/main/map/data/6/landmarks.json` 蓋掉 `upstream/gtadb/landmarks.json`。
3. 更新 `MANIFEST.json` 的 `upstream_commit`、`fetched_at`、`bytes`、`sha256`。
4. 重跑 `scripts/build_data.py`，比對兩份 `report.json` 的差異（筆數、填滿率）。
5. 出處頁要標 pin 的 upstream commit，別人才能重現同樣的資料。

上游自己的要求是**不要抓 gtadb.org 線上站**，要改用它的 git／單一檔案快照。抓 tile 或照片之前，
先算出檔數與大小並徵得同意（見 `AGENTS.md` 工作規範）。

## 欄位對應

上游每筆是**固定順序的陣列**，不是物件。語意見 `doc/gtadb-source-notes.md` 三。
正規化後的欄位：`id`、`name_en`、`name_key`、`area_en`、`x`、`y`、`tags`、`reallife{addr,lat,lng}`、
`photo_ig`、`photo_rl`、`image_source`、`name_zh`、`verified`、`src`、`ts`。

座標 `x`/`y` 的單位是**公尺**，原點在圖中心；要換成 tile 索引或畫面像素，用 `doc/crs-and-tiles.md` 三、四的公式。

## 已知要處理的髒資料（來自 report.json）

- **176 筆無名稱**、**89 筆無座標**。
- **111 組同名**：`Bridge` 48 筆、`Bus stop` 36 筆、`Parking lot` 23 筆、`Train bridge` 22 筆、`Prison building` 21 筆。
  這些的 name 是「類型名」而不是專有名 → 顯示與翻譯都要加地區後綴（`area_en` 有 4,946 筆可用），
  或改由遊戲內名稱決定。
- 只有 2,451／5,134 筆有 tag，而且 tag 混了三種東西（樓層級別、狀態、顏色記號）→ 分類表要自建，
  見 `doc/data-strategy.md` 八。
