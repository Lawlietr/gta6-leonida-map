# TODO 完成項歸檔（2026-12-20 切分）

> 原 `TODO.md` 的完成項（- [x]）逐字搬入，按原節分組。
> 「資源移 CF R2」一項依 2026-12-10 裁示刪除（R2 不列待辦），原文見 git 歷史。
> 新完成項：在 `TODO.md` 勾完後，把該塊搬來此檔。

## 資訊卡落點改造（2026-12-17，已上正式站＋本地 docker）

分支 `feat/card-safe-anchor` → `main`（合併 commit `f1c13a4`，要回滾＝
`git revert -m 1 f1c13a4` ＋ 重部署正式站／測試站／docker）。

已做：不再置中（推到卡的落點）、放得下就不動地圖、拿掉 140 px 兜底下限、
手機＝底部抽屜（`--sheet-max` 讓底部控制項與側欄讓位、照片限高 150 px）、
附近清單預設 5 列／手機 3 列＋展開鈕。
實測內容可見比例（正式站與 docker 都重測過，數字相同）：
1280×800 = 96%、390×844 = 82%、360×640 = 61%。
360×640 **已裁定不處理**（已無此尺寸手機在用）。


## 使用者要求「之後再提醒」的待辦（2026-12-17 記，尚未開工）

這三項是她看過建議清單後說「之後再提醒我」的，**下次接手時主動提**（不要等她問）：

1. **⚠機器疑點清理**：`zh_suspect` 562 筆、`zh_cross=diff` 540 筆。我可先按郡／分類
   排出前 50 筆高價值疑點清單（10 分鐘），核對 herself 用 `audit.html`（抽樣每類 N 模式）。
   需要她 involvement。
2. **64 筆無官方名的點**：依裁定保留英文。要補官方名只能靠她在遊戲內看到時用 `audit.html`
   填遊戲內名稱（填了會以 `zh_src:"game"` 蓋過）。需要她 involvement，我方工時 0。
3. **地名層深 zoom 密度**：實測 z7 視窗 320 m 只有 12% 的格子看得到地名。可調
   `doc/place-labels.md` 的常數＋`label_density.py` 前後對照，約 1.5 小時，
   需要她比圖。註：這是「看不到地名」不是「清晰度」，別與 tile 問題混。

已擱置、不要主動提：**R2／z6 真 tile 進正式站**（2026-12-10 裁示不再主動提）。


## 繁中譯名交叉核對（2026-12-15）

兩份核對檔：`egg_diffs.csv`（6 筆，參照 oplay 條目名）與 `review_queue.csv`
（50 筆，參照 gta6map.io/zh-TW）。**只改 1 筆**（`scripts/build_data.py` 的
`OPLAY_ZH_OVERRIDE`）：Beaster-egg-010「彩蛋・鬧鬼的 Marbelle 飯店」→
「瑪貝爾飯店的沉默之丘彩蛋」。Brandom-event-064（2026-12-14）已在 override 裡、
本輪確認仍為「幫威曼發動老車」。

**核對檔的 join 不可直接採信**（本輪查出的方法問題）。oplay 條目頁的 POI 連結
逐條查過，條目分兩種：
- **單點條目**（頁上無刷點標記、唯一「在地圖上看」連結）：可用條目名命名該 POI。
  例 egg.marbelle-hotel（Beaster-egg-010）、egg.paul-walker-eclipse、
  money.frampton-bunker。
- **多點條目**（頁上有「可能出現的 N 處」刷點標記）：條目名是整組事件名、
  不是刷點名；其唯一 POI 連結可能是**目的地**而非觸發點。
  例 egg.tractor-revenge（8 個刷點、連結＝目的地豪氏乳品牧場 M1089685
  「去這裡噴」，核對檔卻 join 到刷點 Brandom-event-047）、egg.ufo-abduction
  （9 個刷點）、egg.sewer-voice（4 個 pin：443 海洋沙灘南／244 海洋沙灘北／
  284 珍珠區／185 市中心，核對檔只 join 到 284）。

**gta6map 那條路的 join 已查（2026-12-15）**：`data/audit/random-events-crosscheck.json`
的 45 組配對是 **1:1**（`g6_id` 與我方 `id` 都沒有重複），沒有 oplay 那種一對多
join 問題。但有**反向**的結構差異：g6map 一個事件一筆、我方按刷點各一筆。
我方 520 個 random-event 裡有 27 個同名群、共 91 個點（例 "Dumpster Lawyer"
我方 15 個刷點、g6 只 1 筆且在 `g6_unmatched`）。45 組配對只蓋住 45 個刷點、
同群其餘 86 個未配對——**不能拿它批量改名**。45 組裡只有 5 組落在多刷點群
（039 Cigarette Trick／162 Zeke Pimple／021 Van Stuck in the Mud／318 M7 Gang／
054 Robbed at the ATM），且雙方 zh 幾乎相同、改了不會更准。
`review_queue.csv` 的 50 筆**全不落在**多刷點群（實測 0 筆），所以上面的 B 判定
不受這個結構差異影響。

**名稱 artifact 正規化已做（2026-12-15）**：`build_data.py` 的 `strip_zh_artifacts()`
剝掉與 tag 重複的「彩蛋・」前綴（20 點）與「（與眾不同載具）」後綴（6 點）。
**同型前綴未動**：保險箱・36／熱點・36／直升機坪・33／造型雜誌・26／
刺青雜誌・11／黃色戰利品箱・338。未動的理由＝那些的前綴常是名稱本體
（「直升機坪・凱利郡」剝掉只剩郡名、會與地名層撞名）。要動需逐組判斷：
前綴剝掉後剩餘部分是否仍是可辨識的名稱。

**待使用者實機核對（證據不足，未改）**：
- Brandom-event-184「短吻鱷 Jumbo」vs gta6map「鱷魚金霸」：兩種譯法，
  無法確認哪個是遊戲內繁中。
- Brandom-event-026「Kingfishers 路上伏擊」vs zh-TW「獵魚王路上埋伏」／
  zh-CN「翠鳥幫路上伏擊」：Kingfishers 的繁中有兩種譯法。
- Bstandout-vehicle-276：站內是英文全名，參照「威曼的 '67 公路霸者霸急」用到
  我方術語表的威曼／公路霸者，但「霸急」（Buggy）不在術語表。

**未改的譯法取捨**：路名代碼 SR-25／US-9、《》書名留英文、SCOOP 品牌名、
分隔符（・／：）、LCC 車牌前綴、6 筆「（與眾不同載具）」後綴（oplay 原值＝
英文全名＋分類標記）。


## obscura drawImage 缺陷：評估已交棒（2026-12-13）

正式容器 0.4.2-cjk 實測仍復現（`<img>` 來源經 drawImage 畫上 canvas 是透明；
canvas→canvas 與 fillRect 正常）。根因初步定位：obscura-cjk fork 的
`crates/obscura-js/js/bootstrap.js` drawImage 只實作 canvas→canvas 來源。
評估任務（確認、根因、上游現況、方案建議；不含修復）已交另一 agent，提示詞已給
使用者。報告回來後由使用者裁示：修／不修／等上游。修復上線後：重跑三組重現測試、
用 obscura 截正式站地圖驗收、同步更新 deploy-notes「驗證工具的已知缺陷」節。


## SEO P0（2026-12-12，分支 feat/seo-p0）

背景：Google／Brave 搜不到站。診斷：GSC 未提交、雙網域無 canonical（duplicate）、
首頁無可索引文字（thin content）、外鏈少。**CF 不是嫌疑人**：實測兩正式站對
curl／Googlebot／bingbot／GPTBot／ClaudeBot／CCBot 全回 200、無 challenge；
CF 預設擋的是 AI 訓練爬蟲，搜尋引擎是 verified bot 不受影響（danger 點：zone 若把
AI Crawl Control 選成 Block 會連 Googlebot 一起擋，要用 Disallow AI Training；
兩 zone 設定需用戶到 dashboard 確認，Search＝Allow、Agent＝Allow）。

已完成（本分支）：
- canonical → maps-gtavi.lawatch.dpdns.org（index／credits／docs／pricing）；
  audit.html 加 noindex（內部工具頁，不進索引）。
- title／description 改「GTA 6 互動地圖（繁中）…」，含 GTA6、俠盜獵車手6 變體；
  i18n 三語字典 meta.title／meta.desc 同步（zhcn 順手修過時數字 12,587→13,181）。
- 首頁 h1＋靜態「關於本地圖」區塊（#seo-about：預設收合、初始 DOM 即存在、不靠 JS 載入）；
  seo.* 五鍵×三語字典。
- og tags ×8（og:image 用 favicon-512 絕對位址、locale zh_TW／zh_CN／en_US）＋twitter:card；
  JSON-LD：alternateName 改陣列（GTA 6／GTA6／俠盜獵車手6／Grand Theft Auto 6）、inLanguage 加 zh-Hans。
- 驗證：check_zhcn_dict 263/263、JSON-LD 解析 OK、build_pages 14,928 檔、本機 http.server 煙霧測試過。

GSC 驗證（2026-12-13）：**HTML 標記法通過**（meta 在首頁 head、雙域名同一 dist）。
檔案法不可行：全站 `.html`→307 轉向（平台 clean-URL 行為、無 _redirects 可改），
驗證工具不跟轉向→判「內容錯誤」；舊驗證檔已移除（线上 404）。
待使用者：提交 sitemap＋要求建索引（Bing Webmaster 可選）；外鏈貼文（論壇攻略文可先草擬）。
P1 已完成（2026-12-13，feat/seo-p1-landing）：19 主分類 landing page（`/category/<slug>/`，
每頁前 120 條地點＋`/?p=<id>` 深連、19 類互鏈）＋sitemap 23 條；產出腳本
`scripts/build_landing_pages.py`（分類邏輯經 node 讀 labels.js，單一真相源；URL 帶尾斜杠，
平台對目錄 307 加斜杠）。13k 單點頁仍不可行：Pages 20,000 檔上限。


## i18n 多語言分段計畫（2026-12-10 裁示：zh* →繁中、CAT_EN 照 gtadb）

每段獨立分支、獨立可驗、驗過才進下一段；段與段之間隨時可停，停靠點都是完整可用站。
總工時約 2.5–3 個工作日；你只需在 S5 出 15 分鐘實機。

✅ **完成（2026-12-10：2435c08，已部署正式站；單元 16/16＋正式站端到端：v5 快照含 lang、清 localStorage 後匯入恢復、v4 舊代碼不動語言）**
  - 原計畫：- **S1 機制骨架（無感、3 hr）**：src/i18n.js（字典＋t()＋偵測＋localStorage）＋
  快照 settings.lang（SNAP_VER 4→5＋migrate）＋V 雜湊加入 i18n.js＋修 app.js:225 typo。
  完成定義：站體行為與現況 100% 相同（zh），機制就位；v4 舊代碼匯入不丟語言設定。
✅ **完成（2026-12-10：測試站 b4289cdd；瀏覽器實測：en 自動判定、三態循環 A/EN/中、重載記住手動、靜態區中文零洩漏、modal 打開也掃過、innerHTML key 保留連結；未部署正式站）**
  - 原計畫：- **S2 靜態文案雙語（4 hr）**：index.html 加 data-i18n＋英文字典（靜態部分）＋語言切換按鈕。
  完成定義：選 English 後靜態框架（按鈕／選單／footer／提示）變英文；動態部分仍中文。
  注意：這段做完站是「半 English」，只在測試站驗，不進正式站。
✅ **完成（2026-12-10：測試站 65624c79；app.js 中文面值 146→0、i18n-app.js 146 key、瀏覽器實測：en 卡片/群頭/徽章/任務全英文（資料名與分類名屬 S4）、點語言鈕卡片與清單原地重渲、zh 模式英文洩漏 0、zh 輸出與原文一致（順帶修色名錯字 6 個））**
  - 原計畫：- **S3 動態文案雙語（最大段、6–7 hr）**：app.js 約 150 條字面（含 22 模板字串）→ t()。
  完成定義：English 下卡片／清單／警語／右鍵選單／空狀態訊息無中文（資料名稱除外）。
✅ **完成（2026-12-10：測試站 f641be10；卡片 en 主名英文＋zh 副行（鏡像版面）、分類徽章 cat.* 19 條英譯（自建、待實機核對遊戲圖例）、地名層標籤切語言原地重建（Calique Rooftop Pool Bar↔卡莉克頂樓泳池酒吧）、搜尋雙向（Rialto↔里阿爾托都命中）、tagLabel en 退 slug、順帶修任務群頭未包 tt 的 bug（Main 0/74））**
  - 新增待辦：quests 86 條無合法英文名來源（oplay 僅繁中、上游 gtadb 無 mission 點、id slug 不算名稱）→ en 模式退中文原名；待實機從遊戲英文 UI 補進 quests.json（不編造）。
  - 原計畫：- **S4 資料顯示切換（3 hr）**：displayName()（en 退避鏈）、地名層取 rec.en、
  CAT_EN 19 條照 gtadb、title／meta description 雙語。
  完成定義：English 下地圖標籤與卡片名稱全英文（缺英文名約 492 點自動退回中文）。
🔶 **回歸完成、部署待使用者審查（footer 修正已單獨上正式站 d1580fb5，2026-12-10；地圖鈕提示 root cause 已查明並修復（測試站 03fdc2a8 待複驗）：2026-12-09 的 title→data-tip 啟動轉換只跑一次，i18n 更新的 title 沒人顯示、顯示中的 data-tip 停在初始語言；已改 i18n 直接維護 data-tip，en/zh hover 截圖為證；兩幀方案屬誤診已回退）（2026-12-10：測試站 f6ea2920。瀏覽器全項過：en/zh raw-key 洩漏 0、右鍵選單／量距（Measured 70 m, 2 straight segments）／附近清單（英文名）／自訂點 modal＋confirm 刪除／任務與分類勾選跨語言保持、applyUI 46 ms、v1→v5 四代舊代碼全遷移（v2/v1 無 custom 欄不炸、v4 無 lang 不動語言）、匯出→清除→重載→匯入→重載全還原（含語言偏好）、手機版頂欄語言鈕三態、credits.html 雙語自動匹配（title＋htmlLang 跟隨）、順帶修 placePopup OL null 守衛（S5 抓到 3 次 TypeError）＋_headers 補附屬頁區塊。等使用者看測試站點頭 → 正式站。**
  - 原計畫：- **S5 完整回歸＋部署（3–4 hr＋你 15 分鐘）**：回歸清單逐項（搜尋三組／過濾／量距／
  登記核對／自訂景點＋?c=／匯入 v3–v4 舊代碼／theme／day-yanis／深連結）、
  測試站給你實機、通過才 merge main＋部署正式站。

紅線（每段共同）：資料層零修改；自訂景點名稱不翻譯；labelPinPass／rot／filter 不動；
audit.html 與 llms 檔不動。


## is-agentic 掃描 P1 結果（2026-12-10）

- P1 收斂：llms-txt-exists／formatting／links-resolve、agent-instruction（when-to-use 段）、
  modular-llms-txt（docs／api／guides 三路徑）、pricing-info（/pricing）、public-api-docs（docs/ 會 resolve）、
  developer-portal、page-token-budget、redirect-hygiene 全 PASS。
- 分數不穩：連續兩次掃描 62→48、中間站體沒變——siteType 重分類（app／content、confidence low）
  把 API 系檢查 NA→fail 翻轉；非本輪工作退化。
- 剩 required FAIL：sitemap、json-ld、link-headers-discovery、trust-anchors、auth-md-exists
  （＋API 系 openapi-spec／public-api／mcp-server 等、綁 siteType）。
- 重掃機制：is-agentic 端快取（看 generatedAt）；觸發＝頁面 Rescan 按鈕（playwright click）；
  新掃描約 1–2 分鐘落地；部署傳播期間掃描會拿到半新半舊髒資料（10:43 那次）。


## 不可能日期修正（2026-12-10 裁示）

- 伺服器與 Cloudflare ray 外部時間戳均為 2026-12-10；repo 內「2026-12-30」系列日期不可能、
  「2026-12-11」（我本 session 所寫）為未來一天。兩者全 repo 移除／改 12-10：
  AGENTS×2、build_pages 註解×1、doc/basemap-styles×5、agent-playbook×1、五檔 12-11×20。
- 原意日期不可考、不還原；內容保留、只去不可能日期。


## 可選低優先（2026-12-10 使用者裁示：優先級極可選）

- doc/ 設計文件挑幾篇進公開鏡像（二次開發者看不到設計理由；現被 EXCLUDE 扣住）。
- docker 方案放行（使用者準許後從 EXCLUDE 移除、自動進鏡像）。
- README.md 完整重建路徑檢查（clone→fetch assets→build→run）。
- 三項皆**極可選**：不主動推、使用者點名才做。


## fg＝備份通道澄清（2026-12-10 使用者裁示）

- fg（origin）是 100% 使用者私有 repo；「保存本地 repo」＝推 fg。開發史兩次災難靠 ZFS 快照回滾，故每回合必推 fg。
- 被禁的只有公開 github mirror；docker commit 推 origin 屬允許且必須（sanitized 鏡像照扣）。
- 本輪執行 push_public：origin 全量（含 docker＋llms）、github sanitized 扣四類。


## llms 檔不上公開鏡像（2026-12-10 裁示）

- push_public EXCLUDE 補 src/llms.txt＋src/llms-full.txt；sanitized tree 實測 llms 路徑 0 筆。
- 站點（正式／鏡像域名）照常服務兩檔；origin 私有同步不受限（裁示只限公開 gh repo）。


## llms.txt／llms-full.txt（2026-12-10、已上正式站）

- src/llms.txt＋src/llms-full.txt；build_pages.sh 加 cp 進組包。正式站與鏡像站
  /llms.txt、/llms-full.txt 全 200（部署後傳播約 2 分钟、與 deploy-notes 記載一致）。
- 內容：站點概覽、功能明細、資料介面欄位、159 類點數表、譯名核對機制、授權與署名
  （CC BY 4.0 署名文字）、給 AI 採集者的備註（引用方式、座標非經緯度、非商業）。
- 格式參考 avpclub.github.io 的 llms.txt／llms-full.txt（使用者指定）。


## docker 公開守門補齊（2026-12-10 裁示：沒準許不準推公開 gh repo）

- push_public EXCLUDE 補 `scripts/build_docker_dist.sh`（原本只蓋 docker/ 目錄、
  腳本在 scripts/ 會漏進公開鏡像——守門漏洞已堵）。
- AGENTS.md／docker/README 紀律文字同步；實測：sanitized tree 裡 docker 相關路徑 0 筆。


## docker 容器更新紀律（2026-12-10 裁示）

- 除非使用者明確要求，docker 容器與 dist-docker 快照**不隨站點更新連動**；
  紀律寫進 AGENTS.md 工作規範與 docker/README.md。
- 目前容器以本輪快照（yanis z0–z5 齊）續跑、不動。


## docker 部署補 yanis 社群底圖（2026-12-10、只進 docker、正式／測試站未動）

- scripts/build_docker_dist.sh：dist/ 硬連結快照（cp -al、不佔磁碟）＋補上游 yanis z5
  （6,557 檔；檔名逗號全替連字號 `${b//,/-}`——上游檔名有兩個逗號）＋config.js 的
  yanisSkipZ 解開成空；dist-docker/ 已 gitignore、只被 docker compose 掛載。
- docker/docker-compose.yml 改掛 ../dist-docker；README 補 yanis 說明與
  --force-recreate 紀律（rm -rf 快照會讓跑中容器 bind mount 失效、實測 404）。
- 驗證：yanis z0／z5 與 day z5 全 200；config 服務出的 yanisSkipZ []；health healthy；
  dist/ 本體未動（正式／測試站未 redeploy、未碰 Pages 檔數）。


## 本地／社群 Docker 部署方案（2026-12-10、只留本地 repo、未推 gh）

- docker/：docker-compose.yml（nginx:alpine 現成映像＋dist/ 唯讀掛載、port 8080、
  healthcheck）＋nginx.conf（mirror _headers 四條 no-cache＋gzip；tile 與 prod 同不加
  cache header）＋README.md（跑法與邊界）。前置＝先跑 build_pages.sh 產生 dist/。
- 補上社群部署缺的兩層：快取再驗證與壓縮（README 有對照表）；MIME 由 nginx 預設處理。
- 守門：push_public.sh EXCLUDE 加入 docker（準許前公開鏡像收不到）；本輪兩遠端都不推、
  全留本地 repo。
- 實測：容器 healthy；首頁／app.js／data／tile 全 200；app.js no-cache＋gzip；
  data application/json＋no-cache；tile image/jpeg（dist 檔名是 dash 格式 0-0-0.jpg）。


## 地名層補標籤：策展機制（2026-12-10、已上正式站）

- 體檢收斂：[1] 場域群 10/11 → 11/11；[2] 具名 landmark 缺口 18 → 0（14 筆進表＋卡拉加河；
  未命名＊與純類型字不進表、audit landmark_gap 已改跳過）。
- 機制：data/labels-extra.json（add 以 zh 去重／override 依 zh 改欄位），build_names.py
  merge_extra() 寫表前合併、不影響挖掘邏輯本身。本輪 add 15 筆（14 具名 landmark poi z5＋
  卡拉加河 water z4）、override 1 筆（第 35 彎 min_zoom 5→4、Turn 30–39 彎曲群深層錨點）。
- 卡拉加河點（L1920）被 oplay 點名「河」蓋掉 → OPLAY_ZH_OVERRIDE（Pfister 同機制）。
- 驗證：正式站 0e2c050f live 卡拉加河 z4／第 35 彎 z4／count 1452；audit [8] 同名≤2、
  [9] 覆蓋 62/44/24/11 不變；密度零缺口 0；console 0、chips 154。
- 註：標籤是 canvas 渲染、存在性以資料層（names.json live）驗證、無 DOM 可查。


## 地名層體檢重跑（2026-12-10、純機器檢查、無程式碼變更）

- audit_labels.py／label_density.py 兩支 exit 0；結構指標無退化：[8] 同名 ≤2 全 zoom 通過、
  [9] 覆蓋 62/44/24/11%（採用行 62/44/24/12、z7 −1pp 噪聲）；道路標籤 street 36＋road 4（基準 35/4）。
- 密度 z4 32/29、z7 9/8、z8 3/3——低於 doc 密度表（52/10/5）因為該表是 cap 採用前；
  cap 後同名抑制是預期方向、與 [8] 互證。重跑記錄寫入 doc/place-labels.md「體檢重跑記錄」。
- 已知缺口（非退化、記錄）：1 場域群無 z≤4 標籤（第 32 彎）；18 具名地標未進表；
  120 拉丁標籤（40 道路英文＝故意寫法）；25/44 水域名撐不起重複；min_zoom≤4 未核對 165/171。


## 重刷預設視圖：z0＋陸地置中右移避側欄（2026-12-10 使用者回報，已上正式站）

- 症狀：重刷時陸地落在 canvas 中心左約 209px（陸地中心 x=−3342 在原點西），
  整片壓在左側浮動側欄（#side left 19px＋寬 400px＝右緣 419px）下、大半地圖被遮。
- 修：app.js 預設 view center [0,0] zoom 1 → zoom 0＋defaultViewCenter()：
  陸地中心 (−3342, 546)（實測自 build x −9832…3147／y −8325…9417）置於側欄右側
  可見區中心＝中心向西移半個側欄寬（209.5px × z0 的 32 單位/px＝6704 → −10046）；
  側欄隱藏時（getBoundingClientRect().right ≤ 0）不移。
- 驗證：正式站 d87231d0 實測 zoom 0、center [−10046,546]；陸地 bbox 像素 x 647..1052
  全大於側欄右緣 419、y 83..637 在 viewport 720 內；陸地中心像素 850＝可見區中心 849.5；
  console 0、chips 154。
- 註：view 不持久化（localStorage 只有主題與自訂景點），所以每次重刷都是這個預設；
  使用者平移／縮放後不回跳（只改載入預設值）。


## 附近清單點被隱藏的地標不顯圖示（2026-12-10 使用者回報，已上正式站）
- [!] 使用者回報：景點資訊卡點 100 公尺內已被隱藏的景點只會平移、不顯景點圖示；
      使用者記得昨天做過這功能。查證：2026-12-09 的暫定 pin（4966ada）只覆蓋
      **未命名**景點；被分類過濾／master 隱藏的**有名**地標從來沒有過這處理
      （附近清單 handler 自建站以來就是 select-only、無 flyTo）——不是被改壞，是欠缺。
      使用者看到「平移」實際是資訊卡錨點跳位（placePopup 重定位），地圖沒有動。
- [x] 修法一（`9691e5e`）：select() 的 peek 條件延伸為
      `pp.unnamed || !(markersVisible && passFilter(pp))`；peekLayer 樣式對有名地標
      用 pointStyle（與 rawNamedLayer 同款、含核對綠環），未命名續用問號 pin。
      取消選取即消失；可見地標不雙畫。
- [x] 修法二（`8abdcf7`）：附近清單點有名地標也 flyTo 平移置中（比照點地圖地標
      「每次都平移置中」（013d505）與自訂點路徑）；否則遠處候選（100 公尺內無點
      的最近 3 個）會把卡 clamp 在螢幕外、點不到。
- [x] 驗證：測試站 live（version `d76c9f9a`、app.js?v=8abdcf7-9c2baef4）playwright 14/14 過：
      藏 bank → 點附近弗利卡（bank-only）：平移置中（中心 0,0→-945,-1088）、
      暫定 pin＝L4869 且座標置中點一致、卡標題＝弗利卡、bank chip 仍暗
      （過濾不動）；無 tag 壁畫（L101）相同；點可見地標（公車站）平移但 peek＝0；
      clearSelection 清 peek 關卡；master 隱藏後點附近仍顯暫定 pin；console 錯誤 0。
- [x] 已 merge 進 main（`1a38911`）、正式站已部署（2026-12-10 使用者實機確認「會顯示了」後裁示）：
      version `4f6c1469`、雙域名 maps-gtavi.lawatch／maps-gtavi.avpclub.uk，app.js?v=1a38911-ab59fedd；
      正式站 smoke 3/3：點隕石 pins7182、附近弗利卡平移＋暫定 pin、console 錯誤 0。


## 分類 chip 點擊語意與群組開關不一致（2026-12-10 使用者回報，已上正式站）
- [!] 使用者回報：新 session 全顯時點單一 chip（例「隕石」）→ 只顯該類、其他全關；
      但先關「收藏」群組再點單一項目卻只藏該項、不影響其他——同一動作兩種語意。
      根因：chip onclick 用內部狀態 `selectedTags.has(t)` 決定方向；全顯態（空集合）
      所有 chip 視覺是亮的（`visOf` true）但 `has` false → 走 add 分支＝isolated 只顯該項。
      群組 handler 有「物化全集」寫法（`Object.keys(count)`），chip 沒有——兩路徑不對稱。
- [x] 修法（2026-12-10 使用者裁示語意：點亮著的＝只藏它）：chip onclick 改看 `visOf(t)`；
      全顯態先物化全部 tag 再扣掉被點的（與群組 handler 同演算法）。全隱藏態 isolated、
      取消到空＝全隱藏（9881c84）都保留。代價：全顯時沒有一鍵 isolated 到單類；
      要只看某類＝先按「隱藏全部」再點該類（該路徑保留）。
- [x] 驗證：抽真實 onclick 本體跑狀態機模擬 8/8 過；測試站 live 實測（playwright 隔離
      context＝新 session 態；version `3db9ebf1`、app.js?v=6daff4e-978c311d）：
      全顯基線 tags0/pins8148/chips154全亮 → 點隕石：tags153/pins**7182**/僅隕石暗
      （＝離線預算 7182，8148−tagless834−meteorite-only132）→ 再藏 loot-box：tags152/
      pins6602 → 點回隕石：tags153/pins6735（loot-box 仍藏）→ 顯示全部：tags0/pins8148
      → 隱藏全部：mv=false/圖層隱 → 點隕石＝isolated：tags1/pins**136**（＝預算）→
      加 loot-box：tags2/pins**720**（＝預算）；「地點」群組（94 chips）關→tags60/
      pins4900、開回→tags154/pins7314（tagless 834 仍藏，與群組語意一致）；
      console 錯誤 0；tile/names.json/landmarks.json 全 200；部署檔實含修正標記。
- [!] 語意備註（非 bug、群組與 chip 現已一致）：物化後無分類 tag 的地名（834 個）會被藏；
      全部開回只到 tags＝全集，tagless 不回來的，要按「顯示全部」才回全顯。
      若想要「全開回＝收攏成空集合」另行裁定。與「記住我的分類設定」相容：
      物化後的明確 tag 集合照樣存進 gtavi.cats.v1／匯出快照（schema 未動、舊存檔相容）。
- [x] 已 merge 進 main（`1a38911`）、正式站已部署（2026-12-10 使用者裁示「可以推到正式站」；
      version `4f6c1469`、雙域名 app.js?v=1a38911-ab59fedd；smoke：點隕石 pins7182、console 錯誤 0）。


## 分類取消勾選掉回「全部顯示」（2026-12-10 使用者回報，測試站已修）
- [!] 使用者回報：測試站側欄「地點」有『GTAV』分類，按一下讓它顯示、再按一下
      原本已經隱藏的地點全部顯示。根因：`selectedTags` 是白名單、空集合＝全部顯示
      （`passFilter`）；取消勾選最後一個分類時變空→掉回全顯。
      群組 checkbox 已有正確寫法（`markersVisible = cur.size > 0`），單點項目路徑漏了。
- [x] 修法：單點分類項目 onclick 取消到 `selectedTags` 空時設 `markersVisible = false`
      （回隱藏態），不再掉進「空集合＝全顯」；要全顯按「顯示全部」按鈕。
      **GTAV 資料保留**（使用者裁示不要拿掉）。狀態機模擬驗證：全隱藏→點GTAV→再點→全隱藏
      （不再全顯）；迴歸「全顯→點→再點→顯示全部」正常。
- [x] 已上測試站（version `c691ae0d`、app.js?v=984af5a-ddecac5e），部署檔實含修正。
- [x] 使用者測試站實機確認修復→ merge 進 main（`51bdf81`）、正式站已部署
      （version `de731d15`，雙域名 maps-gtavi.lawatch／maps-gtavi.avpclub.uk，app.js?v=51bdf81-d8f48d18）。

- [x] **隱藏全部標記後只勾「我的自訂景點」沒反應**：`applyMarkerVisibility()` 寫成
      `customLayer.setVisible(markersVisible && customEnabled)` → master 一關就把自訂層綁死，
      勾它那顆也沒用（其他群組正常是因為它們會順手把 `markersVisible` 打開）。
      修法：自訂層只看 `customEnabled`；「顯示／隱藏全部標記」帶著自訂點一起開／關，
      之後要只看自己的點就勾一顆。點列表項目時若該層關著會先把它開起來。
      測試站實測：隱藏全部→自訂層 false/勾選 false；只勾自訂→true/false（地標仍隱）；
      z6 哈姆雷特視窗 2 根紫 pin、畫布紫色像素 495。


## 自訂景點 UI（使用者回報）
- [x] **側欄「我的自訂景點」拉不開**：根因是該群組只有標題列，**列表容器根本沒人建**
      （`renderCustomList()` 找的 `#custom-list` 只存在右下面板），所以地圖上pin有、
      計數有（2/500），但下拉不出項目、chevron 收合也沒東西可收。
      修法：兩處容器都帶 `.custom-list`，`renderCustomList()` 一次填兩份（`customItemButton()`）。
      實測測試站：側欄 2 筆、收合可見 0／展開可見 2、點列跳到 (-4989,-3295) 並開卡（?c=tB）。
- [x] **用語不一致**：右上按鈕寫「使用者地點（自訂／標記）」、側欄寫「我的自訂景點」、
      面板頁籤寫「自訂景點」→ 統一為**我的自訂景點**；按鈕是兩者面板，故寫
      「我的自訂景點與標記草稿」（aria-label＋title）。


## 三項互動改善（2026-12-10 使用者裁示「其他幫我處理」，只上測試站）
- [x] **文字標籤不壓 pin**：OL 的 declutter 跨圖層無效，所以自己做 `labelPinPass()`。
      pin 的像素框進 64 px 網格 → 標籤依序試五個擺位（下／上／右／左／更下），都放不下才藏。
      門檻：POI 名壓到 1 個 pin 就讓位；地區／水域／道路名要壓到 3 個以上（壓一兩個 pin
      換一個地區名值得）。成本 2,055 標籤 × 5 擺位 ≈ 3–8 ms。
      實測（pin／畫出／換位／藏）：z6 市區 62／15／6／3；z5 市區 325／17／11／9；
      蓋爾霍恩港 z5 262／32／22／8；華森灣 z7 35／4／1／0。
      第一版只藏不換位：z5 一屏 30 個藏掉 21 個＝資訊一起不見，所以改成先換位。
- [x] **路名與地名進搜尋**：`searchNames()` 收非 POI 的地名記錄（道路／公路／水域／地區／
      街區／郡／州／地形）。點結果＝移到該座標＋3 秒圓環（`flashAt()`），沒有卡片
      （那不是地點記錄）。實測搜「Thompson Ave」出現道路卡、點它移到 (1778,1097) z7。
- [x] ~~**可拖曳範圍**~~（**2026-12-10 移除，使用者裁定；不要再加回來**）：af3f8cd 曾用 `VIEW_EXTENT`（z5 tile 涵蓋外擴 800 m）鎖住 view，
      但 OL 的 `extent` 約束有副作用——把 zoom out 卡住（最小縮放推到約 z1.1–2.1、z0 看不了全州）、縮小平移範圍、
      移位預設構圖並在邊緣露出背景色帶。使用者明確不要這個功能。ca708fd 已移除、平移與縮放恢復自由。
- [!] 踩過的坑（都記進 `doc/agent-playbook.md`）：
      跨函式旗標用 const/let 會在 TDZ 被頂層 init 讀到 → 整個 init 掛掉、`map` undefined；
      改成 `var`。另外 pin 層是 postrender＋防跳 150 ms 才填，探測太早會量到 pin=0–1 個，
      誤判新功能沒作用。
- [x] **已推正式站**（2026-12-10 使用者說「好」）：version `7e19cc18`，雙域名 200、
      `app.js` 含新代碼 25 處、tile 200（670 B）、stamp 0.1.0+1210010526。
      正式站 live 實測：搜「Thompson Ave」41 筆、含 `Thompson Ave｜道路` 地名列；
      z6 視窗內 25 個標籤＝9 原位／12 換擺位／4 藏（視窗內 187 pin）；
      量距真實點擊後 14.6 km、範圍上下限 4640 與 (−11552,−10320)；console 錯誤 0。
- [x] **量距工具**：右鍵選單加「量距離這裡」→ 點地圖加下一段、右鍵結束、Esc 清除、結果列帶 ✕。
      畫虛線＋節點圓點，右下顯示總長與段數，並標「直線段、不沿道路」（沒有路網層，不能假裝是車程）。
      實測：起點 (-5507,1611) ＋真實點擊 → 2.61 km、圖層 3 個特徵、console 0 錯誤；
      非量距狀態下點地圖不會被攔（測過）。合成事件不會觸發 OL 的 singleclick，
      要驗這條得用真實點擊（我踩過：合成 pointer/click 事件 pts 都不長）。
- [!] 使用者裁定（2026-12-10）：搜地名地點卡**延後**、章節過濾**延後**、
      **R2 不再主動提**（不要在建議清單列它，也不要因容量問題繞道去碰）。AGENTS.md 已寫。


## 文件接手盤點（2026-12-10）
- [x] 新增 `doc/agent-playbook.md`：現況清單、新機器怎麼跑、驗證紀律（含快取破圖三處）、
      已走過不要再試的路、地名層三條設計結論、天花板、待裁清單與工時。
- [x] 修掉過時文件內容：AGENTS 的 `src/`（待建→已上線）、圖片檔數（2,845 ig／1,792 rl）、
      scripts 清單補齊、快照代碼 v3 契約；`doc/README.md` 索引補齊；
      `doc/feature-parity.md` 標出三條已被後續裁定取代的決定；`doc/place-labels.md` 的 yanis 層級。

## 地名層：同名重複太多次（使用者回報，只上測試站）
- [!] 使用者回報「蓋爾霍恩港在 z3、z4 都有出現重複名稱」。實測舊表：z4 一屏畫 3 個
      蓋爾霍恩港、z5 畫 4 個；凱利郡 z3 畫 3 個、罪惡市 z3 畫 5 個。全表 z3 有 7 個名字
      會畫 3 次以上（最多 6 次＝路莫斯郡），z4 有 12 個。**她的觀察是對的，不是知覺問題。**
- [x] 根因 1：錨點何時出現是用「這個地方多大」決定（跳度），不是用「同名兩標籤的間距
      對上視窗寬」。改成 `repeat_azoom()`（視窗寬 <= REPEAT_F × 該層間距才準出現）。
- [x] 根因 2：新錨點的「要隔多遠」門檻跟著 tier 縮（0.4×間距），深層錨點挤在淺層旁邊。
      改成固定比例 SEP_F=0.8（跨 tier 也算）。
- [x] 根因 3：非道路的錨點只沿一根主軸排 → 地區是塊地，軸外永遠看不到名字。
      改成二維 farthest-point 撒點（用支撐點本身，不會放到地物外）。
      好處同時到了：z5 覆蓋 37%→44%、z6 16%→24%、z7 10%→12%，而且同名一屏最多 1 次。
- [x] 新體檢兩段：`audit_labels.py` [8] 一屏同名幾次（目標 ≤2）、[9] 重複 對 覆蓋 的取捨。
      現在全表 z2–z8 沒有任何名字畫超過 2 次。
- [x] 順手抓到一個快取缺陷：只改資料時版號 `?v=` 沒變 → 瀏覽器拿到舊 `names.json`，
      害我第一輪 live 驗證讀到舊行為。已修：雜湊含 `data/build/*.json`、資料 URL 帶 `?v=`、
      `_headers` 給 `/data/*` 上 `no-cache`。
- [x] 已推正式站（2026-12-10 使用者裁定）：version `00d9d3fc`，live 實測同名每屏 1 次、
      道路名與自訂層正常、console 0 錯誤。測試站 version `bd530878`。
      代價：z3 的 1.2 km 細格缺口 0 格 → 4 格（郡名不再在 z3 重複，改成一屏一次）。
- [x] GitHub 公開鏡像已同步（2026-12-18：push_public.sh 重放 452 commits；2026-12-10 裁示改歷史重放制，此項resolved）。


## 地名層：z5–z8 地區／道路名（，已上正式站）
- [x] **道路層**：`mine_roads()` 從兩邊的地區路徑挖路名（上游 `area_en` ＋ oplay 的 `a`）。
      進表 35 筆（4 條編號道路帶盾牌 `shield`：Route 1／Historic Route 628／Route 61／404 號州際公路）。
      路名沿主軸等距重複、依道路方向旋轉（z6/z7 實測看到「SW 4th St」「Vickery Dr」沿路旋轉出現）。
- [x] **路名優先序**：street 34 → 66（高於所有 poi 40–58）。之前 z6 的路名被店名挤掉、屏上完全看不到
      （正式站同一視窗截圖為證：舊版無路名、新版有）。
- [x] **分層重複**（`ANCHOR_TIERS=3`、`azooms` 每個錨點各自開始層級）：同一個名字 z5 一屏一兩次、
      z7 每隔兩三百公尺再看一次。額外錨點 108 → 420（其中 z6+ 深層 288）。
      道路沿主軸直接插點（原本三層都貼到同一個支撐點 → 二、三層被丟掉，一條路一屏只出現一次）。
- [x] **地形名升成場域級**（`TERRAIN_ZH`，58 筆）：楓糖山、鹿皮沼澤那類原本被當成小店要 z5，
      害鄉野 z4 一片沒名字。audit [4]「1.2 km 細格沒有 z<=4 標籤」3 格 → **0 格**；
      z<=3 主標籤還有 4 格、算上錨點 0 格。西部鄉野那一格 z4 標籤 1 → 9 個。
- [x] **量測工具** `scripts/label_density.py`（可重跑、三個口徑：一屏候選／碰撞後放得下／方圓 750 m）。
      前後對照（同一支、同一批取樣格）：z4 一屏 37→56、z7 9→10、z8 3→5；
      z7 方圓 750 m 426→474、z8 426→488。
- [x] 校正一個先前寫錯的說法：上游「2,369 個 sub-area 段只用了約 200」不成立——
      2,207 段只出現一次、多數是路徑裡的 POI 名。地區詞彙（n>=2 的 114 段、oplay 118 段）已挖乾。
- [!] **深 zoom 不是要追平參考站**： 實測 gta6map.io，它的中文地區名是燒在自己的底圖 tile 裡，
      放大到街廓層級後畫面一個文字地名都沒有。我們的底圖（gtadb `day`）沒燒入地名，
      所以地名全靠我們這一層；這輪做的是「拖到哪都有名字」＋道路名／盾牌。
- [x] 已推正式站（2026-12-10 使用者裁定）：version `8af275fc`，雙域名都拿到
      names 1,433／道路 35／盾牌 4／錨點 420，asset query `app.js?v=0dee0a6-4357a295`；
      正式站 z6 實測出現旋轉的「SW 4th St」、鄉村 z4 標籤 9 個、console 錯誤 0。測試站 version `b4388d70`。
- [x] GitHub 公開鏡像：2026-12-10 裁示＝歷史重放制、每回合由 `scripts/push_public.sh`
      雙 repo 推送（2026-12-20 上游同步輪已推）。


## 地名層（這輪）
- [x] **大地名沿岸／沿路重複**：record 帶 `anchors`＋`azoom`，前端每個錨點一個 feature。
      58 個地名共 102 個錨點（district 24／water 15／neighborhood 10／county 5／street 3／state 1）。
      實測：z4 蘭托礁島屏上「蘭托礁島」2 次、蓋爾霍恩港 2 次（之前各 1 次）。
- [x] **狹長地形旋轉標籤**：10 筆（礁島群、島、細地區、道路）。實測 z5 西風群島 24°、
      z6 Route 1 46° 沿路擺——之前所有標籤都是水平的，和路斜交。
- [x] **分類過濾同步標籤**：勾分類時其他分類的 POI 文字標籤一起消失（地區／水域名不受影響）。
      實測 z6 罪惡市：17 個標籤 → 只勾「酒吧」後 5 個（其中 3 個是酒吧）。
      注意 vendor 的 OL bundle 沒有 `Feature.setVisible`，只能在 style 回傳空樣式。
- [x] **未譯（上游中文名就是英文）111 筆**：標 `zh_pending`、優先序降 15 → 同屏有中文名時中文贏。
- [x] **體檢腳本加 [7] 段**：錨點／旋轉覆蓋＋「算上錨點後細格缺口」。z4 沒有標籤的細格
      3 格 → 算上錨點 0 格；z5 0 格。

## 底圖樣式（裁定 A+B）
- [x] `yanis,18` z4 補齊（實測 z4 監獄視窗有盾牌 1／82／97 與燒入名 BLUEGRASS (REDLAND)）。
      ⚠ 該樣式**不能當預設**（見下面第二條教訓）：現在是「可選疊層、只到 z4」。
- [x] **深 zoom 的 pin 縮小**：上限 2.4× → 1.5×（使用者裁示「準」；pin 原本蓋掉地名）。
- [x] **收回「rickrick,3 道路疊層」這個提案**：都市格 z4／z5 全部 404（全圖僅 ≒785 檔），
      而且是 JPEG 無透明，疊上去會遮底圖。數據見 `doc/basemap-styles.md`。
- [x] **預設底圖回退成完整 day（第二次修正）**：上一版把 day 在 z2–z5 被 yanis 蓋住的
      6,676 檔拿掉，結果 yanis 一關掉（本機偏好就是關的）那些格子 404，OL 改用上一層放大補
      →「zoom in 沒幾級就糊」（使用者退件）。現在 `day` 全進 z0–z5（7,840 檔）、`yanis` 只進 z0–z4
      （2,273 檔、`yanisSkipZ: [5]`）、預設不疊 yanis。dist 14,771／20,000。
      驗證：取樣 48 張 day tile 全 200 OK；z7 請求 4 張 z5 tile 全 200；同張 tile 與正式站位元組相同。

## 現行限制（2026-12-09 使用者裁示）
- [x] **地名層重建（2026-12-10）**：改走地名表 `data/build/names.json`（`scripts/build_names.py`）。
      一地名一 record（kind／level／min_zoom／標籤點），去重在建表時做；前端開 `declutter`、
      標籤層 `zIndex:7` 畫在 pin 之上。設計與改名流程見 `doc/place-labels.md`。
- [x] 地名表密度（2026-12-10 第 2 輪）：納入**具名場所**層（~1,800 筆，min_zoom 5）＋
      **外框範圍決定 min_zoom**（一個地方在螢幕上≥200px 才配地區標籤）＋**次建築不單獨標**
      （州立監獄內的「監獄塔 1…6」等 211 筆被丟，只留「雷歐奈達監獄」＝ground 層 z4）。
      全州掃描統計（900px 視窗）：z3 4/36 格空、z4 13/36、z5 15/36、z6 23/36＝該區在資料裡
      本來就沒有具名地點（鄉野），不是渲染問題。要再變密只能補地名（上游 area_en 段補譯）。
- [x] **P0 具名場所層的品質修正（2026-12-10 第 3 輪）**：改成**按地點進**（不按名字
      全域去重；實測機場視窗 37 個具名場所之前只剩 9 筆）、取品牌段（解開 587 個
      「品牌・分店」形名字）、連鎖／通用名不標（公車站、加油站、倉庫、自動提款機…）、
      剔除 mission/robbery/stunt/collectible/vehicle（540 筆任務與搶劫名）、
      標籤重要性 `pri`→style `zIndex`（declutter 按畫序取捨）、POI 標籤 `offsetY:13`
      不再壓自己的 pin。地名表 1,707 筆（POI 1,558），只上測試站。
- [x] **P1 地形名補齊（2026-12-15 查證：已完成）**。`build_names.py` 已有
      `TERRAIN_ZH`（山嶺峰谷峽谷沼澤平原草原森林丘陵高原濕地崖瀑布岬莊園海灘
      沙洲湖池河島礁角灣港）＋`TERRAIN_CATS`；具名場所命中時升成
      `kind=ground`／`level=4`／`min_zoom=4`／`terrain=true`（單點也進表、
      不走 MIN_N）。實測 names.json 1,463 筆裡 **58 筆 terrain=true**；
      原列 6 個地形名（開瓶器山、雷歐奈達山、瑪尼菲斯特峽谷、鹿皮沼澤、
      楓糖山、佩利肯谷）全部在表。另 3 個（罪惡市摩天輪、海軍航空站、
      T.H. 發電廠）是設施不是地形，以 `kind=poi` 在表（pri 58／43／40）——
      這是正確分類、不需要 terrain。殘余：292 個 `cat==landmark` 具名點裡
      30 個不在表——24 個有 `reallife`（實景記錄，`mine()` 的規則排除，正確）、
      6 個是單字通用名「湖」「河」（兩字通用名規則擋掉，正確）。
      `audit_labels.py` 通過：各 zoom 視窗無 >2 同名、z3–z5 細格無空格。
- [x] **P2 標籤優先序＋過濾連動（2026-12-15 查證：主體已完成，殘缺一項已修）**。
      兩項都在 2026-12-09 的 `56cb7b9` 進的：優先序＝`src/app.js:516`
      `zIndex: feat.get("pri")`，`pri` 由 `build_names.py` 的 `KIND_PRI`／
      `POI_CAT_PRI` 算出；分類過濾連同標籤＝`src/app.js:488-494`（`kind=="poi"`
      且 tag 不在 `selectedTags` 就回傳空樣式）。
      **本輪修的殘缺**：`merge_extra()` 晚於 pri 計算（`:933` vs `:902`）、
      `data/labels-extra.json` 的 15 筆 `add` 全部沒寫 `pri` → 吃死值 40、
      繞過 `POI_CAT_PRI`，14 筆 `cat=landmark` 與 351 筆 food 並列。
      已改成 `a.get("pri") or POI_CAT_PRI.get(cat, KIND_PRI["poi"])`，
      14 筆 40→58。跨 cat 並列從 2 組降到 1 組（只剩 pri=74 的 ground 級 70 筆，
      同為場域級、影響小）。`audit_labels.py` 數字與修前相同、無回歸。
- [x] **正式站地名層已上線（2026-12-15 查證）**：雙域名 `data/names.json` 都是 200，
      sha256 `fc7ffe6e31eb22c8…` 與本地 `data/build/names.json` 相同；`app.js` 有
      `areaLabel`（9 次）。正式站版號 `?v=2cbdd19-c21bd8c0`。

## 階段 0：規劃
- [x] 確定資料策略（見 `doc/data-strategy.md`）
- [x] 確定圖片策略：**gtadb ig＋rl 照片（CC BY 4.0）**；gtabase 調查結論＝不能當批次圖源（2026-12-06，doc/gtabase-investigation.md）（data-strategy 三、九）
- [x] 確定資料範圍：以 **oplay.cc/gta6/**（10,002 點）為收錄對照表（data-strategy 八）
- [x] 確定翻譯品質標準：以**遊戲內官方繁中 UI** 為準；未核對者標 `verified: false` 並保留英文（data-strategy 四、十）
- [x] **決定 gameplay items 的來源路**（2026-12-03 定案）：先用 gtadb 的 5,134 筆做 v1；玩法物品層之後自建（工具化）；gtabase 只當線索、不進 base；不擷取 retail build；**不發信要授權**（它們的圖片本身也不是它們自己拍的，無權可授）。見 `doc/a1-gameplay-source.md`
- [x] 決定體量策略（2026-12-06 使用者拍板）：`day` z0…z5 = **7,840** 檔；
      照片：`,ig` 2,727 檔／383 MB＋`,rl` 1,735 檔／295 MB（2026-12-06 抓齊進包）→ 合計 12,312 檔，對 20,000 上限有餘。
      數字見 data-strategy 九與 `crs-and-tiles.md` 六、七
- [x] 重建可移植性：oplay 層靠 `.cache` snapshot，換機器會丟 → 2026-12-06 補
      `data/upstream/oplay-derived/`（衍生欄位入 repo）；兩路徑 build hash 實測一致。
- [x] 核對機制定案（2026-12-09 回溯結清）：用戶可提交修正＝audit.html 抽樣頁＋標記／PR 提交流；build 端＝audit_merge.py＋build_data.apply_audit（verified／zh_mismatch／zh_sampled）。已上線。
- [x] 確定 UI 風格方向（2026-12-07）：配色沿用 Vice City 調色盤；去過度裝飾、重可用性
- [x] favicon（2026-12-08）：深梅圓角底＋日落漸層 G；svg＋32/180 png（scripts/make_favicon.py）
- [x] 顯示策略 v2：去群聚泡泡（2026-12-08 使用者裁示、參考 oplay.cc/gta6/map）：
      各 zoom 都顯獨立圖示；低 zoom 網格抽樣壓數量（z2≈425、z3≈1080、
      z4 起純 viewport 決定）；重疊容忍（同 oplay 視覺語言）。
      泡泡／點擊展開／Z_FULL 換檔整組移除。
- [x] 控制欄統一右中（2026-12-08）：放大／縮小／全螢幕直向一欄浮動卡片
      （參考 Google 地圖）；OL 預設 Zoom 控制項移除；夜模式加陰影。
- [x] 底圖亮度／飽和修正（2026-12-09）：對照站底圖＝Rockstar 官方地圖美術
      （自帶鮮艷）；我們＝gtadb 遊戲內日間 tile（本色偏灰）；官方美術紅線
      不可用。2026-12-09 定案：build 期處理 tile（scripts/enhance_tiles.py，
      BRIGHT=1.16／SAT=1.10、品質 85、增量快取 .cache/tiles-enhanced）；
      tileUrl 加 ?v=e1 破快取。CSS filter 移除：OL 單 canvas（實測 nCanvas=1）、
      filter 會連圖示一起改，做不到「只改地圖」。夜模式暗化規則保留。
- [x] 兩個 bug 修（2026-12-08 使用者回報＋測試發現）：
      ① 點地標「多一個」：選取層重畫 1.1× 圖示與原圖示重疊（pin 錨點尖端）；
         選取層改只畫尖端粉環、光暈＋微放大改畫在原點樣式裡（先光暈後圖示）。
      ② 載入後地圖全空：pointSource 非渲染源、applyFilter 後無人重填
         rawViewSource（postrender 只在 view 變更時填）；applyFilter 尾直接重填。
- [x] 載具圖示修復＋側欄 chip 圖示（2026-12-08）：根因＝gtadb 把
      standout-vehicle 歸 collectible（星星）；TAGCAT_OVERRIDE 顯示層改車。
      chip 比照 gta6map.io 側欄用法＝圖示＋名＋數；tag 級圖示
      TAG_ICON（treasure-chest/sparkle/cards/bus/hamburger/door/bridge/
      trash/bank/car/wine）＋PHOSPHOR_EXTRA 8 圖。
- [x] 圖示改 pin 徽章（2026-12-08 v2）：分類色淚滴 pin＋白 Phosphor 圖示、
      錨點＝pin 尖端；映射 6 名換：mission=flag、robbery=bank、gov=city、
      stunt=trophy、building=buildings、service=wrench。
- [x] 泡泡點擊就地展開（2026-12-08）：點泡泡＝成員抽到獨立層畫圖示、不 changing zoom；
      zoom out 還原泡泡、zoom in 保持（postrender 偵測 zoom 下降）
- [x] 移除 OL 預設「Reset rotation」死鈕（2026-12-08 使用者回報按了沒反應；本 CRS 無旋轉）
- [x] 地圖全螢幕鈕（2026-12-08）：右上角 icon、全屏 document（側欄/modal/lightbox 都留得住）
- [x] 分類圖示換 Phosphor Icons regular（2026-12-08 使用者裁示比照 gta6map.io；MIT，
      src/icons-data.js 19 圖、credits.html 記授權）；自繪 CAT_GLYPH 移除
- [x] 群聚改縮放驱動自動（2026-12-08 使用者裁示）：取消手動開關；z<7 泡泡、z>=7 獨立圖示
      （viewport 過濾層，不會卡）；阈值實測：重疊率 z4 79.5%→z8 5.6%
- [x] 選取高亮改版（2026-12-08）：黃環退件→柔白光晕＋霓虹粉環；未命名點紅點改哑棕灰
- [x] 側欄 flex 壓縮 bug（2026-12-08）：內容超高時 marker-ctl 被壓成細條→#side > * { flex: none }
- [x] 自訂景點（2026-12-07）：使用者自建點（紫色 pin 獨立圖層、隨 master 開關＋自有 checkbox）、
      新增／編輯／刪除／搜尋／?c= deep link；併進同一份匯出匯入快照（v3：records＋settings＋custom）
- [x] 放大段數：view 到 z8（z6–z8 overzoom 放大層）、圖示隨放大變大、深放大泡泡散開
      （2026-12-07 實測 maxZoom 8、z8 完整渲染、無 404；上游 day z6 因 Pages 25k 檔上限不收）


## 階段 1：資料
- [x] 確認 gtadb.org 是否提供完整 downloadable landmark 資料集 → **有**：`rolux/gtadb.org` 的 `map/data/6/landmarks.json`，5,134 筆，CC BY 4.0（`doc/gtadb-source-notes.md`）
- [x] 上游快照與正規化：`data/upstream/gtadb/{landmarks.json,MANIFEST.json}`（pin upstream commit `ab8ea60`）＋ `scripts/build_data.py` → `data/build/`
      實測：5,134 筆；176 筆無名稱；89 筆無座標；2,451 筆有 tag；129 種 tag；111 組同名（`Bridge` 48、`Bus stop` 36、`Parking lot` 23）
- [x] 推導 tile 映射公式：從 gtadb 自己的 `maps/maps.js` 推出（見 `doc/crs-and-tiles.md` 三），並用 `scripts/check_crs.py` 做過自洽檢查 → **通過**
- [x] 各 tilePath 的 z／x／y 範圍與檔案數：同一份 `maps.js` 直接讀到（`day` 31,022／z0…z5 = 7,840，2026-12-06 經 GitHub API 逐層核對；`yanis,18` 8,830；`yanis,15` 8,256；`dupzor,51` 8,178，後三者未經驗證）
- [x] **實圖目視核對**（2026-12-06）：部署預覽站 `gtavi-maps-preview.yanzilme.workers.dev`（純 canvas、重實作 CRS 公式、疊 5,045 地標），使用者目視確認標點落在正確位置、正常工作。見 `doc/deploy-notes.md`
- [x] 取 tile 到本機（2026-12-06）：`day` z0…z5 = 7,840 檔／26.2 MB，sparse checkout @ `ab8ea60`，放 `.cache/gtadb-up/gtadb/`（gitignore）
- [x] 取 `map/photos/6` 的 `,ig` 照片（2026-12-06）：2,727 檔／383 MB，同上位置。`,rl` 1,735 檔／288 MB 往後再說
- [x] 決定要用的 tilePath（2026-12-06 使用者拍板）：**`day` z0…z5 = 7,840 檔**。目視比較：`day` 是乾淨扁平底圖、適合疊繁中標記；`yanis,18` 帶燒入英文標籤會打架，v1 不用。見 `crs-and-tiles.md` 七
- [x] **收斂格線公式**（2026-12-06）：三重驗證通過——與上游 `renderMap()` 代數相同、`tileSetRanges` 七層計數與 `ab8ea60` 實際檔案樹逐層一致、z0／z5／z6 tile 表頭實測 256×256 px。舊「z5 = 32×32 檔、1,024 m/格」主張來自錯誤分層表，作廢；z5 一格 = 256 m。見 `doc/crs-and-tiles.md` 五、六
- [x] 名稱欄位清洗（2026-12-06）：拆分早已在 build（`name_en`／`area_en`）；本輪補佔位名規則。實測：**空名 176 ＋佔位名 `?` 3,285 = unnamed 3,461**（舊文件的「176 筆空名」只算了空字串）、猜名（結尾 `?`）30 筆標 `uncertain`；同名群 111 組加地區成 label，仍相撞 96 組標 `dup`（UI 以座標區分，不編流水號）。規則寫在 `scripts/build_data.py`；數字在 `data/build/report.json`。決策（2026-12-06）：unnamed 點保留為獨立圖層、預設關（使用者只玩到第二章、地圖未全開，暫時無法逐點識別；預覽頁可開關目視）
- [x] 驗證 gtadb 座標與 gtadb tile 對齊（2026-12-06 預覽站目視通過）。gtabase marker 對齊驗證留到要用 gtabase 圖片時再做
- [x] 自建分類表：分類體系已建（19 類 CAT_ZH／CAT_COLOR，build_data.py）；gtadb 的 129 種 tag 不直接用、經 TAG2CAT 映射。
- [x] 抽查對照頁 `audit.html`（上線 2026-12-06）：左我方譯名＋右遊戲內名稱輸入、
      一致／不一致判定、分類 chips＋狀態過濾＋分頁、匯出／匯入代碼（base64＋djb2）。
      結果→`scripts/audit_merge.py` 併 `data/audit/results.json`（入 repo）→
      `build_data.apply_audit` 套 verified／名稱蓋掉（zh_src=game）／zh_mismatch 標記。
      卡片未核對點標「⚠ 名稱未核對（暫用譯名）」、data verified 也點綠環。
- [x] 核對方法升級（2026-12-06）：不逐筆核 7,661。audit.html 抽樣模式（每類 N、seed 確定性）
      ＋機器疑點 zh_suspect（自譯 vs oplay 相似度過低；現 538 筆）＋整類接受 apply_cat_accept
      （judged≥10 且 match≥95% → zh_sampled）。fake 抽樣→build 接受推導實測過。
- [x] 核對策略改「玩到哪核到哪」（2026-12-06 使用者遊戲在第二章、地圖未全開，排不出整輪抽樣）：
      audit.html 加「地區」下拉（137 區、依筆數）；卡片不再逐點標「未核對」（使用者已裁定
      oplay 名與遊戲內一致），只留 zh_suspect／zh_mismatch 實質信號。抽樣工具保留備用。
- [x] 修 oplay 匯入小髒：area_en 夾帶簡體／繁體段（1,979 段）→ build `clean_en_segs` 丟 CJK 段（2026-12-06，殘留 0）
- [x] 補自譯覆蓋：index-mt-9b 機翻 5,389 條補齊（names-zh-mt9b.json，僅供互證）；
      信號重組——zh_suspect 只用 35B 高質表（538）、新增 zh_xmatch 互證（sim≥0.8，720 筆）
- [x] tile／照片重抓腳本 `scripts/fetch_assets.sh`（sparse partial clone、pin MANIFEST sha、計數驗證）
- [x] id→en→zh-TW 資料：name_zh／zh_src／verified／image_source 欄位已在 build 產物（landmarks.json 等）。
- [x] **oplay.cc 繁中譯名匯入**（2026-12-06 使用者裁定＋批準抓取）：抓 points.json（2.1 MB）＋regions.json（58 KB），
      速率自律＝單執行緒、檔間 sleep 2s、只手動不排程（見 `.cache/oplay/FETCH-NOTES.md`）。
      匯入：新點 6,467（任務 645／收集品 2,682／特技 412／犯罪搶劫 569／載具 453／武器 131…）＋
      名稱蓋 3,523 筆（標 `zh_src: "oplay"`）；總計 11,601 筆（11,512 有座標）。tags-zh 擴到 159 條。
- [x] 抽查對照頁：audit.html 上線（地區下拉＋抽樣模式）；結果經 audit_merge.py 併入 data/audit/results.json。
      `zh_src: "oplay"` 的點抽查後轉 `verified: true`
- [x] 翻譯管線（2026-12-06）：1,312 個唯一有名名稱經 Index-Translate（35B-A3B）翻成繁中草稿，零缺漏；`data/translations/names-zh.json` 入 repo；build 併入 `name_zh`（1,673 筆記錄）。**全部 verified=false，待遊戲內核對**；核對工具與流程見 data-strategy 四
- [x] 照片兩套目錄（2026-12-06）：`assets/img/gtadb/`（CC BY 4.0，包內附 CREDITS.txt 署名檔）與
      `assets/img/gtabase/`（空殼＋風險聲明，可整組移除）。照片不入 repo，build 時從 .cache 進包
      （檔名逗號改連字號）。卡片嵌 ig 縮圖、點圖開原圖、檔缺自動 hide。
      順修：build_data.py 的 photo_ig／photo_rl 原本寫死 False→改掃 .cache 照片目錄（2,727 筆 ig）
- [x] 抓取 gtabase markers.js 並解碼 → 已做（2026-12-02：7,125 筆／116 類）；只作缺項圖片與「該收哪些點」的線索，不進 base
- [x] 主線／支線任務清單：oplay-derived quests.json 進 base（2026-12-06 暫定層）；v2 章節分組擱置（見已知未確認區）。


## 階段 2：前端
- [x] **提醒 she：開始網頁前端製作之前，把模型思考調到 xhigh**（2026-12-06 已提醒並調整）
- [x] 地圖（OpenLayers + gtadb 原圖 tile，自架、不熱連結）——骨架版：自訂 GTADB 投影＋tileGrid（res [32…1]）＋tileSetRanges 門控；OL 9.2.3 vendored 於 `src/vendor/`
- [x] 分類過濾——骨架版用 gtadb tag chips 代用；分類表建好後換掉
- [x] 搜尋——中／英／地區模糊比對
- [x] 地點卡——側欄卡片（id／譯名草稿／英文名／地區／座標／tile／tags／照片旗標）
- [x] 資料載入與分簇——Cluster source（distance 30）；目前 5,134 筆，玩法層加入後近 10,000
- [x] 群聚開關（2026-12-06）——**預設關**（使用者判定泡泡影響觀賞性）；關＝全部單點紅圈、開＝群聚泡泡；
      兩圖層讀同一 pointSource、互斥切換。必要性留給使用者自決
- 骨架驗證：playwright 實測 tile 渲染、搜尋→卡片、未命名開關、縮放、紅／藍點點擊。四個坑（XYZ source 要帶 projection；OL 模板只換第一個 occurrence；tile 檔名含 z；v9 群聚特徵只有 "features" 沒有 "count"）已記在 `src/app.js` 與 `src/config.js` 註解

- [x] 地圖圖示化（2026-12-06）：19 個自繪線圖示（白 halo＋分類色）＋tag／oplay slug→分類映射；
      綠環＝已核對、黃環＝選取；無分類仍圓點。圖示不抓 oplay／gtabase。
- [x] 顯示全部／隱藏全部地圖標記（2026-12-06）：master 開關（側欄兩顆按鈕），只控圖層可見性、
      與登記核對無關；群聚／未命名開關改讀 master gate。


## 階段 3：用戶登記功能
- [x] localStorage 存登記／核對紀錄（2026-12-06）——記錄模型 `{id:{verified,note,updatedAt}}`、
      key `gtavi-maps-records-v1`；不存個人資料（免登入前提）。卡片加核對勾＋備註；已核對＝綠點；側欄計數
- [x] 匯出代碼（2026-12-06）——base64 快照＋djb2 checksum；點按鈕自動複製
- [x] 匯入代碼（2026-12-06）——checksum 驗證；彙整語意：verified 取聯集、備註取較新
      （2026-12-06 bug 修：原本“整筆取較新”會讓本地剛取消核對擋掉快照還原）；與本機相同時示“無變更”
- [x] 免登入（架構 inherent：全部本機＋代碼自帶）


## 階段 4：UI/UX
- [x] **日夜模式**（2026-12-06 完成）：預設跟隨系統（prefers-color-scheme＋change 即時跟）；
      手動選定記 localStorage（`gtavi-maps-theme-v1`）；匯出快照 v2 含 `settings.theme`、匯入還原
      （v1 舊代碼相容：無 settings 則不動本地主題）。樣式全走 CSS 自訂屬性雙版調色盤；
      夜模式只暗化 tile canvas（filter），向量標記維持鮮明。實測：切換／持久／auto 跟系統／匯入還原皆過
- [x] GTA 6 風格（不使用 Rockstar 素材）：視覺 v1 已交付（2026-12-06 Vice City 調色盤）；後續微調依個別需求追蹤。
  - [x] 視覺 v1（2026-12-06）：Vice City 日落調色盤（暖沙／深梅底＋琥珀→橙→玫→紫漸層）、
        品牌區（漸層 wordmark＋細規則線）、chips／按鈕漸層化、卡片漸層左緣。日／夜兩態截圖已驗；
        **待使用者審方向**，審後迭代細節
  - [x] 字體與圖示定案（2026-12-07）：圖示＝19 個自繪線圖示已定案；字體＝系統繁中堆疊
        （TC web font 每重量數 MB，系統字體原生品質零成本；--font-ui 變數）
  - [x] UI 大修（2026-12-07 使用者裁示「工匠氣息太嚴重」）：移除漸層文字／裝飾規則線／
        漸層按鈕／卡片漸層左緣；按鈕系統化（.btn primary/danger/block/on＋focus-visible）；
        顯示全部／隱藏全部改區段控制；配色沿用 Vice City 調色盤（符合 GTA6 風格）
- [x] 手機相容（2026-12-07）：≤820px 側欄變抽屜（頂欄浮動 ☰／日夜鈕）、觸控目標 ≥40px、
      點卡片自動拉開抽屜；playwright 390×844 實測開關／按鈕尺寸全過


## 階段 5：部署
- [x] 體量檢查：總檔案數對 20,000 上限、單檔對 25 MiB 上限——實測 dist 12,312 檔／688 MB（2026-12-06 含 ig＋rl 照片）、無單檔超 25 MiB
- [x] Cloudflare Pages 靜態部署（2026-12-06）——專案 `gtavi-maps`（Pages-on-Workers）；
      正式網域 **https://maps-gtavi.lawatch.dpdns.org**（自訂 domain），備用 gtavi-maps.yanzilme.workers.dev。
      組包 `scripts/build_pages.sh`→dist/；部署 `wrangler deploy -c wrangler.prod.jsonc`；細節見 deploy-notes
- [x] 出處／授權頁面——`src/credits.html`（gtadb 官方建議署名文字＋upstream commit SHA＋tile 範圍）
- [x] 版權聲明——credits.html（不使用 Rockstar 素材；非商業）
- [x] 照片進包：ig 2,727＋rl 1,735 全進包（2026-12-06 抓齊）。


## 階段 6：文件
- [x] 完善 doc/：8 篇（data-strategy、crs-and-tiles、gtadb-source-notes、gtabase-investigation、a1-gameplay-source、mark-tool、deploy-notes、feature-parity）。
- [x] README.md：繁中＋英文兩版上線（2026-12-09）。
- [x] `LICENSE`（MIT，2026-12-07 使用者裁定；僅程式碼——資料層 CC BY 4.0／暫用層界線見 AGENTS.md 法律紅線）


## 已知未確認（技術）
- [x] 側欄重構（2026-12-09，MapGenie 佈局）：工具列→搜尋列（X＋輸入＋搜尋鈕）→
  結果區（預設隱藏、計數＝總數、卡片＝圖示＋名＋分類・地區簡述、點卡 flyTo＋開卡＋選中態、
  空狀態文字）→分類 section（地點／收藏／載具／犯罪／活動／武器，標題摺疊；項目＝圖示＋名＋數徽章；
  tag→section 用該 tag 所屬地點主分類推，資料驅動）→「記住我的分類設定」勾選（localStorage
  gtavi.cats.v1：勾選＋摺疊狀態 reload 保留）。搜尋與分類 AND（搜尋不重置勾選）。
  雙向同步：地圖點→結果卡選中態＋scrollIntoView。側欄 320px；桌面邊緣鈕收合＋浮動鈕叫回；
  窄屏抽屜沿用。修 [hidden] 被 display:flex 蓋掉（X 清除鈕空輸入時浮出）。
  資料契約：無 desc 欄，簡述由分類＋地區合成（不編造文字）。

- [x] 浮島式側欄＋地圖資訊卡（2026-12-09）：地圖鋪滿視窗（實測 rect=0,0,viewport）、
  側欄改浮島（absolute、上／左／下 19px、寬 400、圓角 24、內捲不裁切、淡陰影）；
  收合向左滑出＋左緣浮動鈕叫回；窄屏浮動抽屜（12px 邊距、圓角 20）；
  地圖控件移右下、出處改浮動膠囊（底置中）避開浮島。
  點地標改在地圖右上浮出圓角資訊卡（#map-popup，內捲、✕／Esc 關閉），取代側欄底卡片；
  手機點地標不再自動開抽屜（卡片已在 map 上）。

- [x] 浮島捲軸美化＋點地標平滑 flyTo（2026-12-09）：#side／#map-popup 捲軸細軸、
  跟主題變色（scrollbar-color＋webkit thumb 圓角、track 透明、hover 加深）。
  拉最遠點地標：zoom in 貼近（z5）＋置中走同一個 view.animate 平移動畫
  （750ms inAndOut，不瞬移）；搜尋 flyTo 同步改 650ms 緩動。zoom ≥5 只開卡不跳。

- [x] 浮島捲軸頂／底穿模修復（2026-12-09）：#side 外殼改 overflow:hidden 只負責
  圓角裁切；捲動移到內層 #side-scroll（padding／flex／捲軸樣式都移內層）；
  #map-popup 同構（外殼裁圓角、#info 內層捲動）。捲軸／內容到極值時被圓角
  曲線自然修掉，不再穿模到角落。

- [x] 分類項目改兩列格線（2026-12-09 比照 MapGenie）：.cat-items 改 grid 1fr 1fr、
  項目單列高 29px、名稱 ellipsis、徽章靠右；捲軸距離減半（實測 scrollHeight
  3227 vs 單列約 5400；390px 寬兩列 145px 無橫向溢出）。

- [x] bug 修（2026-12-09）：「顯示全部標記」只開 master 沒清分類勾選，
  地圖依舊只顯示剛勾的幾类。修：show 時 selectedTags.clear()＋清 .cat-item.on＋
  saveCats＋applyFilter。實測用戶序列（隱藏全部→勾 loot-box→顯示全部）
  .on 清空、過濾源回全部具名點。

- [x] bug 修（2026-12-09）：收合側欄後沒有鈕叫回——#btn-side-open 原本在 #side 內，
  收合時 #side 加 transform，祖先 transform 使內部 fixed 失效、鈕跟著面板移出畫面。
  修：鈕移到 #side 外（#layout 層）。實測：收合後鈕在 (10,334) 可見、點回恢復面板。

- [x] 資訊卡錨定＋點空白收起（2026-12-09）：卡改錨在點擊點上方（隨平移縮放跟隨、
  頂邊不夠翻下方、左界避開浮島側欄）；點空白＝收起（比照其他 GTA6 地圖站）。
  修同回合抓到的 bug：singleclick p 分支漏 hit=true（加縮放動畫時弄丟），
  導致點地標卡開完同事件立刻被收。

- [x] bug：點第二隻地標不再平移（2026-12-09）：flyTo 原本只在 zoom<5 跑；
  第一次點完 zoom 已到 5，之後點別隻就完全不平移。改成每次點地標都平滑置中，
  zoom 只低於 5 時拉高、已近保持。實測：連點兩隻（落點皆 canvas）中心都到位。

- [x] 配色加橘色元素（2026-12-09）：浮島側欄改浮島後配色偏粉；依 GTA6 logo 日落漸層
  （官方中間色橘 #FF954C／粉 #FD5C88）補橘：主按鈕／marker-ctl on 改橘→粉漸層、
  分類選中改橘soft底＋橘描邊＋橘徽章、捲軸 hover／focus outline 改橘、資訊卡加日落漸層頂欄。
  深淺兩主題都調；地圖選中環維持粉（先前裁示）。

- [x] 側欄分類圖示補齊（2026-12-09）：chipIcon 加 catHint 參數；buildCats 把每個 tag
  的主分类（domCat，來自資料實計含 p.cat）傳給 chipIcon。側欄圖標與地圖 pin 同源。
  155 項裡灰點從 102 降到 1（bank，該 tag 真無分类映射）。

- [x] 側欄固定頂欄（2026-12-09 裁示）：標題＋全顯／全隱＋搜尋移出捲動層、包成 #side-top
  （flex none＋底邊線）；#side-scroll 改 flex:1 捲動。搜尋執行後自動捲回頂（結果區在捲動層頂）。
  桌面＋手機抽屜都測：捲到底三塊位置不變。

- [x] 地標資訊卡版面重組（2026-12-09 裁示）：標題列（繁中優先、英文副行）＋分類徽章（分類色點）
  ＋meta 列（地區中英／座標 monospace）＋標籤 chips；id 與 tile 降為 monospace 小字附註；
  無名稱不顯「（未命名）」佔位、無照片不顯文字行（有照片時 thumbnail 自己說話）。通用處理、非逐點。

- [x] 上游更新 A＋B（2026-12-09）：landmarks.json 升钉 a361c4dc（12-08，912KB→1,006KB）；
  照片差异更新 237 檔（新增 181／修改 56／移除 6，157MB）逐檔 raw 抓、移除檔刪除；
  重建＋部署＋live 驗證（新增檔 200、移除檔 404、live 與本地筆數一致）。
  tile 維持舊 tileset（ab8ea601）；MANIFEST 加 tile_commit／tile_note 記雙钉選現狀。

- [x] oplay 重抓（D，2026-12-09）：端點自 map 頁 JS bundle 確認（/maps/gta6/points.json＋regions.json）。
  變動：+81／-10 點、名稱修 15、地區用語修 3,065（海灘→沙灘）、座標／分類無變。
  覆蓋快照→export 衍生檔（10,061 筆）→重建→部署；live 驗證：area_zh 海灘 0、沙灘 1,119。

- [x] 底部授權欄移除「名稱核對工具」連結（2026-12-09）：連結改放 credits.html（回地圖列）。
- [x] 自訂景點圖示picker（2026-12-09 裁示）：modal 加 20 種可選圖示（19 Phosphor glyph＋純 pin），
  選取＝橘框；存 rec.icon；customLayer 逐點用 rec.icon 圖示（紫 pin＝識別色）。
  實測：picker 20 格、選 car 存檔 icon="car"、glyph 渲染正確。
- [x] bug：選取環殘留（2026-12-09）：點空白只關卡沒清 selected／selectedSource／URL。
  加 clearSelection()（關卡＋移環＋清 ?p/?c），singleclick !hit／Esc／✕ 共用。
  實測：點地標環 1→點真空白環 0、卡關、URL 清。
- [x] 自訂點調色盤（2026-12-09 裁示）：modal 加 10 色圓點色票、橘框選取態；存 rec.color；
  customLayer 逐點用 rec.color（plainPin／makePin 帶色）。實測：存 icon=car＋color=#ff954c、
  渲染橘 car pin 正確。

- [x] 移除選取環／光暈（2026-12-09 裁示：圈圈多餘）：刪 selectedLayer／
  selectedSource／pointStyle 的 isSel 光暈；選取態只供卡片錨定與 URL。
- [x] 資訊卡尾巴（2026-12-09 裁示）：卡在地標正上方、::after 三角尾巴指該地標；
  --ax 跟地標 x 夾在卡面內；空間不足翻下方時尾巴改指上（.flip）。
  外殼 overflow 改 visible、圓角裁切移交 ::before。
- [x] 機場誤標車站（2026-12-09）：根因＝oplay 把部分機場標 train-station（其資料瑕疵），
  chip 取首 tag → 顯示「火車站」。build_data 加 tag 衛生：airport＋train-station
  共存時移掉 train-station（9 筆）。live 實測共存 0、機場列顯示交通。

- [x] 尾巴穿圖示／頂緣翻閃 bug（2026-12-09）：尾巴間距改隨 iconScale 長；
  置中動畫進行中錨定動畫終點（panPending），頂緣點擊不再先翻下方。
  空間真不足時（pin 靠頂＋深 zoom）仍翻下方＝tail 指上，為設計 fallback。
- [x] 圖示 zoom-in 放大上限 2→2.4、底數 1.35→1.45（2026-12-09 裁示）。
- [x] 競賽／賽車場 chip 圖示＝自建格子旗（PHOSPHOR_EXTRA checkered-flag）。
- [x] 資訊卡不翻轉＋先出現後平移（2026-12-09 裁示）：刪 flip 邏輯與 panPending；
  卡固定地標上方、靠頂緣允許超出（被裁接受）；點擊時卡先錨定地標當下位置、
  平移過程跟隨、置中後完整可見。實測：duringPan flip=false 卡跟 pin（Δx=10）、
  top=-222 超出允許；afterPan fullyVisible；手移 pin 到 y=60：top=-327 不翻。

- [x] 游標座標讀出（2026-12-09 裁示）：右下角 zoom／全螢幕欄左側 pill、
  pointermove 更新 in-game X／Y、離地圖 hide。
- [x] yanis,18 社群底圖切換層：已抓已部署（dist/tiles/yanis18）；對齊已驗證（z1 輪廓＋z5 機場 tile 目視一致）。
  （z1 輪廓＋z5 機場 tile 目視一致）；z0…z5 共 8,830 檔（無 z6）、估 35–50MB；
  Pages 檔數 12,495＋8,830＝21,325＜25,000 ✓。抓法＝fetch_assets.sh 加
  PAT maps/tiles/6/yanis,18/*（blobless clone＋sparse-checkout）。
  注意（doc §七）：yanis 燒入英文標籤，開啟時會與繁中標籤重疊＝切換層取捨。

- [x] bug 修（2026-12-09）：getTarget() 回傳字串→addEventListener 拋錯炸掉初始化；改綁 #map。

- [x] yanis,18 社群底圖切換層（2026-12-09 裁示）：右上角按鈕切換、狀態存
  localStorage。抓 8,830 檔進 .cache；**Pages 免費上限 20,000 檔**（先前誤記 25,000）
  → 進包取 z0–z3＋z5＝7,150 檔（跳 z4、該層透出 day）；dist 19,645 檔。
  對齊驗證：z1 輪廓＋z5 機場 tile 目視一致。ranges 取自 maps.js tileSetRanges。
- [x] bug 修（2026-12-09）：自訂點點擊也平移置中（原本只開卡）；實測 center 到點。

- [x] 資訊卡過高超出頂緣（2026-12-09 bug 修）：卡高受地標上方空間約束
  （maxHeight＝可用空間）、內層 #info 捲動；圖片限高 240px object-fit cover。
  實測 ?p=L438：top=8 完整可見、pin 在卡下、可捲。
- [x] 未命名點圖示（2026-12-09）：石灰 teardrop＋白問號＝「未知」，
  與分類 pin 同尺寸（30×40）同 iconScale 縮放、同錨點；取代 3px 圓點。
  實測：render 正常、隔離未命名點點擊開卡成功。

- [x] 自訂景點分享連結（2026-12-09）：?cs=<payload> 携卡片 100% 內容
  （名稱／分類／圖示／顏色／備註／座標）；deflate-raw＋base64url（"z" 前綴，
  實測 197 字元）；無痕／新視窗直接還原；載入即耗用、URL 回 ?c=<id>。實測通過。

- [x] 滾輪縮放調參（2026-12-09）：OL 預設 deltaPerZoom_=300 太慢；改 100＋
  maxDelta_=4＋timeout_=40＋duration_=200ms。實測單格 1.2 階（原 0.33）、連滾每窗 4 階。

- [x] 任務清單 v1（2026-12-09）：側欄「任務清單」details 區＝主線 74／支線 12
  （oplay 內嵌繁中名、暫用未核對標記＋角色）；進度勾選重用 records（q: 前綴）
  → 匯出匯入快照 v4 自動涵蓋。實測：勾選計數更新、匯出含 q: 鍵、重新整理保持。
  v1 缺口：章節分組（oplay 端點未取得，chapter bundle 404）；任務無座標不連地圖。
- [x] 分類群組開關（2026-12-09 需求）：section 標題列 checkbox＝一次開／關整組圖示；
  三態（全開 checked／全關 unchecked／混合 indeterminate）；項目 toggle 後同步三態。
  實測：關犯罪組 pin 349→347（只藏「全部 tag 都藏」的點，與單一項目語意一致）、
  開回 349、點單一項目→indeterminate ✓。

- [x] 顯示／隱藏邏輯修（2026-12-09）：visOf 單一來源看 master；全隱藏態開任一組／
  任一項目＝isolated 只顯該組／該項；關到空＝全隱藏；master 切換後重建側欄三態
  （舊 checked 殘留會反轉第一次點擊＝使用者回報的 bug）。
  實測：全藏→武器單組 64 pin→再關→全藏→收藏單組 317→全顯 350 ✓。

- [x] 右鍵選單（2026-12-09 需求）：分享此座標（?at=x,y 連結、免本地自訂點；
  載入即置中）＋建立自訂景點（直接開 modal 帶座標、原側欄按鈕保留）。
  坑：#map-ctx 放 body 尾會 null 炸掉初始化（app.js 評估早於它）→ 改放 script 前。
  實測：選單／座標／modal／存點／?at= 置中／已複製反饋 全過。

- [x] 分享座標優化＋附近地標（2026-12-09）：?at= 載入 zoom6＋藍色臨時 pin＋
  卡（複製連結／在此建立自訂景點）；右鍵「附近地標 100 公尺」＝圓圈＋清單
  （圈內無點列最近 3 個、點列跳該地標卡）。座標單位＝公尺（crs 文件二）。
  關卡（clearSelection）清臨時層。實測全過。

- [x] 附近清單進卡片（2026-12-09 優化）：?at= 分享卡、既有地標卡都列
  「附近地標（100 公尺）」清單（點列跳該地標卡）；地標卡不列自己（excludeId）。

- [x] favicon 改 VI（2026-12-09 裁示）：深梅底＋日落漸層保留、字改羅馬數字 VI。
  svg 手寫＋make_favicon.py 產 PNG/ico 同步改（字號 340 維持視覺重量）。

- [x] 自訂點安全限制＋預覽優化（2026-12-09 裁示）：名稱 60／備註 200 字計數
  （超限紅字＋警告）、自訂點上限 500、儲存超限＝閃紅框＋擋下；選顏色＝圖示預覽
  馬上換色。修 pendingCoord 單一來源（openCustomModal 自設）。實測全過。

- [x] 自訂點顏色：10→20 色、picker 22→26.4px（+20%）；編輯中改色/圖示＝
  地圖 pin 即時預覽（取消還原）；_headers no-cache（index.html／app.js／style.css）
  防舊快取拿到舊版（2026-12-09 裁示＋bug 修）。

- [x] 預設自訂圖示預覽換色（bug 修："" 圖示原本靜態 CUSTOM_ICON 不變色→改 plainPin 帶色）；
  顏色 20→27（末排不單調）；展開側欄鈕與收合鈕同尺寸（22×46）同四邊圓角＋全邊框。

- [x] 側欄自訂景點清單（2026-12-09 裁示）：「我的自訂景點」details 區＝
  計數「已建立 N／500 個」＋點列（圖標帶色、名称＋分类、點列 flyTo＋開自订卡）。
  修 TDZ：NAME/NOTE/CUSTOM_MAX 移前（renderCustom 啟動讀 CUSTOM_MAX）。

- [x] 自訂景點整合進分类群組（2026-12-09 裁示）：側欄第一個 section＝
  「我的自訂景點 N/500」＋group checkbox（開關自訂圖層）＋cat-item 點列（跳地圖）；
  舊 cb-custom label 與 details 區移除、新增按鈕保留。摺疊持久（saveCats）。

- [x] 地圖版本＋測試站（2026-12-09 裁示）：正式站 maps-gtavi（gtavi-maps）不變；
  版本 v0.1.0＋編譯日期 mmddssyy（brand 下小字、build_pages 注入）。
  測試站 testing-maps-gtavi.lawatch.dpdns.org（gtavi-maps-testing、wrangler.test.jsonc、
  scripts/deploy_test.sh）。注意：原要求底線域名 DNS 不合規→改連字號。
  流程：新功能先 deploy_test.sh 驗證→再 build_pages＋prod deploy。

- [x] 分支＋域名＋快照相容契約（2026-12-09）：testing branch（開發用）；
  測試站改 dev-maps-gtavi.lawatch.dpdns.org；正式站加 maps-gtavi.avpclub.uk 共存；
  SNAP_VER=4 契約：匯入收 v≤4（v1–v3 migrate）、v>4 明確拒收（實測 v2 收／v5 拒）。

- [x] GitHub 遠端＋MIT＋雙語 README＋gh pages（2026-12-09）：remote github
  （git@github.com:Lawlietr/GTAVI-MAPS.git）；LICENSE MIT（資料層排除）；README.md／
  README_EN.md 同內容雙語；gh-pages 分支＝dist 鏡像（只推 github remote、
  lawliet origin 保持精簡）；Pages source=gh-pages、https://lawlietr.github.io/GTAVI-MAPS/ 200。


## 上游 gtadb 更新檢查（2026-12-10 調查，使用者問「無分類是否我們做錯＋上游有無更新」）
- **無分類不是我們的錯**：上游 a361c4dc 的 landmarks.json 5,855 筆中 3,373 筆（58%）分類欄位就是空的；
  build 的 3,373 無 tag 全部來自上游 L*、oplay 衍生 6,538 筆全有 tag——管線沒丟任何 tag。
  上游無 tag 的 3,373 筆裡：2,486 筆名＝「?」或空、887 筆有實名（前端看到「有圖示沒分類」約即這群）。
- **上游 HEAD 已前移**：a361c4dc（12-08）→ `12a297d`（2026-12-09「update map data」；改 landmarks.json
  ＋2 張 rl.jpg，**未動 tile**、C1/C2 裁決不受影響）。新檔暫存 /tmp/landmarks-new.json（repo 與 pin 未動）。
- 12a297d 差異：+194 新點（0 移除）→ 總 6,049；**補 tag 只有 10 筆**、2 筆被清空（L3192／L1620）；
  無 tag 3,373→3,546（新點多數也無 tag、107 筆名＝「?」）；tag 詞彙擴充（#garage／#modshop／
  #curiosities／#pay'n'spray／#clothes／#hair／#gas／#construction）、舊 tag 移除（//pink、L982 的
  events／l4）；401 筆共通記錄有變動。新增有 tag 的 13 筆偏玩法向（garage×6、The Chomp Stop 等）。
- [x] 使用者裁示升 pin（2026-12-10）並已執行：merge `90d70af`、正式站 version `a9dde400`
      （雙域名 app.js?v=90d70af-223aae98）。build 12,393→12,587（+194）；新 visible tag
      convenience（便利商店→shop）、curiosities（奇物→landmark）進 tags-zh 與 TAG2CAT；
      MANIFEST pin／sha256／bytes／日期同步、attribution 加地點照片行。測試站 live 5/5、
      正式站 smoke 5/5：places 12,489（＝12,587−98，app.js:2718 既有無座標過濾）、
      新 chip 便利商店／奇物在、L5916→fuel、隕石回歸過（tags154／pins7202／僅其暗）、
      console 錯誤 0。
- [x] credits 揭露修正同批完成（使用者裁示「修 credits.html」）：地點照片（ig／rl 4,637 張，
      CC BY 4.0）補揭露＋頁脚署名；landmarks commit 號修正為實際使用的 12a297d（原列
      ab8ea601 是 tile 的、日期也錯）；tile 補列 commit ab8ea601；繁中名稱來源段改實
      （oplay.cc 對照 10,061 筆＋本站機器自譯草稿 504 筆，全部標未核對、經 audit.html
      核對後移除）。


## 譯名批次品質發現（2026-12-10，升 pin 調查時順手發現，待裁）
`data/translations/names-zh.json` 是巢狀結構（note＋translations，1,312 筆；Index-Translate-35B
2026-12-06 高品質自譯批次，其中 504 筆進 base）。品質問題：
- 3 筆含日文假名（機械性可修、語意明確）：「Lombank」→隆バンク（應為隆銀行）、
  「Paragon Tattoo」→帕拉ゴン刺青（應為帕拉貢刺青）、「Piker Financial Center」→派克金融センター
  （應為派克金融中心）。
- 約 6–10 筆中英混：「Eden Grove」→伊甸園 Grove、「Fruitshots」→水果 shots、「Long Stretch」→
  長 stretches、「Hookah Lounge-…」→水煙 lounge-…、「Marque Hopper Hobby Store」→馬克霍珀
  Hobby 店等（部分拉丁是合法品牌名：CORA／DJB／EVR／LTD／PTT 等應保留、非全錯）。
- 此為既有問題（非本次升級引入）；全部標「未核對」、audit.html 抽查核對時會被抓。
- [x] 假名三筆已修（2026-12-10、fix/zh-kana-batch、已 merge 進 main）：隆バンク→隆銀行（L1072）、
      帕拉ゴン刺青→帕拉貢刺青（L5088）、派克金融センター→派克金融中心（L222）；build 實測三值
      到位（zh_suspect 570→567、三筆移出疑點清單）。中英混寫 21 筆候選已分類處置
      （2026-12-10、fix/zh-mixed-evidence、merge 2eeb54a、正式站 02532442）：
      12 筆合法品牌／縮寫保留（SERA、VYB、CORA、EVR、VC、AC PC、WOFL、USCAS、X、
      Vapeamin、Ti Bibliyotek、OG）；9 筆依證據修正（ig 照片招牌／day tile 地景／
      150 單位內鄰居脈絡）——真理之穀物、皮維斯、特奎斯塔社區外聯計劃、
      花店 Chang 泰式與壽司、長帶、Fwo A 草藥店、露絲與塔瑪的市場-Ewo A 草藥店、
      馬克霍珀嗜好品店、德里布爾；全部仍標未核對、audit 照樣抽查。
      外部地圖站實測不涵蓋這些小點（搜索無果、GTA6Atlas 之類僅數百筆具名地標）；
      mt9b 機翻基準未清（避免變動 zh_xmatch 統計）；Diaz 點（L1130）的值被 oplay
      佔位名蓋掉（2026-12-09 裁示既有行為）、修正留在草稿層。
- [x] 全值體檢（2026-12-10、fix/zh-suspect-audit）：names-zh 全值掃——假名／簡體／
      音譯殘留 0；小寫拉丁 16＋所有格 2 → 11 筆草稿修正（伊甸園林、水果烈酒吧、
      水煙沙龍…、Podium 體育、維修與回收、瓦納羅航運終端、北／南 Venture 公寓、
      野山羊酒館、摩吉托·梅、帕帕斯科）＋7 筆品牌保留；其中 10 筆顯示層被 oplay 蓋、
      屬簿記層。顯示層精掃（收緊模式）真 artifact 僅 Pfister 1 筆（oplay z 欄殘留
      sports car、非遊戲內名）→ OPLAY_ZH_OVERRIDE 修正（zh_src=self；.cache raw 優先、
      改 raw 等於偽造來源、故顯式覆蓋）。誤報源記錄：・（U+30FB）分隔號、皇后／蜂后
      之「后」、品牌專名內部小寫、《》書刊原題。
- [x] 上游 12a297d 的 2 張 rl.jpg（L5110／L5863）已進 .cache（map/photos/6/）；build_pages.sh
      批量複製段會帶進 dist（assets/img/gtadb/{id}-rl.jpg）。部署驗證見本節末驗證記錄。
- [x] 簡轉繁正字清理（2026-12-10、fix/simplified-traditional-cleanup）：31 檔 484 行——TODO.md、
      src 9 檔、scripts 12 檔、doc 8 檔。範圍較原清單擴大：掃描 scripts/doc 又見 363 字（多為註解）。
      詞級對應：词干→詞幹、干净→乾淨、重复→重複、复核→覆核、復制→複製、这里→這裡。
      合法保留（非漏網）：馬里亞納／里阿爾托（地名譯名）、公里（單位）、build_names.py 5 筆
      data literals（郡名鍵值）。驗證：44 檔終掃 0 殘留（字級＋詞級）、node --check／py_compile／
      bash -n 全過、build_data.py stash 對照測試＝轉換零行為影響（純註解）、build 輸出雜湊比對
      （假名修正完整反映）。使用者可見字串 2 處：index.html:194「點列跳到該點」、app.js
      toMark.title「把這個景點複製進標記草稿」。
- 驗證記錄（2026-12-10、測試站 version 24f28195、dev-maps-gtavi.lawatch.dpdns.org）：
      ① 兩張新照片 200（L5110-rl.jpg 120KB、L5863-rl.jpg 934KB）、dist 照片 4,640 檔；
      ② live 假名三值：L1072 隆銀行、L5088 帕拉貢刺青、L222 派克金融中心、count 12,587；
      ③ UI 字串「點列跳到該點」「複製進標記草稿」到位、版號 app.js?v=e758c2d-0a5d2e4d；
      ④ obscura 實測：console 錯誤 0、chips 155、便利商店 83 與奇物條目到位。
- [x] 奇物同名 chip 已合併（2026-12-10、feat/qiwu-chip-merge、merge 453966e、正式站 5b1cb9c7）：
      build_data.py 加 TAG_ALIAS 把 curiosities（複數、新 pin、僅 L3844 一點）整併到 curiosity
      （單數、舊寫法）；側欄單條「奇物 6」（原 奇物5＋奇物1 兩條）。
      實測：測試站 5e3073fc、正式站雙域名——chips 154、console 錯誤 0、count 12,587 不變。

### i18n S6：簡體中文＋語言選單（2026-12-31 使用者裁示）
- ✅ **S6a 三語框架＋選單（4f2ae15，測試站 9f46968a）**：getLang/detect/setManual 支援 zh-cn；
  語言鈕改四項下拉（跟隨系統／English／繁體中文／简体中文）與日夜同款互動；dict zh-cn 層缺 key
  退回繁體；html lang 三態；快照 settings.lang enum 相容（v5 內、不升版）。
  驗證：選單開合／選中態／手機版／Esc／點外面／重載持久化／console 0。
- ✅ **S6d 選單三項化（1aee634）**：拿掉「跟隨系統」項（使用者裁示：自動只在首次、選過即固定）；
  未選過時高光目前偵測語言；aria 文案簡化。
- ✅ **S6b 簡體 UI 字典 256 keys（7310227，測試站 a7cc04bf）**：Index-Translate 35B 分批轉＋
  輸出＝輸入的行用 9b 重試＋長文案 27 對逐條人工定稿（模型擅自改寫處已修）。守門＝
  scripts/check_zhcn_dict.py（缺 key exit 1）。驗證＝zh-cn 模式字典層繁體殘留掃描 0、
  menu 三項高光、console 0。OpenCC 字表因此**不需要**（UI 自有文案走模型＋人工）。
- ✅ **S6c-1 分類詞簡體層（156c904）**：tags-zhcn.json 160 條（模型轉＋通讀定稿，品牌名
  Ammu-Nation／Bad Boys／Dexter／提款機／直升機坪 等 8 處人工修）＋labels.js CAT_CN 19 條
  人工定稿；catLabel/tagLabel zh-cn 分支缺 key 退回繁。測試站分類列實測＝公交车站／街頭小吃。
- ✅ **S6c-2 資料層簡體化（gta6map 名稱層，測試站 5e0acf04）**：來源＝gta6map.io/zh-CN
  （使用者澄清口誤：oplays 沒有簡體版；gta6map 的簡體＝遊戲內官方簡體、使用者比對過）。
  採集＝scripts/fetch_gta6map.py（74 分類頁＋mission/region/weapon/vehicle/credit，
  雙語 zh-CN／zh-TW 共 157 請求，4.2s+抖動、退避、斷點續傳，全部 fail=0）；
  衍生表＝data/upstream/gta6map-derived/（4,824 條 id→en/cat/座標/zh_cn/zh_tw＋missions 198）。
  build 注入＝apply_g6cn 四級配對（zh_cn 3,431 點、quests 76/86、地名 653/1,452）；
  前端＝dispName/searchHay/地名 label/任務列 zh_cn 分支＋AREA_CN 地區欄映射（names 層複用）。
  交叉核對＝zh_cross（ok 2,447／ok_core 128／na 288／diff 566），diff 全部已在 audit ⚠ 清單。
  驗證＝zh-cn 模式搜尋簡繁詞互查全中、卡片/任務列簡體、audit 頁正常、console 0。
  方法文件＝doc/multilingual.md（含加第四語言步驟）；AGENTS/data-strategy 已更新。
- 🔲 **待使用者裁定（本輪產出的三個選擇）**：
  1. **補不補「他們有、我們沒」的點**（數字已覆核修正，先前 995 高估）：
   全量距離復核 1,393 條未配點＝1,096 條我方 ≤12 單位內已有點（他們把近距物體拆條、
   配對被搶；多數同一物，都會點附近巧合者少數無法排除）＋6 條 gtadb 有點只是名字不同＋
   **291 條真缺口**（gtadb 與我方都沒，距離與名稱雙查過）：隕石 182、random-event 24、
   火烈鳥 17、bar 12、easter-egg 12、special 車 8、武器 7、名錶 5、保險箱 4、其他 22。
   gtadb 最新快照（12-09）抽隨機 10 條雙查＝這些玩法物 gtadb 全沒有（名稱相似度 0.43–0.64）。
   Vinewood Beach 是雷歐奈達真實地名（gtadb 10 點），非 GTA5 混入。
2. **任務清單擴充**：他們 198 vs 我方 86，id 重 75；他們獨有 124 條**名稱零重複**
   （主角日常任務＋stranger 支線，如買花／剪頭髮／冥想），全部新任務＝清單 86→~200，
   與遊戲內 100% 進度對齊；我方 11 條他們沒有（凱爾／肯頓／複製鑰匙等）。
3. audit ⚠ 清單現在多了兩家互斥的實質疑點（如 保險箱・Keyline 油畫 vs 保險箱：輪廓繪師、
     照顧傑森 vs 扮演護士）——她實機玩到哪核到哪即可，清單不用另外處理。


## 2026-12-11 上游同步（landmarks＋照片）

- [x] landmarks 快照同步 `78e8700`（2026-12-11）：+232 新點（總 6,281）、703 筆更新、0 刪除；
      MANIFEST 同步新 SHA／日期／bytes／sha256；`data/build` 重建（commit 33bbc8e）。
- [x] 照片同步 295 檔（added 125／上游重產 170／上游已刪 3）：ig 2,933＋rl 1,828＝4,761 檔；
      `.cache/gtadb-up` 與 dist 同步落地；三站部署驗證（added 200／removed 404／?v= 雜湊一致）。
- [x] credits／AGENTS／playbook／basemap-styles 的檔數與 pin 數字更新為同步後現況。


## 2026-12-12 上游同步（landmarks＋照片，d24c2e6）
- [x] landmarks 快照同步 `d24c2e6`（2026-12-12）：上游 6,281→6,383 筆（+102 新點、0 刪除）；
      既有 159 筆變動（79 改名／區域文字整併「Vice Decor District」→「Decor District」、57 座標微調）；
      MANIFEST 同步 SHA／日期／message／sha256／fetched_at；`data/build` 重建（13,181 筆）。
- [x] 照片同步 25 檔（added 18／替換 6／上游已刪 1）：ig 2,940＋rl 1,838＝4,778 檔；
      `.cache/gtadb-up` 與 dist 同步落地（dist 14,928 檔）。
- [x] tile 驗證未動：上游 HEAD 的 `map/tiles` 與 `maps/tiles` 樹雜湊與 ab8ea601 完全相同
      （day、yanis,18 等全部未動）；MANIFEST tile_note 記錄驗證、移除過時 12a297d 敘述。
- [x] 地名層重建：names.json 1,452→1,464 筆（street 36→48：區域文字整併後挖出更多路名段）；
      audit_labels 體檢過（z4 空格 0、無同名異常）。
- [x] credits／AGENTS／playbook／basemap-styles 數字更新；順帶修正 credits.html 滯久的
      landmarks commit 行（12a297d→d24c2e6）與 llms／docs／meta 的過時數字
      （12,587／4,637／1,452），分類敘述對齊實際（19 主分類／165 細標籤，UI 過濾器＝CAT_ZH 19 項）。
- [x] 正式站部署驗證：version `ae96347b`、`?v=1e6b3fb-9527bd99` 雙域名一致、landmarks 13,181／d24c2e6、
      names 1,464、新照片 200、上游已刪照片 404、llms.txt 200 新數字。
- [x] gta6map probe（零請求，2026-12-12）：12-10 的 chunk／衍生表**已含大部分新點名稱**
      （Bonds Bistro＝邦兹餐吧、Milk King、Fitz-Gerald、Bellissima 等都在）→ **不需重採**。
      102 新點分類：~27 個有名點是 oplay M 點的同名孪生（已有繁中名，如 Onyx Salon→瑪瑙沙龍、
      Bonds Bistro→飢伴餐酒館）；8 個直接拿到 zh_cn（g6 配對）；其餘為空白名點（上游未命名）。
      L6312／L6313 的 zh_cross=diff 已自動進 audit ⚠機器疑點（設計內）。

## 2026-12-14 上游同步（landmarks＋照片，d9a1232）

- [x] landmarks 快照同步 `d9a1232`（2026-12-13，4 commits）：上游 6,383→6,545 筆（+162 新點、0 刪除）；
      既有 187 筆變動（54 改名／48 座標／84 tags 調整、時間戳全數更新）；MANIFEST 同步 SHA／日期／message／sha256／fetched_at；
      `data/build` 重建（13,342 筆）。
- [x] 照片同步 22 檔（added 11／替換 11，selective 自 blob:none clone 挑檔約 13.5 MB，非全抓 1.1 GB）：
      ig 2,947＋rl 1,842＝4,789 檔。
- [x] tile 驗證未動：d24c2e6→d9a1232 tile 樹 0 檔變動（day、yanis,18 未動）；tile_commit 維持 ab8ea60、MANIFEST tile_note 記錄。
- [x] g6 補點去重吸收：g6-zwr9hpsd（Under the Bridge: Kalaga Reservoir）距 L2816「Bridge」11.8 單位（≤12 規則）
      → apply_g6_add 吸收，淨 +161 點（162 新－1 吸收）。
- [x] 地名層重建：names.json 1,464→1,463 筆（24 筆變動；鸚鵡灣水體標籤消失——上游座標／名稱變動影響分組，
      audit_labels 體檢過；要補回可用 data/labels-extra.json 補）。
- [x] credits／AGENTS／playbook／basemap-styles／llms／docs／meta／i18n 數字與 pin 更新（13,342／4,789／1,463／d9a1232）。
- [x] 三站部署驗證：正式 `51f5446d`（雙域名）、測試 `8e596a89`、本地 docker force-recreate；實測 landmarks 13,342／
      L6384 ig 照 200、CREDITS d9a1232、names 1,463、`?v=3400474-861938c7` 四端點一致。


## 2026-12-14 隨機事件名稱交叉核對＋064 譯名修正
- [x] Brandom-event-064 譯名：「泥石流技師」→「泥地競速技師」（中間值）→「幫威曼發動老車」
      （定稿，依据 oplay 條目 https://oplay.cc/gta6/c/egg.wyman-car-trouble、描述與我方條目完全一致；
      走 OPLAY_ZH_OVERRIDE，只改名、座標/tags 未動）。
- [x] 繁中參照來源與術語表入文件（doc/multilingual.md 節五＋AGENTS.md 指標）：優用 oplay 條目頁／
      章節攻略、gta6map zh-TW 交叉參照、4Gamers 主線名；找不到來源保留原文、不對英文直譯。
- [x] 隨機事件名稱交叉核對（零請求：g6 衍生表已含 115 條 random-event）：配對 45/115、
      match 7／diff 37／placeholder 1（Brandom-event-021 我方佔位「隨機事件」、g6 真名
      「卡在泥巴裡的廂型車」可採納）；產物 data/audit/random-events-crosscheck.json＋
      scripts/xcheck_random_events.py（可重跑，build_data 之後跑）。
- [x] 兩個修正：random-event 配對名稱守門（規則3 對 random-event 須英文名相容或相似≥0.5，
      錯配去除、如 Swamp Monster↔Bigfoot Sighting）；diff→audit ⚠ 迴圈原置於 apply_g6cn 之前
      （恒 0、通道死），移位修正後疑點 559→1,097。
- [x] 三站部署驗證：譯名 `914c57ed`／`a9de25f6`、核對 `6bf42fc1`／`d5c42bb9`／docker force-recreate；
      四端點實測一致（隨機疑點 32/520、總疑點 1,097、064✓、count 13,342）。

## 上游 gtadb 同步（2026-12-17）
- [x] 查上游＝`d9a1232 → cefb371`：資料層動了（＋181 新點、改名 252、座標移動 164、名字清空 32），
      **tile 沒動**（`day`／`yanis,18` tree SHA 與 tile pin 相同）→ 沒重抓 tile。
- [x] 譯名保全（結構性修正）：新增 `scripts/export_zh_byid.py` ＋ `build_data.apply_zh_carryover()`。
      譯名原本按名稱查表，上游改名就查不到；現在按 id 補回。`report.json` 新增 `zh_carryover`。
- [x] 照片增量補齊：620 檔（140 MB，走既有 partial clone 只拉缺的 blob）＋刪 2 張上游已刪的舊照；
      cache 現況 ig 3,230／rl 1,953＝5,183 檔。
- [x] 腳本修正：`fetch_upstream.sh` 的 MANIFEST 現在也寫 `bytes`／commit 日期與訊息／`fetched_at`
      （舊 `bytes` 1,077,565 是錯的、實際 1,112,664）；`build_pages.sh` 的 CREDITS.txt 上游 commit 改讀 MANIFEST。
- [x] 三站部署與實測：正式 `9c56e65b…`／測試 `2a0ccdf1…`／docker 重建快照＋force-recreate；
      stamp `debec04-2ce176a4` 三站一致、count 13,521、新照 200、舊照 404、docker z6 真 tile 200。
- [x] 上游新名字的官方譯名對照：新增 `scripts/crosscheck_new_names.py`，產
      `data/audit/new-names-crosscheck.json`。本輪 199 筆新解出名字、其中 105 筆已由既有通道
      （主要 oplay 按 name_key）拿到繁中名；**94 筆仍缺**，對照結果 **30 筆有官方繁中**
      （21 筆 oplay 與 gta6map 完全一致、5 筆只差分隔符（・／-）、3 筆只有 oplay 有、
      1 筆兩家不同＝L952）、**64 筆無官方名**（依裁定保留英文）。採納與否待使用者裁。
- [x] 採納其中 **28 筆**（2026-12-17 使用者裁「好」）：新增 `scripts/export_zh_official.py` 與
      `data/translations/zh-official-byid.json`，由 `build_data.apply_zh_official` 套
      （標 `zh_src:"oplay"`、未核對；26 筆有 gta6map 互證）。不採 2 筆（`L952` 兩家選的不是同一間店、
      點已拆遷；`L5271` oplay 給「遊艇碼頭」語意不符）＝寫在腳本的 `EXCLUDE`。
      其餘 64 筆無官方名、保留英文。順手補上一個疏漏：上一輪重建跑在補照片之前，
      線上 `photo_ig`／`photo_rl` 旗標少 283／111 筆，這一輪補回（檢查法見 playbook 九）。

## 上游 gtadb 同步（2026-12-19）
- [x] 查上游＝`9721278f → c3fe4f18`：＋60 新點（總 7,003）、199 筆變動（改名 21、
      tag 14、座標移動 20、`?`→「? 地區」141、`?`→真名 3）；**tile 沒動**
      （整棵 tree SHA 與 ab8ea60 相同）→ 沒重抓 tile；MANIFEST tile_note 記比對。
- [x] 譯名保全：`export_zh_byid.py` 重匯（10,669 id、佔位名 240 剔除）；
      carryover 23 筆（含改名既有譯名）；`L1909` 清空不補、新 id `L6954` 同名補回。
- [x] 照片：net 僅 `L509` ig／rl 重編（上游輪內刪 5 檔後又還原，net 0 刪除）；
      ig 3,358／rl 2,025＝5,383 檔；build 旗標與 cache 數一致。
- [x] 官方譯名對照：56 筆候選→採納 2（L1688、L6959）、不採 12（配到 oplay 佔位名
      「未命名飯店」、dist 78–136＝EXCLUDE）、42 筆無官方名保留英文；採納表 67→69。
- [x] tags-zh／zhcn 補 `streetfood` slug 變體（街頭小吃／街頭小吃）。
- [x] 部署與實測（正式站＋測試站＋docker 三站推，2026-12-19 使用者要求）。

## 過時項清理（2026-12-20）

> 以下自 `TODO.md` open 清單移除（每項理由如下），逐字保留。
> 1. 「25 個水域撐不起重複」— 結論已含在項內：無合法邊界來源→不做（限制見 doc/place-labels.md）。
> 2. 「1.2 km 細格 1 格」— 結論已含在項內：不標是正確的。
> 3. 「深 zoom 的真細節卡在 day z6」— 兩條出路均已排除（R2：2026-12-10 裁示不主動提；砍照片：換不太到額度）；限制見 doc/basemap-styles.md、替代路見 doc/vps-deployment-eval.md。
> 4. 「P4 架構級（未排程）」— 2026-12-09 memo，其中「view 無 extent 約束」經使用者裁定為期望行為（AGENTS「不要鎖住可拖曳範圍」）、「yanis 缺 z4」已解除（yanis z0–z4 已進包）。
> 5. 「道路名：確認遊戲內是否有中文名」— 已裁示：路名在遊戲內就是英文、路名記錄中文名即英文名（AGENTS「技術棧」語言段）。
> 6. 「待提醒：audit 實機核對（suspect 570…）」— 數字已被 2026-12-17／12-19 兩輪 audit 項取代，項內另有重複殘句。
> 7. 「已知未確認」註記 2（gtabase 欄位）、註記 3（tile 範圍）— gtabase 調查已結論（doc/gtabase-investigation.md）；tile 範圍已實測記載（AGENTS「tile 層級」、doc/basemap-styles.md）。

- [ ] **25 個水域撐不起重複**（只有 1–2 個支撐點、沒 polygon）：要沿岸重複需要邊界來源，
      目前沒有合法來源 → 不做就是不做。見 doc/place-labels.md 已知限制。

- [ ] **1.2 km 細格仍有 1 格完全沒地名**（州西部鄉野，格心 (-5400,5400)）：
      該地在資料裡只有收集品點，沒有具名地區 → 不標是正確的。

# TODO.md — GTAVI-MAPS



- [ ] **深 zoom 的真細節卡在 day z6**：上游 `day` 有 z6（23,182 檔）但 Pages 檔數裝不下，
      兩站目前 z6–z8 都是 z5 tile 自動放大（清晰度相同）。要更清楚＝開 R2 放 day z6（另加 2–3 小時
      寫讀檔層），或砍照片等其他檔案換額度（換不太到，23,182 檔太多）。

- [ ] P4 架構級（未排程）：無 polygon 也無道路中心線（路名只能從點來，現 31 筆）、
      標籤層與 pin 層不共享碰撞系統、核對狀態不進標籤（99.7% 未核對）、view 無 extent
      約束可拖進空白、names.json 580 KB（gzip 80 KB）全量載入、自訂景點沒有文字標籤、
      yanis 缺 z4（該層按鈕沒反應）、日夜鈕是 UI 主題不是日夜地圖。

- [ ] 道路名：確認遊戲內是否有中文名（官方地圖多為英文）


2. gtabase `k`、`vc`、`vid`、`submitted_vip` 欄位用途

3. gtadb tile 各 tilePath 的完整 z／x／y 範圍（本地 sparse-checkout 後直接數檔案）

- [ ] 待提醒：audit 實機核對（使用者實機時間；機器側現況 suspect 570、mismatch 0、verified 0）。主線／支線清單已改列擱置項、不在此重複。
  機器側現況：suspect 570、mismatch 0、verified 0）。


## 已知未確認（技術）：landmarks.json index 2／5／7（2026-12-31 定案）

- [x] gtadb `landmarks.json` 的 index 2／5／7 欄位用途：index 2＝`ig` 照片像素尺寸、
  index 5＝`rl` 照片像素尺寸（與 `.cache` 照片檔實際尺寸逐筆一致，例 `L1` 的
  `[1142, 720]`／`[676, 560]`）；index 7＝6 字元十六進制 hash，非唯一 id
  （7,486 筆僅 3,570 個不同值；同一實景對應物的兩筆共用，如 `L61`／`L705` 皆 `99116c`）。
  `build_data.py` 不用這三欄：照片有無已由掃描照片目錄決定，無功能影響。

## 水域重複譯名（2026-12-30 重新對帳、2027-01-02 裁定落地）

- [x] 舊例（孔雀灣／鸚鵡灣 129 m）失效——鸚鵡灣在 12-14 上游同步時消失。重新對帳：現行
      ≤400 m 共 14 對，13 對相鄰不同地物（無須處理）；唯一同一地物重複＝Maroon Key
      （栗紅礁／深紅礁島）。使用者實機裁定官方繁中名＝**馬龍礁島**（音譯系，與簡中
      马隆礁岛 一致）。落地：labels-extra override 改名＋移除 area-zh.json 機翻草稿
      （深紅礁島幽靈記錄來源）；重建後 names.json 僅一筆馬龍礁島、三檢查腳本 exit 0、
      正式站線上抽樣確認（merge `4340b1e`、Version `f904d29b`）。明細與已知限制
      （landmark 卡片名滯後、需管線按 en 去重才能修）見 `doc/water-name-pairs.md`。
      包坎礁島／小海灣／海牛灣走既有 audit 抽查隊列（未譯地名／P3 項）。
