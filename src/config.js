// 前端設定：資源路徑與 tile 範圍。
// 開發時 tile 走本地 .cache（gitignore）；部署時改 tileUrl 指向站內路徑（階段 5）。
window.GT_CONFIG = {
  // 檔名含 z：{z},{ty},{tx}.jpg（與 tile 目錄下的實際檔名一致）
  tileUrl: "../.cache/gtadb-up/gtadb/maps/tiles/6/day/{z}/{z},{y},{x}.jpg",
  // 照片路徑模板（上游檔名含逗號：{id},ig.jpg；組包時改連字號，見 build_pages.sh）
  photoUrl: "../.cache/gtadb-up/gtadb/map/photos/6/{id},ig.jpg",
  // 標籤繁中譯名（自建譯，見 data/translations/tags-zh.json）
  tagsZhUrl: "../data/build/tags-zh.json",
  dataUrl: "../data/build/landmarks.json",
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