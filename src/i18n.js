// i18n 骨架（S1，2026-12-10）：語言偵測＋持久化＋t() 介面。本檔不碰 DOM、不碰地圖。
// 契約（使用者裁示 2026-12-10）：zh＝繁體中文（簡體瀏覽器 zh-Hans 也歸 zh）、
// en＝English；瀏覽器語言兩者都不是 → en。手動選過＝記在 localStorage（LANG_KEY），
// 未選過＝auto（跟瀏覽器）。快照 settings.lang（v5+）跨瀏覽器還原：v<5 的快照
// 沒有 lang 欄位＝不動本機；v5 含 null＝恢復 auto。
// S2 接靜態文案（data-i18n）、S3 接動態文案（t()）；字典經 addDict 分段註冊。
window.GT_I18N = (() => {
  const LANG_KEY = "gtavi-lang"; // localStorage：只存手動選擇（zh/en）；無值＝auto
  const dict = { zh: {}, en: {} }; // key→文案；S2/S3 逐步補，缺 key 時 t() 回 key（可見、不靜默錯）

  function getManual() {
    try { return localStorage.getItem(LANG_KEY); } catch { return null; }
  }
  function detect() {
    const m = getManual();
    if (m === "zh" || m === "en") return m;
    const nav = (navigator.languages && navigator.languages[0]) || navigator.language || "";
    return String(nav).toLowerCase().startsWith("zh") ? "zh" : "en";
  }
  let cur = detect();
  function getLang() { return cur; }
  function setManual(v) {
    // v＝"zh"｜"en"＝手動選擇；其餘（含 null）＝清除選擇、回復 auto
    try {
      if (v === "zh" || v === "en") localStorage.setItem(LANG_KEY, v);
      else localStorage.removeItem(LANG_KEY);
    } catch {}
    cur = detect();
  }
  function addDict(lang, obj) {
    Object.assign(dict[lang] || (dict[lang] = {}), obj);
  }
  function t(key, params) {
    const hit = dict[cur] && dict[cur][key];
    let s = hit != null ? hit : (dict.zh && dict.zh[key] != null ? dict.zh[key] : key);
    if (params) s = String(s).replace(/\{(\w+)\}/g, (mm, k) => (params[k] != null ? params[k] : mm));
    return s;
  }
  // 語言變更訂閱（S3）：app.js 註冊動態區塊重渲；cycleLang／外部 setManual 後都走 applyUI
  const subs = [];
  function onChange(fn) { subs.push(fn); }

// ---------- S2：index.html 靜態文案（audit.html 不載入本檔）＋語言鈕 ----------
// zh 值＝HTML 原文照錄；en＝翻譯。含內嵌標記的 key（gd.s*）用 innerHTML：
// 字典是自有內容（非用戶輸入），無 XSS 面。key 對不上時 applyUI 不動元素。
const UI_ZH = {
  'brand.sub': 'LEONIDA 互動地圖',
  'theme.aria': '日夜模式', 'theme.auto': '跟隨系統', 'theme.light': '日', 'theme.dark': '夜',
  'side.close': '收合側欄', 'side.open': '開啟側欄',
  'mk.group': '地圖標記開關', 'mk.show': '顯示全部標記', 'mk.hide': '隱藏全部標記',
  'search.clear': '清除搜尋', 'search.ph': '搜尋：中文／英文／地區', 'search.go': '搜尋',
  'cats.hint': '分類過濾（點擊項目toggle顯示／隱藏）', 'cats.remember': '記住我的分類設定',
  'quests.summary': '任務清單（主線／支線進度）',
  'custom.add': '＋ 新增自訂景點', 'unnamed.show': '顯示未命名點',
  'reg.summary': '我的登記（核對／匯出匯入代碼）', 'reg.export': '匯出登記代碼',
  'reg.expPh': '按左鍵產生代碼（自動複製）', 'reg.impPh': '貼上代碼後按匯入', 'reg.import': '匯入',
  'coord.aria': '滑鼠位置座標', 'measure.aria': '量距結果', 'layers.group': '地圖圖層',
  'yanis.aria': '疊上社群樣式底圖（只到 z4）',
  'yanis.title': '疊上社群樣式 yanis（只到 z4）：地名、道路、公路盾牌燒在 tile 裡。z5 以上一律用 gtadb 原圖 day。',
  'mark.aria': '切換標記模式（點地圖加玩法點）', 'mark.title': '標記模式（點地圖加玩法點）',
  'user.aria': '我的自訂景點與標記草稿', 'user.title': '我的自訂景點與標記草稿：列出你自己建立的地點，點選跳到該點',
  'ctl.group': '地圖控制', 'ctl.in': '放大', 'ctl.out': '縮小',
  'ctl.zoomTitle': '縮放階級 z：z0＝全州、z3～z4＝區域、z5＝街道級、z6–z8 為 z5 圖格的自動放大',
  'ctl.fsAria': '地圖全螢幕', 'ctl.fs': '全螢幕（Esc 離開）',
  'popup.closeAria': '關閉資訊卡', 'popup.close': '關閉',
  'footer.attrib': '© gtadb.org（CC BY 4.0）',
  'footer.credits': '出處與授權', 'footer.gh': 'GitHub 專案庫', 'lb.alt': '遊戲截圖',
  'lang.aria': '語言',
  'cm.titleAdd': '新增自訂景點', 'f.name': '名稱', 'f.cat': '分類', 'f.icon': '圖示', 'f.color': '顏色', 'f.note': '備註',
  'cm.namePh': '例：我的秘密基地', 'cm.notePh': '記幾筆（存本瀏覽器）',
  'cm.help': '此卡只存私有自訂景點。玩法點＋截圖請改用右上「標記模式」（先儲存本卡輸入）。',
  'f.cancel': '取消', 'f.save': '儲存', 'f.close': '關閉',
  'mm.title': '新增標記點',
  'mm.help': '給玩法點（任務／收集品／特技／犯罪／載具／武器）＋遊戲截圖。自己的景點請用左側「建立自訂景點」。',
  'mm.namePh': '例：刷車點', 'mm.notePh': '選填', 'mm.shot': '遊戲截圖', 'mm.previewAlt': '截圖預覽',
  'mm.license': '我確認截圖與紀錄為我自行創作，並授權站方以 CC BY 4.0 使用', 'mm.add': '加入草稿',
  'up.tabCustom': '我的自訂景點', 'up.tabMark': '標記草稿',
  'up.helpCustom': '私有景點：存本瀏覽器、隨快照匯出匯入。點列跳到該點。',
  'up.helpMark': '草稿只存本瀏覽器。匯出檔案＝給部署機併入；提交到 repo＝共享給所有玩家（需 GitHub 帳號）。',
  'up.copy': '複製提交內容', 'up.export': '匯出檔案', 'up.submit': '提交到 repo（PR）', 'up.clear': '清除草稿',
  'gd.title': '提交標記到 repo（PR 流程）',
  'gd.s1': '註冊免費 GitHub 帳號。',
  'gd.s2': '<a href="https://github.com/Lawlietr/gta6-leonida-map/fork" target="_blank" rel="noopener">fork 本 repo</a>，建立你的副本。',
  'gd.s3': '在你的 fork 頁：Add file → Create new file，路徑填 <code>data/mark/inbox/submission.txt</code>。',
  'gd.s4': '回到本站草稿面板按「複製提交內容」、貼進該檔案；若點有 <code>img:</code> 行，用 Upload files 把<strong>原始檔名</strong>的截圖檔上傳到同目錄（名字要與提交內容一致；圖選填）。',
  'gd.s5': 'Commit，然後 Contribute → Open pull request。',
  'gd.s6': '審核（座標／截圖／授權）後併入 data/mark/results.json 與 data/mark/img/，下次部署進所有地圖。',
  'gd.note': '提交即視為授予站方 CC BY 4.0 使用權（截圖與紀錄）。',
  'ctx.share': '分享此座標', 'ctx.add': '建立自訂景點', 'ctx.near': '附近地標 100 公尺', 'ctx.measure': '量距離這裡',
  'lang.auto': '語言：自動（跟隨瀏覽器）', 'lang.enNow': 'Language: English (manual)', 'lang.zhNow': '語言：中文（手動）',
  'meta.title': 'GTAVI-MAPS — GTA 6 Leonida 互動地圖（繁中）',
  'meta.desc': 'GTA 6（雷歐奈達州 Leonida）互動地圖：12,587 個地點、繁體中文名稱、任務／收集品／商店／餐飲／地名路名，免登入、可搜尋。資料 CC BY 4.0（gtadb.org）。',
};
const UI_EN = {
  'brand.sub': 'LEONIDA interactive map',
  'theme.aria': 'Day & night mode', 'theme.auto': 'Follow system', 'theme.light': 'Light', 'theme.dark': 'Dark',
  'side.close': 'Collapse sidebar', 'side.open': 'Open sidebar',
  'mk.group': 'Map marker controls', 'mk.show': 'Show all markers', 'mk.hide': 'Hide all markers',
  'search.clear': 'Clear search', 'search.ph': 'Search: places / roads / areas', 'search.go': 'Search',
  'cats.hint': 'Filter categories (click an item to toggle)', 'cats.remember': 'Remember my category settings',
  'quests.summary': 'Quest list (main & side missions)',
  'custom.add': '+ Add custom place', 'unnamed.show': 'Show unnamed places',
  'reg.summary': 'My list (check / export–import code)', 'reg.export': 'Export my list code',
  'reg.expPh': 'Press Export to generate a code (copied automatically)', 'reg.impPh': 'Paste a code here, then press Import', 'reg.import': 'Import',
  'coord.aria': 'Cursor coordinates', 'measure.aria': 'Measure results', 'layers.group': 'Map layers',
  'yanis.aria': 'Toggle community basemap (up to z4)',
  'yanis.title': 'Overlay the community-style basemap “yanis” (up to z4): place names, roads and highway shields are baked into the tiles. z5 and above always use the original gtadb “day” tiles.',
  'mark.aria': 'Toggle mark mode (click the map to add gameplay points)', 'mark.title': 'Mark mode (click the map to add gameplay points)',
  'user.aria': 'My places and mark drafts', 'user.title': 'My custom places and mark drafts: lists what you created; click an entry to go there',
  'ctl.group': 'Map controls', 'ctl.in': 'Zoom in', 'ctl.out': 'Zoom out',
  'ctl.zoomTitle': 'Zoom level: z0 = whole state, z3–z4 = regions, z5 = street level, z6–z8 = upscaled from z5 tiles',
  'ctl.fsAria': 'Full-screen map', 'ctl.fs': 'Full screen (Esc to exit)',
  'popup.closeAria': 'Close info card', 'popup.close': 'Close',
  'footer.attrib': '© gtadb.org (CC BY 4.0)',
  'footer.credits': 'Attribution & license', 'footer.gh': 'GitHub repository', 'lb.alt': 'In-game screenshot',
  'lang.aria': 'Language',
  'cm.titleAdd': 'Add custom place', 'f.name': 'Name', 'f.cat': 'Category', 'f.icon': 'Icon', 'f.color': 'Color', 'f.note': 'Note',
  'cm.namePh': 'e.g. My hideout', 'cm.notePh': 'Notes (saved in this browser)',
  'cm.help': 'This form only saves private custom places. For gameplay points plus screenshots use “Mark mode” at the top right (save this form first).',
  'f.cancel': 'Cancel', 'f.save': 'Save', 'f.close': 'Close',
  'mm.title': 'Add mark',
  'mm.help': 'For gameplay points (quests / collectibles / stunts / crimes / vehicles / weapons) plus in-game screenshots. For your own places use “Create custom place” on the left.',
  'mm.namePh': 'e.g. Car spawn point', 'mm.notePh': 'Optional', 'mm.shot': 'In-game screenshot', 'mm.previewAlt': 'Screenshot preview',
  'mm.license': 'I confirm these screenshots and records are my own work, licensed to the site under CC BY 4.0.', 'mm.add': 'Add to draft',
  'up.tabCustom': 'My custom places', 'up.tabMark': 'Mark drafts',
  'up.helpCustom': 'Private places: stored in this browser and included in the export/import code. Click a row to go there.',
  'up.helpMark': 'Drafts live only in this browser. Export file = hand it to the site operator for merging; submit to the repo = share with all players (GitHub account required).',
  'up.copy': 'Copy submission', 'up.export': 'Export file', 'up.submit': 'Submit to repo (PR)', 'up.clear': 'Clear drafts',
  'gd.title': 'Submit marks to the repo (PR guide)',
  'gd.s1': 'Create a free GitHub account.',
  'gd.s2': '<a href="https://github.com/Lawlietr/gta6-leonida-map/fork" target="_blank" rel="noopener">fork this repo</a> to make your own copy.',
  'gd.s3': 'On your fork page: Add file → Create new file, set the path to <code>data/mark/inbox/submission.txt</code>.',
  'gd.s4': 'Back on this site, press “Copy submission” in the drafts panel and paste it into that file. If a point has an <code>img:</code> line, use Upload files to upload the screenshot keeping its <strong>original file name</strong> to the same folder (names must match the submission; image optional).',
  'gd.s5': 'Commit, then Contribute → Open pull request.',
  'gd.s6': 'After review (coordinates / screenshot / license) it is merged into data/mark/results.json and data/mark/img/, and appears on every map at the next deploy.',
  'gd.note': 'Submitting grants the site a CC BY 4.0 licence for your screenshots and records.',
  'ctx.share': 'Share these coordinates', 'ctx.add': 'Create custom place', 'ctx.near': 'Nearby landmarks (100 m)', 'ctx.measure': 'Measure from here',
  'lang.auto': 'Language: auto (follows browser)', 'lang.enNow': 'Language: English (manual)', 'lang.zhNow': '語言：中文（手動）',
  'meta.title': 'GTAVI-MAPS — GTA 6 Leonida interactive map',
  'meta.desc': 'Interactive GTA 6 (Leonida) map: 12,587 places, quests, collectibles, shops, food, roads and place names. Free, no login. Data CC BY 4.0 (gtadb.org).',
};
addDict('zh', UI_ZH);
addDict('en', UI_EN);

function syncLangBtns() {
  for (const id of ['lang-btn', 'lang-btn-m']) {
    const b = document.getElementById(id);
    if (!b) continue;
    const m = getManual();
    b.textContent = m === 'en' ? 'EN' : m === 'zh' ? '中' : 'A';
    const label = m === 'en' ? t('lang.enNow') : m === 'zh' ? t('lang.zhNow') : t('lang.auto');
    b.setAttribute('aria-label', label);
    b.title = label;
  }
}
function setIf(el, attr, key) {
  const v = t(key);
  if (v !== key) el.setAttribute(attr, v);
}
function applyUI() {
  document.documentElement.lang = getLang() === 'en' ? 'en' : 'zh-Hant';
  for (const el of document.querySelectorAll('[data-i18n]')) {
    const k = el.getAttribute('data-i18n');
    const v = t(k);
    if (v !== k) el.textContent = v;
  }
  for (const el of document.querySelectorAll('[data-i18n-html]')) { const k = el.getAttribute('data-i18n-html'); const v = t(k); if (v !== k) el.innerHTML = v; }
  for (const el of document.querySelectorAll('[data-i18n-title]')) setAttrKeep(el, 'title', 'data-i18n-title');
  for (const el of document.querySelectorAll('[data-i18n-aria]')) setAttrKeep(el, 'aria-label', 'data-i18n-aria');
  for (const el of document.querySelectorAll('[data-i18n-ph]')) setAttrKeep(el, 'placeholder', 'data-i18n-ph');
  for (const el of document.querySelectorAll('[data-i18n-alt]')) setAttrKeep(el, 'alt', 'data-i18n-alt');
  const mt = t('meta.title');
  if (mt !== 'meta.title') document.title = mt;
  const md = document.querySelector('meta[name="description"]');
  const mv = t('meta.desc');
  if (md && mv !== 'meta.desc') md.setAttribute('content', mv);
  for (const fn of subs) { try { fn(); } catch { /* 重渲失敗不阻斷其他區塊 */ } }
  syncLangBtns();
}
function setAttrKeep(el, attr, keyName) {
  const v = t(el.getAttribute(keyName));
  if (v === el.getAttribute(keyName)) return;
  if (attr === "title") {
    // Chromium 的 title tooltip 有 per-element 快取：同一渲染幀內清掉再設**仍顯示舊文字**
    // （2026-12-10 使用者實測）。改成跨兩幀清→設，强制重建 tooltip 來源；
    // 兩幀延遲对人眼不可見，對自動化則在 applyUI 後稍等即可讀到新值。
    el.removeAttribute(attr);
    requestAnimationFrame(() => requestAnimationFrame(() => { el.setAttribute(attr, v); }));
  } else {
    el.setAttribute(attr, v);
  }
}
function cycleLang() {
  const m = getManual();
  setManual(m === null ? 'en' : m === 'en' ? 'zh' : null);
  applyUI();
}
if (typeof document !== 'undefined' && document.getElementById) {
  for (const id of ['lang-btn', 'lang-btn-m']) {
    const b = document.getElementById(id);
    if (b) b.addEventListener('click', cycleLang);
  }
  applyUI();
}

  return { getLang, getManual, setManual, addDict, t, applyUI, cycleLang, onChange };
})();
