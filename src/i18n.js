// i18n 骨架（S1，2026-12-10）：語言偵測＋持久化＋t() 介面。本檔不碰 DOM、不碰地圖。
// 契約（使用者裁示 2026-12-10）：zh＝繁體中文（簡體瀏覽器 zh-Hans 也歸 zh）、
// en＝English；瀏覽器語言兩者都不是 → en。手動選過＝記在 localStorage（LANG_KEY），
// 未選過＝auto（跟瀏覽器）。快照 settings.lang（v5+）跨瀏覽器還原：v<5 的快照
// 沒有 lang 欄位＝不動本機；v5 含 null＝恢復 auto。
// S2 接靜態文案（data-i18n）、S3 接動態文案（t()）；字典經 addDict 分段註冊。
window.GT_I18N = (() => {
  const LANG_KEY = "gtavi-lang"; // localStorage：只存手動選擇（zh/zh-cn/en）；無值＝auto
  const VALID_LANGS = ["zh", "zh-cn", "en"];
  const dict = { zh: {}, "zh-cn": {}, en: {} }; // key→文案；S2/S3 逐步補，缺 key 時 t() 回 key（可見、不靜默錯）

  function getManual() {
    try {
      const v = localStorage.getItem(LANG_KEY);
      return VALID_LANGS.includes(v) ? v : null;
    } catch { return null; }
  }
  function detect() {
    const m = getManual();
    if (m) return m;
    const nav = (navigator.languages && navigator.languages[0]) || navigator.language || "";
    const s = String(nav).toLowerCase();
    if (!s.startsWith("zh")) return "en";
    // Hans 系統（zh-Hans、zh-CN、zh-SG）→ 簡體；其餘 zh（zh-TW/HK/MO、裸 zh）→ 繁體。
    // 裸 zh 歸繁體是刻意的：本站主用戶群與既有譯名基準都是繁體（S1 契約）。
    if (s.includes("hans") || s === "zh-cn" || s === "zh-sg") return "zh-cn";
    return "zh";
  }
  let cur = detect();
  function getLang() { return cur; }
  function setManual(v) {
    // v＝"zh"｜"zh-cn"｜"en"＝手動選擇；其餘（含 null）＝清除選擇、回復 auto
    try {
      if (VALID_LANGS.includes(v)) localStorage.setItem(LANG_KEY, v);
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
  'yanis.title': '疊上社群樣式 yanis（原生只到 z4）：地名、道路、公路盾牌燒在 tile 裡。z5 以上放大 z4 圖格（會糊，但維持社群樣式）。',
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
  'lang.auto': '語言：自動（跟隨瀏覽器）', 'lang.enNow': 'Language: English', 'lang.zhNow': '語言：繁體中文', 'lang.hansNow': '語言：簡體中文',
  'meta.title': 'GTA 6 互動地圖（繁中）｜Leonida 地點・任務・收集品位置查詢 — GTAVI-MAPS',
  'meta.desc': 'GTA 6（俠盜獵車手6、GTA6）雷歐奈達州 Leonida 繁中互動地圖：13,521 個地點，任務、收集品、特技挑戰、搶劫、商店、餐飲、武器與載具、地名路名，免登入、可搜尋、可自建景點。資料 CC BY 4.0（gtadb.org）。',
  'seo.summary': '關於本地圖（GTA 6 繁中互動地圖）',
  'seo.h1': 'GTA 6（俠盜獵車手6）Leonida 互動地圖',
  'seo.p1': 'GTAVI-MAPS 是《GTA 6》（俠盜獵車手6、GTA6）舞台雷歐奈達州（Leonida）的繁體中文互動地圖：收錄 13,521 個地點——任務、收集品、特技挑戰、犯罪與搶劫、活動、據點與產業、武器、載具、商店與餐飲，以及地名與路名。',
  'seo.p2': '免登入、可搜尋（中文／英文／地區）、可自建景點；名稱對應遊戲內官方措辭。地圖 tile 與地點資料來自 gtadb.org（CC BY 4.0），細節見出處頁。',
  'seo.credits': '出處與授權', 'seo.docs': '資料文件', 'seo.pricing': '定價聲明',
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
  'yanis.title': 'Overlay the community-style basemap “yanis” (native tiles up to z4): place names, roads and highway shields are baked into the tiles. z5 and above upscale the z4 tiles (blurry, but the community style stays).',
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
  'lang.auto': 'Language: auto (follows browser)', 'lang.enNow': 'Language: English', 'lang.zhNow': 'Language: Traditional Chinese', 'lang.hansNow': 'Language: Simplified Chinese',
  'meta.title': 'GTA 6 Interactive Map — Leonida Quests, Collectibles & Places (Traditional Chinese) | GTAVI-MAPS',
  'meta.desc': 'Interactive GTA 6 map of Leonida (Grand Theft Auto 6): 13,521 places — quests, collectibles, stunts, heists, shops, food, weapons, vehicles, roads and place names, with Traditional Chinese names. Free, no login. Data CC BY 4.0 (gtadb.org).',
  'seo.summary': 'About this map (GTA 6 interactive map)',
  'seo.h1': 'GTA 6 (Grand Theft Auto 6) Leonida Interactive Map',
  'seo.p1': 'GTAVI-MAPS is the interactive map of Leonida, the setting of GTA 6 (Grand Theft Auto 6, GTA6): 13,521 places — quests, collectibles, stunt challenges, crimes and heists, activities, bases and businesses, weapons, vehicles, shops and food, plus place names and road names.',
  'seo.p2': 'No login, searchable (Chinese / English / region), and you can create your own places. Names follow the official in-game wording. Map tiles and landmark data come from gtadb.org (CC BY 4.0); see the credits page for details.',
  'seo.credits': 'Credits & license', 'seo.docs': 'Data docs', 'seo.pricing': 'Pricing',
};
addDict('zh', UI_ZH);
addDict('en', UI_EN);
// 簡體字典（S6）：由 scripts/gen_zhcn_dict.py 産出的 src/i18n-zhcn.js 提供
// window.GT_I18N_ZHCN（在 index.html 於本檔之前載入）。缺 key 時 t() 自動退回繁體。
if (typeof window !== 'undefined' && window.GT_I18N_ZHCN) addDict('zh-cn', window.GT_I18N_ZHCN);

function syncLangBtns() {
  const m = getManual();
  // 選單沒有「自動」選項（2026-12-31 使用者裁示）：auto 只在首次生效，
  // 選過就固定。未選過時選單高光目前偵測到的語言；鈕上標籤四態 A/EN/繁/简。
  const sel = m === null ? getLang() : m;
  for (const id of ['lang-btn']) {
    const b = document.getElementById(id);
    if (!b) continue;
    // 鈕上文字＝目前語言的短標籤；四態：A（auto）／EN／繁／简
    b.textContent = m === 'en' ? 'EN' : m === 'zh' ? '繁' : m === 'zh-cn' ? '简' : 'A';
    const label = m === 'en' ? t('lang.enNow') : m === 'zh' ? t('lang.zhNow')
      : m === 'zh-cn' ? t('lang.hansNow') : t('lang.auto');
    b.setAttribute('aria-label', label);
    b.removeAttribute('title'); // 破 Chromium 對 hover 中元素的 title 快取殘留
    b.setAttribute('title', label);
  }
  for (const el of document.querySelectorAll('.lang-menu .drop button')) {
    el.classList.toggle('on', el.dataset.langVal === sel);
  }
}
function setIf(el, attr, key) {
  const v = t(key);
  if (v !== key) el.setAttribute(attr, v);
}
function applyUI() {
  const gl = getLang();
  document.documentElement.lang = gl === 'en' ? 'en' : gl === 'zh-cn' ? 'zh-Hans' : 'zh-Hant';
  for (const el of document.querySelectorAll('[data-i18n]')) {
    const k = el.getAttribute('data-i18n');
    const v = t(k);
    if (v !== k) el.textContent = v;
  }
  for (const el of document.querySelectorAll('[data-i18n-html]')) { const k = el.getAttribute('data-i18n-html'); const v = t(k); if (v !== k) el.innerHTML = v; }
  for (const el of document.querySelectorAll('[data-i18n-title]')) setAttrKeep(el, 'title', 'data-i18n-title');
  // 地圖右側控制鈕的 tooltip 是頁面自繪（style.css .ctl-btn::after 讀 data-tip）：
  // 那些鈕沒有 title 屬性，語言切換要直接寫 data-tip，否則提示永遠停在初始語言
  // （2026-12-10 使用者實測：切語言後按鈕提示不換，重新整理才對）。
  for (const el of document.querySelectorAll('[data-i18n-tip]')) setAttrKeep(el, 'data-tip', 'data-i18n-tip');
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
  if (v !== el.getAttribute(keyName)) el.setAttribute(attr, v);
}
// 語言選單（2026-12-10 使用者裁示：改為與日夜切換同款的下拉選單，
// 不再點擊循環）。行為對齊 theme-menu：點鈕 toggle、點外面／Esc 收合、
// 兩個實例（側欄＋手機頂欄）共用邏輯。
function closeLangDrops() {
  for (const m of document.querySelectorAll('.lang-menu')) {
    const d = m.querySelector('.drop');
    const b = m.querySelector('.icon-btn');
    if (d) d.hidden = true;
    if (b) b.setAttribute('aria-expanded', 'false');
  }
}
if (typeof document !== 'undefined' && document.getElementById) {
  for (const menu of document.querySelectorAll('.lang-menu')) {
    const btn = menu.querySelector('.icon-btn');
    const drop = menu.querySelector('.drop');
    if (!btn || !drop) continue;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = drop.hidden;
      closeLangDrops();
      if (willOpen) {
        drop.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
      }
    });
    for (const b of drop.querySelectorAll('button')) {
      b.addEventListener('click', () => {
        setManual(b.dataset.langVal);
        applyUI();
        closeLangDrops();
      });
    }
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.lang-menu')) closeLangDrops();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeLangDrops();
  });
  applyUI();
}

  return { getLang, getManual, setManual, addDict, t, applyUI, onChange };
})();
