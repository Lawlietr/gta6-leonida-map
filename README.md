# GTAVI-MAPS — GTA 6 Leonida 互動地圖

GTA 6（舞台：雷歐納州 Leonida）粉絲製作互動地圖站：收錄全部物品／地點、繁體中文名稱、互動地圖與搜尋。靜態站、非商業、免登入。

## 線上位置

| 角色 | 網址 |
| --- | --- |
| 正式站 | https://maps-gtavi.lawatch.dpdns.org |
| 正式站（第二域名） | https://maps-gtavi.avpclub.uk |
| 測試站 | https://dev-maps-gtavi.lawatch.dpdns.org |

地圖版本顯示在側欄標題下方：格式 `0.1.0+mmddhhmmyy`（semver＋編譯日期）。

## 功能

- 全部地點級項目（約一萬點）：搜尋（中文／英文／地區）、分類過濾（群組三態開關、單一項目開關）、地點資訊卡。
- 繁體中文名稱對應遊戲繁體中文版；附抽查核對工具（audit.html）與抽樣驗收。
- 登記／核對：免登入；localStorage＋匯出／匯入代碼跨瀏覽器還原。快照有版本契約：舊版代碼必收（自動 migrate）、未來版代碼明確拒收。
- 自訂景點：自建點（紫色 pin、20 種圖示×27 種顏色、名稱 60 字／備註 200 字上限、上限 500 個）；側欄群組清單；`?cs=` 分享連結帶完整卡片內容。
- 右鍵選單：分享此座標（`?at=` 藍色臨時 pin＋卡片）、在此建立自訂景點、附近地標 100 公尺（圓圈＋清單、點列跳轉）。
- 地圖：OpenLayers；日間 tile z0–z5、放大到 z8 用 overzoom；日夜切換；任務清單（主線／支線進度勾選）。

## 預覽

![地圖首頁](assets/readme/home.png)
![地標資訊卡](assets/readme/card.png)
![夜模式](assets/readme/night.png)

## 技術棧

- 純 HTML／JS＋OpenLayers（vendor/ol.js），無框架、無建置步驟前端。
- 靜態站；部署目標 Cloudflare Workers 靜態資產（Pages-on-Workers）。
- 資料管線在 `scripts/`：上游快照、tile／照片抓取、正規化、核對結果併入、favicon 產出。

## 資料來源與授權

- gtadb.org「GTA VI Landmarks Data」與「GTA VI Map Tiles」，CC BY 4.0。建議署名：
  - GTA VI Landmarks Data (CC BY 4.0) — https://map.gtadb.org
  - GTA VI Map Tiles (CC BY 4.0) — https://map.gtadb.org
  - 取用方式：官方 repo 的 git sparse-checkout（官方要求不要抓線上站）。
- 繁體中文譯名：oplay.cc 譯名（與遊戲內繁中一致、2026-12-06 裁示可用），標記未核對、經抽查核對後轉已核對。
- 照片：gtadb.org 的 in-game 照與實景照（CC BY 4.0）。
- Rockstar Games／Take-Two 官方素材（美術、Logo、封面）：不使用、不授權。
- 描述性文字與分類名稱：自建。

## 授權

- 程式碼：MIT（見 `LICENSE`）。
- 資料層不在 MIT 範圍：gtadb 資料／tile＝CC BY 4.0（須署名）；自訂對照層見 `LICENSE` 排除條款與 `doc/data-strategy.md`。
- 非商業：站方營運決定，與授權無關。

## 開發

- 分支流程：新功能在 `testing` 分支開發→`scripts/deploy_test.sh` 部署測試站驗證→merge 回 `main`→正式站部署（双域名共存）。
- 快照相容契約：`SNAP_VER`（現行 v4）；改格式時版本＋1 並補 migrate。
- UI 文案與文件以繁體中文（台灣用語）為準。

## 免責

粉絲製作互動地圖；與 Rockstar Games／Take-Two 無隸屬或背反關係。GTA 6 相關素材屬於各自權利人。