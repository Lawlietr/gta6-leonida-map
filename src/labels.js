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
  return { CAT_COLOR, CAT_ZH, TAG2CAT, CAT_PRIORITY, CAT_GLYPH, catOf, catIcon };
})();
