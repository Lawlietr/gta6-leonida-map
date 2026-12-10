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
// 簡體版分類詞（i18n S6，19 條全部 1:1 字形轉换、無歧義）：
// 群組詞簡單，人工定稿，不走模型。
const CAT_CN = {
  transit: "交通", fuel: "加油／车辆服务", lodging: "住宿", gov: "政府／警察",
  medical: "医疗", shop: "购物", food: "餐饮", nightlife: "夜生活",
  leisure: "休闲运动", nature: "自然", landmark: "地标", building: "建筑／住宅",
  service: "公共服务", vehicle: "载具", weapon: "武器", collectible: "收集品",
  stunt: "特技挑战", robbery: "犯罪与抢劫", mission: "任务",
};
// 圖示：pin 徽章（2026-12-08 v2，使用者裁示參考 oplay／gta6map.io 視覺語言）：
// 分類色淚滴 pin＋白色 Phosphor 圖示（MIT，src/icons-data.js）。
// pin 形體自建；不複製那兩站的圖示資產（自有美術、無授權）。
// 錨點＝pin 尖端（app.js pointStyle 的 anchor）。
const svgCache = {};
const NAME2INNER = {};
for (const g of Object.values(window.PHOSPHOR_GLYPH || {})) NAME2INNER[g.name] = g.inner;
for (const [n, inner] of Object.entries(window.PHOSPHOR_EXTRA || {})) NAME2INNER[n] = inner;
function makePin(name, color) {
  const key = name + "|" + color;
  if (svgCache[key]) return svgCache[key];
  const inner = NAME2INNER[name];
  if (!inner) return null;
  // 256 空間圖示縮到 17px、置中於 pin 頭 (15,12)
  const icon =
    `<g color="#fff" stroke-width="20" transform="translate(6.5 3.5) scale(0.0664)">${inner}</g>`;
  const pin =
    "M15 0.5A11.5 11.5 0 0 1 26.5 12c0 6.4-5.5 11.9-11.5 25.5C9.5 23.9 4 18.4 4 12"
    + "A11.5 11.5 0 0 1 15 0.5Z";
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="40" viewBox="0 0 30 40">` +
    `<path d="${pin}" fill="${color}" stroke="#ffffff" stroke-width="2.2"/>` +
    icon + `</svg>`;
  svgCache[key] = "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  return svgCache[key];
}
function catIcon(cat) {
  const g = window.PHOSPHOR_GLYPH[cat];
  return g ? makePin(g.name, CAT_COLOR[cat] || "#64748b") : null;
}
// 未命名點圖示（2026-12-09 裁示）：石灰 teardrop＋白問號＝「未知」。
// 與分類 pin 同尺寸（30×40）、同錨點：取代原本 3px 圓點（太小、不好按）。
function unknownPin() {
  if (svgCache.unknown) return svgCache.unknown;
  const pin =
    "M15 0.5A11.5 11.5 0 0 1 26.5 12c0 6.4-5.5 11.9-11.5 25.5C9.5 23.9 4 18.4 4 12" +
    "A11.5 11.5 0 0 1 15 0.5Z";
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="40" viewBox="0 0 30 40">` +
    `<path d="${pin}" fill="#7d7469" stroke="#ffffff" stroke-width="2.2"/>` +
    `<text x="15" y="18" text-anchor="middle" font-family="Arial, sans-serif" font-size="17" font-weight="700" fill="#fff">?</text>` +
    `</svg>`;
  svgCache.unknown = "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  return svgCache.unknown;
}
// tag 級圖示（2026-12-08）：側欄 chip 用；tag 直接對應圖示名，
// 不繞分類（分類圖示可能語意不合，如提款機≠扳手）。
const TAG_ICON = {
  "loot-box": "treasure-chest", "random-event": "sparkle", card: "cards",
  "bus-stop": "bus", "street-food": "hamburger", enterable: "door",
  "under-bridge": "bridge", atm: "bank", "scoop-container": "trash",
  "vehicle-spawn": "car", "standout-vehicle": "car", bar: "wine",
  race: "checkered-flag", racetrack: "checkered-flag",
};
// chip 圖示：tag 圖示名＋分類色（無分類＝深石板灰）；無圖示名回 null
// catHint：tag 不在 TAG2CAT 時的主分类（來自資料實計，2026-12-09）：
// 側欄圖標與地圖 pin 一致（pin 用 catOf(p) 含 p.cat）。
function chipIcon(tag, catHint) {
  const cat = TAGCAT_OVERRIDE[tag] || TAG2CAT[tag] || catHint || null;
  const name = TAG_ICON[tag] || (cat && window.PHOSPHOR_GLYPH[cat] ? window.PHOSPHOR_GLYPH[cat].name : null);
  return makePin(name, cat ? CAT_COLOR[cat] : "#475569");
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
  retail: "shop", supermarket: "shop", convenience: "shop", clothes: "shop", clothing: "shop", shoes: "shop",
  electronics: "shop", guns: "shop", jewels: "shop", diamonds: "shop", liquor: "shop",
  bikeshop: "shop", hair: "shop",
  golf: "leisure", tennis: "leisure", volleyball: "leisure", racetrack: "leisure",
  ferriswheel: "leisure", gym: "leisure", leisure: "leisure", recreation: "leisure",
  events: "leisure",
  natural: "nature",
  landmark: "landmark", sculpture: "landmark", "point-of-interest": "landmark", curiosity: "landmark", curiosities: "landmark",
  residential: "building", office: "building", industrial: "building", public: "building",
  service: "service", utilities: "service", vendor: "service",
};
// 一筆有多個 tag 時的取類優先序（具體的在前）
const CAT_PRIORITY = [
  "lodging", "medical", "gov", "transit", "fuel", "food", "nightlife", "shop",
  "leisure", "nature", "landmark", "building", "service",
];
// tag 級分類覆蓋（2026-12-08）：gtadb 把 standout-vehicle（特殊載具）
// 歸 collectible；使用者畫面載具要像載具（星星圖示被退件「完全看不懂」）。
// 覆蓋只影響顯示分類（圖示／配色／卡片），不改資料。
const TAGCAT_OVERRIDE = { "standout-vehicle": "vehicle", "vehicle-spawn": "vehicle" };
function catOf(p) {
  for (const t of p.tags || []) if (TAGCAT_OVERRIDE[t]) return TAGCAT_OVERRIDE[t];
  // oplay 分類 slug 映射後進 base 的 cat 欄位優先；沒有才從 tag 推
  if (p.cat && CAT_COLOR[p.cat]) return p.cat;
  const tags = p.tags || [];
  for (const c of CAT_PRIORITY) if (tags.some((t) => TAG2CAT[t] === c)) return c;
  return null;
}
// 只 glyph、無水滴外殼（2026-12-11）：側欄分類 chip 用——去掉 pin 外殼只留分類圖形（分類色）。
// 地圖 pin 仍用 makePin（水滴）；chip 只是清單圖示、不需要外殼。
function glyphIcon(name, color, size, filled) {
  size = size || 20;
  const key = "gl|" + name + "|" + color + "|" + size + "|" + (filled ? 1 : 0);
  if (svgCache[key]) return svgCache[key];
  const inner = NAME2INNER[name];
  if (!inner) return null;
  let inner2 = inner;
  // 填實（地图 marker 用）：封閉 shapes 填成實心剪影、描邊保留→任何底色都跳。
  // 先移除 256 满版 bounding rect（fill="none"），否则整块变方块。
  if (filled) inner2 = inner.replace('<rect width="256" height="256" fill="none"/>', "").replaceAll('fill="none"', 'fill="currentColor"');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 256 256">` +
    `<g color="${color}" stroke-width="20">${inner2}</g></svg>`;
  svgCache[key] = "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  return svgCache[key];
}
// 地圖 marker 用只 glyph（無水滴）：比 chip 大、錨點=center（app.js pointStyle 改 [0.5,0.5]）。
function mapGlyph(cat) {
  const g = window.PHOSPHOR_GLYPH[cat];
  return g ? glyphIcon(g.name, CAT_COLOR[cat] || "#64748b", 28, true) : null;
}
function chipGlyph(tag, catHint) {
  const cat = TAGCAT_OVERRIDE[tag] || TAG2CAT[tag] || catHint || null;
  const name = TAG_ICON[tag] || (cat && window.PHOSPHOR_GLYPH[cat] ? window.PHOSPHOR_GLYPH[cat].name : null);
  return name ? glyphIcon(name, cat ? CAT_COLOR[cat] : "#475569") : null;
}
  return { CAT_COLOR, CAT_ZH, CAT_CN, TAG2CAT, CAT_PRIORITY, TAGCAT_OVERRIDE, TAG_ICON, catOf, catIcon, chipIcon, chipGlyph, glyphIcon, mapGlyph, makePin, unknownPin };
})();
