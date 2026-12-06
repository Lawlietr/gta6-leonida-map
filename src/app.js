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
  for (const b of document.querySelectorAll("#theme-ctl button")) {
    b.classList.toggle("on", b.dataset.theme === themePref);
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
const clusterSource = new ol.source.Cluster({ distance: 30, source: pointSource });

const circleStyle = (color, radius) =>
  new ol.style.Style({
    image: new ol.style.Circle({
      radius,
      fill: new ol.style.Fill({ color }),
      stroke: new ol.style.Stroke({ color: "#fff", width: 1 }),
    }),
  });

const clusterStyle = (feat) => {
  // OL v9 的群聚特徵只有 "features" 屬性，沒有 "count"
  const members = feat.get("features");
  const n = members ? members.length : 1;
  if (n <= 1) {
    const p = members ? members[0].get("p") : feat.get("p");
    const v = p && records[p.id] && records[p.id].verified;
    return circleStyle(v ? "#2e7d32" : "#cc2233", 4); // 單點：已核對＝綠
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
  style: (feat) => {
    const p = feat.get("p");
    const v = p && records[p.id] && records[p.id].verified;
    return circleStyle(v ? "#2e7d32" : "#cc2233", 4);
  },
  visible: false,
});
const clusterVisible = false; // 預設：不顯示群聚
clusterLayer.setVisible(clusterVisible);
rawNamedLayer.setVisible(!clusterVisible);
const unnamedLayer = new ol.layer.Vector({
  source: unnamedSource,
  style: circleStyle("#1e88e5", 3),
  visible: false,
});

const map = new ol.Map({
  target: "map",
  layers: [tileLayer, unnamedLayer, rawNamedLayer, clusterLayer],
  view: new ol.View({
    projection: GTADB,
    center: [0, 0],
    zoom: 1,
    minZoom: 0,
    maxZoom: 5,
    resolutions: RESOLUTIONS,
  }),
});

function toFeature(p) {
  const f = new ol.Feature({ geometry: new ol.geom.Point([p.x, p.y]) });
  f.set("p", p);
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
    `地區：${p.area_en || "—"}\n` +
    `座標：X ${p.x.toFixed(0)}　Y ${p.y.toFixed(0)}\n` +
    `tile(z${z})：${z},${ty},${tx}\n` +
    `標籤：${visTags(p).map(tagLabel).join("、") || "—"}\n` +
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
  if (p.photo_ig) {
    const url = CFG.photoUrl.replaceAll("{id}", p.id);
    const img = document.createElement("img");
    img.className = "card-img";
    img.src = url;
    img.alt = `${p.id} in-game 照片（gtadb.org）`;
    img.loading = "lazy";
    img.addEventListener("error", () => img.remove());
    img.addEventListener("click", () => window.open(url, "_blank"));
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
  if (selected) selected.setStyle(null);
  selected = f;
  selected.setStyle(circleStyle("#ffdd00", 6));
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
      // 群聚特徵只有 "features"（沒有 "count"）；多成員＝飛到成員範圍放大，
      // 單成員＝直接開卡
      const members = feat.get("features");
      if (members) {
        if (members.length > 1) {
          const ext = ol.extent.createEmpty();
          for (const f of members) {
            ol.extent.extendCoordinate(ext, f.getGeometry().getCoordinates());
          }
          map.getView().fit(ext, { padding: [60, 60, 60, 60], maxZoom: 5 });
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
      applyFilter();
    };
    tagchips.appendChild(b);
  }
}

document.getElementById("cb-unnamed").addEventListener("change", (e) => {
  unnamedLayer.setVisible(e.target.checked);
});
document.querySelectorAll("#theme-ctl button").forEach((b) => {
  b.addEventListener("click", () => setTheme(b.dataset.theme));
});
document.getElementById("cb-cluster").addEventListener("change", (e) => {
  clusterLayer.setVisible(e.target.checked);
  rawNamedLayer.setVisible(!e.target.checked);
});

// ---- 載入 ----
fetch(CFG.dataUrl)
  .then((r) => r.json())
  .then((d) => {
    places = (d.places || []).filter((p) => p.x != null && p.y != null);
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