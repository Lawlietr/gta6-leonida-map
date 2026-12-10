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
  function t(key) {
    const hit = dict[cur] && dict[cur][key];
    if (hit != null) return hit;
    const zh = dict.zh && dict.zh[key];
    return zh != null ? zh : key;
  }
  return { getLang, getManual, setManual, addDict, t };
})();
