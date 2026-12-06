// GTAVI-MAPS 前端骨架（階段 2）。
// 座標系：gtadb 的 in-game 空間（doc/crs-and-tiles.md 三、五）。自訂投影 GTADB：
// 線性、extent [-16384, -16384, 16384, 16384]（landmark 的 x／y 直接當座標用）、y 向上。
// tile：day z0…z5，檔名 {z},{ty},{tx}.jpg；tileSetRanges 外的格子不發請求（config.js）。
"use strict";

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
  for (const b of document.querySelectorAll("#theme-drop button")) {
    b.classList.toggle("on", b.dataset.theme === themePref);
  }
  // icon 跟 themePref：跟隨系統＝半日半月、日＝太陽、夜＝月亮
  const tb = document.getElementById("theme-btn");
  if (tb) {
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
const RESOLUTIONS = [32, 16, 8, 4, 2, 1]; // z0…z5；一格 256px：z5 一格 256 m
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
  resolutions: RESOLUTIONS,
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

// ---- 資料與圖層 ----
let places = [];
let selectedTags = new Set();
let selected = null;

const pointSource = new ol.source.Vector();
const unnamedSource = new ol.source.Vector();
// 群聚距離隨縮放分級（2026-12-06 裁示：預設少標記、zoom in 慢慢全顯）：
// 低縮放大半徑压泡泡數、zoom in 減半徑讓泡泡散開成單點；z5（tile 上限、街區尺度）
// 小半徑＝看到獨立圖示。tile 只到 z5：z6 上游 23,182 檔放不下 Pages（doc/crs-and-tiles.md 六）。
const CLUSTER_DIST = (z) => (z <= 2 ? 60 : z === 3 ? 90 : z === 4 ? 60 : 30);
let clusterDist = CLUSTER_DIST(0);
let clusterSource = new ol.source.Cluster({ distance: clusterDist, source: pointSource });

const circleStyle = (color, radius) =>
  new ol.style.Style({
    image: new ol.style.Circle({
      radius,
      fill: new ol.style.Fill({ color }),
      stroke: new ol.style.Stroke({ color: "#fff", width: 1 }),
    }),
  });

// ---- 分類圖示（2026-12-06）：自繪線圖示，不抓 oplay／gtabase 的圖示 ----
// 每隻圖示畫兩層：白 halo（底）＋分類色（面），light／dark 兩盤都有對比。
const CAT_COLOR = {
  transit: "#1d4ed8", fuel: "#d97706", lodging: "#7c3aed", gov: "#0d9488",
  medical: "#e11d48", shop: "#0891b2", food: "#ea580c", nightlife: "#d946ef",
  leisure: "#65a30d", nature: "#15803d", landmark: "#a16207", building: "#64748b",
  service: "#334155", vehicle: "#4f46e5", weapon: "#7f1d1d", collectible: "#eab308",
  stunt: "#fb7185", robbery: "#1c1917", mission: "#71717a",
};
const CAT_ZH = {
  transit: "交通", fuel: "加油／車輛服務", lodging: "住宿", gov: "政府／警察",
  medical: "醫療", shop: "購物", food: "餐飲", nightlife: "夜生活",
  leisure: "休閒運動", nature: "自然", landmark: "地標", building: "建築／住宅",
  service: "公共服務", vehicle: "載具", weapon: "武器", collectible: "收集品",
  stunt: "特技挑戰", robbery: "犯罪與搶劫", mission: "任務",
};
const CAT_GLYPH = {
  transit: '<rect x="4" y="6" width="16" height="10" rx="2"/><line x1="4" y1="11" x2="20" y2="11"/><circle cx="8" cy="18" r="1.8"/><circle cx="16" cy="18" r="1.8"/>',
  fuel: '<rect x="5" y="4" width="9" height="16" rx="1"/><rect x="7" y="6.5" width="5" height="4"/><path d="M14 9h3v6a2 2 0 0 0 2 2"/><line x1="4" y1="20" x2="16" y2="20"/>',
  lodging: '<path d="M3 18V6"/><path d="M3 13h12a4 4 0 0 1 4 4v1"/><path d="M3 18h18"/><circle cx="6.5" cy="10" r="1.6"/>',
  gov: '<path d="M4 9l8-4 8 4"/><line x1="5.5" y1="9" x2="5.5" y2="17"/><line x1="10" y1="9" x2="10" y2="17"/><line x1="14" y1="9" x2="14" y2="17"/><line x1="18.5" y1="9" x2="18.5" y2="17"/><line x1="3.5" y1="19" x2="20.5" y2="19"/>',
  medical: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  shop: '<path d="M6.5 8h11l-1 12h-9l-1-12z"/><path d="M9.5 8a2.5 2.5 0 0 1 5 0"/>',
  food: '<path d="M7 4v5a2.5 2.5 0 0 0 5 0V4"/><line x1="9.5" y1="11" x2="9.5" y2="20"/><path d="M16 4c2 2.5 2 6 0 8v8"/>',
  nightlife: '<path d="M5 5h14l-7 8z"/><line x1="12" y1="13" x2="12" y2="19"/><line x1="9" y1="19" x2="15" y2="19"/>',
  leisure: '<line x1="7" y1="4" x2="7" y2="20"/><path d="M7 4h9l-2.5 3.5L16 11H7"/><line x1="4" y1="20" x2="10" y2="20"/>',
  nature: '<path d="M3 18L9 8l4 6 3-4 5 8z"/>',
  landmark: '<path d="M12 3l3 5v12H9V8l3-5z"/><line x1="7" y1="20" x2="17" y2="20"/>',
  building: '<path d="M4 11l8-6 8 6"/><path d="M6.5 10v10h11V10"/><path d="M10.5 20v-5h3v5"/>',
  service: '<rect x="4" y="10" width="16" height="9" rx="1"/><path d="M9 10V8a3 3 0 0 1 6 0v2"/><line x1="4" y1="14" x2="20" y2="14"/>',
  vehicle: '<path d="M4.5 16.5v-2l1.7-4A2 2 0 0 1 8 9.5h8a2 2 0 0 1 1.8 1l1.7 4v2"/><line x1="4.5" y1="16.5" x2="19.5" y2="16.5"/><circle cx="8" cy="18" r="1.6"/><circle cx="16" cy="18" r="1.6"/>',
  weapon: '<path d="M4 10h11v3h-2.5L11 16H8l1.5-3H4z"/>',
  collectible: '<path d="M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>',
  stunt: '<line x1="12" y1="3" x2="12" y2="8"/><line x1="12" y1="16" x2="12" y2="21"/><line x1="3" y1="12" x2="8" y2="12"/><line x1="16" y1="12" x2="21" y2="12"/><line x1="6" y1="6" x2="9.5" y2="9.5"/><line x1="14.5" y1="14.5" x2="18" y2="18"/><line x1="18" y1="6" x2="14.5" y2="9.5"/><line x1="9.5" y1="14.5" x2="6" y2="18"/>',
  robbery: '<path d="M10 4.5h4l-1 3h-2l-1-3z"/><path d="M8.5 7.5h7l2.6 3.6a6.5 6.5 0 1 1-12.2 0L8.5 7.5z"/>',
  mission: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2"/><line x1="12" y1="2.5" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="21.5"/><line x1="2.5" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="21.5" y2="12"/>',
};
const CAT_WIDTH = { medical: 3 }; // 十字加粗否則太細

const svgCache = {};
function catIcon(cat) {
  if (!svgCache[cat]) {
    const g = CAT_GLYPH[cat];
    const w = CAT_WIDTH[cat] || 2.2;
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
      `<g stroke="#fff" stroke-width="4.2" opacity="0.95">${g}</g>` +
      `<g stroke="${CAT_COLOR[cat]}" stroke-width="${w}">${g}</g></svg>`;
    svgCache[cat] = "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  }
  return svgCache[cat];
}

// tag → 分類（語意 tag 才映射；maintenance 標記與狀態 tag 不映射）
const TAG2CAT = {
  bus: "transit", train: "transit", metro: "transit", metromover: "transit",
  transportation: "transit", airport: "transit", airbase: "transit", marina: "transit",
  gas: "fuel", carwash: "fuel", garage: "fuel", modshop: "fuel",
  hotel: "lodging",
  government: "gov", police: "gov",
  hospital: "medical", pharmacy: "medical",
  restaurant: "food", fastfood: "food", food: "food", ice: "food", drinks: "food",
  bar: "nightlife", nightclub: "nightlife", stripclub: "nightlife",
  retail: "shop", supermarket: "shop", clothes: "shop", clothing: "shop", shoes: "shop",
  electronics: "shop", guns: "shop", jewels: "shop", diamonds: "shop", liquor: "shop",
  bikeshop: "shop", hair: "shop",
  golf: "leisure", tennis: "leisure", volleyball: "leisure", racetrack: "leisure",
  ferriswheel: "leisure", gym: "leisure", leisure: "leisure", recreation: "leisure",
  events: "leisure",
  natural: "nature",
  landmark: "landmark", sculpture: "landmark", "point-of-interest": "landmark", curiosity: "landmark",
  residential: "building", office: "building", industrial: "building", public: "building",
  service: "service", utilities: "service", vendor: "service",
};
// 一筆有多個 tag 時的取類優先序（具體的在前）
const CAT_PRIORITY = [
  "lodging", "medical", "gov", "transit", "fuel", "food", "nightlife", "shop",
  "leisure", "nature", "landmark", "building", "service",
];
function catOf(p) {
  // oplay 分類 slug 映射後進 base 的 cat 欄位優先；沒有才從 tag 推
  if (p.cat && CAT_COLOR[p.cat]) return p.cat;
  const tags = p.tags || [];
  for (const c of CAT_PRIORITY) if (tags.some((t) => TAG2CAT[t] === c)) return c;
  return null;
}

const ringStyle = (color, radius, width) =>
  new ol.style.Style({
    image: new ol.style.Circle({
      radius,
      fill: null,
      stroke: new ol.style.Stroke({ color, width }),
    }),
  });

// 一個地點的基礎樣式：有分類＝圖示；無分類＝圓點。已核對加綠環。
function pointStyle(p) {
  const v = !!(p && records[p.id] && records[p.id].verified);
  const cat = p && catOf(p);
  const styles = [];
  if (v) styles.push(ringStyle("#2e7d32", 12, 2));
  if (cat) styles.push(new ol.style.Style({ image: new ol.style.Icon({ src: catIcon(cat), scale: 1 }) }));
  else styles.push(circleStyle(v ? "#2e7d32" : "#cc2233", 4));
  return styles;
}

const clusterStyle = (feat) => {
  // OL v9 的群聚特徵只有 "features" 屬性，沒有 "count"
  const members = feat.get("features");
  const n = members ? members.length : 1;
  if (n <= 1) {
    const p = members ? members[0].get("p") : feat.get("p");
    return pointStyle(p); // 單點：跟單點圖層同一套樣式
  }
  const r = Math.min(22, 9 + Math.log2(n) * 2.5);
  return new ol.style.Style({
    image: new ol.style.Circle({
      radius: r,
      fill: new ol.style.Fill({ color: "rgba(43,108,176,.85)" }),
      stroke: new ol.style.Stroke({ color: "#fff", width: 1 }),
    }),
    text: new ol.style.Text({
      text: String(n),
      font: "bold 11px sans-serif",
      fill: new ol.style.Fill({ color: "#fff" }),
    }),
  });
};

const clusterLayer = new ol.layer.Vector({ source: clusterSource, style: clusterStyle });
// 未分群的原點圖層：與 clusterLayer 讀同一個 pointSource，開關互斥。
// 預設關群聚（使用者判定泡泡影響觀賞性、必要性未證）。
const rawNamedLayer = new ol.layer.Vector({
  source: pointSource,
  // 关群聚时的图标上限（2026-12-06 裁示：取消勾选也不该卡死）：
  // 低缩放只绘优先级前 rawCap 个；zoom in 放宽上限、街区尺度全绘。
  // rank 排序见 load 处的 CAT_RANK。
  style: (feat) => {
    if (!clusterEnabled && feat.get("rank") >= rawCap) return null;
    return pointStyle(feat.get("p"));
  },
  visible: false,
});
// 預設開群聚（2026-12-06 使用者裁示：預設全繪 11.5k 圖示太卡；
// 低縮放＝少數泡泡、zoom in 泡泡逐步散開＝慢慢全部顯示，同主流地圖站群聚 pin）
const clusterVisible = true;
clusterLayer.setVisible(clusterVisible);
rawNamedLayer.setVisible(!clusterVisible);
const unnamedLayer = new ol.layer.Vector({
  source: unnamedSource,
  style: circleStyle("#1e88e5", 3),
  visible: false,
});

// 選取點高亮層（2026-12-06）：群聚開時 raw 層隐藏、select() 改樣式看不見，
// 所以選取點另外畫一個獨立圖層（黃環＋圖示）壓在泡泡上面，永遠individually可見。
const selectedSource = new ol.source.Vector();
const selectedLayer = new ol.layer.Vector({
  source: selectedSource,
  style: (feat) => [ringStyle("#ffdd00", 13, 3), ...pointStyle(feat.get("p"))],
  zIndex: 10,
});

const map = new ol.Map({
  target: "map",
  layers: [tileLayer, unnamedLayer, rawNamedLayer, clusterLayer, selectedLayer],
  view: new ol.View({
    projection: GTADB,
    center: [0, 0],
    zoom: 1,
    minZoom: 0,
    maxZoom: 6, // tile 有到 z6（day 層 4,004 檔）
    resolutions: RESOLUTIONS,
  }),
});

function toFeature(p) {
  const f = new ol.Feature({ geometry: new ol.geom.Point([p.x, p.y]) });
  f.set("p", p);
  f.set("rank", p.rank == null ? 0 : p.rank);
  return f;
}

function passFilter(p) {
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
  lightboxImg.alt = alt || "遊戲截圖";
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
  if (e.target !== lightboxImg) closeLightbox(); // 點框外（背板）才关
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !lightbox.hidden) closeLightbox();
});

// ---- 搜尋 ----
const search = document.getElementById("search");
const results = document.getElementById("results");
search.addEventListener("input", () => {
  const q = search.value.trim().toLowerCase();
  results.innerHTML = "";
  if (!q) return;
  const hits = places
    .filter(
      (p) =>
        !p.unnamed &&
        ((p.label_en || "").toLowerCase().includes(q) ||
          (p.name_zh || "").includes(q) ||
          (p.area_en || "").toLowerCase().includes(q))
    )
    .slice(0, 25);
  for (const p of hits) {
    const li = document.createElement("li");
    li.textContent = `${p.id} ${p.name_zh ? p.name_zh + "／" : ""}${p.label_en}（${p.area_en || "—"}）`;
    li.onclick = () => flyTo(p);
    results.appendChild(li);
  }
});

function flyTo(p) {
  const view = map.getView();
  view.animate({ center: [p.x, p.y], zoom: Math.max(view.getZoom(), 4), duration: 300 });
  select(toFeature(p));
}

// ---- 地點卡 ----
const info = document.getElementById("info");
// ---- 標籤顯示：UI 只看語意 tag；maintenance 標記（// 註解、@人名、l1–l9 區域代碼）不進 UI ----
let TAGS_ZH = {};
function isVisTag(t) {
  return !t.startsWith("//") && !t.startsWith("@") && !t.startsWith("/") && !/^l\d+$/.test(t);
}
function visTags(p) {
  return (p.tags || []).filter(isVisTag);
}
function tagLabel(t) {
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
  const z = Math.round(map.getView().getZoom()); // 動畫中 getZoom() 是小數，tile 索引無意義
  const tx = Math.floor(((p.x + 16384) * Math.pow(2, z)) / 8192);
  const ty = Math.floor(((16384 - p.y) * Math.pow(2, z)) / 8192);
  const rec = records[p.id] || { verified: false, note: "" };
  info.textContent = "";
  const fields = document.createElement("div");
  fields.textContent =
    `${p.id}　${p.name_zh ? p.name_zh : "（無繁中譯名）"}\n` +
    `${p.label_en || "（未命名）"}\n` +
    `地區：${p.area_zh ? p.area_zh + "／" : ""}${p.area_en || "—"}\n` +
    `座標：X ${p.x.toFixed(0)}　Y ${p.y.toFixed(0)}\n` +
    `tile(z${z})：${z},${ty},${tx}\n` +
    `標籤：${visTags(p).map(tagLabel).join("、") || "—"}\n` +
    `分類：${catOf(p) ? CAT_ZH[catOf(p)] : "—"}\n` +
    `照片：ig=${p.photo_ig ? "有" : "無"} rl=${p.photo_rl ? "有" : "無"}`;
  info.appendChild(fields);
  // 分享連結：?p=<id> 直開該點（其他網站的分享按鈕同款功能）
  const share = document.createElement("button");
  share.className = "share-btn";
  share.textContent = "複製連結";
  share.addEventListener("click", () => {
    const u = new URL(location.href);
    u.searchParams.set("p", p.id);
    copyText(u.toString()).then(
      () => {
        share.textContent = "已複製";
        setTimeout(() => (share.textContent = "複製連結"), 1500);
      },
      () => {
        // 複製失敗：把網址顯示在按鈕上讓使用者手動選取
        share.textContent = u.toString();
        setTimeout(() => (share.textContent = "複製連結"), 4000);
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
  const url = igUrl || rlUrl;
  if (url) {
    const img = document.createElement("img");
    img.className = "card-img";
    img.src = url;
    img.alt = `${p.id} ${igUrl ? "in-game 照片" : "實景照片"}（gtadb.org）`;
    img.loading = "lazy";
    img.addEventListener("error", () => img.remove());
    img.addEventListener("click", () => openLightbox(url, img.alt));
    info.appendChild(img);
  }
  // 登記控件：核對勾＋備註（存 localStorage，不存個人資料）
  const ctl = document.createElement("div");
  ctl.className = "reg-ctl";
  const cbLabel = document.createElement("label");
  const cb = document.createElement("input");
  cb.type = "checkbox";
  cb.checked = !!rec.verified;
  cbLabel.appendChild(cb);
  cbLabel.appendChild(document.createTextNode(" 已核對"));
  cb.addEventListener("change", () => saveRecord(p.id, { verified: cb.checked }));
  const ta = document.createElement("textarea");
  ta.value = rec.note || "";
  ta.placeholder = "備註（存本瀏覽器）";
  let deb;
  ta.addEventListener("input", () => {
    clearTimeout(deb);
    deb = setTimeout(() => saveRecord(p.id, { note: ta.value }), 400);
  });
  ctl.appendChild(cbLabel);
  ctl.appendChild(ta);
  info.appendChild(ctl);
}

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
  const el = document.getElementById("regcount");
  if (el) el.textContent = n ? `已核對 ${n} 筆` : "";
  pointSource.changed();
  clusterSource.refresh();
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
document.getElementById("btn-export").addEventListener("click", () => {
  const snap = {
    v: 2,
    exportedAt: new Date().toISOString(),
    records,
    settings: { theme: themePref },
  };
  snap.checksum = djb2(JSON.stringify({ records: snap.records, settings: snap.settings }));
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
    alert("匯入失敗：代碼格式不對（要base64快照）");
    return;
  }
  if (!snap || !snap.records || (snap.v !== 1 && snap.v !== 2)) {
    alert("匯入失敗：不是本站的登記快照");
    return;
  }
  // v1 的 checksum 只涵蓋 records；v2 涵蓋 records＋settings
  const sumTarget =
    snap.v === 2 ? JSON.stringify({ records: snap.records, settings: snap.settings }) : JSON.stringify(snap.records);
  if (djb2(sumTarget) !== snap.checksum) {
    alert("匯入失敗：checksum 不符（代碼被截斷或改過）");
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
  // 快照內的主題設置一併還原（v1 無 settings 則不動本地主題）
  if (snap.v === 2 && snap.settings && snap.settings.theme) setTheme(snap.settings.theme);
  refreshRegUI();
  // 重開當前卡（核對狀態可能變）
  if (selected) showInfo(selected.get("p"));
  alert(merged ? `匯入完成：彙整 ${merged} 筆` : "匯入完成：與本機登記相同，無變更");
});

function select(f) {
  selected = f;
  // 高亮層重畫選取點（clone 一份幾何＋屬性，不與 pointSource 共享 feature 物件）
  selectedSource.clear();
  selectedSource.addFeature(f.clone());
  const p = f.get("p");
  // 網址同步 ?p=<id>：重新整理／分頁內導覽都停在當前點
  const u = new URL(location.href);
  u.searchParams.set("p", p.id);
  history.replaceState(null, "", u.toString());
  showInfo(p);
}

map.on("singleclick", (evt) => {
  map.forEachFeatureAtPixel(
    evt.pixel,
    (feat) => {
      // 关群聚且超出上限的 raw 点不响应点击（style 回 null 但几何仍在）
      if (!clusterEnabled && feat.get("rank") >= rawCap) return false;
      // 群聚特徵只有 "features"（沒有 "count"）；多成員＝飛到成員範圍放大，
      // 單成員＝直接開卡
      const members = feat.get("features");
      if (members) {
        if (members.length > 1) {
          const ext = ol.extent.createEmpty();
          for (const f of members) {
            ol.extent.extendCoordinate(ext, f.getGeometry().getCoordinates());
          }
          map.getView().fit(ext, { padding: [60, 60, 60, 60], maxZoom: 6 });
          return true;
        }
        const p1 = members[0].get("p");
        if (p1) {
          select(members[0]);
          return true;
        }
        return false;
      }
      const p = feat.get("p");
      if (p) {
        select(feat);
        return true;
      }
      return false;
    },
    { layerFilter: (l) => l === clusterLayer || l === rawNamedLayer || l === unnamedLayer }
  );
});

// ---- 標籤過濾 chips ----
const tagchips = document.getElementById("tagchips");
function buildChips() {
  const count = {};
  for (const p of places) {
    if (p.unnamed) continue;
    for (const t of p.tags || []) if (isVisTag(t)) count[t] = (count[t] || 0) + 1;
  }
  const top = Object.entries(count)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);
  for (const [t, n] of top) {
    const b = document.createElement("button");
    b.textContent = `${tagLabel(t)} ${n}`;
    b.title = t; // 原文留 title，核對時對得上 gtadb
    b.onclick = () => {
      if (selectedTags.has(t)) selectedTags.delete(t);
      else selectedTags.add(t);
      b.classList.toggle("on", selectedTags.has(t));
      // 隱藏全部時點選分類＝要求看這些分類：master 自動回顯示，
      // 過濾條件決定只顯這些（2026-12-06 使用者回饋）
      if (selectedTags.size > 0) markersVisible = true;
      applyMarkerVisibility();
      applyFilter();
    };
    tagchips.appendChild(b);
  }
}

document.getElementById("cb-unnamed").addEventListener("change", (e) => {
  unnamedEnabled = e.target.checked;
  applyMarkerVisibility();
});

// 关群聚时的图标数量上限分級：z<=1 600、z2 1500、z3 3000、z4 6000、z5+ 全绘。
const RAW_CAP = (z) => (z <= 1 ? 600 : z === 2 ? 1500 : z === 3 ? 3000 : z === 4 ? 6000 : Infinity);
let rawCap = RAW_CAP(1);

// 縮放換檔時重建群聚 source（距離分級見 CLUSTER_DIST）＋更新 raw 上限
map.on("moveend", () => {
  const z = Math.round(map.getView().getZoom());
  const d = CLUSTER_DIST(z);
  if (d !== clusterDist) {
    clusterDist = d;
    const old = clusterLayer.getSource();
    clusterSource = new ol.source.Cluster({ distance: d, source: pointSource });
    clusterLayer.setSource(clusterSource);
    if (old && old !== clusterSource) old.dispose();
  }
  const c = RAW_CAP(z);
  if (c !== rawCap) {
    rawCap = c;
    rawNamedLayer.changed(); // 重跑 style、让上限生效
  }
});

// ---- 顯示全部／隱藏全部地圖標記（2026-12-06 需求）----
// 與登記核對無關：這裡只控制圖層可見性，不動 records。
let markersVisible = true;
let clusterEnabled = true; // 預設群聚；Checkbox 可关（关＝全繪、低縮放會卡）
let unnamedEnabled = false;
function applyMarkerVisibility() {
  clusterLayer.setVisible(markersVisible && clusterEnabled);
  rawNamedLayer.setVisible(markersVisible && !clusterEnabled);
  unnamedLayer.setVisible(markersVisible && unnamedEnabled);
  document.querySelectorAll("#marker-ctl button[data-mv]").forEach((b) =>
    b.classList.toggle("on", b.dataset.mv === (markersVisible ? "show" : "hide"))
  );
}
document.querySelectorAll("#marker-ctl button[data-mv]").forEach((b) =>
  b.addEventListener("click", () => {
    markersVisible = b.dataset.mv === "show";
    applyMarkerVisibility();
  })
);
// 日夜下拉開關（2026-12-06 使用者裁定：右上角 icon 放日夜切換）：
// 點按鈕 toggle、點外面／Esc 收合
const themeBtn = document.getElementById("theme-btn");
const themeDrop = document.getElementById("theme-drop");
function closeThemeDrop() {
  themeDrop.hidden = true;
  themeBtn.setAttribute("aria-expanded", "false");
}
themeBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  themeDrop.hidden = !themeDrop.hidden;
  themeBtn.setAttribute("aria-expanded", String(!themeDrop.hidden));
});
document.addEventListener("click", (e) => {
  if (!themeDrop.hidden && !themeDrop.contains(e.target)) closeThemeDrop();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeThemeDrop();
});
document.querySelectorAll("#theme-drop button").forEach((b) =>
  b.addEventListener("click", () => setTheme(b.dataset.theme))
);
applyMarkerVisibility();
document.getElementById("cb-cluster").addEventListener("change", (e) => {
  clusterEnabled = e.target.checked;
  applyMarkerVisibility();
});

// ---- 載入 ----
fetch(CFG.dataUrl)
  .then((r) => r.json())
  .then((d) => {
    places = (d.places || []).filter((p) => p.x != null && p.y != null);
    // 优先级排序（关群聚时 raw 上限用）：gtadb 具名地点最前、
    // 再 mission→crime→stunt→vehicle→weapon→activity、其余最后。rank 小者先绘。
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
    buildChips();
    refreshRegUI(); // 側欄“已核對 N 筆”計數
    // deep link：?p=<id> 直開該點（分享按鈕產生的網址）
    const pid = new URLSearchParams(location.search).get("p");
    if (pid) {
      const f = pointSource.getFeatures().find((f) => f.get("p").id === pid);
      if (f) {
        select(f);
        map.getView().fit(f.getGeometry(), { maxZoom: 6, duration: 0 });
      }
    }
  });

fetch(CFG.tagsZhUrl)
  .then((r) => r.json())
  .then((j) => {
    TAGS_ZH = j;
    if (places.length) {
      tagchips.textContent = "";
      buildChips();
    }
  })
  .catch(() => {}); // 譯名檔缺：chips 退回顯示英文原文