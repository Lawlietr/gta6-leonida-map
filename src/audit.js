// 名稱核對工具（抽查對照頁，2026-12-06）。
// 目的：核對「我方目前顯示名稱」與「遊戲內繁中 UI 名稱」。
// 結果存 localStorage；匯出代碼→scripts/audit_merge.py 併入 data/audit/results.json
// →build_data.py 套 verified／名稱蓋掉。本頁不写回任何 server 資料。
"use strict";

const CFG = window.GT_CONFIG;
const L = window.GT_LABELS;

// ---- 主題（與主站同一個 localStorage key）----
const THEME_KEY = "gtavi-maps-theme-v1";
let themePref = "auto";
try {
  themePref = localStorage.getItem(THEME_KEY) || "auto";
} catch {
  /* 讀不了就用 auto */
}
const darkMql = matchMedia("(prefers-color-scheme: dark)");
function applyTheme() {
  const eff = themePref === "auto" ? (darkMql.matches ? "dark" : "light") : themePref;
  document.documentElement.dataset.theme = eff;
  for (const b of document.querySelectorAll("#theme-ctl button"))
    b.classList.toggle("on", b.dataset.theme === themePref);
}
document.querySelectorAll("#theme-ctl button").forEach((b) =>
  b.addEventListener("click", () => {
    themePref = b.dataset.theme;
    try {
      localStorage.setItem(THEME_KEY, themePref);
    } catch {
      /* 存不了不中斷 */
    }
    applyTheme();
  })
);
darkMql.addEventListener("change", () => {
  if (themePref === "auto") applyTheme();
});
applyTheme();

// ---- 核對記錄 ----
// { [id]: { v: "match"|"mismatch", n?: 遊戲內正確名稱, note?: 備註, at: ISO time } }
const AUDIT_KEY = "gtavi-maps-audit-v1";
let audit = {};
try {
  audit = JSON.parse(localStorage.getItem(AUDIT_KEY)) || {};
} catch {
  audit = {};
}
let saveTimer = null;
function saveAudit() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(AUDIT_KEY, JSON.stringify(audit));
    } catch (e) {
      alert("存不下（localStorage 滿或隐私模式）：" + e);
    }
  }, 350);
}

// ---- 資料 ----
let places = [];
let TAGS_ZH = {};
const $ = (sel) => document.querySelector(sel);

// ---- 過濾狀態 ----
let q = "";
let statusF = "todo"; // todo|done|mismatch|suspect|all
let scopeF = "oplay"; // oplay|all（名稱來源範圍）
let modeF = "all"; // all=全部清單；sample=每分類抽 N（seed 隨機、兩臺可重現）
let sampleN = 10;
let seed = 20261206;
let catsOn = new Set(); // 分類多選
let areaF = ""; // 地區過濾（玩到哪核到哪）
let page = 0;
const PAGE_N = 50;

// seed 隨機（mulberry32）：同一 seed 兩臺機器抽到同一批，匯入匯入代碼可湊齊每類 N 筆
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 抽樣集：scope 內每分類用同 seed 洗牌取前 N；結果確定性（seed 相同→同批）
function sampleSet() {
  const groups = {};
  for (const p of places.filter(passScope)) {
    const k = L.catOf(p) || "(無分類)";
    (groups[k] = groups[k] || []).push(p);
  }
  const ids = new Set();
  for (const [k, arr] of Object.entries(groups)) {
    const rnd = mulberry32(seed + hashStr(k));
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    for (const p of a.slice(0, sampleN)) ids.add(p.id);
  }
  return ids;
}
function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h;
}
let sampleIds = null; // modeF=sample 時有效

function passScope(p) {
  if (p.unnamed || p.name_zh == null) return false;
  if (scopeF === "oplay" && p.zh_src !== "oplay") return false;
  if (areaF && (p.area_zh || "") !== areaF) return false;
  return true;
}

function catCounts(list) {
  const c = {};
  for (const p of list) {
    const k = L.catOf(p) || "(無分類)";
    c[k] = (c[k] || 0) + 1;
  }
  return c;
}

function passBase(p) {
  // scope／search／sample 不含 status（進度與 chips 計數用 base 集）
  if (!passScope(p)) return false;
  if (sampleIds && !sampleIds.has(p.id)) return false;
  if (catsOn.size && !catsOn.has(L.catOf(p) || "(無分類)")) return false;
  if (q) {
    const hay = [p.name_zh, p.name_en, p.id, p.area_zh, p.area_en].join(" ").toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function passStatus(p) {
  if (statusF === "all") return true;
  const a = audit[p.id];
  if (statusF === "todo") return !a && !p.zh_sampled;
  if (statusF === "done") return a && a.v === "match";
  if (statusF === "mismatch") return a && a.v === "mismatch";
  if (statusF === "suspect") return p.zh_suspect && !a;
  return true;
}

function sortedList() {
  const list = places.filter(passBase);
  const cnt = catCounts(places.filter((p) => scopeF === "oplay" ? p.zh_src === "oplay" : true));
  list.sort((a, b) => {
    // 大宗分類在前；同分類依 id 穩定序
    const ca = cnt[L.catOf(a) || "(無分類)"] || 0;
    const cb = cnt[L.catOf(b) || "(無分類)"] || 0;
    if (cb !== ca) return cb - ca;
    return String(a.id).localeCompare(String(b.id));
  });
  return list;
}

// ---- 渲染 ----
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
  );
}

function rowHtml(p) {
  const a = audit[p.id];
  const cat = L.catOf(p);
  const badge = a
    ? a.v === "match"
      ? '<span class="ab ab-ok">✓ 已核對</span>'
      : '<span class="ab ab-no">✗ 不一致' + (a.n ? "→" + esc(a.n) : "（待重譯）") + "</span>"
    : p.zh_sampled
      ? '<span class="ab ab-todo" title="所屬分類已抽樣通過">抽樣通過</span>'
      : '<span class="ab ab-todo">待核對</span>' +
        (p.zh_suspect ? '<span class="ab ab-no" title="高品質自譯與暫用名差異大（不一定誰錯）">⚠ 機器疑點' + (p.zh_sim != null ? " " + p.zh_sim : "") + "</span>" : "") +
        (p.zh_xmatch ? '<span class="ab ab-ok" title="機翻與暫用名高度一致：兩條獨立路線同名字，較可信">機互證' + (p.zh_sim != null ? " " + p.zh_sim : "") + "</span>" : "");
  const src = p.zh_src === "oplay" ? "暫用譯名" : p.zh_src === "self" ? "自建譯" : p.zh_src || "";
  const tags = (p.tags || []).slice(0, 6).map((t) => TAGS_ZH[t] || t).join("、");
  return (
    '<div class="arow" data-id="' + esc(p.id) + '">' +
    '<div class="a-main">' +
    '<div class="a-name">' +
    (cat ? '<img class="a-ic" src="' + L.catIcon(cat) + '" alt="">' : "") +
    "<b>" + esc(p.name_zh) + "</b>" +
    (src ? '<span class="a-src">' + src + "</span>" : "") +
    badge +
    "</div>" +
    '<div class="a-sub">' +
    esc(p.name_en || "") +
    (p.area_zh || p.area_en ? "｜" + esc(p.area_zh || p.area_en) : "") +
    "｜" + esc(p.id) +
    (cat ? "｜" + L.CAT_ZH[cat] : "") +
    (tags ? "｜" + esc(tags) : "") +
    '<a class="a-maplink" href="index.html?p=' + encodeURIComponent(p.id) + '" target="_blank" rel="noopener">在地圖開啟↗</a>' +
    "</div>" +
    "</div>" +
    '<div class="a-edit">' +
    '<input class="a-in" type="text" value="' + esc(p.name_zh) + '" placeholder="遊戲內看到的繁中名稱">' +
    '<button class="abtn ok" data-act="match">一致</button>' +
    '<button class="abtn no" data-act="mismatch">不一致</button>' +
    (a ? '<button class="abtn clr" data-act="clear">取消判定</button>' : "") +
    "</div>" +
    "</div>"
  );
}

function render() {
  if (modeF === "sample") sampleIds = sampleSet();
  else sampleIds = null;
  // 進度（scope 全域）
  const scopeList = places.filter(passScope);
  const done = scopeList.filter((p) => audit[p.id] && audit[p.id].v === "match").length;
  const mis = scopeList.filter((p) => audit[p.id] && audit[p.id].v === "mismatch").length;
  const sampled = scopeList.filter((p) => p.zh_sampled).length;
  // 抽樣預覽：每分類 judged／接受門檻（≥10 筆且 ≥95% match，同 build_data.apply_cat_accept）
  let catLine = "";
  if (modeF === "sample") {
    const byCat = {};
    for (const p of scopeList) {
      const k = L.catOf(p) || "(無分類)";
      const g = (byCat[k] = byCat[k] || { n: 0, good: 0 });
      const a = audit[p.id];
      if (a) {
        g.n++;
        if (a.v === "match") g.good++;
      }
    }
    const acc = Object.values(byCat).filter((g) => g.n >= 10 && g.good / g.n >= 0.95).length;
    catLine = `｜抽樣 ${scopeList.filter((p) => sampleIds.has(p.id)).length} 筆·類別接受 ${acc}／${Object.keys(byCat).length}`;
  }
  $("#a-progress").textContent =
    `已核對 ${done}＋不一致 ${mis}·抽樣通過 ${sampled}／${scopeList.length} 筆${catLine}`;

  // 分類 chips（scope 內計數）
  const cnt = catCounts(scopeList);
  const chips = Object.entries(cnt).sort((a, b) => b[1] - a[1]);
  const chipsEl = $("#achips");
  chipsEl.innerHTML = chips
    .map(
      ([c, n]) =>
        `<button class="chip${catsOn.has(c) ? " on" : ""}" data-cat="${esc(c)}">${esc(c === "(無分類)" ? "無分類" : L.CAT_ZH[c] || c)} ${n}</button>`
    )
    .join("");

  const list = sortedList().filter(passStatus);
  const pages = Math.max(1, Math.ceil(list.length / PAGE_N));
  if (page >= pages) page = pages - 1;
  if (page < 0) page = 0;
  const slice = list.slice(page * PAGE_N, (page + 1) * PAGE_N);
  $("#a-list").innerHTML = slice.map(rowHtml).join("") || '<p class="hint">（這個過濾下沒有資料）</p>';

  const from = list.length ? page * PAGE_N + 1 : 0;
  const to = Math.min(list.length, (page + 1) * PAGE_N);
  $("#a-pager").innerHTML =
    `<button id="a-prev" ${page === 0 ? "disabled" : ""}>← 前 50</button>` +
    `<span class="hint">第 ${from}–${to}／共 ${list.length} 筆（第 ${page + 1}/${pages} 頁）</span>` +
    `<button id="a-next" ${page >= pages - 1 ? "disabled" : ""}>後 50 →</button>`;
}

// ---- 事件（list 用 delegation）----
$("#a-list").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const row = e.target.closest(".arow");
  const id = row.dataset.id;
  const p = places.find((x) => x.id === id);
  const act = btn.dataset.act;
  if (act === "match") {
    audit[id] = { v: "match", n: p.name_zh, at: new Date().toISOString() };
  } else if (act === "mismatch") {
    const val = row.querySelector(".a-in").value.trim();
    audit[id] = { v: "mismatch", n: val !== p.name_zh ? val : "", at: new Date().toISOString() };
  } else if (act === "clear") {
    delete audit[id];
  }
  saveAudit();
  render();
});
$("#a-list").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.classList.contains("a-in")) {
    const row = e.target.closest(".arow");
    const btn = row.querySelector('button[data-act="match"]');
    const val = e.target.value.trim();
    const p = places.find((x) => x.id === row.dataset.id);
    if (val && val !== p.name_zh) {
      audit[row.dataset.id] = { v: "mismatch", n: val, at: new Date().toISOString() };
    } else {
      audit[row.dataset.id] = { v: "match", n: p.name_zh, at: new Date().toISOString() };
    }
    saveAudit();
    render();
  }
});

$("#a-search").addEventListener("input", () => {
  q = $("#a-search").value.trim().toLowerCase();
  page = 0;
  render();
});
$("#a-mode").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-mode]");
  if (!b) return;
  modeF = b.dataset.mode;
  page = 0;
  for (const x of document.querySelectorAll("#a-mode button"))
    x.classList.toggle("on", x.dataset.mode === modeF);
  render();
});
$("#a-samplename").addEventListener("change", (e) => {
  const v = parseInt(e.target.value, 10);
  if (!isNaN(v) && v >= 1) sampleN = v;
  e.target.value = sampleN;
  page = 0;
  render();
});
$("#a-seed").addEventListener("change", (e) => {
  const v = parseInt(e.target.value, 10);
  if (!isNaN(v)) seed = v;
  e.target.value = seed;
  page = 0;
  render();
});
$("#a-status").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-st]");
  if (!b) return;
  statusF = b.dataset.st;
  page = 0;
  for (const x of document.querySelectorAll("#a-status button"))
    x.classList.toggle("on", x.dataset.st === statusF);
  render();
});
$("#a-scope").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-scope]");
  if (!b) return;
  scopeF = b.dataset.scope;
  catsOn.clear();
  page = 0;
  for (const x of document.querySelectorAll("#a-scope button"))
    x.classList.toggle("on", x.dataset.scope === scopeF);
  render();
});
$("#achips").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-cat]");
  if (!b) return;
  const c = b.dataset.cat;
  if (catsOn.has(c)) catsOn.delete(c);
  else catsOn.add(c);
  page = 0;
  render();
});
$("#a-pager").addEventListener("click", (e) => {
  if (e.target.id === "a-prev") page -= 1;
  if (e.target.id === "a-next") page += 1;
  render();
  scrollTo({ top: 0, behavior: "smooth" });
});

// ---- 匯出／匯入（同主站登記代碼格式：base64(JSON)＋djb2）----
function djb2(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h;
}
$("#a-export").addEventListener("click", () => {
  const snap = { kind: "audit", v: 1, at: new Date().toISOString(), results: audit };
  snap.checksum = djb2(JSON.stringify(snap.results));
  const code = btoa(unescape(encodeURIComponent(JSON.stringify(snap))));
  $("#a-out").value = code;
  navigator.clipboard.writeText(code).then(
    () => alert("已複製到剪貼簿（也顯示在框裡）"),
    () => alert("複製失敗，請手動選取框裡代碼複製")
  );
});
$("#a-import").addEventListener("click", () => {
  const code = $("#a-in").value.trim();
  if (!code) return;
  let snap;
  try {
    snap = JSON.parse(decodeURIComponent(escape(atob(code))));
  } catch {
    alert("匯入失敗：代碼不是有效 base64／JSON");
    return;
  }
  if (snap.kind !== "audit" || !snap.results) {
    alert("匯入失敗：這不是核對結果代碼（kind≠audit）");
    return;
  }
  if (djb2(JSON.stringify(snap.results)) !== snap.checksum) {
    alert("匯入失敗：checksum 不符（代碼被截斷或改過）");
    return;
  }
  // 彙整：逐 key 以「at 較新者勝」
  let merged = 0;
  for (const [id, r] of Object.entries(snap.results)) {
    const cur = audit[id];
    if (!cur || (r.at || "") > (cur.at || "")) {
      audit[id] = r;
      merged++;
    }
  }
  saveAudit();
  render();
  alert(`匯入完成：更新 ${merged} 筆`);
});

// ---- 載入 ----
Promise.all([
  fetch(CFG.dataUrl).then((r) => r.json()),
  fetch(CFG.tagsZhUrl).then((r) => r.json()).catch(() => ({})),
])
  .then(([d, tz]) => {
    places = (d.places || []).filter((p) => p.x != null);
    TAGS_ZH = tz || {};
    // 地區下拉：依筆數降序（所有具名點，不分 scope）
    const ac = {};
    for (const p of places) {
      if (p.unnamed || p.name_zh == null) continue;
      const k = p.area_zh || "";
      ac[k] = (ac[k] || 0) + 1;
    }
    const sel = document.getElementById("a-area");
    sel.innerHTML =
      `<option value="">全部地區（${Object.values(ac).reduce((a, b) => a + b, 0)}）</option>` +
      Object.entries(ac)
        .sort((a, b) => b[1] - a[1])
        .map(([k, n]) => `<option value="${esc(k)}">${esc(k || "（無地區）")}（${n}）</option>`)
        .join("");
    sel.addEventListener("change", () => {
      areaF = sel.value;
      page = 0;
      render();
    });
    // 初始段控件 on 態
    for (const x of document.querySelectorAll("#a-status button"))
      x.classList.toggle("on", x.dataset.st === statusF);
    for (const x of document.querySelectorAll("#a-scope button"))
      x.classList.toggle("on", x.dataset.scope === scopeF);
    for (const x of document.querySelectorAll("#a-mode button"))
      x.classList.toggle("on", x.dataset.mode === modeF);
    render();
  })
  .catch((e) => {
    document.body.insertAdjacentHTML("beforeend", "<p>資料載入失敗：" + esc(e) + "</p>");
  });
