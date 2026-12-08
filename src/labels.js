// 標籤／分類共用層：主站 app.js 與抽查頁 audit.js 都讀（2026-12-06 抽出防兩邊漂移）。
window.GT_LABELS = (() => {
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
// 圖示：Phosphor Icons regular（MIT，src/icons-data.js；2026-12-08 換，比照 gta6map.io）。
// 白暈層（加粗）垫底＋分類色層；256 viewBox、stroke-based currentColor。
const svgCache = {};
function catIcon(cat) {
  if (!svgCache[cat]) {
    const g = window.PHOSPHOR_GLYPH[cat];
    const halo = g.inner.replaceAll('stroke-width="16"', 'stroke-width="36"');
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 256 256" fill="currentColor">` +
      `<g color="#fff" opacity="0.95">${halo}</g>` +
      `<g color="${CAT_COLOR[cat]}">${g.inner}</g></svg>`;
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
  return { CAT_COLOR, CAT_ZH, TAG2CAT, CAT_PRIORITY, catOf, catIcon };
})();
