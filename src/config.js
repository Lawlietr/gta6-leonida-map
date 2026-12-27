// 前端設定：資源路徑與 tile 範圍。
// 開發時 tile 走本地 .cache（gitignore）；部署時改 tileUrl 指向站內路徑（階段 5）。
window.GT_CONFIG = {
  // 檔名含 z：{z},{ty},{tx}.jpg（與 tile 目錄下的實際檔名一致）
  tileUrl: "../.cache/gtadb-up/gtadb/maps/tiles/6/day/{z}/{z},{y},{x}.jpg",
  // yanis,18 社群底圖（2026-12-09 裁示：切換層）；ranges 同源 maps.js @ ab8ea60。
  // 覆蓋範圍與 day 不同：yanis 缺檔處透出 day（透明＝不遮底圖）。
  yanisUrl: "../.cache/gtadb-up/gtadb/maps/tiles/6/yanis,18/{z}/{z},{y},{x}.jpg",
  yanisRanges: {
    0: [[0, 0], [3, 3]],
    1: [[1, 1], [6, 6]],
    2: [[2, 2], [12, 12]],
    3: [[5, 5], [25, 24]],
    4: [[10, 10], [51, 49]],
    5: [[21, 21], [103, 99]],
  },
  // yanis 原生 tile 只到 z4（z5 不進包）：兩套樣式都完整是 21,328 檔，爆 Pages 20,000 上限。
  // z5+ 不回退 day：app.js 的 yanisTileGrid 截在 z4，OL 自動放大 z4 圖格（會糊，但維持社群樣式）。
  // yanisRanges[5] 只供 docker（build_docker_dist.sh 把 yanisTileGrid 擴到 z5）。
  // 照片路徑模板（上游檔名含逗號：{id},ig.jpg；組包時改連字號，見 build_pages.sh）
  photoUrl: "../.cache/gtadb-up/gtadb/map/photos/6/{id},ig.jpg",
  // 標記層截圖（2026-12-09 v1）：build 期從 .cache/mark/img 拷進 dist
  markPhotoUrl: "assets/mark/img/{id}.jpg",
  // 標籤繁中譯名（自建譯，見 data/translations/tags-zh.json）
  tagsZhUrl: "../data/build/tags-zh.json",
  // 簡體標籤譯名（i18n S6，data/translations/tags-zhcn.json）
  tagsZhcnUrl: "../data/build/tags-zhcn.json",
  dataUrl: "../data/build/landmarks.json",
  // 地名表（2026-12-10）：一個地名一笔 record，帶層級／min_zoom／標签點
  namesUrl: "../data/build/names.json",
  // 任務清單（主線／支線，oplay 衍生暫用層；2026-12-09）
  questsUrl: "../data/build/quests.json",
  // day 的 tileSetRanges（上游 maps.js @ ab8ea60，與 doc/crs-and-tiles.md 六同源）。
  // 範圍外不發 tile 請求（否則一頁 hundreds 個 404）。
  dayRanges: {
    0: [[0, 0], [2, 3]],
    1: [[1, 1], [5, 6]],
    2: [[2, 2], [10, 12]],
    3: [[4, 4], [20, 25]],
    4: [[8, 8], [41, 51]],
    5: [[17, 17], [83, 103]],
  },
};