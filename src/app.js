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
  for (const b of document.querySelectorAll(".theme-menu .drop button")) {
    b.classList.toggle("on", b.dataset.theme === themePref);
  }
  // icon 跟 themePref：跟隨系統＝半日半月、日＝太陽、夜＝月亮
  //（桌面側欄與手機頂欄兩個实例一起更新）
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

// ---- 資料與圖層 ----
let places = [];
let selectedTags = new Set();
let selected = null;

const pointSource = new ol.source.Vector();
const unnamedSource = new ol.source.Vector();
// 縮放驅動自動模式（2026-12-08 大修，取消手動開關）：
// z < Z_FULL＝群聚泡泡（距離分級压泡泡數）；z >= Z_FULL＝獨立圖示。
// Z_FULL=7 實測依據（2026-12-08，980×774 viewport 最近鄰 <24px 重疊率）：
// z4 79.5%／z5 59.7%／z6 37.2%／z7 16.3%／z8 5.6%；
// 且 z7 viewport 在城區僅數百點、郊區數十點，切獨立圖示不會卡。
const Z_FULL = 7;
const CLUSTER_DIST = (z) => (z <= 2 ? 60 : z === 3 ? 90 : z === 4 ? 60 : z === 5 ? 30 : 22);
let clusterDist = CLUSTER_DIST(0);
// 群聚來源＝clusterableSource（可被「點擊展開」抽走成員）；
// 展開的成員住在 expandedSource（獨立圖層畫圖示）；pointSource 仍是全量真相
// （raw view 過濾、搜尋、select 都讀它）。
const clusterableSource = new ol.source.Vector();
const expandedSource = new ol.source.Vector();
let prevZoom = null; // 上一個 postrender 的 zoom（偵測 zoom out 還原展開用）
let clusterSource = new ol.source.Cluster({ distance: clusterDist, source: clusterableSource });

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

const { CAT_COLOR, CAT_ZH, TAG2CAT, CAT_PRIORITY, catOf, catIcon } =
  window.GT_LABELS;

// 一個地點的基礎樣式：有分類＝圖示；無分類＝圓點。已核對加綠環。
// z6–z8 是 z5 tile 的自動放大層：點距地圖線性變大，圖示也隨之放大（上限 2×），
// 否則深放大時圖示相對地圖過小、且與主流地圖站體驗不一致。
function iconScale(resolution) {
  const extra = Math.max(0, Math.log2(32 / (resolution || 32)) - 5);
  return Math.min(2, Math.pow(1.35, extra));
}

function pointStyle(p, scale = 1) {
  const v = !!(p && (p.verified || (records[p.id] && records[p.id].verified)));
  const cat = p && catOf(p);
  const styles = [];
  if (v) styles.push(ringStyle("#2e7d32", 12 * scale, 2));
  if (cat) styles.push(new ol.style.Style({ image: new ol.style.Icon({ src: catIcon(cat), scale }) }));
  else styles.push(circleStyle(v ? "#2e7d32" : "#6b5a47", 4 * scale)); // 未命名未核對＝啞棕灰（2026-12-08：紅點太刺）
  return styles;
}

const clusterStyle = (feat, resolution) => {
  // OL v9 的群聚特徵只有 "features" 屬性，沒有 "count"
  const members = feat.get("features");
  const n = members ? members.length : 1;
  if (n <= 1) {
    const p = members ? members[0].get("p") : feat.get("p");
    return pointStyle(p, iconScale(resolution)); // 單點：跟單點圖層同一套樣式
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
// 點擊泡泡展開後的成員圖示層（2026-12-08 需求：點泡泡就地显示合併的景點）
const expandedLayer = new ol.layer.Vector({
  source: expandedSource,
  style: (feat, resolution) => pointStyle(feat.get("p"), iconScale(resolution)),
});
// z >= Z_FULL 的獨立圖示層（2026-12-08 群聚大修）：source 只装 viewport 內的點
// （moveend 時填，見 updateRawView）——特徵數恒在數百內，不會重演「全繪卡死」。
const rawViewSource = new ol.source.Vector();
const rawNamedLayer = new ol.layer.Vector({
  source: rawViewSource,
  style: (feat, resolution) => pointStyle(feat.get("p"), iconScale(resolution)),
  visible: false,
});
const unnamedLayer = new ol.layer.Vector({
  source: unnamedSource,
  style: circleStyle("#1e88e5", 3),
  visible: false,
});

// 選取點高亮層（2026-12-06；2026-12-08 改樣式）：
// 白晕＋霓虹粉双环＋圖示放大 1.1×——GTA6 Vice City 配色；
// 旧版黃环與调色盘格格不入（使用者退件）。獨立圖層壓在泡泡上面，永遠可見。
const SEL_RING = "#ff2e88";
const selectedSource = new ol.source.Vector();
const selectedLayer = new ol.layer.Vector({
  source: selectedSource,
  style: (feat, resolution) => {
    const s = iconScale(resolution) * 1.1;
    // 选取视觉（2026-12-08 定案）：柔白光晕＋贴边霓虹粉环＋图示。
    // 旧版黄环与调色盘格格不入（使用者退件）；粉环内半被图示盖住＝只露外缘、
    // 看起来是贴着图示的一圈粉，不占空间。
    const styles = [
      new ol.style.Style({ image: new ol.style.Circle({ radius: 19 * s, fill: new ol.style.Fill({ color: "rgba(255,255,255,0.32)" }) }) }),
      ringStyle(SEL_RING, 15 * s, 4),
    ];
    if (feat.get("custom")) {
      styles.push(new ol.style.Style({ image: new ol.style.Icon({ src: CUSTOM_ICON, scale: s }) }));
    } else {
      const p = feat.get("p");
      const cat = catOf(p);
      styles.push(
        cat
          ? new ol.style.Style({ image: new ol.style.Icon({ src: catIcon(cat), scale: s }) })
          : circleStyle("#6b5a47", 4 * s)
      );
    }
    return styles;
  },
  zIndex: 10,
});

// ---- 自訂景點（2026-12-07 需求）----
// 獨立圖層（紫色 pin）、使用者自建；隨 master 開關＋自己的 checkbox 顯示；
// 併進同一份匯出匯入快照（v3，總共只做一個匯出匯入）。
const CUSTOM_KEY = "gtavi-maps-custom-v1";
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
const CUSTOM_ICON =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24">' +
      '<path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7z" fill="#8a2eff" stroke="#fff" stroke-width="1.6"/>' +
      '<circle cx="12" cy="9" r="2.6" fill="#fff"/></svg>'
  );
const customSource = new ol.source.Vector();
const customLayer = new ol.layer.Vector({
  source: customSource,
  style: (feat, resolution) => [new ol.style.Style({ image: new ol.style.Icon({ src: CUSTOM_ICON, scale: iconScale(resolution) }) })],
  zIndex: 5, // 壓在群聚上面、選取高亮層下面
});
function renderCustom() {
  customSource.clear();
  for (const rec of Object.values(customRecords)) {
    const f = new ol.Feature({ geometry: new ol.geom.Point([rec.x, rec.y]) });
    f.set("custom", rec);
    customSource.addFeature(f);
  }
}
renderCustom(); // 啟動時從 localStorage 還原

const map = new ol.Map({
  target: "map",
  layers: [tileLayer, unnamedLayer, rawNamedLayer, clusterLayer, expandedLayer, customLayer, selectedLayer],
  // rotate 控制項移除（2026-12-08）：本 CRS 無旋轉、預設控制項的
  // 「Reset rotation」箭頭钮是死钮（按了没反应，使用者回報）。
  // 手組 Zoom＋Attribution（vendored bundle 的 ol.control.defaults 是
  // 命名空間物件、函數在 .defaults.defaults，不用它）。
  controls: [new ol.control.Zoom(), new ol.control.Attribution()],
  view: new ol.View({
    projection: GTADB,
    center: [0, 0],
    zoom: 1,
    minZoom: 0,
    maxZoom: RESOLUTIONS.length - 1, // 8：z6–z8 為 z5 tile 的自動放大層
    resolutions: RESOLUTIONS,
  }),
});
window.__map = map; // 測試/除錯把手（正式站無害：僅供 console 與自動化檢查）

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
  // 群聚源同步＋过滤变更时还原展开（成员集合已变，展开状态无意义）
  clusterableSource.clear();
  clusterableSource.addFeatures(named);
  expandedSource.clear();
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
  // 自訂景點也參與搜尋（名稱／備註）
  for (const rec of Object.values(customRecords)) {
    const hay = `${rec.name || ""} ${rec.note || ""}`.toLowerCase();
    if (!hay.includes(q)) continue;
    const li = document.createElement("li");
    li.textContent = `［自訂］${rec.name}`;
    li.onclick = () => {
      const f = customSource.getFeatures().find((f) => f.get("custom").id === rec.id);
      if (!f) return;
      const view = map.getView();
      view.animate({ center: [rec.x, rec.y], zoom: Math.max(view.getZoom(), 5), duration: 300 });
      select(f);
    };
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
  // 名稱警示只顯示「機器雙源相左」的實質信號；一般 oplay 譯名不逐點標未核對
  // （2026-12-06 使用者裁定其與遊戲內繁中一致；實機核對為玩到哪核到哪的順手功能）
  const zhNote =
    p.verified || rec.verified
      ? ""
      : p.zh_mismatch
        ? "⚠ 名稱與遊戲內不符（待重譯）"
        : p.zh_suspect
          ? "⚠ 名稱待複核（兩處來源不一致）"
          : "";
  fields.textContent =
    `${p.id}　${p.name_zh ? p.name_zh : "（無繁中譯名）"}${zhNote ? "　" + zhNote : ""}\n` +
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
  share.className = "btn";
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

// 自訂點卡片（編輯／刪除／複製連結）
function showCustomInfo(rec) {
  info.textContent = "";
  const fields = document.createElement("div");
  const catZh = rec.cat && CAT_ZH[rec.cat] ? CAT_ZH[rec.cat] : "—";
  fields.textContent =
    `我的自訂景點\n` +
    `${rec.name}\n` +
    `分類：${catZh}\n` +
    `座標：X ${Math.round(rec.x)}　Y ${Math.round(rec.y)}\n` +
    `備註：${rec.note || "—"}\n` +
    `更新：${new Date(rec.updatedAt || rec.createdAt).toLocaleString("zh-TW")}`;
  info.appendChild(fields);
  const row = document.createElement("div");
  row.className = "cm-actions";
  const edit = document.createElement("button");
  edit.className = "btn";
  edit.textContent = "編輯";
  edit.addEventListener("click", () => openCustomModal(rec, null));
  const del = document.createElement("button");
  del.className = "btn danger";
  del.textContent = "刪除";
  del.addEventListener("click", () => {
    if (!confirm(`確定刪除「${rec.name}」？無法復原。`)) return;
    delete customRecords[rec.id];
    saveCustomStore();
    renderCustom();
    refreshRegUI();
    selected = null;
    selectedSource.clear();
    info.textContent = "點一個地標看卡片";
    const u = new URL(location.href);
    u.searchParams.delete("c");
    history.replaceState(null, "", u.toString());
  });
  const share = document.createElement("button");
  share.className = "btn";
  share.textContent = "複製連結";
  share.addEventListener("click", () => {
    const u = new URL(location.href);
    u.searchParams.set("c", rec.id);
    copyText(u.toString()).then(
      () => {
        share.textContent = "已複製";
        setTimeout(() => (share.textContent = "複製連結"), 1500);
      },
      () => {
        share.textContent = u.toString();
        setTimeout(() => (share.textContent = "複製連結"), 4000);
      }
    );
  });
  row.appendChild(edit);
  row.appendChild(del);
  row.appendChild(share);
  info.appendChild(row);
}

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
let cmEditing = null; // 正在編輯的 record；null＝新增
// 分類下拉：沿用官方點同一套 19 類
{
  const opt0 = document.createElement("option");
  opt0.value = "";
  opt0.textContent = "未分類";
  cmCat.appendChild(opt0);
  for (const [k, zh] of Object.entries(CAT_ZH)) {
    const o = document.createElement("option");
    o.value = k;
    o.textContent = zh;
    cmCat.appendChild(o);
  }
}
function setPlacing(on) {
  placingMode = on;
  addCustomBtn.classList.toggle("on", on);
  addCustomBtn.textContent = on ? "✕ 取消放點（點地圖放置）" : "＋ 新增自訂景點";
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
  if (isMobile()) document.getElementById("side").classList.remove("open"); // 收合抽屜讓使用者點地圖
});
function openCustomModal(rec, coord) {
  cmEditing = rec;
  cmTitle.textContent = rec ? "編輯自訂景點" : "新增自訂景點";
  cmName.value = rec ? rec.name : "";
  cmCat.value = rec && rec.cat ? rec.cat : "";
  cmNote.value = rec ? rec.note || "" : "";
  const x = rec ? rec.x : coord[0];
  const y = rec ? rec.y : coord[1];
  cmCoord.textContent = `座標：X ${Math.round(x)}　Y ${Math.round(y)}`;
  cmName.classList.remove("err");
  customModal.hidden = false;
  cmName.focus();
}
function closeCustomModal() {
  customModal.hidden = true;
  cmEditing = null;
}
cmName.addEventListener("input", () => cmName.classList.remove("err"));
customModal.addEventListener("click", (e) => {
  if (e.target === customModal) closeCustomModal(); // 點背板关闭
});
document.getElementById("cm-cancel").addEventListener("click", closeCustomModal);
document.getElementById("cm-save").addEventListener("click", () => {
  const name = cmName.value.trim();
  if (!name) {
    cmName.classList.add("err");
    cmName.focus();
    return;
  }
  const now = Date.now();
  let saved;
  if (cmEditing) {
    cmEditing.name = name;
    cmEditing.cat = cmCat.value || null;
    cmEditing.note = cmNote.value.trim();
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
    if (n) parts.push(`已核對 ${n} 筆`);
    if (nc) parts.push(`自訂 ${nc} 個`);
    el.textContent = parts.join(" · ");
  }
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
    v: 3,
    exportedAt: new Date().toISOString(),
    records,
    settings: { theme: themePref },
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
    alert("匯入失敗：代碼格式不對（要base64快照）");
    return;
  }
  if (!snap || !snap.records || !(snap.v === 1 || snap.v === 2 || snap.v === 3)) {
    alert("匯入失敗：不是本站的登記快照");
    return;
  }
  // v1 checksum 只涵蓋 records；v2 涵蓋 records＋settings；v3 再涵蓋 custom
  const sumTarget =
    snap.v === 3
      ? JSON.stringify({ records: snap.records, settings: snap.settings, custom: snap.custom || {} })
      : snap.v === 2
        ? JSON.stringify({ records: snap.records, settings: snap.settings })
        : JSON.stringify(snap.records);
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
  // 快照內的主題設置一併還原（v1 無 settings 則不動本地主題）
  if (snap.v >= 2 && snap.settings && snap.settings.theme) setTheme(snap.settings.theme);
  refreshRegUI();
  // 重開當前卡（核對狀態可能變）
  if (selected) {
    if (selected.get("custom")) showCustomInfo(selected.get("custom"));
    else showInfo(selected.get("p"));
  }
  const parts = [];
  if (merged) parts.push(`登記 ${merged} 筆`);
  if (cMerged) parts.push(`自訂景點 ${cMerged} 個`);
  alert(parts.length ? `匯入完成：彙整 ${parts.join("、")}` : "匯入完成：與本機相同，無變更");
});

function isMobile() {
  return matchMedia("(max-width: 820px)").matches;
}
function openSideIfMobile() {
  if (isMobile()) document.getElementById("side").classList.add("open");
}
function select(f) {
  selected = f;
  // 高亮層重畫選取點（clone 一份幾何＋屬性，不與 pointSource 共享 feature 物件）
  selectedSource.clear();
  selectedSource.addFeature(f.clone());
  const u = new URL(location.href);
  if (f.get("custom")) {
    // 自訂點：?c=<id>、卡片走自訂版
    u.searchParams.delete("p");
    u.searchParams.set("c", f.get("custom").id);
    history.replaceState(null, "", u.toString());
    showCustomInfo(f.get("custom"));
    openSideIfMobile();
    return;
  }
  const p = f.get("p");
  // 網址同步 ?p=<id>：重新整理／分頁內導覽都停在當前點
  u.searchParams.delete("c");
  u.searchParams.set("p", p.id);
  history.replaceState(null, "", u.toString());
  showInfo(p);
  openSideIfMobile();
}

map.on("singleclick", (evt) => {
  // 放點模式：點地圖＝放自訂點（優先於點既有點）
  if (placingMode) {
    pendingCoord = evt.coordinate;
    openCustomModal(null, evt.coordinate);
    exitPlacing();
    return;
  }
  map.forEachFeatureAtPixel(
    evt.pixel,
    (feat) => {
      if (feat.get("custom")) {
        select(feat); // 自訂點：開自訂卡片
        return true;
      }
      // 群聚特徵只有 "features"（沒有 "count"）；多成員＝飛到成員範圍放大，
      // 單成員＝直接開卡
      const members = feat.get("features");
      if (members) {
        if (members.length > 1) {
          // 點泡泡＝就地展开（2026-12-08 裁示）：成員抽到 expandedSource
          // 畫圖示、不 changing zoom；zoom out 還原泡泡、zoom in 保持。
          for (const m of members) {
            clusterableSource.removeFeature(m);
            expandedSource.addFeature(m);
          }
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
    { layerFilter: (l) => l === clusterLayer || l === expandedLayer || l === rawNamedLayer || l === unnamedLayer || l === customLayer }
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
document.getElementById("cb-custom").addEventListener("change", (e) => {
  customEnabled = e.target.checked;
  applyMarkerVisibility();
});
// 縮放換檔：群聚距離分級重建＋z >= Z_FULL 时填 viewport 獨立圖示層
function updateRawView(z) {
  rawViewSource.clear();
  if (z < Z_FULL) return;
  const view = map.getView();
  const ext = view.calculateExtent(map.getSize()).slice();
  const m = (view.getResolution() || 1) * 120; // 边缘外 120px 缓冲
  ext[0] -= m; ext[1] -= m; ext[2] += m; ext[3] += m;
  for (const f of pointSource.getFeatures()) {
    const c = f.getGeometry().getCoordinates();
    if (c[0] >= ext[0] && c[0] <= ext[2] && c[1] >= ext[1] && c[1] <= ext[3]) {
      rawViewSource.addFeature(
        new ol.Feature({ geometry: f.getGeometry().clone(), p: f.get("p") })
      );
    }
  }
}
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
  applyMarkerVisibility();
});
// 獨立圖示層的觸發：postrender＋防跳 150ms。
// （2026-12-08 實測：OL 的 moveend／view change 事件對程式式 setCenter／setZoom
// 觸發 unreliable——pan 不发 moveend、setCenter+setZoom 連發也不发；
// postrender 每次渲染必發、covers 拖曳／滾輪／按鈕所有变更源。）
let rawKey = "", rawTimer = 0;
map.on("postrender", () => {
  const v = map.getView();
  // 展開還原规则（2026-12-08 裁示原話）：zoom out 就還原泡泡、持續 zoom in 保持；
  // 进 Z_FULL（全独立图示）＝展开无意义、清掉。
  const z = Math.round(v.getZoom());
  if (
    expandedSource.getFeatures().length &&
    ((prevZoom != null && z < prevZoom) || z >= Z_FULL)
  ) {
    for (const f of expandedSource.getFeatures()) clusterableSource.addFeature(f);
    expandedSource.clear();
  }
  prevZoom = z;
  const key = v.getCenter().join(",") + "|" + v.getResolution();
  if (key === rawKey) return;
  rawKey = key;
  clearTimeout(rawTimer);
  rawTimer = setTimeout(() => updateRawView(Math.round(map.getView().getZoom())), 150);
});

// ---- 顯示全部／隱藏全部地圖標記（2026-12-06 需求）----
// 與登記核對無關：這裡只控制圖層可見性，不動 records。
let markersVisible = true;
let unnamedEnabled = false;
let customEnabled = true; // 自訂景點：獨立圖層、隨 master 開關一起顯示（2026-12-07 裁定）
function applyMarkerVisibility() {
  const zoomed = Math.round(map.getView().getZoom()) >= Z_FULL;
  clusterLayer.setVisible(markersVisible && !zoomed);
  rawNamedLayer.setVisible(markersVisible && zoomed);
  unnamedLayer.setVisible(markersVisible && unnamedEnabled);
  customLayer.setVisible(markersVisible && customEnabled);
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
// 點按鈕 toggle、點外面／Esc 收合。
// 桌面側欄與手機頂欄兩個实例共用同一套邏輯（2026-12-07 手機相容）。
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

// ---- 手機抽屜（2026-12-07 手機相容）----
const side = document.getElementById("side");
document.getElementById("btn-menu").addEventListener("click", () => side.classList.add("open"));
document.getElementById("btn-close-side").addEventListener("click", () => side.classList.remove("open"));

// ---- 地圖全螢幕（2026-12-08 需求）----
// 全屏整个 document（侧栏／modal／lightbox 都在 body 层，
// 只全屏 #map 会把这些 overlay 遮掉）；Esc 原生离开。
const btnFs = document.getElementById("btn-fullscreen");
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

// Esc：先关自訂表單、再取消放點（日夜下拉的 Esc 在上面）
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!customModal.hidden) closeCustomModal();
  else if (placingMode) exitPlacing();
});
applyMarkerVisibility();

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
    // deep link：?p=<id> 直開官方點、?c=<id> 直開自訂景點（分享按鈕產生的網址）
    const qs = new URLSearchParams(location.search);
    const cid = qs.get("c");
    const pid = qs.get("p");
    if (cid) {
      const fc = customSource.getFeatures().find((f) => f.get("custom").id === cid);
      if (fc) {
        select(fc);
        map.getView().fit(fc.getGeometry(), { maxZoom: 6, duration: 0 });
      }
    } else if (pid) {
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