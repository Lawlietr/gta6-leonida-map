// GTAVI-MAPS 前端骨架（階段 2）。
// 座標系：gtadb 的 in-game 空間（doc/crs-and-tiles.md 三、五）。自訂投影 GTADB：
// 線性、extent [-16384, -16384, 16384, 16384]（landmark 的 x／y 直接當座標用）、y 向上。
// tile：day z0…z5，檔名 {z},{ty},{tx}.jpg；tileSetRanges 外的格子不發請求（config.js）。
"use strict";

// 用 var：init 有幾處頂層呼叫（例：renderCustom 在 map 建立之前）會叫到 labelPinPass，
// const／let 在宣告列之前是 TDZ，讀它會丟 ReferenceError（實測炸掉整個 init）。
var mapReady = false;

const CFG = window.GT_CONFIG;
const TRANSP =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

// ---- 日夜模式（階段 4）----
// themePref：auto（跟隨系統）／light／dark；手動選定的值記在 localStorage。
const THEME_KEY = "gtavi-maps-theme-v1";
let themePref = "auto";
try {
  themePref = localStorage.getItem(THEME_KEY) || "auto";
} catch {
  themePref = "auto";
}
const darkMql = matchMedia("(prefers-color-scheme: dark)");
function effectiveTheme() {
  return themePref === "auto" ? (darkMql.matches ? "dark" : "light") : themePref;
}
function applyTheme() {
  document.documentElement.dataset.theme = effectiveTheme();
  for (const b of document.querySelectorAll(".theme-menu .drop button")) {
    b.classList.toggle("on", b.dataset.theme === themePref);
  }
  // icon 跟 themePref：跟隨系統＝半日半月、日＝太陽、夜＝月亮（實例＝側欄標題列）
  for (const tb of document.querySelectorAll(".theme-menu .icon-btn")) {
    tb.classList.toggle("eff-auto", themePref === "auto");
    tb.classList.toggle("eff-light", themePref === "light");
    tb.classList.toggle("eff-dark", themePref === "dark");
  }
}
function setTheme(t) {
  themePref = t;
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {
    /* 存不了不中斷操作 */
  }
  applyTheme();
}
darkMql.addEventListener("change", () => {
  if (themePref === "auto") applyTheme();
});
applyTheme();

const EXTENT = [-16384, -16384, 16384, 16384];
// z0…z5 有真 tile；z6/z7/z8 是放大層（tile 不到，OpenLayers 用 z5 圖自動放大）。
// 上游 day 有 z6（23,182 檔）但 z0…z6 共 31,022 超 Pages 25,000 檔上限 → 不收，
// 用放大層換取「繼續放大、圖示散開」的體驗（見 doc/crs-and-tiles.md 二）。
const TILE_RESOLUTIONS = [32, 16, 8, 4, 2, 1]; // z0…z5；一格 256px：z5 一格 256 m
const RESOLUTIONS = [...TILE_RESOLUTIONS, 0.5, 0.25, 0.125]; // +z6/z7/z8（放大）

// 預設視圖（2026-12-11 使用者裁示）：重刷時預設 z0 呈現完整地圖，
// 並往右移半個側欄寬，讓陸地不被左側浮動側欄遮住。
// 陸地中心實測自 build 資料（x −9832…3147 → 中心 −3342；y −8325…9417 → 中心 546）；
// 側欄 #side＝left 19px＋寬 400px（浮動卡片、地圖全螢幕在它下面）。
const LAND_CX = -3342;
const LAND_CY = 546;
function defaultViewCenter() {
  // 中心固定陸地中心（2026-12-31）：側欄是浮動覆蓋、不移視圖中心。
  // 舊版依側欄寬移中心→開合狀態變化時地圖滑动＝使用者感知「被推一邊」。
  return [LAND_CX, LAND_CY];
}
const GTADB = new ol.proj.Projection({ code: "GTADB", units: "m", extent: EXTENT });
ol.proj.addProjection(GTADB);

function inRange(z, tx, ty) {
  const r = CFG.dayRanges[z];
  if (!r) return false;
  const [[x0, y0], [x1, y1]] = r;
  return tx >= x0 && tx <= x1 && ty >= y0 && ty <= y1;
}

const tileGrid = new ol.tilegrid.TileGrid({
  projection: GTADB,
  extent: EXTENT,
  tileSize: 256,
  resolutions: TILE_RESOLUTIONS, // tile 只到 z5；view 的 z6+ 由 OL 自動放大 z5 圖
});

const tileSource = new ol.source.XYZ({
  projection: GTADB, // 不設的話 XYZ 預設 EPSG:3857，getTileGridForProjection 會丟棄自訂 tileGrid
  tileGrid,
  url: CFG.tileUrl,
  // OL 的模板只替換每個佔位符的第一個 occurrence，檔名裡的 {z} 會被留下；
  // 所以 URL 這裡自己從 tile 座標組（replaceAll）。範圍外的格子給透明圖＝不發請求。
  tileLoadFunction: (tile) => {
    const [z, tx, ty] = tile.getTileCoord();
    tile.getImage().src = inRange(z, tx, ty)
      ? CFG.tileUrl
          .replaceAll("{z}", String(z))
          .replaceAll("{y}", String(ty))
          .replaceAll("{x}", String(tx))
      : TRANSP;
  },
});

const tileLayer = new ol.layer.Tile({ source: tileSource });

// ---- yanis,18 社群底圖（2026-12-09 裁示：切換層）----
// 同格線重合（對齊已驗證）；yanis 缺檔處透明＝透出 day 底圖。
// yanis 獨立 tileGrid 只到 z4：OL 的 getZForResolution 把超出最高層的請求
// clamp 到 z4，view z5+ 會自動放大 z4 圖格（與 day 的 z6–z8 同一機制）。
// 所以放大不再回退到 day 樣式，而是維持社群樣式（會糊，但樣式不跳）。
const yanisTileGrid = new ol.tilegrid.TileGrid({
  projection: GTADB,
  extent: EXTENT,
  tileSize: 256,
  resolutions: TILE_RESOLUTIONS.slice(0, 5), // z0–z4
});
const yanisSource = new ol.source.XYZ({
  projection: GTADB,
  tileGrid: yanisTileGrid,
  url: CFG.yanisUrl,
  tileLoadFunction: (tile) => {
    const [z, tx, ty] = tile.getTileCoord();
    const r = CFG.yanisRanges[z];
    const inR = !!r && tx >= r[0][0] && tx <= r[1][0] && ty >= r[0][1] && ty <= r[1][1];
    tile.getImage().src = inR
      ? CFG.yanisUrl
          .replaceAll("{z}", String(z))
          .replaceAll("{y}", String(ty))
          .replaceAll("{x}", String(tx))
      : TRANSP;
  },
});
const yanisLayer = new ol.layer.Tile({ source: yanisSource });

// ---- 資料與圖層 ----
let places = [];
let mapNames = []; // 地名表 record（data/build/names.json）
let userBadgeReady = false; // 標記段初始化完成前 refreshUserBadge 跳過（renderCustom 早於標記段）
let selectedTags = new Set();
let selected = null;

const pointSource = new ol.source.Vector();
const unnamedSource = new ol.source.Vector();
// 顯示策略（2026-12-08 v2，使用者裁示：參考 oplay、不用群聚泡泡）：
// 各 zoom 都顯示獨立圖示；低 zoom 用網格抽樣壓數量（最遠約數百個
// 「重要標記」感），高 zoom 全顯 viewport 內點；重疊容忍（同 oplay 視覺語言）。
// capCellPx＝網格裡距（螢幕 px）；0＝不抽樣。updateRawView 乘 resolution
// 換算 CRS 單位（本 CRS 非度、坐標量級數千）。
function capCellPx(z) {
  return z <= 2 ? 40 : z === 3 ? 20 : 0;
}

const circleStyle = (color, radius) =>
  new ol.style.Style({
    image: new ol.style.Circle({
      radius,
      fill: new ol.style.Fill({ color }),
      stroke: new ol.style.Stroke({ color: "#fff", width: 1 }),
    }),
  });



const ringStyle = (color, radius, width) =>
  new ol.style.Style({
    image: new ol.style.Circle({
      radius,
      fill: null,
      stroke: new ol.style.Stroke({ color, width }),
    }),
  });

const { CAT_COLOR, CAT_ZH, CAT_CN, TAG2CAT, CAT_PRIORITY, TAGCAT_OVERRIDE, catOf, catIcon, chipIcon, makePin, unknownPin } =
  window.GT_LABELS;

// i18n 動態層（S3）：tt(key, params) 取 UI 字串（字典在 i18n-app.js）。
// 叫 tt 不叫 t：app.js 大量局部變數/參數叫 t，全域函式叫 t 會被遮蔽。
const tt = (k, p) => window.GT_I18N.t(k, p);
// 分類顯示名：zh 用 CAT_ZH（labels.js）；zh-cn 用 CAT_CN，缺 key 退回繁；en 用 CAT_EN（S4 補，缺時退回 slug）。
function catLabel(c) {
  if (!c) return "";
  const gl = window.GT_I18N.getLang();
  if (gl === "en") { const v = tt("cat." + c); return v === "cat." + c ? c : v; }
  if (gl === "zh-cn") return CAT_CN[c] || CAT_ZH[c] || c;
  return CAT_ZH[c] || c;
}

// 一個地點的基礎樣式：有分類＝圖示；無分類＝圓點。已核對加綠環。
// z6–z8 是 z5 tile 的自動放大層：點距地圖線性變大，圖示也隨之放大（上限 2×），
// 否則深放大時圖示相對地圖過小、且與主流地圖站體驗不一致。
function iconScale(resolution) {
  // overzoom 層（z6–z8）的圖示成長：2026-12-30 使用者裁示「準」縮小。
  // 之前 2026-12-09 放大到上限 2.4×，結果 pin 蓋掉燒入底圖的地名與我方地名標籤。
  // 現在上限 1.5×、底數 1.32；淺 zoom（z0–z5）不變。
  const extra = Math.max(0, Math.log2(32 / (resolution || 32)) - 5);
  return Math.min(1.5, Math.pow(1.32, extra));
}

function pointStyle(p, scale = 1) {
  const v = !!(p && (p.verified || (records[p.id] && records[p.id].verified)));
  const cat = p && catOf(p);
  const styles = [];
  // 選取不再畫環／光暈（2026-12-09 裁示：圈圈多餘）；選取態只供卡片錨定與 URL。
  if (v) styles.push(ringStyle("#2e7d32", 12 * scale, 2));
  if (cat) styles.push(new ol.style.Style({ image: new ol.style.Icon({ src: catIcon(cat), scale, anchor: [0.5, 0.95] }) }));
  else styles.push(circleStyle(v ? "#2e7d32" : "#6b5a47", 4 * scale)); // 未命名未核對＝啞棕灰（2026-12-08：紅點太刺）
  return styles;
}

// 獨立圖示層（2026-12-08 v2：各 zoom 都顯、無群聚泡泡）：source 只装
// viewport 內的點＋低 zoom 網格抽樣壓數量（見 updateRawView／capCell）。
const rawViewSource = new ol.source.Vector();
const rawNamedLayer = new ol.layer.Vector({
  source: rawViewSource,
  style: (feat, resolution) => pointStyle(feat.get("p"), iconScale(resolution)),
  visible: false,
});
const unnamedLayer = new ol.layer.Vector({
  source: unnamedSource,
  // 未知圖示（2026-12-09）：石灰 teardrop＋問號、與分類 pin 同尺寸同縮放；
  // 取代 3px 圓點（太小、不好按）。
  style: (feat, resolution) =>
    new ol.style.Style({ image: new ol.style.Icon({ src: unknownPin(), scale: iconScale(resolution), anchor: [0.5, 0.95] }) }),
  visible: false,
});

// 選取點高亮層（2026-12-06；2026-12-08 改樣式）：
// 白晕＋霓虹粉雙環＋圖示放大 1.1×——GTA6 Vice City 配色；
// 舊版黃環與調色盤格格不入（使用者退件）。獨立圖層壓在泡泡上面，永遠可見。

// ---- 自訂景點（2026-12-07 需求）----
// 獨立圖層（紫色 pin）、使用者自建；隨 master 開關＋自己的 checkbox 顯示；
// 併進同一份匯出匯入快照（v3，總共只做一個匯出匯入）。
const CUSTOM_KEY = "gtavi-maps-custom-v1";
// 快照格式版本契約（2026-12-09 裁示）：匯入收 v≤SNAP_VER（v1–v4 逐欄 migrate、
// 最低收現行格式）；v>SNAP_VER＝未來版→明確拒收。改格式時此數＋1 並加 migrate。
// v5（2026-12-10 i18n S1）：settings.lang——v<5 無此欄＝不動本機語言；v5 含 null＝恢復 auto。
const SNAP_VER = 5;
// 輸入上限（2026-12-09 裁示）：名稱／備註字數＋自訂點上限；超出＝紅字警告＋擋儲存。
// 放這裡（不能放 modal 區）：renderCustom() 啟動時就會讀 CUSTOM_MAX（TDZ）。
const NAME_MAX = 60;
const NOTE_MAX = 200;
const CUSTOM_MAX = 500;
let customRecords = {};
try {
  customRecords = JSON.parse(localStorage.getItem(CUSTOM_KEY)) || {};
} catch {
  customRecords = {};
}
function saveCustomStore() {
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(customRecords));
  } catch {
    /* 存不了（容量／隱私模式）不中斷操作 */
  }
}
// 紫色地圖圖釘：與 19 個分類圖示區隔，一眼看出是使用者自己的點
// 純 pin（自訂點預設圖示）：顏色可選（2026-12-09 裁示：加調色盤）
function plainPin(color) {
  return (
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24">' +
        `<path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7z" fill="${color}" stroke="#fff" stroke-width="1.6"/>` +
        '<circle cx="12" cy="9" r="2.6" fill="#fff"/></svg>'
    )
  );
}
const CUSTOM_ICON = plainPin("#8a2eff");
// 自訂點顏色可選（2026-12-09）：10 色；預設紫＝識別色
const CUSTOM_COLORS = [
  ["#8a2eff", "color.purple"], ["#ff2e88", "color.pink"], ["#ff954c", "color.orange"], ["#ffc24b", "color.amber"],
  ["#43a047", "color.green"], ["#00897b", "color.teal"], ["#1e88e5", "color.blue"], ["#5c6bc0", "color.indigo"],
  ["#ef5350", "color.red"], ["#8d6e63", "color.brown"],
  // 2026-12-09 裁示：10→20 色
  ["#fdd835", "color.brightyellow"], ["#c0ca33", "color.lime"], ["#26c6da", "color.brightteal"], ["#3949ab", "color.deepindigo"],
  ["#d81b60", "color.deeppink"], ["#7e57c2", "color.deeppurple"], ["#fb8c00", "color.deeporange"], ["#546e7a", "color.bluegrey"],
  ["#eceff1", "color.white"], ["#37474f", "color.darkgrey"],
  // 2026-12-09 裁示：20→27 色（末排不單調）
  ["#4db6ac", "color.teagreen"], ["#e040fb", "color.magenta"], ["#689f38", "color.olive"], ["#4fc3f7", "color.skyblue"],
  ["#f06292", "color.rosepink"], ["#455a64", "color.bluegreydark"], ["#00e5ff", "color.electricteal"],
];
let cmColorSel = "";
// 自訂點圖示可選（2026-12-09 裁示）：19 個 Phosphor 圖示＋純 pin＝20 種；
// 紫色 pin＝自訂點識別色、圖示區分用途（例如刷車點用 car）。
const CUSTOM_ICON_OPTS = [
  ["car", "ico.car"], ["bus", "ico.bus"], ["gas-pump", "ico.gas"], ["bed", "ico.bed"],
  ["city", "ico.gov"], ["first-aid-kit", "ico.med"], ["storefront", "ico.shop"], ["fork-knife", "ico.dining"],
  ["wine", "ico.nightlife"], ["sneaker", "ico.shopping"], ["tree", "ico.nature"], ["camera", "ico.landmark"],
  ["buildings", "ico.residential"], ["wrench", "ico.services"], ["sword", "ico.armed"], ["star", "ico.collect"],
  ["trophy", "ico.stunt"], ["bank", "ico.bank"], ["flag", "ico.mission"], ["", "ico.custom"],
];
let cmIconSel = "";
const customSource = new ol.source.Vector();
const customLayer = new ol.layer.Vector({
  source: customSource,
  style: (feat, resolution) => {
    // 自訂點逐點圖示（2026-12-09）：rec.icon 圖示、預設純 pin。
    // preview＝編輯中即時預覽（2026-12-09 bug 修：改色/圖示地圖 pin 同步變、不等儲存）
    const rec = feat.get("custom") || {};
    const prev = feat.get("preview") || {};
    const color = prev.color || rec.color || "#8a2eff";
    const icon = prev.icon !== undefined ? prev.icon : rec.icon;
    const src = icon ? makePin(icon, color) || plainPin(color) : plainPin(color);
    return [new ol.style.Style({ image: new ol.style.Icon({ src, scale: iconScale(resolution) }) })];
  },
  zIndex: 5, // 壓在群聚上面、選取高亮層下面
});
function renderCustom() {
  customSource.clear();
  for (const rec of Object.values(customRecords)) {
    const f = new ol.Feature({ geometry: new ol.geom.Point([rec.x, rec.y]) });
    f.set("custom", rec);
    customSource.addFeature(f);
  }
  renderCustomList();
  labelPinPass(); // 自訂 pin 變了也要重算遮擋
}

// 側欄自訂清單（2026-12-09 整合進分类群組）：cat-item 風格列；
// count 寫進 section 標題的 #custom-count（buildCats 建殼、這裡填內容）。
function renderCustomList() {
  // 兩處列表共用同一份內容：左側欄的「我的自訂景點」群組、右下角面板（都帶 .custom-list）。
  // 2026-12-30 修：之前只有面板那份存在（#custom-list），側欄那組的容器根本沒人建 →
  // 自訂點在地圖上有 pin、側欄列到數量但下拉不出東西。
  const lists = document.querySelectorAll(".custom-list");
  if (!lists.length) return; // buildCats 還沒跑（啟動時 renderCustom 先呼叫）
  const countEl = document.getElementById("custom-count");
  const recs = Object.values(customRecords).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  if (countEl) countEl.textContent = `${recs.length}/${CUSTOM_MAX}`;
  refreshUserBadge();
  for (const list of lists) {
    list.textContent = "";
    if (!recs.length) {
      const hint = document.createElement("span");
      hint.className = "hint";
      hint.textContent = tt('app.noCustom');
      list.appendChild(hint);
      continue;
    }
    for (const rec of recs) list.appendChild(customItemButton(rec));
  }
}
function customItemButton(rec) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "cat-item";
  const col = rec.color || "#8a2eff";
  const ic = document.createElement("img");
  ic.className = "chip-ic";
  ic.alt = "";
  ic.src = rec.icon ? makePin(rec.icon, col) || plainPin(col) : plainPin(col);
  const nm = document.createElement("span");
  nm.className = "cat-nm";
  nm.textContent = rec.name;
  const bg = document.createElement("span");
  bg.className = "cat-badge";
  bg.textContent = rec.cat && CAT_ZH[rec.cat] ? catLabel(rec.cat) : tt('app.catCustomBadge');
  b.append(ic, nm, bg);
  b.onclick = () => {
    // 該層被關著時點列表＝意圖要看這個點：先把它開起來，否則跳過去看不到 pin（2026-12-30）
    if (!customEnabled) {
      customEnabled = true;
      applyMarkerVisibility();
      buildCats();
    }
    flyTo({ x: rec.x, y: rec.y });
    select(findCustomFeature(rec.id));
  };
  return b;
}
renderCustom(); // 啟動時從 localStorage 還原

// 分享點臨時層（2026-12-09）：?at= 的藍色 pin＋附近 100 公尺圓圈。
// 不存 localStorage；clearSelection 時清除。
const sharedSource = new ol.source.Vector();
const sharedLayer = new ol.layer.Vector({
  source: sharedSource,
  style: (feat, resolution) => [
    new ol.style.Style({ image: new ol.style.Icon({ src: plainPin("#2e86de"), scale: iconScale(resolution) }) }),
  ],
  zIndex: 6,
});
// 搜地名時的位置提示：沒有 pin（那不是地點記錄），用暫存圓環標示後自動消失。
const flashSource = new ol.source.Vector();
const flashLayer = new ol.layer.Vector({
  source: flashSource,
  style: () => [
    new ol.style.Style({
      image: new ol.style.Circle({
        radius: 16,
        fill: new ol.style.Fill({ color: "rgba(46,134,222,0.16)" }),
        stroke: new ol.style.Stroke({ color: "#2e86de", width: 3 }),
      }),
    }),
    new ol.style.Style({
      image: new ol.style.Circle({
        radius: 4,
        fill: new ol.style.Fill({ color: "#2e86de" }),
        stroke: new ol.style.Stroke({ color: "#ffffff", width: 2 }),
      }),
    }),
  ],
  zIndex: 8,
});
let flashTimer = 0;
function flashAt(r) {
  const f = new ol.Feature({ geometry: new ol.geom.Point([r.x, r.y]) });
  flashSource.clear();
  flashSource.addFeature(f);
  const v = map.getView();
  v.setCenter([r.x, r.y]);
  v.setZoom(Math.max(5, Math.min(7, (r.min_zoom || 5) + 2)));
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => flashSource.clear(), 3000);
}

const nearSource = new ol.source.Vector();
const nearLayer = new ol.layer.Vector({
  source: nearSource,
  style: () => [
    new ol.style.Style({
      stroke: new ol.style.Stroke({ color: "#2e86de", width: 2, lineDash: [6, 4] }),
      fill: new ol.style.Fill({ color: "rgba(46, 134, 222, 0.08)" }),
    }),
  ],
  zIndex: 4,
});

// 隱藏點暫定 pin（2026-12-09 UX；2026-12-10 延伸到被過濾掉的有名地點）：
// 未命名點預設不進地圖層（3,878 個、太雜）；被分類過濾或 master 隱藏的點
// 也不會畫——但附近清單仍列它們、點了會開卡。這裡補一個暫定 pin：
// 未命名＝問號、有名＝它自己的分類圖示（pointStyle 同款）；取消選取即消失，
// 地圖與清單不再互相矛盾。
const peekSource = new ol.source.Vector();
const peekLayer = new ol.layer.Vector({
  source: peekSource,
  style: (feat, resolution) => {
    const p = feat.get("p");
    if (p && !p.unnamed) return pointStyle(p, iconScale(resolution));
    return new ol.style.Style({ image: new ol.style.Icon({ src: unknownPin(), scale: iconScale(resolution), anchor: [0.5, 0.95] }) });
  },
  zIndex: 5,
});

// ---- 地名標籤層（2026-12-10 重建）----
// 地名不再由 pin 欄位推斷，而是讀 data/build/names.json（由 scripts/build_names.py
// 建的地名表）：一個地名一筆 record，帶 kind／level／min_zoom／標籤點。
// 層級：0 州、1 郡、2 水域／島嶼、3 地區、4 細地區、5 POI／街道。
// 去重在建表時完成（同名只會留一筆）；重疊則交給 OpenLayers 的 declutter。
const areaLabelSource = new ol.source.Vector();
function zoomOfRes(resolution) {
  // RESOLUTIONS[z] = 32/2^z（z0=32m）→ zoom = log2(32/res)
  return Math.log2(32 / (resolution || 32));
}
// 層級 → 字級（px）。min_zoom 由 record 帶，不再用點數推斷重要性。
// 字級由 kind 決定（不是由 level）：之前 ground（監獄、機場、賽道）只有 11px，
// 在一片 pin 裡根本讀不出來（使用者回報「監獄還是沒看到」）。地圖站的地域名
// 通常 13–16px，我們向它靠。halo 寬隨字級走，小字才不會被底圖吃掉。
const LABEL_KIND_PX = { state: 20, county: 17, water: 14, district: 14, park: 13,
                        ground: 14, neighborhood: 12, poi: 11, street: 11, road: 12 };
const LABEL_PX = { 0: 20, 1: 15, 2: 13, 3: 12, 4: 11, 5: 10 }; // 舊口径：僅供回退
// 編號道路的盾牌：白底圓角方塊＋數字（一般道路標記的形狀，不是遊戲或官方商標圖形）。
const SHIELD_CACHE = new Map();
function shieldIcon(num) {
  const key = String(num);
  if (SHIELD_CACHE.has(key)) return SHIELD_CACHE.get(key);
  const w = 18 + 8 * key.length;
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + w * 2 + '" height="36" viewBox="0 0 ' + w + ' 18">' +
    '<rect x="1.2" y="1.2" width="' + (w - 2.4) + '" height="15.6" rx="3.6" fill="#fffdf7" ' +
    'stroke="#241a2e" stroke-width="1.8"/>' +
    '<text x="' + w / 2 + '" y="12.8" font-family="Noto Sans TC, sans-serif" font-size="11.5" ' +
    'font-weight="700" text-anchor="middle" fill="#241a2e">' + key + "</text></svg>";
  const url = "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  SHIELD_CACHE.set(key, url);
  return url;
}
function labelPxFor(kind, lvl, z) {
  // 字級只由 kind 決定（2026-12-30 使用者裁示「深 zoom 字太小＝無法讀」）。
  let px = LABEL_KIND_PX[kind] || LABEL_PX[lvl] || 11;
  if (kind === "state") px = z < 3 ? 20 : 15;
  if (z >= 6 && px < 16) px += 1;
  if (z >= 7 && px < 17) px += 1;
  return px;
}

function labelStyleFor(feat, resolution) {
  const z = zoomOfRes(resolution);
  if (feat.get("_pinhide")) return []; // 會壓到 pin（見 labelPinPass）
  const lvl = feat.get("level");
  const minZ = feat.get("min_zoom");
  if (z < minZ) return [];
  const kind = feat.get("kind");
  // 分類過濾要連同 POI 文字標籤一起生效（2026-12-30 修正）：之前勾了「火車站」
  // 其他分類的 pin 不見了但它們的文字標籤還在，地圖上看起來就是 filter 沒作用。
  // 只管 POI 級標籤（帶 tags 的）；地區／水域／郡名是底圖級地名，不受分類影響。
  // 注意：不能改 feature 的 visible——vendor 裡的 OL bundle 沒有 Feature.setVisible
  // （實測 typeof undefined），在這裡直接回傳空樣式。
  if (kind === "poi" && selectedTags.size) {
    const tg = feat.get("tags");
    if (tg && !tg.some((t) => selectedTags.has(t))) return [];
  }
  const px = labelPxFor(feat.get("kind"), lvl, z);
  const halo = Math.max(3, Math.round(px * 0.30));
  const rot = feat.get("rot") || 0; // 狹長水域／道路：沿主軸旋（建表時算好）
  const sh = feat.get("shield");
  const out = [
    new ol.style.Style({
      text: new ol.style.Text({
        text: feat.get("label"),
        font: `700 ${px}px "Noto Sans TC", sans-serif`,
        fill: new ol.style.Fill({ color: "#ffffff" }),
        stroke: new ol.style.Stroke({ color: "rgba(20,10,32,0.92)", width: halo }),
        rotation: rot,
        // 具名場所的標籤點＝該點的 pin 座標，pin 主體在點上方 → 文字放到點下面，
        // 不然必然蓋在自己的 pin icon 上（使用者回報「名字看不到」的成因之一）。
        offsetY: kind === "poi" ? Math.round(px * 1.15) : -Math.round(px * 0.45),
        overflow: false,
      }),
      // declutter 按畫序取捨：重要名先畫，才不會被隨機小店頂掉。
      zIndex: feat.get("pri") || 0,
    }),
  ];
  if (sh && sh.num) {
    // 盾牌畫在點上、路名挪到下面，兩者不互疊（同一個 style 裡 text 與 image 會重疊）
    out[0].getText().setOffsetY(Math.round(px * 1.7));
    out.push(new ol.style.Style({
      image: new ol.style.Icon({ src: shieldIcon(sh.num), scale: iconScale(resolution) * 0.85 }),
      zIndex: (feat.get("pri") || 0) + 1,
    }));
  }
  // 擺位位移（labelPinPass 選的）最後才套，避免被上面 shield 的 setOffsetY 蓋掉
  const ox = feat.get("_ox") || 0, oy2 = feat.get("_oy") || 0;
  if (ox || oy2) {
    const t = out[0].getText();
    t.setOffsetX((t.getOffsetX() || 0) + ox);
    t.setOffsetY((t.getOffsetY() || 0) + oy2);
  }
  return out;
}
// ---- 文字標籤不壓 pin（2026-12-30 使用者裁示）----
// pin 層故意沒開 declutter：pin 被 OL 收掉的話，側欄計數與「這個點在這裡」就變騙人。
// 所以標籤與 pin 的取捨要自己算：pin 贏，蓋到 pin 的文字藏起來。
// 門檻分開定：POI 名（某個點的複製）壓到任何 pin 就藏；地區／水域／道路名（一塊地的名字）
// 壓到 3 個以上才藏——壓一兩個 pin 換一個地區名值得。
const PIN_W = 30, PIN_H = 40, PIN_Y_ANCHOR = 0.95; // labels.js 的 pin SVG：30×40、anchor [0.5,0.95]
const PIN_HIDE_AT = { poi: 1 };
const PIN_HIDE_AT_OTHER = 3;

function textWidthPx(str, px) {
  let w = 0;
  for (const ch of str) w += (ch.charCodeAt(0) >= 0x2e80 ? px : px * 0.58);
  return w + 4; // halo 的餘裕
}

// 五個擺位（2026-12-30）：預設擺點下方；壓到 pin 就換邊，全壓到才藏。
// 只藏不換邊的話，pin 密的市區 z5 一屏 30 個標籤會藏掉 21 個＝資訊跟著不見（實測）。
// dx/dy 是相對預設擺位的位移（px），存進 feature 後 labelStyleFor 照同一個位移畫。
const LABEL_PLACEMENTS = [
  [0, 0], // 點下方（POI）／點上方偏一點（其他）
  [0, -2], // 換到點上方
  [1, 0], // 移到右邊
  [-1, 0], // 移到左邊
  [0, 2], // 更下面（跨過 pin 的細尾巴）
];

function labelBoxFor(feat, res, ax, ay, z) {
  // 回傳標籤文字在畫面上的像素框 [x0,y0,x1,y1]（旋轉後取外包框）。
  const kind = feat.get("kind");
  const px = labelPxFor(kind, feat.get("level"), z);
  const txt = feat.get("label") || "";
  let w = textWidthPx(txt, px), h = px * 1.25;
  let oy = kind === "poi" ? Math.round(px * 1.15) : -Math.round(px * 0.45);
  const sh = feat.get("shield");
  if (sh && sh.num) oy = Math.round(px * 1.7);
  const rot = feat.get("rot") || 0;
  if (rot) {
    const c = Math.abs(Math.cos(rot)), si = Math.abs(Math.sin(rot));
    const w2 = w * c + h * si, h2 = w * si + h * c;
    w = w2; h = h2;
  }
  const cy = ay + oy;
  let x0 = ax - w / 2, x1 = ax + w / 2;
  let y0 = cy - h / 2, y1 = cy + h / 2;
  const dx = feat.get("_ox") || 0, dy = feat.get("_oy") || 0;
  return [x0 + dx, y0 + dy, x1 + dx, y1 + dy];
}

// 這個擺位要補的位移（px）。pin 的寬度用 PIN_W×scale 估，高度用 PIN_H×scale。
function placementOffset(px, txt, s, place) {
  const w = textWidthPx(txt, px);
  const h = px * 1.25; // 文字框高（與 labelBoxFor 同一個算法）
  const [sx, sy] = place;
  if (sx === 1) return [w / 2 + PIN_W * s * 0.5 + 4, 0];
  if (sx === -1) return [-(w / 2 + PIN_W * s * 0.5 + 4), 0];
  if (sy === -2) return [0, -(px * 1.15 * 2 + h + PIN_H * s * 0.15)];
  if (sy === 2) return [0, px * 1.6];
  return [0, 0];
}

function labelPinPass() {
  if (!mapReady) return;
  const size = map.getSize();
  const res = map.getView().getResolution();
  const z = zoomOfRes(res);
  // 1) 畫面內可見 pin 的像素框，塞進 64 px 的網格（查表用）
  const grid = new Map();
  const put = (b) => {
    const k0 = Math.floor(b[0] / 64), k1 = Math.floor(b[2] / 64);
    const j0 = Math.floor(b[1] / 64), j1 = Math.floor(b[3] / 64);
    for (let i = k0; i <= k1; i++) for (let j = j0; j <= j1; j++) {
      const key = i + "," + j;
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(b);
    }
  };
  const s = iconScale(res);
  const pw = PIN_W * s, ph = PIN_H * s;
  const pinSources = [];
  if (markersVisible) {
    pinSources.push(rawViewSource);
    if (unnamedEnabled) pinSources.push(unnamedSource);
  }
  pinSources.push(customSource); // 自訂景點的紫色 pin 也是 pin
  for (const src of pinSources) {
    for (const f of src.getFeatures()) {
      const c = f.getGeometry().getCoordinates();
      const p = map.getPixelFromCoordinate(c);
      if (!p || p[0] < -40 || p[1] < -40 || p[0] > size[0] + 40 || p[1] > size[1] + 40) continue;
      put([p[0] - pw / 2, p[1] - PIN_Y_ANCHOR * ph, p[0] + pw / 2, p[1] + (1 - PIN_Y_ANCHOR) * ph]);
    }
  }
  // 2) 每個標籤：數它壓了幾個 pin，超過門檻就標隱藏
  let changed = 0;
  for (const f of areaLabelSource.getFeatures()) {
    const c = f.getGeometry().getCoordinates();
    const p = map.getPixelFromCoordinate(c);
    if (!p || p[0] < -200 || p[1] < -200 || p[0] > size[0] + 200 || p[1] > size[1] + 200) {
      if (f.get("_pinhide")) { f.set("_pinhide", false); changed++; }
      continue;
    }
    const limit = f.get("kind") === "poi" ? PIN_HIDE_AT.poi : PIN_HIDE_AT_OTHER;
    const kind = f.get("kind");
    const txt = f.get("label") || "";
    const sizeNow = labelPxFor(kind, f.get("level"), z);
    // 先試上一次的擺位（穩定：拖曳時標籤不會一跳一跳換位置）
    const order = [f.get("_place") || 0];
    for (let k = 0; k < LABEL_PLACEMENTS.length; k++) if (k !== order[0]) order.push(k);
    let chosen = -1;
    for (const k of order) {
      const off = placementOffset(sizeNow, txt, s, LABEL_PLACEMENTS[k]);
      f.set("_ox", off[0]); f.set("_oy", off[1]);
      const box = labelBoxFor(f, res, p[0], p[1], z);
      const k0 = Math.floor(box[0] / 64), k1 = Math.floor(box[2] / 64);
      const j0 = Math.floor(box[1] / 64), j1 = Math.floor(box[3] / 64);
      const hit = new Set();
      let n = 0;
      for (let i = k0; i <= k1; i++) for (let j = j0; j <= j1; j++) {
        const arr = grid.get(i + "," + j);
        if (!arr) continue;
        for (const b of arr) {
          const id = b[0] + "/" + b[1];
          if (hit.has(id)) continue;
          // 交疊超過 6 px 才算壓到（擦邊不計）
          if (Math.min(box[2], b[2]) - Math.max(box[0], b[0]) > 6 &&
              Math.min(box[3], b[3]) - Math.max(box[1], b[1]) > 6) {
            hit.add(id); n++;
          }
        }
      }
      if (n < limit) { chosen = k; break; }
    }
    if (chosen < 0) {
      // 五個位置都壓到 pin：藏起來，並清掉位移（下次再從預設試）
      f.set("_ox", 0); f.set("_oy", 0);
      if (!f.get("_pinhide")) { f.set("_pinhide", true); changed++; }
    } else {
      f.set("_place", chosen);
      if (f.get("_pinhide")) { f.set("_pinhide", false); changed++; }
    }
  }
  if (changed) areaLabelSource.changed(); // 只有開關變了才重畫一次，避免 postrender 回圈
}

const areaLabelLayer = new ol.layer.Vector({
  source: areaLabelSource,
  style: (feat, resolution) => labelStyleFor(feat, resolution),
  declutter: true, // 標籤互相回避（舊實作完全沒開：標籤互撞、互遮）
  zIndex: 7, // 畫在 pin 層之上：舊實作標籤在 pin 之下，會被 pin 壓住一半
});
function buildAreaLabels() {
  areaLabelSource.clear();
  if (!mapNames.length) return;
  // record 已按（層級、點數）排序：重要名先進 source → declutter 服盾時重要名保留
  for (const r of mapNames) {
    const rot = r.rot || 0;
    addNameFeature(r, r.x, r.y, r.min_zoom, r.pri || 0, rot);
    // 大範圍地名（灣、礁島群、郡、城）沿岸重複：一個點撑不住一個視窗，
    // 拖一下名字就不見了（使用者回報「海灣都沒有名字」的主因）。
    // 錨點只從該地名的真實支撐點裡挑（不會把「灣」放到陸地上）。
    // 每個錨點自帶開始層級（azooms）：由建表按「該層間距對上視窗寬」算出來，
    // 不是前端猜。規則與踩過的坑見 doc/place-labels.md。
    const azs = r.azooms || [];
    (r.anchors || []).forEach(([ax, ay], i) => addNameFeature(r, ax, ay, azs[i] || r.azoom, r.pri || 0, rot));
  }
  labelPinPass(); // 新建的標籤要立刻算一次遮擋，否則第一帧會壓住 pin
}
function addNameFeature(r, x, y, minZoom, pri, rot) {
  const f = new ol.Feature({ geometry: new ol.geom.Point([x, y]) });
  const gl = window.GT_I18N.getLang();
  f.set("label", gl === "en" ? r.en || r.zh : gl === "zh-cn" ? r.zh_cn || r.zh : r.zh);
  f.set("level", r.level);
  f.set("kind", r.kind);
  f.set("min_zoom", minZoom);
  f.set("pri", pri);
  f.set("rot", rot);
  f.set("shield", r.shield || null);
  f.set("cat", r.cat);
  f.set("tags", r.tags || null);
  areaLabelSource.addFeature(f);
  return f;
}
const map = new ol.Map({
  target: "map",
  layers: [tileLayer, yanisLayer, areaLabelLayer, unnamedLayer, rawNamedLayer, peekLayer, customLayer, nearLayer, sharedLayer, flashLayer],
  // rotate 控制項移除（2026-12-08）：本 CRS 無旋轉、預設控制項的
  // 「Reset rotation」箭頭鈕是死鈕（按了沒反应，使用者回報）。
  // 手組 Zoom＋Attribution（vendored bundle 的 ol.control.defaults 是
  // 命名空間物件、函數在 .defaults.defaults，不用它）。
  controls: [new ol.control.Attribution()],
  view: new ol.View({
    projection: GTADB,
    center: defaultViewCenter(),
    zoom: 0,
    minZoom: 0,
    maxZoom: RESOLUTIONS.length - 1, // 8：z6–z8 為 z5 tile 的自動放大層
    resolutions: RESOLUTIONS,
  }),
});
// 觸控禁旋轉（2026-12-31 使用者要求）：OL 預設 interactions 含 PinchRotate
// （雙指扭轉轉地圖）；本 CRS 無旋轉意義、停用它。
for (const inter of map.getInteractions().getArray()) {
  if (inter instanceof ol.interaction.PinchRotate) inter.setActive(false);
}
// 行動版禁雙擊／雙點縮放（2026-12-31 使用者要求）：連點按鈕或地圖會觸發 OL
// DoubleClickZoom（#map-ctl 的鈕在 #map 內、雙擊會 bubble 到 OL）→意外多跳一階縮放；頁面級雙擊縮放另由 body 的 touch-action: manipulation 擋。
// 桌面保留雙擊縮放。
if (isMobile()) {
  for (const inter of map.getInteractions().getArray()) {
    if (inter instanceof ol.interaction.DoubleClickZoom) inter.setActive(false);
  }
}
mapReady = true;
window.__map = map; // 測試/除錯把手（正式站無害：僅供 console 與自動化檢查）
window.__select = select; // 同上：自動化驗證資訊卡錨定用

function toFeature(p) {
  const f = new ol.Feature({ geometry: new ol.geom.Point([p.x, p.y]) });
  f.set("p", p);
  f.set("rank", p.rank == null ? 0 : p.rank);
  return f;
}

function passFilter(p) {
  if (p.src === "mark" && !markEnabled) return false;
  if (selectedTags.size === 0) return true;
  return (p.tags || []).some((t) => selectedTags.has(t));
}

function applyFilter() {
  const named = [];
  for (const p of places) {
    if (p.unnamed) continue;
    if (passFilter(p)) named.push(toFeature(p));
  }
  pointSource.clear();
  pointSource.addFeatures(named);
  areaLabelSource.changed(); // 標籤樣式中會讀 selectedTags → 重畫一次才跟著 filter 變
  // 重填獨立圖示層：pointSource 不是渲染源、變更不會觸發 postrender；
  // 不在這裡填，載入後地圖會全空（2026-12-08 bug）。
  updateRawView(Math.round(map.getView().getZoom()));
}

function loadUnnamed() {
  unnamedSource.clear();
  for (const p of places) {
    if (p.unnamed && p.x != null) unnamedSource.addFeature(toFeature(p));
  }
}

// ---- 截圖 lightbox（2026-12-06 裁示：地圖內畫框、點框外 fade out 回地圖）----
const lightbox = document.getElementById("lightbox");
const lightboxImg = lightbox.querySelector("img");
function openLightbox(url, alt) {
  lightboxImg.alt = alt || tt('lb.alt');
  lightboxImg.src = url;
  lightbox.hidden = false;
  // 兩層 rAF：先讓 display:flex 生效再改 opacity，否則 transition 不跑
  requestAnimationFrame(() => requestAnimationFrame(() => lightbox.classList.add("show")));
}
function closeLightbox() {
  lightbox.classList.remove("show");
  setTimeout(() => {
    lightbox.hidden = true;
    lightboxImg.src = "";
  }, 260);
}
lightbox.addEventListener("click", (e) => {
  if (e.target !== lightboxImg) closeLightbox(); // 點框外（背板）才關
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !lightbox.hidden) closeLightbox();
  else if (e.key === "Escape" && !popup.hidden) clearSelection();
});

// ---- 搜尋（2026-12-09 MapGenie 佈局：X 清除＋輸入框＋搜尋鈕；
//      結果區預設隱藏；計數＋卡片；點卡 flyTo＋開卡＋選中態）----
const search = document.getElementById("search");
const results = document.getElementById("results");
const searchResults = document.getElementById("search-results");
const searchCount = document.getElementById("search-count");
const btnSearchClear = document.getElementById("btn-search-clear");
const btnSearch = document.getElementById("btn-search");

// 簡述（E 資料契約）：資料無 desc 欄；用分類＋地區合成一行（不編造文字）。
// S4：顯示名依語言——en 優先英文原名（gtadb name_en／label_en），缺退繁中。
function dispName(p) {
  const gl = window.GT_I18N.getLang();
  if (gl === "en") return p.name_en || p.label_en || p.name_zh || p.id;
  if (gl === "zh-cn") return p.zh_cn || p.name_zh || p.name_en || p.label_en || p.id;
  return p.name_zh || p.name_en || p.label_en || p.id;
}
// zh-cn 地區詞換官方簡體（映射來自 names 層，缺則保留繁體）。
// area_zh 可能是「A・B」串接多地區：逐段映射再串回（2026-12-10 實測發現
// 整串查表查不到、卡片地區欄維持繁體）。
function areaCn(zh) {
  if (!zh) return zh;
  if (AREA_CN[zh]) return AREA_CN[zh];
  if (zh.includes("・")) return zh.split("・").map((x) => AREA_CN[x] || x).join("・");
  return zh;
}
function areaOf(p, gl) {
  const a = gl === "en" ? p.area_en || p.area_zh || "" : p.area_zh || p.area_en || "";
  return gl === "zh-cn" ? areaCn(a) : a;
}
function briefOf(p) {
  const c = catOf(p);
  const cz = c ? catLabel(c) : tt('app.other');
  const area = areaOf(p, window.GT_I18N.getLang());
  return area ? `${cz}・${area}` : cz;
}
// 地名層（names.json）也能搜（2026-12-30 使用者裁示）：路名、地區名、水域名。
// 這些不是「地點記錄」，沒有 pin 也沒有卡片，點結果＝移到那個座標並閃一下。
// poi 級的名字不進搜尋：那些就是地點本身，已經由 places 搜到了。
const NAME_KIND_ZH = {
  state: "kind.state", county: "kind.county", water: "kind.water", district: "kind.district", park: "kind.park",
  neighborhood: "kind.neighborhood", ground: "kind.ground", street: "kind.street", road: "kind.road",
};
function searchNames(q) {
  const out = [];
  for (const r of mapNames) {
    if (!NAME_KIND_ZH[r.kind]) continue;
    const zh = (r.zh || "").toLowerCase();
    const en = (r.en || "").toLowerCase();
    if (!zh.includes(q) && !en.includes(q)) continue;
    out.push(r);
    if (out.length >= 24) break;
  }
  return out;
}

function searchHay(p) {
  return [
    p.name_zh || "", p.zh_cn || "", p.name_en || "", p.label_en || "",
    p.area_zh || "", areaCn(p.area_zh), p.area_en || "",
    ...(p.tags || []).map((t) => tagLabel(t)),
  ].join(" ").toLowerCase();
}
// 結果卡選中態：地圖／卡片同步時高亮對應卡（雙向同步之一半）
function markSel(id) {
  for (const li of results.querySelectorAll(".res-card.sel")) li.classList.remove("sel");
  const li = results.querySelector(`.res-card[data-id="${CSS.escape(id)}"]`);
  if (li) { li.classList.add("sel"); li.scrollIntoView({ block: "nearest" }); }
}
function runSearch() {
  const q = search.value.trim().toLowerCase();
  btnSearchClear.hidden = !search.value;
  if (!q) { searchResults.hidden = true; results.innerHTML = ""; searchCount.textContent = ""; return; }
  // 搜尋後捲回頂：結果區在捲動層頂端，否則從底部搜尋會看不到（2026-12-09）
  document.getElementById("side-scroll").scrollTop = 0;
  // 搜尋與分類過濾為 AND：搜尋不重置分類勾選，但結果受目前勾選約束
  const hitsAll = places.filter((p) => !p.unnamed && passFilter(p) && searchHay(p).includes(q));
  const hits = hitsAll.slice(0, 40);
  const nameHits = searchNames(q);
  const cust = [];
  if (customEnabled) {
    for (const rec of Object.values(customRecords)) {
      if (`${rec.name || ""} ${rec.note || ""}`.toLowerCase().includes(q)) cust.push(rec);
    }
  }
  results.innerHTML = "";
  const n = hitsAll.length + cust.length + nameHits.length;
  searchResults.hidden = false;
  searchCount.textContent = n ? tt('app.searchN', { n }) : '';
  if (!n) {
    const li = document.createElement("li");
    li.className = "res-empty";
    li.textContent = tt('app.noResults');
    results.appendChild(li);
    return;
  }
  for (const p of hits) {
    const li = document.createElement("li");
    li.className = "res-card";
    li.dataset.id = p.id;
    const ic = document.createElement("img");
    ic.className = "res-ic";
    ic.alt = "";
    ic.src = chipIcon(visTags(p)[0]) || catIcon(catOf(p)) || NEUTRAL_CHIP_ICON;
    const txt = document.createElement("div");
    txt.className = "res-txt";
    const nm = document.createElement("div");
    nm.className = "res-nm";
    nm.textContent = dispName(p);
    const br = document.createElement("div");
    br.className = "res-br";
    br.textContent = briefOf(p);
    txt.append(nm, br);
    li.append(ic, txt);
    li.onclick = () => { flyTo(p); markSel(p.id); };
    results.appendChild(li);
  }
  for (const r of nameHits) {
    const li = document.createElement("li");
    li.className = "res-card";
    const ic = document.createElement("img");
    ic.className = "res-ic";
    ic.alt = "";
    ic.src = NEUTRAL_CHIP_ICON;
    const txt = document.createElement("div");
    txt.className = "res-txt";
    const nm = document.createElement("div");
    nm.className = "res-nm";
    const gl = window.GT_I18N.getLang();
    nm.textContent = gl === 'en' ? r.en || r.zh : gl === 'zh-cn' ? r.zh_cn || r.zh : r.zh;
    const br = document.createElement("div");
    br.className = "res-br";
    const bits = [tt(NAME_KIND_ZH[r.kind])];
    if (r.sh && r.sh.num) bits.push(tt('app.roadWord', { n: r.sh.num }));
    // 副行顯示「主名以外」的另一個名字：en→繁中；zh-cn→簡體名與繁體名不同時标繁體；zh→英文
    const alt = gl === 'en' ? r.zh : gl === 'zh-cn' ? (r.zh_cn !== r.zh ? r.zh : r.en) : r.en;
    if (alt && alt !== nm.textContent) bits.push(alt);
    br.textContent = bits.join("・");
    txt.append(nm, br);
    li.append(ic, txt);
    li.onclick = () => flashAt(r);
    results.appendChild(li);
  }
  for (const rec of cust) {
    const li = document.createElement("li");
    li.className = "res-card";
    li.dataset.id = rec.id;
    const ic = document.createElement("img");
    ic.className = "res-ic";
    ic.alt = "";
    ic.src = NEUTRAL_CHIP_ICON;
    const txt = document.createElement("div");
    txt.className = "res-txt";
    const nm = document.createElement("div");
    nm.className = "res-nm";
    nm.textContent = tt('app.customPrefix', { name: rec.name });
    const br = document.createElement("div");
    br.className = "res-br";
    br.textContent = rec.note || tt('app.customPlace');
    txt.append(nm, br);
    li.append(ic, txt);
    li.onclick = () => {
      const f = customSource.getFeatures().find((f) => f.get("custom").id === rec.id);
      if (!f) return;
      select(f);
      markSel(rec.id);
      panForCard([rec.x, rec.y], 5);
    };
    results.appendChild(li);
  }
}
search.addEventListener("input", runSearch);
search.addEventListener("keydown", (e) => { if (e.key === "Enter") runSearch(); });
btnSearch.addEventListener("click", runSearch);
btnSearchClear.addEventListener("click", () => { search.value = ""; runSearch(); search.focus(); });

function flyTo(p) {
  select(toFeature(p));
  // 不置中：把點推到「卡放得下」的位置（2026-12-17，見 panForCard）
  panForCard([p.x, p.y], 4);
}

// ---- 地點卡 ----
const info = document.getElementById("info");
// 地圖資訊卡（2026-12-09）：點地標浮出圓角卡取代側欄底卡片
const popup = document.getElementById("map-popup");
document.getElementById("btn-popup-close").addEventListener("click", () => { clearSelection(); });
// 錨定位置（2026-12-09 裁示）：資訊卡顯示在點擊點上方、隨地圖平移縮放跟隨；
// 上方空間不夠翻到點下方；邊界 clamp 不超出地圖。
let popupAnchor = null;

// ---- 卡的落點與安全區（2026-12-17）----
// 問題：點地標後把點「置中」，點就跑到視窗正中，而卡只能长在點上方
// → 卡最多只剩半屏，手機上內容被壓到看不完（實測 41–56%）。根因是置中，不是卡。
// 做法：不再置中，而是把點推到「卡放得下」的位置（桌面＝點在卡下方、
// 手機＝點在底部抽屜上方）。現有位置已經放得下就不動地圖。
// 820 這個斷點與 style.css 的 @media (max-width: 820px) 是同一個值，兩邊要一起改。
const CARD_Q = window.matchMedia("(max-width: 820px)");
const CARD_EDGE = 8; // 卡與視窗邊緣的最小距離
const CARD_SHELL = 34; // 卡殼 padding＋border（算自然高用）
const BOTTOM_KEEP = 70; // 點不壓到底部控制項（#map-ctl／座標列）
const SHEET_FRAC = 0.62; // 手機抽屜最大高＝視窗高×0.62（寫進 --sheet-max 給 CSS 讀）
const SHEET_CAP = 520;   // 抽屜絕對上限（高螢幕手機也别吃掉整個螢幕）
function nearRows() { return isSheet() ? 3 : 5; } // 附近清單預設列數（收著才展開）
function isSheet() { return CARD_Q.matches; }
function gapAbove() { return Math.round(28.5 * iconScale(map.getView().getResolution())) + 14; }
function sheetMaxH(h) { return Math.max(240, Math.min(Math.round(h * SHEET_FRAC), SHEET_CAP)); }
// 卡不壓縮時要多高（上限＝視窗放得下的最大值／手機＝抽屜上限）
function cardWantH(size) {
  const nat = info.scrollHeight + CARD_SHELL;
  return isSheet() ? Math.min(nat, sheetMaxH(size[1])) : Math.min(nat, size[1] - CARD_EDGE * 2);
}
// 左界避开浮島側欄（2026-12-09 bug：卡被面板蓋住一半）：面板可見＝面板右緣＋8
function cardLeftBound(size) {
  const sideRect = sideEl.getBoundingClientRect();
  const sideVisible = getComputedStyle(sideEl).display !== "none" && sideRect.right > 0 && sideRect.left < size[0];
  return sideVisible ? Math.min(sideRect.right + 8, size[0] - 8) : CARD_EDGE;
}
// 點落在哪個像素，卡才完整放得下（目標落點）
function dropPixel(size, wantH) {
  if (isSheet()) {
    const sheetTop = size[1] - sheetMaxH(size[1]) - CARD_EDGE;
    return [size[0] / 2, Math.max(90, (sheetTop - CARD_EDGE) / 2)];
  }
  const left = cardLeftBound(size);
  const x = left + (size[0] - left - CARD_EDGE) / 2;
  const y = Math.min(
    size[1] - BOTTOM_KEEP,
    Math.max(Math.round(size[1] * 0.62), wantH + gapAbove() + CARD_EDGE)
  );
  return [x, y];
}
// 開卡時這個位置已經放得下嗎（放得下就别動地圖）
function cardFitsAt(px, size, wantH) {
  if (!px) return false;
  if (isSheet()) return px[1] >= 60 && px[1] <= size[1] - sheetMaxH(size[1]) - 24;
  return (
    px[1] - gapAbove() - CARD_EDGE >= wantH &&
    px[1] <= size[1] - BOTTOM_KEEP &&
    px[0] >= cardLeftBound(size) &&
    px[0] <= size[0] - CARD_EDGE
  );
}
// 平移動畫進行中的卡高目標：placePopup 拿它撐開卡，否則動畫途中卡會被舊位置壓小再彈回
let cardHOvr = 0;
function panForCard(coord, minZoom) {
  const view = map.getView();
  const size = map.getSize();
  const z = minZoom == null ? view.getZoom() : Math.max(view.getZoom(), minZoom);
  if (!size) {
    view.animate({ center: coord, zoom: z, duration: 300 });
    return;
  }
  const wantH = cardWantH(size);
  if (cardFitsAt(map.getPixelFromCoordinate(coord), size, wantH) && Math.abs(z - view.getZoom()) < 0.01) return;
  // 把座標放到目標落點：像素差×解析度＝中心要補的位移（視圖不旋轉，直接算）
  const res = view.getResolutionForZoom(z);
  const drop = dropPixel(size, wantH);
  const target = [coord[0] - (drop[0] - size[0] / 2) * res, coord[1] + (drop[1] - size[1] / 2) * res];
  // 已經在落點上（差不到 15 px）就别再動畫：内容高度會多次觸發重算，别在那裡打轉
  const cur = view.getCenter();
  if (Math.hypot(target[0] - cur[0], target[1] - cur[1]) < 15 * res) return;
  cardHOvr = wantH;
  view.animate({ center: target, zoom: z, duration: 650, easing: ol.easing.inAndOut });
  // 動畫結束後清掉覆蓋值、重算，必要時再推一次（照片 lazy 載入後内容會变高；
  // moveend 對程式式動畫不可靠，見 S5 註解，故用計時）
  setTimeout(() => { cardHOvr = 0; ensureCardFits(); }, 760);
}
// 卡開著但内容高度不够（照片載入、展開清單、改語言）：重算落點並把點推到新的安全區
function ensureCardFits() {
  if (popup.hidden || !popupAnchor) return;
  const size = map.getSize();
  if (!size) return;
  const coord = popupAnchor.getGeometry().getCoordinates();
  if (cardFitsAt(map.getPixelFromCoordinate(coord), size, cardWantH(size))) {
    placePopup();
    return;
  }
  panForCard(coord, null);
}

function placePopup() {
  if (!popupAnchor || popup.hidden) return;
  const size = map.getSize();
  if (!size) return;
  const sheet = isSheet();
  popup.classList.toggle("sheet", sheet);
  document.body.classList.toggle("card-sheet", sheet);
  const coord = popupAnchor.getGeometry().getCoordinates();
  if (sheet) {
    // 手機＝底部抽屜：水平與垂直位置交給 CSS、尾巴不畫；JS 只給高度上限，
    // 並把上限寫進 --sheet-max，讓側欄與底部控制項跟著讓位。
    const h = sheetMaxH(size[1]);
    document.documentElement.style.setProperty("--sheet-max", h + "px");
    popup.style.left = "";
    popup.style.top = "";
    popup.style.maxHeight = h + "px";
    return;
  }
  document.documentElement.style.setProperty("--sheet-max", "0px");
  const px = map.getPixelFromCoordinate(coord);
  // OL 在幀未就緒（載入首幀／view 尚無尺寸）會回 null：跳過本次定位，
  // 下一幀 postrender 會補上（S5 回歸實測：開卡瞬間曾拋 TypeError）。
  if (!px) return;
  const pw = popup.offsetWidth;
  const left = Math.max(cardLeftBound(size), Math.min(px[0] - pw / 2, size[0] - pw - CARD_EDGE));
  // 固定在地標上方（2026-12-09 裁示）：地標靠頂緣時允許卡超出頂界（被裁接受），
  // 不翻到下方——翻轉會遮擋使用者真正想看的地方。
  const gap = gapAbove();
  const want = Math.max(cardWantH(size), cardHOvr);
  // 不再硬塞 140 px 下限（那樣會蓋住點與尾巴）：panForCard 已保證點上方夠高，
  // 只有使用者手動把點拖到貼頂緣時才退到 120 px 的最小可讀高度、卡釘在頂緣內。
  const avail = cardHOvr ? want : Math.max(px[1] - gap - CARD_EDGE, 120);
  popup.style.maxHeight = Math.min(want, avail) + "px";
  const ph = popup.offsetHeight;
  const top = Math.max(CARD_EDGE, px[1] - ph - gap);
  // 尾巴水平對準地標 x、夾在卡面內（2026-12-09 裁示）
  popup.style.setProperty("--ax", Math.max(14, Math.min(px[0] - left, pw - 14)) + "px");
  popup.style.left = left + "px";
  popup.style.top = top + "px";
}
// 轉屏、或寬度跨過 820 斷點：重算卡的版型，並把點推到新的安全區
CARD_Q.addEventListener("change", () => {
  if (popup.hidden || !popupAnchor) return;
  placePopup();
  panForCard(popupAnchor.getGeometry().getCoordinates(), null);
});
// 卡的内容高度會變（照片 lazy 載入、展開附近清單、改語言、備註多行）：
// 变了就重算落點，否则點停在偏高處、卡被舊高度鉗住（2026-12-17 實測差 100 px）。
let infoNeedH = 0;
function infoChanged() {
  const h = info.scrollHeight;
  if (Math.abs(h - infoNeedH) < 12) return;
  infoNeedH = h;
  if (cardHOvr || popup.hidden || !popupAnchor) return;
  ensureCardFits();
}
// 内層是固定高度的捲動容器：內容長高不會改變它的盒子，ResizeObserver 觀察不到
// （2026-12-17 踩過：照片載入後卡還是被舊高度钳住）。所以用 MutationObserver，
// 照片載入另外由 img 的 load 事件觸發（見 showInfo）。
new MutationObserver(infoChanged).observe(info, { childList: true, subtree: true, characterData: true });
map.on("postrender", placePopup);
window.addEventListener("resize", placePopup);
// ---- 標籤顯示：UI 只看語意 tag；maintenance 標記（// 註解、@人名、l1–l9 區域代碼）不進 UI ----
let TAGS_ZH = {}, TAGS_CN = {};
function isVisTag(t) {
  return !t.startsWith("//") && !t.startsWith("@") && !t.startsWith("/") && !/^l\d+$/.test(t);
}
function visTags(p) {
  return (p.tags || []).filter(isVisTag);
}
function tagLabel(t) {
  const gl = window.GT_I18N.getLang();
  if (gl === "en") return t;
  if (gl === "zh-cn") return TAGS_CN[t] || TAGS_ZH[t] || t;
  return TAGS_ZH[t] || t;
}

// 複製文字：secure context 用 clipboard API；http（dev 的 IP 位置）退回 execCommand
function copyText(txt) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(txt);
  const ta = document.createElement("textarea");
  ta.value = txt;
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand("copy");
  ta.remove();
  return ok ? Promise.resolve() : Promise.reject(new Error("copy failed"));
}

function showInfo(p) {
  popup.hidden = false;
  const z = Math.round(map.getView().getZoom()); // 動畫中 getZoom() 是小數，tile 索引無意義
  const tx = Math.floor(((p.x + 16384) * Math.pow(2, z)) / 8192);
  const ty = Math.floor(((16384 - p.y) * Math.pow(2, z)) / 8192);
  const rec = records[p.id] || { verified: false, note: "" };
  info.textContent = "";
  const fields = document.createElement("div");
  fields.className = "pp";
  // 名稱警示只顯示「機器雙源相左」的實質信號；一般 oplay 譯名不逐點標未核對
  // （2026-12-06 使用者裁定其與遊戲內繁中一致；實機核對為玩到哪核到哪的順手功能）
  const zhNote =
    p.verified || rec.verified
      ? ""
      : p.zh_mismatch
        ? tt('card.mismatch')
        : p.zh_suspect
          ? tt('card.suspect')
          : "";
  // 版面重組（2026-12-09 裁示）：標題列（繁中優先、英文副行）＋分類徽章＋
  // meta 列（地區／座標）＋標籤 chips；id 與 tile 降為 monospace 附註；
  // 無名稱不顯「（未命名）」佔位行、無照片不顯文字行（有照片時thumbnail 自己說話）。
  const cat = catOf(p);
  const catZh = cat ? catLabel(cat) : "";
  // S6c-2：zh-cn 模式卡片標題優先官方簡體名（zh_cn），缺才退回繁中——
  // 先前只接了搜尋結果與地图標籤，卡片標題漏接（使用者實測回報）。
  const glCard = window.GT_I18N.getLang();
  const zh = p.unnamed ? "" : (glCard === "zh-cn" ? (p.zh_cn || p.name_zh || "") : p.name_zh || "");
  const en = p.label_en || p.name_en || "";
  // S4：en 模式鏡像版面——英文主名＋繁中副行
  const mainNm = glCard === "en" ? en || zh : zh;
  const subNm = glCard === "en" ? zh : en;
  const head = document.createElement("div");
  head.className = "pp-head";
  const t = document.createElement("div");
  t.className = "pp-title";
  t.textContent = mainNm || subNm || (p.unnamed ? tt('app.unnamed') : catZh);
  head.appendChild(t);
  if (cat) {
    const cb = document.createElement("span");
    cb.className = "pp-cat";
    const dot = document.createElement("span");
    dot.className = "pp-dot";
    dot.style.background = CAT_COLOR[cat] || "#64748b";
    cb.appendChild(dot);
    cb.appendChild(document.createTextNode(catZh));
    head.appendChild(cb);
  }
  fields.appendChild(head);
  if (mainNm && subNm && mainNm !== subNm) {
    const sub = document.createElement("div");
    sub.className = "pp-sub";
    sub.textContent = subNm;
    fields.appendChild(sub);
  }
  if (zhNote) {
    const w = document.createElement("div");
    w.className = "pp-warn";
    w.textContent = zhNote;
    fields.appendChild(w);
  }
  const meta = document.createElement("div");
  meta.className = "pp-meta";
  const mkRow = (dt) => {
    const row = document.createElement("div");
    row.className = "pp-row";
    const d1 = document.createElement("span");
    d1.className = "pp-dt";
    d1.textContent = dt;
    const d2 = document.createElement("span");
    d2.className = "pp-dd";
    row.append(d1, d2);
    meta.appendChild(row);
    return d2;
  };
  if (p.area_zh || p.area_en) {
    const dd = mkRow(tt('card.area'));
    const aEn = window.GT_I18N.getLang() === "en";
    const aCn = window.GT_I18N.getLang() === "zh-cn";
    const aMain = aEn ? p.area_en || p.area_zh : (aCn ? areaCn(p.area_zh) : p.area_zh) || p.area_en;
    const aSub = aEn ? p.area_zh : p.area_en;
    dd.textContent = aMain;
    if (aSub && aSub !== aMain) {
      const m = document.createElement("span");
      m.className = "pp-muted";
      m.textContent = " " + aSub;
      dd.appendChild(m);
    }
  }
  const ddc = mkRow(tt('card.coord'));
  ddc.textContent = `${p.x.toFixed(0)}, ${p.y.toFixed(0)}`;
  ddc.classList.add("mono");
  fields.appendChild(meta);
  const tags = visTags(p).map(tagLabel);
  if (tags.length) {
    const tw = document.createElement("div");
    tw.className = "pp-tags";
    for (const g of tags) {
      const s = document.createElement("span");
      s.className = "pp-tag";
      s.textContent = g;
      tw.appendChild(s);
    }
    fields.appendChild(tw);
  }
  const foot = document.createElement("div");
  foot.className = "pp-foot mono";
  foot.textContent = `tile z${z} ${z},${ty},${tx} ・ ${p.id}`;
  fields.appendChild(foot);
  info.appendChild(fields);
  // 分享連結：?p=<id> 直開該點（其他網站的分享按鈕同款功能）
  const share = document.createElement("button");
  share.className = "btn";
  share.textContent = tt('card.copyLink');
  share.addEventListener("click", () => {
    const u = new URL(location.href);
    u.searchParams.set("p", p.id);
    copyText(u.toString()).then(
      () => {
        share.textContent = tt('app.copied');
        setTimeout(() => (share.textContent = tt('card.copyLink')), 1500);
      },
      () => {
        // 複製失敗：把網址顯示在按鈕上讓使用者手動選取
        share.textContent = u.toString();
        setTimeout(() => (share.textContent = tt('card.copyLink')), 4000);
      }
    );
  });
  info.appendChild(share);
  // ig 照片（CC BY 4.0）：有檔才嵌；檔缺就 hide；點圖開原圖
  // 照片：ig（遊戲內）優先、缺時退 rl（實景）；兩組都 CC BY 4.0（gtadb.org）
  const igUrl = p.photo_ig ? CFG.photoUrl.replaceAll("{id}", p.id) : null;
  const rlUrl = p.photo_rl
    ? CFG.photoUrl.replace(/([,-])ig\.jpg$/, "-rl.jpg").replaceAll("{id}", p.id)
    : null;
  const markUrl = p.photo_mark ? CFG.markPhotoUrl.replaceAll("{id}", p.id) : null;
  const url = igUrl || rlUrl || markUrl;
  if (url) {
    const img = document.createElement("img");
    img.className = "card-img";
    img.src = url;
    img.alt = tt('app.photoAlt', { id: p.id, kind: igUrl ? tt('app.photoIg') : rlUrl ? tt('app.photoRl') : tt('app.photoUser') });
    img.loading = "lazy";
    img.addEventListener("error", () => img.remove());
    img.addEventListener("load", infoChanged); // 照片載入＝内容變高：重算落點（2026-12-17）
    img.addEventListener("click", () => openLightbox(url, img.alt));
    info.appendChild(img);
  }
  // 同址連結（gas A 級）：oplay 玩法點與 gtadb 地標是同一間加油站的兩種記錄
  if (p.same_site) {
    const other = places.find((q) => q.id === p.same_site);
    if (other) {
      const ss = document.createElement("button");
      ss.className = "card-same-site";
      ss.textContent = tt('card.sameSite', { name: other.name_zh || other.name_en });
      ss.addEventListener("click", () => {
        const u = new URL(location.href);
        u.searchParams.delete("c");
        u.searchParams.set("p", other.id);
        history.replaceState(null, "", u.toString());
        showInfo(other);
        markSel(other.id);
        placePopup();
      });
      info.appendChild(ss);
    }
  }
  // 登記控件：核對勾＋備註（存 localStorage，不存個人資料）
  const ctl = document.createElement("div");
  ctl.className = "reg-ctl";
  const cbLabel = document.createElement("label");
  const cb = document.createElement("input");
  cb.type = "checkbox";
  cb.checked = !!rec.verified;
  cbLabel.appendChild(cb);
  cbLabel.appendChild(document.createTextNode(tt('card.verified')));
  cb.addEventListener("change", () => saveRecord(p.id, { verified: cb.checked }));
  const ta = document.createElement("textarea");
  ta.value = rec.note || "";
  ta.placeholder = tt('card.notePh');
  let deb;
  ta.addEventListener("input", () => {
    clearTimeout(deb);
    deb = setTimeout(() => saveRecord(p.id, { note: ta.value }), 400);
  });
  ctl.appendChild(cbLabel);
  ctl.appendChild(ta);
  info.appendChild(ctl);
  appendNearList([p.x, p.y], info, p.id); // 2026-12-09 優化：地標卡也列附近 100 公尺（不列自己）
}

// 自訂點卡片（編輯／刪除／複製連結）
function showCustomInfo(rec) {
  popup.hidden = false;
  info.textContent = "";
  const fields = document.createElement("div");
  const catZh = rec.cat && CAT_ZH[rec.cat] ? CAT_ZH[rec.cat] : "—";
  fields.textContent =
    tt('up.tabCustom') + "\n" +
    `${rec.name}\n` +
    tt('card.catLine', { cat: catZh }) + "\n" +
    tt('card.coordLine', { x: Math.round(rec.x), y: Math.round(rec.y) }) + "\n" +
    tt('card.noteLine', { note: rec.note || "—" }) + "\n" +
    tt('card.updated', { when: new Date(rec.updatedAt || rec.createdAt).toLocaleString(window.GT_I18N.getLang() === "en" ? "en-GB" : "zh-TW") });
  info.appendChild(fields);
  const row = document.createElement("div");
  row.className = "cm-actions";
  const edit = document.createElement("button");
  edit.className = "btn";
  edit.textContent = tt('f.edit');
  edit.addEventListener("click", () => openCustomModal(rec, null));
  const del = document.createElement("button");
  del.className = "btn danger";
  del.textContent = tt('f.del');
  del.addEventListener("click", () => {
    if (!confirm(tt('app.confirmDel', { name: rec.name }))) return;
    delete customRecords[rec.id];
    saveCustomStore();
    renderCustom();
    refreshRegUI();
    selected = null;
    peekSource.clear();
    info.textContent = tt('app.emptyCard');
    const u = new URL(location.href);
    u.searchParams.delete("c");
    history.replaceState(null, "", u.toString());
  });
  const share = document.createElement("button");
  share.className = "btn";
  share.textContent = tt('card.copyLink');
  share.addEventListener("click", async () => {
    const u = new URL(location.href);
    // ?cs= 携完整卡片內容：新視窗／無痕開啟也還原（2026-12-09）
    u.searchParams.delete("c");
    u.searchParams.set(
      "cs",
      await encShare({
        id: rec.id, x: rec.x, y: rec.y, name: rec.name, cat: rec.cat || null,
        icon: rec.icon || null, color: rec.color || null, note: rec.note || "",
        updatedAt: rec.updatedAt || rec.createdAt || Date.now(),
      })
    );
    copyText(u.toString()).then(
      () => {
        share.textContent = tt('app.copied');
        setTimeout(() => (share.textContent = tt('card.copyLink')), 1500);
      },
      () => {
        share.textContent = u.toString();
        setTimeout(() => (share.textContent = tt('card.copyLink')), 4000);
      }
    );
  });
  row.appendChild(edit);
  row.appendChild(del);
  row.appendChild(share);
  // 加入標記草稿（2026-12-09）：自訂點複製進草稿供提交／共享
  const toMark = document.createElement("button");
  toMark.className = "btn";
  toMark.textContent = tt('app.toMark');
  toMark.title = tt('app.toMarkTitle');
  toMark.addEventListener("click", () => {
    markDraft.push({
      id: "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      x: rec.x,
      y: rec.y,
      name_zh: rec.name,
      cat: rec.cat || "custom",
      note: rec.note || "",
      img_b64: null,
      img_name: null,
    });
    saveMarkDraft();
    renderMarkPanel();
    alert(tt('app.addedMark', { n: markDraft.length }));
  });
  row.appendChild(toMark);
  info.appendChild(row);
  appendNearList([rec.x, rec.y], info, rec.id); // 2026-12-09：自訂卡也列附近 100 公尺（與地標卡同款）
}

// ---- 標記模式（2026-12-09 v1）：點地圖加玩法點（任務／收集品／特技／犯罪／載具／武器）＋遊戲截圖草稿。
// 草稿存 localStorage；「匯出檔案」produces mark-export-*.json（含 checksum），
// 經 scripts/mark_merge.py 併入 repo（圖→.cache/mark/img/、metadata→data/mark/results.json）。
const MARK_DRAFT_KEY = "gtavi-maps-mark-draft-v1";
const MARK_CATS = ["mission", "collectible", "stunt", "robbery", "vehicle", "weapon"];
let markMode = false;
let markDraft = (() => {
  try { return JSON.parse(localStorage.getItem(MARK_DRAFT_KEY)) || []; } catch { return []; }
})();
let markPendingImg = null; // modal 目前的截圖 data url
let markPendingImgName = null; // 截圖原始檔名（提交塊 img: 行用，玩家上傳免改名）
const btnMark = document.getElementById("btn-mark");
const btnUser = document.getElementById("btn-user");
const markModal = document.getElementById("mark-modal");
const userPanel = document.getElementById("user-panel");
const mmName = document.getElementById("mm-name");
const mmCat = document.getElementById("mm-cat");
const mmNote = document.getElementById("mm-note");
const mmFile = document.getElementById("mm-file");
const mmPreview = document.getElementById("mm-preview");
for (const c of MARK_CATS) {
  const o = document.createElement("option");
  o.value = c;
  o.textContent = catLabel(c);
  mmCat.appendChild(o);
}
function saveMarkDraft() {
  try {
    localStorage.setItem(MARK_DRAFT_KEY, JSON.stringify(markDraft));
  } catch {
    alert(tt('app.draftTooBig'));
  }
  refreshUserBadge();
}
function refreshUserBadge() {
  if (!userBadgeReady) return;
  const nc = Object.keys(customRecords).length;
  const total = nc + markDraft.length;
  btnUser.textContent = String(total);
  btnUser.hidden = total === 0;
  const a = document.getElementById("up-n-custom");
  if (a) a.textContent = String(nc);
  const m = document.getElementById("up-n-mark");
  if (m) m.textContent = String(markDraft.length);
}
btnMark.addEventListener("click", () => setMark(!markMode));
// 標記／放點互斥＋集中切換（2026-12-09 bug 修：兩模式同時開時狀態交織）
function setMark(on) {
  markMode = on;
  btnMark.setAttribute("aria-pressed", String(markMode));
  if (on && placingMode) exitPlacing();
  document.getElementById("map").style.cursor =
    on || placingMode ? "crosshair" : "";
}
btnUser.addEventListener("click", () => {
  userPanel.hidden = !userPanel.hidden;
  if (!userPanel.hidden) {
    renderCustomList();
    renderMarkPanel();
  }
});
function renderMarkPanel() {
  const list = document.getElementById("mark-list");
  list.textContent = "";
  for (const rec of markDraft) {
    const row = document.createElement("div");
    row.className = "mark-row";
    if (rec.img_b64) {
      const im = document.createElement("img");
      im.src = rec.img_b64;
      im.alt = rec.name_zh;
      row.appendChild(im);
    }
    const sp = document.createElement("span");
    sp.textContent = `${rec.name_zh}（${catLabel(rec.cat)}）`;
    row.appendChild(sp);
    const del = document.createElement("button");
    del.className = "btn danger";
    del.textContent = tt('f.del');
    del.addEventListener("click", () => {
      markDraft = markDraft.filter((r) => r.id !== rec.id);
      saveMarkDraft();
      renderMarkPanel();
    });
    row.appendChild(del);
    list.appendChild(row);
  }
  refreshUserBadge();
}
mmFile.addEventListener("change", () => {
  const f = mmFile.files[0];
  if (!f) {
    mmPreview.hidden = true;
    markPendingImg = null;
    return;
  }
  const rd = new FileReader();
  rd.onload = () => {
    markPendingImg = rd.result;
    markPendingImgName = f.name;
    mmPreview.src = rd.result;
    mmPreview.hidden = false;
  };
  rd.readAsDataURL(f);
});
function openMarkModal(coord) {
  const cm = document.getElementById("custom-modal");
  if (cm) cm.hidden = true; // 重疊時以標記 dialog 優先
  markPendingImgName = null;
  mmName.value = "";
  mmNote.value = "";
  mmFile.value = "";
  mmPreview.hidden = true;
  markPendingImg = null;
  markModal.hidden = false;
  markModal._coord = coord;
  mmName.focus();
}
document.getElementById("mm-cancel").addEventListener("click", () => { markModal.hidden = true; });
// 逃生門（2026-12-09 bug 修）：backdrop 點擊／Esc 關標記 dialog，防全螢幕 backdrop 困住所有操作
markModal.addEventListener("click", (e) => {
  if (e.target === markModal) markModal.hidden = true;
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !markModal.hidden) markModal.hidden = true;
});
document.getElementById("mm-add").addEventListener("click", () => {
  const name = mmName.value.trim().slice(0, 60);
  if (!name) {
    alert(tt('app.needName'));
    return;
  }
  markDraft.push({
    id: "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    x: Math.round(markModal._coord[0] * 100) / 100,
    y: Math.round(markModal._coord[1] * 100) / 100,
    name_zh: name,
    cat: mmCat.value,
    note: mmNote.value.trim().slice(0, 200),
    img_b64: markPendingImg || null,
    img_name: markPendingImgName,
  });
  saveMarkDraft();
  renderMarkPanel();
  markModal.hidden = true;
  alert(tt('app.draftAdded', { n: markDraft.length }));
});
document.getElementById("mm-export").addEventListener("click", async () => {
  if (!document.getElementById("mm-license").checked) {
    alert(tt('app.needLicense'));
    return;
  }
  const points = markDraft.map(({ id, x, y, name_zh, cat, note, img_b64 }) => ({
    id, x, y, name_zh, cat, note, img_b64,
  }));
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(points)));
  const checksum = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const blob = new Blob([JSON.stringify({ version: 1, license: true, checksum, points })], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `mark-export-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});
// 複製提交內容（2026-12-09）：行式提交 block，貼進 fork 的 data/mark/inbox/submission.txt
function buildMarkSubmission() {
  const lines = ["GTAVI-MAPS MARK v1", "license: CC BY 4.0"];
  let n = 0;
  for (const rec of markDraft) {
    lines.push("point:");
    lines.push(`name: ${rec.name_zh}`);
    lines.push(`cat: ${rec.cat}`);
    lines.push(`x: ${rec.x}`);
    lines.push(`y: ${rec.y}`);
    lines.push(`note: ${rec.note || ""}`);
    if (rec.img_b64) {
      n += 1;
      lines.push(`img: ${rec.img_name || `pt-${n}.jpg`}`);
    }
    lines.push("---");
  }
  return lines.join("\n");
}
document.getElementById("mm-copy").addEventListener("click", async () => {
  if (!markDraft.length) {
    alert(tt('app.draftEmpty'));
    return;
  }
  try {
    await navigator.clipboard.writeText(buildMarkSubmission());
    alert(tt('app.copiedSubmit'));
  } catch {
    alert(tt('app.copyFailed'));
  }
});
document.getElementById("mm-clear").addEventListener("click", () => {
  if (!confirm(tt('app.confirmClear'))) return;
  markDraft = [];
  saveMarkDraft();
  renderMarkPanel();
  markPanel.hidden = true;
});
document.getElementById("mm-submit").addEventListener("click", () => {
  document.getElementById("guide-modal").hidden = false;
});
document.getElementById("gd-close").addEventListener("click", () => {
  document.getElementById("guide-modal").hidden = true;
});
// 控制鈕 hover tooltip：資料源是 index.html 的 data-i18n-tip，由 GT_I18N.applyUI()
// 寫 data-tip（見 i18n.js）。舊版曾在這裡把 title 轉 data-tip，但那是單一次性質、
// 語言切換不會重跑——2026-12-10 已移除，改由 applyUI 統一維護。
function updateMarkCount() {
  const el = document.getElementById("mark-count");
  if (el) el.textContent = String(places.filter((p) => p.src === "mark").length);
}
userBadgeReady = true;
refreshUserBadge();
// 統一面板頁籤（2026-12-09 B 案）：自訂景點／標記草稿
const upTabCustom = document.getElementById("up-tab-custom");
const upTabMark = document.getElementById("up-tab-mark");
// 標記模式入口預設隱藏（2026-12-31 使用者裁示：功能未完全做完）：
// dev 與正式站都不暴露；要開放時把 MARK_ENTRY_OPEN 改 true。
const MARK_ENTRY_OPEN = false;
if (!MARK_ENTRY_OPEN) {
  btnMark.hidden = true;
  upTabMark.hidden = true;
}
function upTab(which) {
  const c = which === "custom";
  upTabCustom.classList.toggle("on", c);
  upTabMark.classList.toggle("on", !c);
  document.getElementById("up-body-custom").hidden = !c;
  document.getElementById("up-body-mark").hidden = c;
}
upTabCustom.addEventListener("click", () => upTab("custom"));
upTabMark.addEventListener("click", () => upTab("mark"));
upTab("custom");
document.getElementById("up-add-custom").addEventListener("click", () => {
  userPanel.hidden = true;
  setPlacing(true);
});

// ---- 自訂景點：放點模式與表單（新增／編輯共用 modal）----
let placingMode = false;
let pendingCoord = null; // 放點模式點到的座標（存新點時用）
const addCustomBtn = document.getElementById("btn-add-custom");
const customModal = document.getElementById("custom-modal");
const cmName = document.getElementById("cm-name");
const cmCat = document.getElementById("cm-cat");
const cmNote = document.getElementById("cm-note");
const cmCoord = document.getElementById("cm-coord");
const cmTitle = document.getElementById("cm-title");
const cmNameCount = document.getElementById("cm-name-count");
const cmNoteCount = document.getElementById("cm-note-count");
const cmWarn = document.getElementById("cm-warn");

// 字數計數／超限警告／閃紅框／圖示預覽換色（2026-12-09）
let cmEditing = null; // 正在編輯的 record；null＝新增
function updateCmCounts() {
  const n = cmName.value.length;
  const t = cmNote.value.length;
  cmNameCount.textContent = `${n}/${NAME_MAX}`;
  cmNoteCount.textContent = `${t}/${NOTE_MAX}`;
  cmNameCount.classList.toggle("over", n > NAME_MAX);
  cmNoteCount.classList.toggle("over", t > NOTE_MAX);
  const msgs = [];
  if (n > NAME_MAX) msgs.push(tt('app.nameTooLong', { n: NAME_MAX }));
  if (t > NOTE_MAX) msgs.push(tt('app.noteTooLong', { n: NOTE_MAX }));
  if (!cmEditing && Object.keys(customRecords).length >= CUSTOM_MAX) {
    msgs.push(tt('app.customLimit', { n: CUSTOM_MAX }));
  }
  cmWarn.textContent = msgs.join("；");
  cmWarn.hidden = !msgs.length;
  return msgs.length === 0;
}
function flashSaveErr() {
  const btn = document.getElementById("cm-save");
  btn.classList.remove("flash-err");
  void btn.offsetWidth; // 重啟動畫
  btn.classList.add("flash-err");
  setTimeout(() => btn.classList.remove("flash-err"), 900);
}
// 選顏色＝圖示預覽馬上換色（2026-12-09 優化 a）
function refreshIconPreviews() {
  document.querySelectorAll("#cm-icons .cm-icon").forEach((b) => {
    const g = b.dataset.g || "";
    const img = b.querySelector("img");
    if (img) img.src = g ? makePin(g, cmColorSel || "#8a2eff") || plainPin(cmColorSel || "#8a2eff") : plainPin(cmColorSel || "#8a2eff");
  });
}
// 分類下拉：沿用官方點同一套 19 類
{
  const opt0 = document.createElement("option");
  opt0.value = "";
  opt0.textContent = tt('app.uncat');
  cmCat.appendChild(opt0);
  for (const [k, zh] of Object.entries(CAT_ZH)) {
    const o = document.createElement("option");
    o.value = k;
    o.textContent = zh;
    cmCat.appendChild(o);
  }
}
function setPlacing(on) {
  if (on && markMode) setMark(false);
  placingMode = on;
  addCustomBtn.classList.toggle("on", on);
  addCustomBtn.textContent = on ? tt('app.cancelPlace') : tt('custom.add');
  map.getTargetElement().style.cursor = on ? "crosshair" : "";
}
function exitPlacing() {
  setPlacing(false);
}
addCustomBtn.addEventListener("click", () => {
  if (placingMode) {
    exitPlacing();
    return;
  }
  setPlacing(true);
  if (isMobile()) setSideClosed(true); // 收合面板讓使用者點地圖
});
function openCustomModal(rec, coord) {
  cmEditing = rec;
  cmTitle.textContent = rec ? tt('app.editCustom') : tt('cm.titleAdd');
  cmName.value = rec ? rec.name : "";
  cmCat.value = rec && rec.cat ? rec.cat : "";
  cmNote.value = rec ? rec.note || "" : "";
  const x = rec ? rec.x : coord[0];
  const y = rec ? rec.y : coord[1];
  if (!rec && coord) pendingCoord = coord; // 新增座標單一來源（2026-12-09 修：直接呼叫不設會 null 炸 save）
  cmCoord.textContent = tt('card.coordLine', { x: Math.round(x), y: Math.round(y) });
  // 圖示picker（2026-12-09 裁示）：20 種可選、選取＝橘框
  cmIconSel = rec && rec.icon ? rec.icon : "";
  cmColorSel = rec && rec.color ? rec.color : ""; // 預覽用選取色（2026-12-09）
  const ibox = document.getElementById("cm-icons");
  ibox.textContent = "";
  for (const [g, zh] of CUSTOM_ICON_OPTS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cm-icon" + (cmIconSel === g ? " on" : "");
    b.title = tt(zh);
    b.setAttribute("aria-label", tt(zh));
    b.dataset.g = g;
    const img = document.createElement("img");
    img.src = g ? makePin(g, cmColorSel || "#8a2eff") || plainPin(cmColorSel || "#8a2eff") : plainPin(cmColorSel || "#8a2eff");
    img.alt = "";
    b.appendChild(img);
    b.addEventListener("click", () => {
      cmIconSel = g;
      ibox.querySelectorAll(".cm-icon").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      const f = cmEditing ? findCustomFeature(cmEditing.id) : null;
      if (f) f.set("preview", { color: cmColorSel, icon: g }); // 地圖 pin 即時預覽
    });
    ibox.appendChild(b);
  }
  // 調色盤（2026-12-09 裁示）：10 色圓點、選取＝橘框
  const cbox = document.getElementById("cm-colors");
  cbox.textContent = "";
  for (const [hex, zh] of CUSTOM_COLORS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cm-color" + (cmColorSel === hex ? " on" : "");
    b.title = tt(zh);
    b.setAttribute("aria-label", tt(zh));
    b.style.background = hex;
    b.addEventListener("click", () => {
      cmColorSel = hex;
      cbox.querySelectorAll(".cm-color").forEach((x) => x.classList.remove("on"));
      b.classList.add("on");
      refreshIconPreviews(); // 預覽圖示馬上換色（2026-12-09 優化 a）
      const f = cmEditing ? findCustomFeature(cmEditing.id) : null;
      if (f) f.set("preview", { color: hex, icon: cmIconSel }); // 地圖 pin 即時預覽
    });
    cbox.appendChild(b);
  }
  cmName.classList.remove("err");
  updateCmCounts();
  customModal.hidden = false;
  cmName.focus();
}
function closeCustomModal() {
  customModal.hidden = true;
  cmEditing = null;
  clearCustomPreviews(); // 取消編輯＝還原本來圖示（2026-12-09）
}
function findCustomFeature(id) {
  let found = null;
  customSource.forEachFeature((f) => {
    const r = f.get("custom");
    if (r && r.id === id) found = f;
  });
  return found;
}
function clearCustomPreviews() {
  customSource.forEachFeature((f) => f.unset("preview"));
}
cmName.addEventListener("input", () => cmName.classList.remove("err"));
cmName.addEventListener("input", updateCmCounts);
cmNote.addEventListener("input", updateCmCounts);
customModal.addEventListener("click", (e) => {
  if (e.target === customModal) closeCustomModal(); // 點背板關闭
});
document.getElementById("cm-cancel").addEventListener("click", closeCustomModal);
document.getElementById("cm-save").addEventListener("click", () => {
  const name = cmName.value.trim();
  if (!name) {
    cmName.classList.add("err");
    cmName.focus();
    return;
  }
  if (!updateCmCounts()) {
    // 超字數／達 500 上限：紅字警告＋閃紅框、不儲存（2026-12-09 裁示）
    flashSaveErr();
    return;
  }
  const now = Date.now();
  let saved;
  if (cmEditing) {
    cmEditing.name = name;
    cmEditing.cat = cmCat.value || null;
    cmEditing.note = cmNote.value.trim();
    cmEditing.icon = cmIconSel || null;
    cmEditing.color = cmColorSel || null;
    cmEditing.updatedAt = now;
    saved = cmEditing;
  } else {
    const id = "c" + now.toString(36) + Math.random().toString(36).slice(2, 6);
    saved = {
      id,
      name,
      cat: cmCat.value || null,
      x: pendingCoord[0],
      y: pendingCoord[1],
      note: cmNote.value.trim(),
      icon: cmIconSel || null,
      color: cmColorSel || null,
      createdAt: now,
      updatedAt: now,
    };
    customRecords[id] = saved;
  }
  saveCustomStore();
  renderCustom();
  refreshRegUI();
  closeCustomModal();
  // 存完開卡（手機版會自動拉開抽屜）
  const f = customSource.getFeatures().find((f) => f.get("custom").id === saved.id);
  if (f) select(f);
});

// ---- 用戶登記（階段 3）----
// 記錄模型：{ [id]: { verified, note, updatedAt } }；不存任何個人資料（免登入前提）。
const STORE_KEY = "gtavi-maps-records-v1";
let records = {};
try {
  records = JSON.parse(localStorage.getItem(STORE_KEY)) || {};
} catch {
  records = {};
}
function saveRecord(id, patch) {
  const r = records[id] || { verified: false, note: "", updatedAt: null };
  Object.assign(r, patch, { updatedAt: Date.now() });
  records[id] = r;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(records));
  } catch {
    /* 存不了（容量／隱私模式）不中斷操作 */
  }
  refreshRegUI();
}
function refreshRegUI() {
  const n = Object.values(records).filter((r) => r.verified).length;
  const nc = Object.keys(customRecords).length;
  const el = document.getElementById("regcount");
  if (el) {
    const parts = [];
    if (n) parts.push(tt('app.regVerifiedN', { n }));
    if (nc) parts.push(tt('app.regCustomN', { n: nc }));
    el.textContent = parts.join(" · ");
  }
  pointSource.changed();
}

// ---- 匯出／匯入（階段 3 stage 2、3）----
// 代碼＝base64(JSON 快照)；checksum＝djb2（防手誤，非cryptographic）。
// 跨瀏覽器恢復：另一臺機器／另一份瀏覽器貼上代碼＝完全還原。
function djb2(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(16);
}
function encodeCode(obj) {
  // btoa 吃 latin1；先 encodeURIComponent 再逐字轉 byte（unescape 雖 deprecated 但各環境一致）
  return btoa(unescape(encodeURIComponent(JSON.stringify(obj))));
}
function decodeCode(code) {
  return JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
}
// 分享連結 payload（2026-12-09）：?cs= 携自訂點卡片 100% 內容（名稱／分類／圖示／
// 顏色／備註／座標）。deflate-raw 壓縮＋base64url（"z" 前綴）；
// CompressionStream  unavailable 時退純 base64url。無痕／新視窗直接可開。
function b64url(buf) {
  const a = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(s) {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const a = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  return a.buffer;
}
async function encShare(obj) {
  const j = JSON.stringify(obj);
  if (typeof CompressionStream !== "undefined") {
    try {
      const buf = await new Response(new Blob([j]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer();
      return "z" + b64url(buf);
    } catch {}
  }
  return b64url(new TextEncoder().encode(j));
}
async function decShare(s) {
  if (s.startsWith("z")) {
    const buf = await new Response(new Blob([unb64url(s.slice(1))]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
    return JSON.parse(new TextDecoder().decode(buf));
  }
  return JSON.parse(new TextDecoder().decode(unb64url(s)));
}
document.getElementById("btn-export").addEventListener("click", () => {
  const snap = {
    v: SNAP_VER,
    exportedAt: new Date().toISOString(),
    records,
    settings: {
      theme: themePref,
      cats: (() => { try { return JSON.parse(localStorage.getItem(CATS_KEY)); } catch { return null; } })(),
      yanis: yanisLayer.getVisible(),
      lang: window.GT_I18N.getManual(), // v5+：手動語言選擇（null＝auto、跟瀏覽器）
    },
    custom: customRecords, // 自訂景點同一份快照（2026-12-07 裁定：只做一個匯出匯入）
  };
  snap.checksum = djb2(JSON.stringify({ records: snap.records, settings: snap.settings, custom: snap.custom }));
  const code = encodeCode(snap);
  document.getElementById("exp-out").value = code;
  if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
});
document.getElementById("btn-import").addEventListener("click", () => {
  const inp = document.getElementById("imp-in");
  let snap;
  try {
    snap = decodeCode(inp.value);
  } catch {
    alert(tt('app.impBadFmt'));
    return;
  }
  if (snap.v > SNAP_VER) {
    // 向下相容契約（2026-12-09）：舊版必收、未來版不收（避免半懂狀態）
    alert(tt('app.impNewVer', { v: snap.v, s: SNAP_VER }));
    return;
  }
  runImport(snap);
});
function runImport(snap) {
  if (!snap || !snap.records || !(snap.v >= 1 && snap.v <= SNAP_VER)) {
    alert(tt('app.impNotSnap'));
    return;
  }
  // v1 checksum 只涵蓋 records；v2 涵蓋 records＋settings；v3 再涵蓋 custom
  const sumTarget =
    snap.v >= 3
      ? JSON.stringify({ records: snap.records, settings: snap.settings, custom: snap.custom || {} })
      : snap.v === 2
        ? JSON.stringify({ records: snap.records, settings: snap.settings })
        : JSON.stringify(snap.records);
  if (djb2(sumTarget) !== snap.checksum) {
    alert(tt('app.impChecksum'));
    return;
  }
  // 彙整語意：verified 取聯集（任一來源核對過就保持核對）；
  // 備註取 updatedAt 較新者。不用“整筆取較新”——否則本地剛取消核對
  // （updatedAt 較新）會反過來擋掉快照的核對狀態，匯入還原不了（2026-12-06 bug）。
  let merged = 0;
  for (const [id, r] of Object.entries(snap.records)) {
    const cur = records[id];
    if (!cur) {
      records[id] = {
        verified: !!r.verified,
        note: r.note || "",
        updatedAt: r.updatedAt || Date.now(),
      };
      merged++;
      continue;
    }
    const nv = !!cur.verified || !!r.verified;
    const newerNote = (r.updatedAt || 0) > (cur.updatedAt || 0);
    const nn = newerNote ? r.note || "" : cur.note || "";
    if (nv !== !!cur.verified || nn !== (cur.note || "")) {
      records[id] = {
        verified: nv,
        note: nn,
        updatedAt: Math.max(cur.updatedAt || 0, r.updatedAt || 0),
      };
      merged++;
    }
  }
  localStorage.setItem(STORE_KEY, JSON.stringify(records));
  // 自訂景點：同 id 取 updatedAt 較新者；新 id 直接加入
  let cMerged = 0;
  for (const [id, r] of Object.entries(snap.custom || {})) {
    const cur = customRecords[id];
    if (!cur) {
      customRecords[id] = r;
      cMerged++;
    } else if ((r.updatedAt || 0) > (cur.updatedAt || 0)) {
      customRecords[id] = r;
      cMerged++;
    }
  }
  saveCustomStore();
  renderCustom();
  // 快照內的設置還原：主題（v2+）；分類顯示狀態與 yanis 圖層（v4+，cats 直接取代本機）
  if (snap.v >= 2 && snap.settings && snap.settings.theme) setTheme(snap.settings.theme);
  if (snap.v >= 4 && snap.settings) {
    const c = snap.settings.cats;
    if (c && c.remember) {
      selectedTags = new Set(c.tags || []);
      collapsedSecs = new Set(c.collapsed || []);
      cbRemember.checked = true;
      saveCats();
      buildCats();
      applyFilter();
    }
    if (typeof snap.settings.yanis === "boolean") setYanis(snap.settings.yanis);
  }
  // 語言（v5+）：快照帶 lang 欄位才動本機——null＝恢復 auto；v<5 無欄位＝不動（migrate 契約）
  if (snap.v >= 5 && snap.settings && "lang" in snap.settings) {
    window.GT_I18N.setManual(snap.settings.lang);
    window.GT_I18N.applyUI(); // 匯入改語言 → 靜態＋動態都重渲
  }
  refreshRegUI();
  // 重開當前卡（核對狀態可能變）
  if (selected) {
    if (selected.get("custom")) showCustomInfo(selected.get("custom"));
    else showInfo(selected.get("p"));
  }
  const parts = [];
  if (merged) parts.push(tt('app.mergedRegN', { n: merged }));
  if (cMerged) parts.push(tt('app.mergedCustomN', { n: cMerged }));
  alert(parts.length ? tt('app.importDone', { parts: parts.join(window.GT_I18N.getLang() === 'en' ? ', ' : '、') }) : tt('app.importNoChange'));
}


function isMobile() {
  return matchMedia("(max-width: 820px)").matches;
}
// ---- 側欄收合（2026-12-09；2026-12-31 行動版統一）：桌面與窄屏同一套＝
//      面板邊緣鈕收合＋浮動鈕叫回 ----
const btnCloseSide = document.getElementById("btn-close-side");
const btnSideOpen = document.getElementById("btn-side-open");
const sideEl = document.getElementById("side");
function setSideClosed(closed) {
  document.body.classList.toggle("side-closed", closed);
  btnSideOpen.hidden = !closed;
}
// 记住開合狀態（2026-12-31 使用者要求）：只記使用者按鈕的選擇；
// 進入放置模式的收合（addCustomBtn）不寫入、不盖掉偏好。
const SIDE_KEY = "gtavi-side-closed";
const saveSide = (closed) => { try { localStorage.setItem(SIDE_KEY, closed ? "1" : "0"); } catch {} };
btnCloseSide.addEventListener("click", () => { setSideClosed(true); saveSide(true); });
btnSideOpen.addEventListener("click", () => { setSideClosed(false); saveSide(false); });
// 載入時：有存值照存值、無存值用預設（行動收合、桌面展開）。
(function initSide() {
  let saved = null;
  try { saved = localStorage.getItem(SIDE_KEY); } catch {}
  if (saved !== null) setSideClosed(saved === "1");
  else if (isMobile()) setSideClosed(true);
})();
// 行動版：側欄展開時點地圖第一下＝收合（單鍵出口）；capture 相先於 OL 選點、
// stopPropagation 避免那一下誤選點或開始平移。
map.getTargetElement().addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch") return;
  if (document.body.classList.contains("side-closed")) return;
  e.stopPropagation();
  setSideClosed(true); saveSide(true);
}, true);
function select(f) {
  selected = f;
  popupAnchor = f; // 資訊卡錨定這個點（2026-12-09）
  peekSource.clear();
  const pp = f.get("p");
  // 未命名點被選＝顯暫定 pin；被隱藏的有名地標被選＝顯它的圖示
  // （2026-12-10 使用者回報：附近 100 公尺清單點被隱藏的景點只平移、不顯圖示。
  // 隱藏＝分類過濾或 master 關→地圖不畫它，但卡開了、清單仍列它，
  // 補暫定 pin 維持「地圖與清單不互相矛盾」）。
  if (pp && (pp.unnamed || !(markersVisible && passFilter(pp)))) peekSource.addFeature(f);
  const u = new URL(location.href);
  if (f.get("custom")) {
    // 自訂點：?c=<id>、卡片走自訂版
    u.searchParams.delete("p");
    u.searchParams.delete("cs"); // payload 載入即耗用（2026-12-09）：URL 回 ?c=<id>
    u.searchParams.set("c", f.get("custom").id);
    history.replaceState(null, "", u.toString());
    showCustomInfo(f.get("custom"));
    markSel(f.get("custom").id);
    placePopup();
    return;
  }
  const p = f.get("p");
  // 網址同步 ?p=<id>：重新整理／分頁內導覽都停在當前點
  u.searchParams.delete("c");
  u.searchParams.set("p", p.id);
  history.replaceState(null, "", u.toString());
  showInfo(p);
  markSel(p.id); // 雙向同步：地圖點→結果卡選中態
  placePopup(); // 立即錨定（不等下一次 postrender）
}

// 點空白／關卡／Esc＝關卡＋移除選取環＋清網址（2026-12-09 bug 修：環會殘留）
function clearSelection() {
  selected = null;
  peekSource.clear();
  popupAnchor = null;
  popup.hidden = true;
  // 收卡同時收掉底部抽屜版型與讓位（2026-12-17）：否則收卡後底部控制項還被抬著
  popup.classList.remove("sheet");
  document.body.classList.remove("card-sheet");
  document.documentElement.style.setProperty("--sheet-max", "0px");
  sharedSource.clear();
  nearSource.clear();
  const u = new URL(location.href);
  u.searchParams.delete("p");
  u.searchParams.delete("c");
  history.replaceState(null, "", u.toString());
}

// 分享點卡片（2026-12-09）：臨時藍色 pin＋卡（複製連結／在此建立自訂景點）。
function showSharedInfo(coord) {
  popup.hidden = false;
  info.textContent = "";
  const fields = document.createElement("div");
  fields.className = "pp";
  fields.textContent = tt('app.shareNoLandmark') + '\n' + tt('card.coordLine', { x: Math.round(coord[0]), y: Math.round(coord[1]) });
  info.appendChild(fields);
  const row = document.createElement("div");
  row.className = "cm-actions";
  const copy = document.createElement("button");
  copy.className = "btn";
  copy.textContent = tt('app.copyShare');
  copy.addEventListener("click", () => {
    const u = new URL(location.href);
    u.searchParams.set("at", Math.round(coord[0]) + "," + Math.round(coord[1]));
    copyText(u.toString()).then(() => {
      copy.textContent = tt('app.copied');
      setTimeout(() => (copy.textContent = tt('app.copyShare')), 700);
    });
  });
  const mk = document.createElement("button");
  mk.className = "btn";
  mk.textContent = tt('ctx.add');
  mk.addEventListener("click", () => {
    pendingCoord = coord;
    openCustomModal(null, coord);
    clearSelection();
  });
  row.append(copy, mk);
  info.appendChild(row);
  appendNearList(coord, info); // 2026-12-09 優化：分享卡也列附近 100 公尺
}
function showSharedPoint(coord) {
  sharedSource.clear();
  const f = new ol.Feature({ geometry: new ol.geom.Point(coord) });
  sharedSource.addFeature(f);
  popupAnchor = f;
  showSharedInfo(coord);
  placePopup();
}

// 附近地標（2026-12-09）：100 公尺（座標單位＝公尺，doc/crs-and-tiles.md 二）圓圈＋清單。
function showNearby(coord) {
  nearSource.clear();
  const circle = new ol.Feature({ geometry: new ol.geom.Circle(coord, 100) });
  nearSource.addFeature(circle);
  popupAnchor = circle;
  popup.hidden = false;
  info.textContent = "";
  const fields = document.createElement("div");
  fields.className = "pp";
  fields.textContent = tt('app.centerLine', { x: Math.round(coord[0]), y: Math.round(coord[1]) });
  info.appendChild(fields);
  appendNearList(coord, info);
  placePopup();
  // 右鍵「附近」卡也要讓位（保持當前 zoom，2026-12-17）
  panForCard(coord, null);
}

// 附近清單（2026-12-09）：分享卡／地標卡／右鍵圓圈卡共用。圈內無點列最近 3 個。
function appendNearList(coord, host, excludeId) {
  // 2026-12-09 裁示：自訂點也算附近候選（與地標同半徑 100 公尺）。
  const cands = places.concat(
    Object.values(customRecords).map((r) => ({ id: r.id, x: r.x, y: r.y, custom: r }))
  );
  const d = (p) => Math.hypot(p.x - coord[0], p.y - coord[1]);
  const others = (p) => p.id !== excludeId;
  const nameOf = (p) =>
    p.custom
      ? tt('app.customTag', { name: p.custom.name || tt('ico.custom') })
      : p.unnamed
        ? tt('app.unnamedTag', { id: p.id })
        : dispName(p);
  const hits = cands.filter((p) => others(p) && d(p) <= 100).sort((a, b) => d(a) - d(b));
  const rows = hits.length ? hits : cands.filter(others).slice().sort((a, b) => d(a) - d(b)).slice(0, 3);
  const wrap = document.createElement("div");
  wrap.className = "near-wrap";
  const head = document.createElement("div");
  head.className = "near-head";
  head.textContent = tt('app.nearHead');
  const list = document.createElement("div");
  list.className = "near-list";
  // 附近清單預設只列幾筆、其余收合（2026-12-17）：全部展開會把卡撑到 650 px，
  // 手機上就看不到上面的照片與地圖。
  let open = false;
  const rowBtn = (p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "near-row";
    b.textContent = tt('app.nearItem', { name: nameOf(p), d: Math.round(d(p)) });
    b.addEventListener("click", () => {
      // 2026-12-10：有名地標也要平移（比照點地圖地標）；原本只跳卡不平移，
      // 遠處候選（100 公尺內無點的最近 3 個）會讓卡 clamp 在螢幕外、點不到。
      if (p.custom) { flyTo({ x: p.custom.x, y: p.custom.y }); select(findCustomFeature(p.custom.id)); }
      else flyTo(p);
    });
    return b;
  };
  const render = () => {
    list.textContent = "";
    if (!hits.length) {
      const none = document.createElement("div");
      none.className = "near-none";
      none.textContent = tt('app.nearNone');
      list.appendChild(none);
    }
    const show = open || rows.length <= nearRows() ? rows : rows.slice(0, nearRows());
    for (const p of show) list.appendChild(rowBtn(p));
  };
  render();
  wrap.append(head, list);
  if (rows.length > nearRows()) {
    const more = document.createElement("button");
    more.type = "button";
    more.className = "near-more";
    const label = () => {
      more.textContent = open ? tt('app.nearLess') : tt('app.nearMore', { n: rows.length - nearRows() });
    };
    more.addEventListener("click", () => { open = !open; label(); render(); placePopup(); });
    label();
    wrap.appendChild(more);
  }
  host.appendChild(wrap);
}

map.on("singleclick", (evt) => {
  // 量距模式（2026-12-10）：量距中點地圖＝加下一段，不做選點／開卡
  if (measurePts.length) { measureAdd(evt.coordinate); return; }
  // 標記模式（2026-12-09 v1）：點地圖＝開標記點 dialog；已開時再點＝關閉（防 backdrop 困住）
  if (markMode) {
    if (markModal.hidden) openMarkModal(evt.coordinate);
    else markModal.hidden = true;
    return;
  }
  // 放點模式：點地圖＝放自訂點（優先於點既有點）
  if (placingMode) {
    pendingCoord = evt.coordinate;
    openCustomModal(null, evt.coordinate);
    exitPlacing();
    return;
  }
  let hit = false;
  map.forEachFeatureAtPixel(
    evt.pixel,
    (feat) => {
      if (feat.get("custom")) {
        select(feat); // 自訂點：開自訂卡片
        hit = true;
        // 自訂點也要讓位（2026-12-09 加了平移；2026-12-17 改成推到卡的落點）
        panForCard(feat.getGeometry().getCoordinates(), 5);
        return true;
      }
      const p = feat.get("p");
      if (p) {
        select(feat);
        hit = true;
        // 點地標＝把點推到卡的落點（2026-12-09：每次都讓位；2026-12-17：不再置中，
        // 改為保證卡放得下；已放得下就不動地圖）。zoom 只在低於 5 時拉高。
        panForCard(feat.getGeometry().getCoordinates(), 5);
        return true;
      }
      return false;
    },
    { layerFilter: (l) => l === rawNamedLayer || l === unnamedLayer || l === customLayer }
  );
  // 點空白＝收起卡＋移除選取環＋清網址（2026-12-09 裁示＋bug 修）
  if (!hit) clearSelection();
});

// ---- 分類過濾 section（2026-12-09 MapGenie：大分類可摺疊＋圖示／名／數徽章＋記住設定）----
const catSecs = document.getElementById("cat-secs");
const cbRemember = document.getElementById("cb-remember");
const CATS_KEY = "gtavi.cats.v1";
let collapsedSecs = new Set();
const SECTIONS = [
  ["places", "sec.places"], ["collectible", "sec.collectible"], ["vehicle", "sec.vehicle"],
  ["crime", "sec.crime"], ["activity", "sec.activity"], ["weapon", "sec.weapon"],
];
const SEC_OF_CAT = {
  collectible: "collectible", vehicle: "vehicle", robbery: "crime",
  stunt: "activity", mission: "activity", weapon: "weapon",
};
function secOfTag(t) {
  const c = TAGCAT_OVERRIDE[t] || TAG2CAT[t];
  return (c && SEC_OF_CAT[c]) || "places";
}
// tag→section 用「該 tag 所屬地點的主分類」推（資料驅動）：
// 例：atm 的地點 cat=robbery→犯罪、random-event cat=mission→活動。
// buildCats 時填 SEC_OF_DOM；推不到才回 places。
let SEC_OF_DOM = {};
function loadCats() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(CATS_KEY)); } catch (e) { s = null; }
  if (!s || !s.remember) return;
  selectedTags = new Set(s.tags || []);
  collapsedSecs = new Set(s.collapsed || []);
  cbRemember.checked = true;
}
function saveCats() {
  if (!cbRemember.checked) return;
  localStorage.setItem(CATS_KEY, JSON.stringify({
    remember: true, tags: [...selectedTags], collapsed: [...collapsedSecs],
  }));
}
cbRemember.addEventListener("change", () => {
  if (cbRemember.checked) saveCats();
  else localStorage.removeItem(CATS_KEY);
});
// chip 圖示：tag 對不到分類時的中性灰點
const NEUTRAL_CHIP_ICON =
  "data:image/svg+xml;utf8," +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="14"><circle cx="5" cy="7" r="4.5" fill="#8a7a66"/></svg>');
function buildCats() {
  catSecs.textContent = "";
  // 我的自訂景點 group（2026-12-09 整合）：比照其他群組——標題列＋group checkbox＋count；
  // items＝自訂點列（cat-item 風格、點列 flyTo＋开卡）。放最前（不需捲就能開關）。
  {
    const box = document.createElement("div");
    box.className = "cat-sec" + (collapsedSecs.has("custom") ? " collapsed" : "");
    const head = document.createElement("div");
    head.className = "cat-sec-head";
    head.innerHTML =
      '<svg class="chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>' +
      '<span>' + tt('up.tabCustom') + '</span>' +
      `<span class="sec-n" id="custom-count"></span>`;
    const gcb = document.createElement("input");
    gcb.type = "checkbox";
    gcb.className = "sec-check";
    gcb.title = tt('app.toggleCustomSec');
    gcb.checked = customEnabled;
    gcb.addEventListener("click", (e) => e.stopPropagation());
    gcb.addEventListener("change", () => {
      customEnabled = gcb.checked;
      applyMarkerVisibility();
    });
    head.appendChild(gcb);
    head.onclick = () => {
      if (collapsedSecs.has("custom")) collapsedSecs.delete("custom");
      else collapsedSecs.add("custom");
      box.classList.toggle("collapsed");
      saveCats();
    };
        // 列表容器：.cat-items 才吃收合的 CSS；.custom-list 給 renderCustomList 填
    const items = document.createElement("div");
    items.className = "cat-items custom-list";
    box.append(head, items);
    catSecs.appendChild(box);
    renderCustomList();
  }
  // 可見態單一來源（2026-12-09 邏輯修）：master 隱藏＝全不可見；
  // 否則 selectedTags 空＝全顯、非空＝只顯勾選的。
  const visOf = (t) => (markersVisible ? (selectedTags.size === 0 ? true : selectedTags.has(t)) : false);
  const count = {};
  const catCnt = {}; // tag → {cat: n}（主分類推 section 用）
  const domCat = {}; // tag → 主分類（側欄圖標 fallback 用，2026-12-09）
  for (const p of places) {
    if (p.unnamed) continue;
    // TAGCAT_OVERRIDE 優先（例：gas 的 oplay 記錄 cat=vehicle，顯示分類要 fuel）
    let pc = null;
    for (const t of p.tags || []) if (TAGCAT_OVERRIDE[t]) { pc = TAGCAT_OVERRIDE[t]; break; }
    if (!pc) pc = p.cat && CAT_COLOR[p.cat] ? p.cat : catOf(p);
    for (const t of p.tags || []) {
      if (!isVisTag(t)) continue;
      count[t] = (count[t] || 0) + 1;
      if (!pc) continue;
      catCnt[t] = catCnt[t] || {};
      catCnt[t][pc] = (catCnt[t][pc] || 0) + 1;
    }
  }
  for (const [t, m] of Object.entries(catCnt)) {
    let best = null, bn = -1;
    for (const [c, n] of Object.entries(m)) if (n > bn) { bn = n; best = c; }
    if (best && SEC_OF_CAT[best]) SEC_OF_DOM[t] = SEC_OF_CAT[best];
    if (best) domCat[t] = best;
  }
  const bySec = new Map(SECTIONS.map(([id, zh]) => [id, { zh: tt(zh), tags: [] }]));
  for (const [t, n] of Object.entries(count)) {
    const sec = bySec.get(SEC_OF_DOM[t] || secOfTag(t));
    if (sec) sec.tags.push([t, n]);
  }
  for (const [id, sec] of bySec) {
    if (!sec.tags.length) continue;
    sec.tags.sort((a, b) => b[1] - a[1]);
    const box = document.createElement("div");
    box.className = "cat-sec" + (collapsedSecs.has(id) ? " collapsed" : "");
    const head = document.createElement("div");
    head.className = "cat-sec-head";
    head.innerHTML =
      '<svg class="chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>' +
      `<span>${sec.zh}</span>` +
      `<span class="sec-n">${sec.tags.reduce((a, [, n]) => a + n, 0)}</span>`;
    // 群組開關（2026-12-09 需求）：標題列 checkbox＝一次開／關該組全部圖示；
    // 三態：全開 checked／全關 unchecked／混合 indeterminate。
    const gcb = document.createElement("input");
    gcb.type = "checkbox";
    gcb.className = "sec-check";
    gcb.title = tt('app.secToggle', { sec: sec.zh });
    const allVis = sec.tags.every(([t]) => visOf(t));
    const anyVis = sec.tags.some(([t]) => visOf(t));
    gcb.checked = allVis;
    gcb.indeterminate = !allVis && anyVis;
    gcb.addEventListener("click", (e) => e.stopPropagation());
    gcb.addEventListener("change", (e) => {
      e.stopPropagation();
      const intentShow = gcb.checked;
      if (intentShow && !markersVisible) {
        // 從「全隱藏」態开一組＝只顯該組（isolated，2026-12-09 需求）
        selectedTags = new Set(sec.tags.map(([t]) => t));
        markersVisible = true;
      } else if (intentShow) {
        const cur = selectedTags.size === 0 ? new Set(Object.keys(count)) : new Set(selectedTags);
        for (const [t] of sec.tags) cur.add(t);
        selectedTags = cur;
        markersVisible = true;
      } else {
        const cur = selectedTags.size === 0 ? new Set(Object.keys(count)) : new Set(selectedTags);
        for (const [t] of sec.tags) cur.delete(t);
        selectedTags = cur;
        markersVisible = cur.size > 0;
      }
      applyMarkerVisibility();
      applyFilter();
      saveCats();
      buildCats();
    });
    head.appendChild(gcb);
    head.onclick = () => {
      if (collapsedSecs.has(id)) collapsedSecs.delete(id);
      else collapsedSecs.add(id);
      box.classList.toggle("collapsed");
      saveCats();
    };
    const items = document.createElement("div");
    items.className = "cat-items";
    for (const [t, n] of sec.tags) {
      const b = document.createElement("button");
      b.className = "cat-item" + (visOf(t) ? " on" : "");
      b.type = "button";
      b.title = t; // 原文留 title，核對時對得上 gtadb
      const ic = document.createElement("img");
      ic.className = "chip-ic";
      ic.alt = "";
      ic.src = chipIcon(t, domCat[t]) || NEUTRAL_CHIP_ICON;
      const nm = document.createElement("span");
      nm.className = "cat-nm";
      nm.textContent = tagLabel(t);
      const bg = document.createElement("span");
      bg.className = "cat-badge";
      bg.textContent = n;
      b.append(ic, nm, bg);
      b.onclick = () => {
        if (!markersVisible) {
          // 從「全隱藏」態點單一項目＝只顯該項（2026-12-09 逻輯修）
          selectedTags = new Set([t]);
          markersVisible = true;
        } else if (visOf(t)) {
          // 2026-12-10 修正（使用者回報）：chip 亮著＝點它只藏它，與群組 checkbox 同語意。
          // 舊條件 selectedTags.has(t) 在「全顯」態（空集合）是 false → 走 add 分支
          // ＝isolated 只顯該項，與視覺狀態（全亮）相反。改看 visOf；全顯態先物化
          // 全部 tag 再扣掉該項（與群組 handler 的 cur 演算法一致）。
          const cur = selectedTags.size === 0 ? new Set(Object.keys(count)) : new Set(selectedTags);
          cur.delete(t);
          selectedTags = cur;
          // 取消到空＝隱藏全部（與群組 checkbox 的 markersVisible=cur.size>0 一致）；
          // 要重新全顯按「顯示全部」按鈕。（2026-12-10 使用者回報的相鄰 bug，保留修法）
          if (selectedTags.size === 0) markersVisible = false;
        } else {
          selectedTags.add(t);
        }
        b.classList.toggle("on", selectedTags.has(t));
        // 隱藏全部時點選分類＝要求看這些分類：master 自動回顯示
        if (selectedTags.size > 0) markersVisible = true;
        applyMarkerVisibility();
        applyFilter();
        saveCats();
        buildCats(); // 重建以更新群組 checkbox 三態（2026-12-09）
      };
      items.appendChild(b);
    }
    box.append(head, items);
    catSecs.appendChild(box);
  }
  // 標記點群組（2026-12-09）：使用者提交的玩法點；獨立開關 markEnabled。
  {
    const box = document.createElement("div");
    box.className = "cat-sec" + (collapsedSecs.has("mark") ? " collapsed" : "");
    const head = document.createElement("div");
    head.className = "cat-sec-head";
    head.innerHTML =
      '<svg class="chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>' +
      '<span>' + tt('app.markSec') + '</span>' +
      '<span class="sec-n" id="mark-count"></span>';
    const gcb = document.createElement("input");
    gcb.type = "checkbox";
    gcb.className = "sec-check";
    gcb.title = tt('app.markSecTitle');
    gcb.checked = markEnabled;
    gcb.addEventListener("click", (e) => e.stopPropagation());
    gcb.addEventListener("change", () => {
      markEnabled = gcb.checked;
      applyFilter();
    });
    head.appendChild(gcb);
    head.onclick = () => {
      if (collapsedSecs.has("mark")) collapsedSecs.delete("mark");
      else collapsedSecs.add("mark");
      box.classList.toggle("collapsed");
      saveCats();
    };
    box.append(head);
    catSecs.appendChild(box);
  }
  updateMarkCount(); // buildCats 重建後重填計數（fetch 可能先於首次 buildCats）
}

document.getElementById("cb-unnamed").addEventListener("change", (e) => {
  unnamedEnabled = e.target.checked;
  applyMarkerVisibility();
});
// 視野變更（pan/zoom）後 150ms 防跳重填獨立圖示層（viewport＋抽樣）
function updateRawView(z) {
  rawViewSource.clear();
  const view = map.getView();
  const ext = view.calculateExtent(map.getSize()).slice();
  const m = (view.getResolution() || 1) * 120; // 邊緣外 120px 緩衝
  ext[0] -= m; ext[1] -= m; ext[2] += m; ext[3] += m;
  const cell = capCellPx(z) * (view.getResolution() || 1);
  const seen = cell ? new Set() : null;
  for (const f of pointSource.getFeatures()) {
    const c = f.getGeometry().getCoordinates();
    if (c[0] < ext[0] || c[0] > ext[2] || c[1] < ext[1] || c[1] > ext[3]) continue;
    if (seen) {
      // 網格裡距抽樣：每格留第一個（places 順序＝確定性）；
      // 低 zoom 的「重要標記」感靠這個壓數量。
      const k = Math.floor(c[0] / cell) + "," + Math.floor(c[1] / cell);
      if (seen.has(k)) continue;
      seen.add(k);
    }
    rawViewSource.addFeature(
      new ol.Feature({ geometry: f.getGeometry().clone(), p: f.get("p") })
    );
  }
  labelPinPass(); // pin 集合變了就重算一次標籤遮擋（見 labelPinPass 註解）
}
map.on("moveend", () => {
  applyMarkerVisibility();
});
// 獨立圖示層的觸發：postrender＋防跳 150ms。
// （2026-12-08 實測：OL 的 moveend／view change 事件對程式式 setCenter／setZoom
// 觸發 unreliable——pan 不發 moveend、setCenter+setZoom 連發也不發；
// postrender 每次渲染必發、covers 拖曳／滾輪／按鈕所有變更源。）
let rawKey = "", rawTimer = 0;
map.on("postrender", () => {
  const key = map.getView().getCenter().join(",") + "|" + map.getView().getResolution();
  if (key === rawKey) return;
  rawKey = key;
  clearTimeout(rawTimer);
  rawTimer = setTimeout(() => updateRawView(Math.round(map.getView().getZoom())), 150);
});

// ---- 顯示全部／隱藏全部地圖標記（2026-12-06 需求）----
// 與登記核對無關：這裡只控制圖層可見性，不動 records。
let markersVisible = true;
let unnamedEnabled = false;
let customEnabled = true; // 自訂景點：獨立圖層，自己一顆開關；顯示／隱藏全部會帶著它一起動（2026-12-30）
let markEnabled = true; // 標記點（使用者提交）：獨立開關（2026-12-09）
function applyMarkerVisibility() {
  rawNamedLayer.setVisible(markersVisible);
  unnamedLayer.setVisible(markersVisible && unnamedEnabled);
  // 自訂景點屬使用者自己的資料，可見與否只由「我的自訂景點」那顆 checkbox 決定（2026-12-30 修）。
  // 之前寫成 markersVisible && customEnabled：按了「隱藏全部標記」之後，勾它也不會出現，
  // 因為 master 開關把這一層一起綁死了（其他群組正常，是因為它們會順手把 markersVisible 打開）。
  customLayer.setVisible(customEnabled);
  labelPinPass(); // pin Hide/show 會改變標籤該不該讓位
  document.querySelectorAll("#marker-ctl button[data-mv]").forEach((b) =>
    b.classList.toggle("on", b.dataset.mv === (markersVisible ? "show" : "hide"))
  );
}
document.querySelectorAll("#marker-ctl button[data-mv]").forEach((b) =>
  b.addEventListener("click", () => {
    markersVisible = b.dataset.mv === "show";
    // 「全部」包含使用者自己的自訂景點：顯示全部→一起開、隱藏全部→一起關（2026-12-30）。
    // 之後只想看自己的點，就在側欄勾「我的自訂景點」一顆即可。
    customEnabled = markersVisible;
    // 顯示全部＝同時清除分類勾選（2026-12-09 bug：只開 master 沒清 filter，
    // 地圖會依舊只顯示剛勾的幾类、按了沒動作）
    if (b.dataset.mv === "show") {
      selectedTags.clear();
      document.querySelectorAll(".cat-item.on").forEach((el) => el.classList.remove("on"));
      saveCats();
    }
    applyMarkerVisibility();
    applyFilter();
    buildCats(); // master 切換後重側欄三態（2026-12-09 邏輯修：舊 checked 殘留會反轉第一次點擊）
  })
);

// ---- 右鍵選單（2026-12-09 需求）：分享該座標／在此建立自訂景點 ----
// 分享座標＝?at=x,y 連結（不需要本地有自訂點）；建立＝直接開 modal 帶座標。
const ctxMenu = document.getElementById("map-ctx");
const ctxShare = document.getElementById("ctx-share");
const ctxAdd = document.getElementById("ctx-add");
const ctxNear = document.getElementById("ctx-near");
function closeCtx() { ctxMenu.hidden = true; }
ctxMenu.addEventListener("click", (e) => e.stopPropagation());
// 長按開選單後手指合成的 click 会立刻关掉選單：suppress 400ms。
let ctxSuppressClick = 0;
function openCtxAt(cx, cy) {
  if (measurePts.length >= 2) { measureFinish(); return; } // 量距中：右鍵＝結束
  const rect = map.getTargetElement().getBoundingClientRect();
  const coord = map.getCoordinateFromPixel([cx - rect.left, cy - rect.top]);
  ctxMenu.dataset.coord = coord[0] + "," + coord[1];
  ctxMenu.hidden = false;
  ctxMenu.style.left = Math.min(cx, window.innerWidth - 170) + "px";
  ctxMenu.style.top = Math.min(cy, window.innerHeight - 100) + "px";
  ctxSuppressClick = Date.now() + 400;
}
const mapTarget = map.getTargetElement();
mapTarget.addEventListener("contextmenu", (e) => { e.preventDefault(); openCtxAt(e.clientX, e.clientY); });
// 長按＝行動版右鍵（2026-12-31 使用者要求）：單指按住 ~550ms 開同一個選單
// （分享座標／建立自訂景點／附近）；指頭移 >10px 或第二指落地就取消（平移／捏合接手）。
let lpTimer = 0, lpPos = null;
// 用 touch 事件計時（iOS Safari 比 pointer 事件穩定）：單指按住 ~550ms 開選單；
// 指頭移 >10px 或第二指落地就取消（平移／捏合接手）。
mapTarget.addEventListener("touchstart", (e) => {
  if (e.touches.length !== 1) { lpPos = null; clearTimeout(lpTimer); return; }
  const t = e.touches[0];
  lpPos = { x: t.clientX, y: t.clientY };
  lpTimer = setTimeout(() => { lpPos = null; openCtxAt(t.clientX, t.clientY); }, 550);
}, { passive: true });
mapTarget.addEventListener("touchmove", (e) => {
  const t = e.touches[0];
  if (lpPos && t && Math.hypot(t.clientX - lpPos.x, t.clientY - lpPos.y) > 10) { lpPos = null; clearTimeout(lpTimer); }
}, { passive: true });
const lpEnd = () => { lpPos = null; clearTimeout(lpTimer); };
mapTarget.addEventListener("touchend", lpEnd);
mapTarget.addEventListener("touchcancel", lpEnd);
document.addEventListener("click", (e) => { if (Date.now() < ctxSuppressClick) return; closeCtx(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCtx(); });
window.addEventListener("wheel", closeCtx, { passive: true });
ctxShare.addEventListener("click", () => {
  const [x, y] = ctxMenu.dataset.coord.split(",").map(Number);
  const u = new URL(location.href);
  u.searchParams.set("at", Math.round(x) + "," + Math.round(y));
  copyText(u.toString()).then(() => {
    ctxShare.textContent = tt('app.copied');
    setTimeout(() => { ctxShare.textContent = tt('ctx.share'); closeCtx(); }, 700);
  });
});
ctxAdd.addEventListener("click", () => {
  const [x, y] = ctxMenu.dataset.coord.split(",").map(Number);
  pendingCoord = [x, y];
  openCustomModal(null, [x, y]);
  closeCtx();
});
ctxNear.addEventListener("click", () => {
  const [x, y] = ctxMenu.dataset.coord.split(",").map(Number);
  showNearby([x, y]);
  closeCtx();
});
// 日夜下拉開關（2026-12-06 使用者裁定：右上角 icon 放日夜切換）：
// 點按鈕 toggle、點外面／Esc 收合。實例＝側欄標題列（2026-12-31：手機頂欄移除）。
function closeAllThemeDrops() {
  for (const m of document.querySelectorAll(".theme-menu")) {
    const d = m.querySelector(".drop");
    const b = m.querySelector(".icon-btn");
    if (d) d.hidden = true;
    if (b) b.setAttribute("aria-expanded", "false");
  }
}
for (const menu of document.querySelectorAll(".theme-menu")) {
  const btn = menu.querySelector(".icon-btn");
  const drop = menu.querySelector(".drop");
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const willOpen = drop.hidden;
    closeAllThemeDrops();
    if (willOpen) {
      drop.hidden = false;
      btn.setAttribute("aria-expanded", "true");
    }
  });
  for (const b of drop.querySelectorAll("button")) {
    b.addEventListener("click", () => {
      setTheme(b.dataset.theme);
      closeAllThemeDrops();
    });
  }
}
document.addEventListener("click", (e) => {
  if (!e.target.closest(".theme-menu")) closeAllThemeDrops();
});

// ---- 地圖縮放鈕（2026-12-08 控制欄：右中直向一欄）----
// 平滑縮放（2026-12-31 使用者要求）：原本 setZoom 瞬移；要滑鼠滾輪那種 fade 感，
// 桌面與 iOS 同一套。rAF 插值 zoom 值（easeOutCubic、~260ms）；連點時
// 從當前插值值續接、不中斷。prefers-reduced-motion 直達目標值。
let zoomAnimRaf = 0;
const cancelZoomAnim = () => { if (zoomAnimRaf) { cancelAnimationFrame(zoomAnimRaf); zoomAnimRaf = 0; } };
const smoothZoom = (target) => {
  const v = map.getView();
  const to = Math.max(v.getMinZoom(), Math.min(v.getMaxZoom(), target));
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { v.setZoom(to); return; }
  cancelZoomAnim();
  const from = v.getZoom(), t0 = performance.now(), dur = 260;
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const step = (now) => {
    const t = Math.min(1, (now - t0) / dur);
    v.setZoom(from + (to - from) * ease(t));
    zoomAnimRaf = t < 1 ? requestAnimationFrame(step) : 0;
  };
  zoomAnimRaf = requestAnimationFrame(step);
};
// 使用者接手（滾輪／指頭碰地圖）時停掉動畫、不跟動畫 fight。
map.getViewport().addEventListener("wheel", cancelZoomAnim, { passive: true });
map.getViewport().addEventListener("pointerdown", cancelZoomAnim);
const stepZoom = (d) => smoothZoom(Math.round(map.getView().getZoom() + d));
document.getElementById("btn-zin").addEventListener("click", () => stepZoom(1));
document.getElementById("btn-zout").addEventListener("click", () => stepZoom(-1));

// 縮放階級顯示（2026-12-30）：z 是tile 層級，影響地名密度與底圖樣式（yanis 原生只到 z4，z5+ 放大 z4）。
// 沒有這個讀數的話，使用者無法判斷「為什座 z4 舆 z5 看起來不一樣」。
const zoomReadout = document.getElementById("zoom-readout");
const updZoomReadout = () => {
  const z = Math.round(map.getView().getZoom());
  zoomReadout.textContent = "z" + z;
  zoomReadout.title = tt("app.zoomTitle", { z, note: ZNOTE[z] ? tt(ZNOTE[z]) : "" });
};
const ZNOTE = {
  0: "zn.0", 1: "zn.1", 2: "zn.2", 3: "zn.3", 4: "zn.4", 5: "zn.5", 6: "zn.6", 7: "zn.7", 8: "zn.8",
};
map.on("moveend", updZoomReadout);
updZoomReadout();

// ---- yanis 切換按鈕（2026-12-09 裁示：地圖右上角）----
const btnYanis = document.getElementById("btn-yanis");
const YANIS_KEY = "gtavi-maps-yanis";
function setYanis(on) {
  yanisLayer.setVisible(on);
  btnYanis.classList.toggle("on", on);
  btnYanis.setAttribute("aria-pressed", on ? "true" : "false");
  localStorage.setItem(YANIS_KEY, on ? "1" : "0");
}
btnYanis.addEventListener("click", () => setYanis(!yanisLayer.getVisible()));
// 滾輪縮放調參（2026-12-09 裁示：更絲滑、更少滾動更快）：OL 預設
// deltaPerZoom_=300（300px 滾輪＝1 階、單格約 0.33 階＝慢）。改實例參數：
// 100＝一格滾輪約 1 階；maxDelta_=4＝快速連滾每窗最多 4 階；
// timeout 80→40＝回應更早；duration 250→200ms 動作緊湊。不換 interaction（免雙重縮放）。
for (const inter of map.getInteractions().getArray()) {
  if (inter.deltaPerZoom_ === 300) {
    inter.deltaPerZoom_ = 100;
    inter.maxDelta_ = 4;
    inter.timeout_ = 40;
    if ("duration_" in inter) inter.duration_ = 200;
  }
}
// 預設＝gtadb 原圖 day（2026-12-30 第二次修正）：day 在包內是完整的 z0–z5，清晰且不會缺格。
// yanis 社群樣式改回**選擇性疊層**（原生只到 z4）：開啟後 z0–z4 換成燒入地名與公路盾牌的社群樣式，
// z5+ 自動放大 z4 圖格，不回退 day。
// 不能拿 yanis 當預設底圖還把 day 抽稀：缺 tile 的格子會被上一層放大補，畫面就糊。
setYanis(localStorage.getItem(YANIS_KEY) === "1");

// ---- 滑鼠座標讀出（2026-12-09 裁示）----
// in-game X／Y（與地點卡座標同單位）；游標離地圖即 hide。
// ---- 量距（2026-12-10）----
// 本 CRS 的單位就是公尺（doc/crs-and-tiles.md 三），所以兩點距離直接算線段長。
// 沒有路網層，算出來的只能是「直線段」，UI 上要把這句話寫明，不要讓人以為是車程。
const measureSource = new ol.source.Vector();
const measureLayer = new ol.layer.Vector({
  source: measureSource,
  zIndex: 8,
  style: (feat) =>
    feat.getGeometry().getType() === "LineString"
      ? [new ol.style.Style({ stroke: new ol.style.Stroke({ color: "#2e86de", width: 3, lineDash: [8, 5] }) })]
      : [new ol.style.Style({
          image: new ol.style.Circle({
            radius: 5,
            fill: new ol.style.Fill({ color: "#ffffff" }),
            stroke: new ol.style.Stroke({ color: "#2e86de", width: 3 }),
          }),
        })],
});
map.addLayer(measureLayer);
let measurePts = [];
let measureDone = false;
const measureBar = document.getElementById("measure-bar");

function fmtMeters(m) {
  if (m < 950) return String(Math.round(m / 10) * 10) + " m";
  if (m < 9500) return (m / 1000).toFixed(2) + " km";
  return (m / 1000).toFixed(1) + " km";
}
function measureTotal() {
  let t = 0;
  for (let i = 1; i < measurePts.length; i++) {
    t += Math.hypot(measurePts[i][0] - measurePts[i - 1][0], measurePts[i][1] - measurePts[i - 1][1]);
  }
  return t;
}
function measureDraw() {
  measureSource.clear();
  measurePts.forEach((c) => measureSource.addFeature(new ol.Feature({ geometry: new ol.geom.Point(c) })));
  if (measurePts.length >= 2) {
    measureSource.addFeature(new ol.Feature({ geometry: new ol.geom.LineString(measurePts.slice()) }));
  }
}
function measurePaintBar() {
  const total = measureTotal();
  measureBar.hidden = false;
  measureBar.textContent = "";
  const span = document.createElement("span");
  if (measureDone) {
    span.textContent = tt('app.measureDone', { m: fmtMeters(total), n: measurePts.length - 1 });
  } else {
    span.textContent =
      tt('app.measureGo', { m: fmtMeters(total) });
  }
  const x = document.createElement("button");
  x.type = "button";
  x.textContent = "✕";
  x.setAttribute("aria-label", tt("app.measureClear"));
  x.onclick = measureCancel;
  measureBar.append(span, x);
}
function measureStart(coord) {
  measurePts = [coord];
  measureDone = false;
  measureDraw();
  measurePaintBar();
}
function measureAdd(coord) {
  measurePts.push(coord);
  measureDraw();
  measurePaintBar();
}
function measureFinish() {
  measureDone = true;
  measurePaintBar();
}
function measureCancel() {
  measurePts = [];
  measureDone = false;
  measureSource.clear();
  measureBar.hidden = true;
}

const ctxMeasure = document.getElementById("ctx-measure");
ctxMeasure.addEventListener("click", () => {
  const [x, y] = ctxMenu.dataset.coord.split(",").map(Number);
  closeCtx();
  measureStart([x, y]);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && measurePts.length) measureCancel();
});

const coordReadout = document.getElementById("coord-readout");
map.on("pointermove", (evt) => {
  coordReadout.hidden = false;
  coordReadout.textContent = `X ${evt.coordinate[0].toFixed(3)}  Y ${evt.coordinate[1].toFixed(3)}`;
});
// target 是字串 id（OL getTarget() 回傳字串、沒有 addEventListener）——
// 2026-12-09 bug 修：這行拋錯會炸掉後續初始化（側欄分類／地標全消失）。
document.getElementById("map").addEventListener("pointerleave", () => { coordReadout.hidden = true; });

// ---- 地圖全螢幕（2026-12-08 需求）----
// 全屏整個 document（側欄／modal／lightbox 都在 body 層，
// 只全屏 #map 會把這些 overlay 遮掉）；Esc 原生離开。
const btnFs = document.getElementById("btn-fullscreen");
// iOS Safari UA 黑名單（2026-12-31 使用者裁示：不做引導、直接藏鈕）：
// WebKit 對非 video 元素無 Fullscreen API，iOS 上按了沒作用。
// UA 例（iOS 18 iPhone Safari）：Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)
// AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1
// 排除條件：iPhone／iPad／iPod＋Safari、且非其他 iOS 瀏覽器（CriOS／FxiOS／EdgiOS／OPiOS）。
const IOS_SAFARI =
  /iPhone|iPad|iPod/.test(navigator.userAgent) &&
  /Safari/.test(navigator.userAgent) &&
  !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
if (IOS_SAFARI) btnFs.hidden = true;
btnFs.addEventListener("click", () => {
  const p = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
  if (p && p.catch) p.catch(() => {});
});
document.addEventListener("fullscreenchange", () => {
  btnFs.classList.toggle("on", !!document.fullscreenElement);
  map.updateSize();
});

// Esc：先關自訂表單、再取消放點（日夜下拉的 Esc 在上面）
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!customModal.hidden) closeCustomModal();
  else if (placingMode) exitPlacing();
});
applyMarkerVisibility();

// ---- 載入 ----
let AREA_CN = {};
fetch(CFG.namesUrl)
  .then((r) => r.json())
  .then((j) => {
    mapNames = j.names || [];
    // zh-cn 地區欄映射（S6c）：地區詞與地名表同字時換官方簡體（names.zh_cn 帶）。
    AREA_CN = {};
    for (const r of mapNames) if (r.zh_cn && r.zh) AREA_CN[r.zh] = r.zh_cn;
    buildAreaLabels();
  })
  .catch(() => {});
fetch(CFG.dataUrl)
  .then((r) => r.json())
  .then(async (d) => {
    places = (d.places || []).filter((p) => p.x != null && p.y != null);
    buildAreaLabels();
    updateMarkCount();
    // 優先級排序（關群聚時 raw 上限用）：gtadb 具名地點最前、
    // 再 mission→crime→stunt→vehicle→weapon→activity、其餘最後。rank 小者先繪。
    const CAT_RANK = { mission: 0, crime: 1, stunt: 2, vehicle: 3, weapon: 4, activity: 5 };
    const rankKey = (p) => {
      const c = catOf(p);
      if (!c) return 0;
      const w = CAT_RANK[c];
      return (w === undefined ? 7 : w) + 1;
    };
    places
      .filter((p) => !p.unnamed)
      .sort((a, b) => rankKey(a) - rankKey(b))
      .forEach((p, i) => {
        p.rank = i;
      });
    applyFilter();
    loadUnnamed();
    loadCats();
    buildCats();
    refreshRegUI(); // 側欄“已核對 N 筆”計數
    // deep link：?p=<id> 直開官方點、?c=<id> 直開自訂景點（分享按鈕產生的網址）
    const qs = new URLSearchParams(location.search);
    const cid = qs.get("c");
    const pid = qs.get("p");
    const cs = qs.get("cs");
    // 右鍵分享座標連結（2026-12-09）：?at=x,y 置中到該座標（保留當前 zoom）
    const at = qs.get("at");
    if (at) {
      const [ax, ay] = at.split(",").map(Number);
      if (isFinite(ax) && isFinite(ay)) {
        showSharedPoint([ax, ay]); // 藍色臨時 pin＋卡（2026-12-09 優化）
        panForCard([ax, ay], 6); // 預設 zoom 太遠看不到座標；並讓位給卡（2026-12-17）
      }
    }
    if (cs) {
      // 分享連結：payload 寫入本地自訂點（同 id 取較新）、再直開卡（2026-12-09）
      try {
        const rec = await decShare(cs);
        const cur = customRecords[rec.id];
        if (!cur || (rec.updatedAt || 0) > (cur.updatedAt || 0)) {
          customRecords[rec.id] = rec;
          saveCustomStore();
          renderCustom();
        }
        const fc = customSource.getFeatures().find((f) => f.get("custom").id === rec.id);
        if (fc) {
          select(fc);
          panForCard(fc.getGeometry().getCoordinates(), 6);
        }
      } catch {}
    } else if (cid) {
      const fc = customSource.getFeatures().find((f) => f.get("custom").id === cid);
      if (fc) {
        select(fc);
        panForCard(fc.getGeometry().getCoordinates(), 6);
      }
    } else if (pid) {
      const f = pointSource.getFeatures().find((f) => f.get("p").id === pid);
      if (f) {
        select(f);
        panForCard(f.getGeometry().getCoordinates(), 6);
      }
    }
  });

fetch(CFG.tagsZhUrl)
  .then((r) => r.json())
  .then((j) => {
    TAGS_ZH = j;
    if (places.length) {
      catSecs.textContent = "";
      buildCats();
    }
  })
  .catch(() => {}); // 譯名檔缺：chips 退回顯示英文原文
// 簡體標籤表（i18n S6）：自建翻譯 data/translations/tags-zhcn.json。
// 載入後重建分類群組（繁→簡詞換代）；缺檔時 tagLabel/catLabel 退回繁體。
if (CFG.tagsZhcnUrl) {
  fetch(CFG.tagsZhcnUrl)
    .then((r) => r.json())
    .then((j) => {
      TAGS_CN = j;
      if (places.length && window.GT_I18N.getLang() === "zh-cn") {
        catSecs.textContent = "";
        buildCats();
      }
    })
    .catch(() => {});
}

// ---- 任務清單（2026-12-09）：主線／支線進度勾選，重用 records（q: 前綴）
// → 匯出匯入快照自動涵蓋；名稱＝oplay 暫用對照值（未核對標記）。
let QUESTS = [];
let QUEST_CHAPTER = 0; // 0＝全部；>0＝只顯示 chapter<=N 的主線（支線與無章節標記者隱藏）
function questKey(id) {
  return "q:" + id;
}
function buildQuestChapterFilter() {
  const sel = document.getElementById("quest-chapter");
  if (!sel) return;
  sel.textContent = "";
  const opts = [[0, tt('q.chapter.all')],
    ...[1, 2, 3, 4, 5].map((n) => [n, tt('q.chapter.to', { n })])];
  for (const [v, label] of opts) {
    const o = document.createElement("option");
    o.value = String(v);
    o.textContent = label;
    sel.appendChild(o);
  }
  sel.value = String(QUEST_CHAPTER);
}
function questName(q) {
  const gl = window.GT_I18N.getLang();
  if (gl === "en") return q.en || q.zh_tw || q.zh;
  if (gl === "zh-cn") return q.zh_cn || q.zh_tw || q.zh;
  return q.zh_tw || q.zh;
}
function renderQuests() {
  const list = document.getElementById("quest-list");
  const status = document.getElementById("quest-status");
  list.textContent = "";
  if (!QUESTS.length) return;
  const shown = QUESTS.filter((q) => !QUEST_CHAPTER || (q.type === "main" && q.chapter && q.chapter <= QUEST_CHAPTER));
  status.textContent = QUEST_CHAPTER
    ? tt('q.chapter.status', { n: QUEST_CHAPTER, m: shown.length })
    : "";
  for (const [t, zh] of [["main", "q.main"], ["side", "q.side"]]) {
    const qs = shown.filter((q) => q.type === t);
    if (!qs.length) continue;
    const done = qs.filter((q) => {
      const r = records[questKey(q.id)];
      return r && r.verified;
    }).length;
    const head = document.createElement("div");
    head.className = "quest-head";
    head.textContent = `${tt(zh)} ${done}/${qs.length}`;
    list.appendChild(head);
    for (const q of qs) {
      const r = records[questKey(q.id)];
      const label = document.createElement("label");
      label.className = "quest-row";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.dataset.q = q.id;
      cb.checked = !!(r && r.verified);
      label.appendChild(cb);
      const zhSpan = document.createElement("span");
      zhSpan.className = "qzh";
      zhSpan.textContent = questName(q);
      label.appendChild(zhSpan);
      if (q.chapter) {
        const ch = document.createElement("span");
        ch.className = "qchapter";
        ch.textContent = tt('q.chapter.badge', { n: q.chapter });
        label.appendChild(ch);
      }
      if (q.char) {
        const c = document.createElement("span");
        c.className = "qchar";
        c.textContent = q.char;
        label.appendChild(c);
      }
      if (!q.verified) {
        const u = document.createElement("span");
        u.className = "qun";
        u.textContent = tt('q.unverified');
        label.appendChild(u);
      }
      list.appendChild(label);
    }
  }
}
document.getElementById("quest-list").addEventListener("change", (e) => {
  const cb = e.target;
  const id = cb.dataset.q;
  if (!id) return;
  const key = questKey(id);
  const cur = records[key] || {};
  records[key] = { verified: cb.checked, note: cur.note || "", updatedAt: Date.now() };
  localStorage.setItem(STORE_KEY, JSON.stringify(records));
  renderQuests();
  refreshRegUI();
});
document.getElementById("quest-chapter").addEventListener("change", (e) => {
  QUEST_CHAPTER = Number(e.target.value) || 0;
  renderQuests();
});
fetch(CFG.questsUrl)
  .then((r) => r.json())
  .then((j) => {
    QUESTS = j.quests || [];
    buildQuestChapterFilter();
    renderQuests();
  })
  .catch(() => {});

// 連結／QR 匯入入口（2026-12-09）：#i=<code> → 自動匯入、清地址列（重新整理不重複匯）。
// 放檔案尾：runImport 用到的 cbRemember 等 const 在後段宣告，IIFE 必須等全檔評估完。
(function hashImport() {
  const m = location.hash.match(/^#i=(.+)$/);
  if (!m) return;
  history.replaceState(null, "", location.pathname + location.search);
  let snap;
  try {
    snap = decodeCode(decodeURIComponent(m[1]));
  } catch {
    return;
  }
  runImport(snap);
})();

// ---- 語言切換重渲（S3）：applyUI 後重跑動態區塊（buildCats/renderCustom/任務/卡片…）----
function rerenderLang() {
  buildCats();
  buildAreaLabels(); // 地名層文字換語言（重宣告＋重跑 declutter）
  renderCustom();
  refreshRegUI();
  buildQuestChapterFilter();
  renderQuests();
  if (measureBar && !measureBar.hidden) measurePaintBar();
  updZoomReadout();
  if (selected) {
    if (selected.get("custom")) showCustomInfo(selected.get("custom"));
    else showInfo(selected.get("p"));
  } else {
    info.textContent = tt("app.emptyCard");
  }
}
window.GT_I18N.onChange(rerenderLang);
