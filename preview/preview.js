// GTAVI-MAPS 座標核對頁：純 canvas 重繪 gtadb 的 tile 座標公式（doc/crs-and-tiles.md 三）。
// 公式來源：gtadb maps.js renderMap() 的代數化簡，見 check_crs.py。
"use strict";

const MAP_W = 32768;
const ZERO = 16384;
const TILE_PX = 256;
const MAX_Z = 5; // day tile 只取到 z5（data-strategy 九）
const OCEAN = "#3f8fa8";

const canvas = document.getElementById("map");
const ctx = canvas.getContext("2d");
const hudZoom = document.getElementById("hud-zoom");
const hudCursor = document.getElementById("hud-cursor");
const hudTile = document.getElementById("hud-tile");
const tip = document.getElementById("tip");
const info = document.getElementById("info");
const results = document.getElementById("results");
const search = document.getElementById("search");
const cbMarkers = document.getElementById("cb-markers");
const cbGrid = document.getElementById("cb-grid");
const cbUnnamed = document.getElementById("cb-unnamed");
const unnamedCount = document.getElementById("unnamed-count");

let places = [];
let view = { cx: -4000, cy: 2000, z: 1 }; // gtadb 預設視點
let selected = null;
let hover = null;
const imgCache = new Map();
let pendingRenders = 0;

function mppx(z) { return Math.pow(2, z) / 32; } // 1024*2^z/32768

function offsets() {
  const m = mppx(view.z);
  return {
    m,
    ox: canvas.clientWidth / 2 - (view.cx + ZERO) * m,
    oy: canvas.clientHeight / 2 - (ZERO - view.cy) * m,
  };
}

function worldToScreen(wx, wy) {
  const { m, ox, oy } = offsets();
  return [(wx + ZERO) * m + ox, (ZERO - wy) * m + oy];
}

function screenToWorld(sx, sy) {
  const { m, ox, oy } = offsets();
  return [(sx - ox) / m - ZERO, ZERO - (sy - oy) / m];
}

function toTile(wx, wy, z) {
  return [Math.floor((wx + ZERO) * Math.pow(2, z) / 8192),
          Math.floor((ZERO - wy) * Math.pow(2, z) / 8192)];
}

function tileImage(z, tx, ty) {
  const key = `${z},${ty},${tx}`;
  let img = imgCache.get(key);
  if (!img) {
    img = new Image();
    img.src = `tiles/day/${z}/${z},${ty},${tx}.jpg`;
    img.onload = () => { if (pendingRenders < 4) { pendingRenders++; render(); pendingRenders--; } };
    imgCache.set(key, img);
  }
  return img;
}

function render() {
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
    canvas.width = W * dpr; canvas.height = H * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { m, ox, oy } = offsets();
  ctx.fillStyle = OCEAN;
  ctx.fillRect(0, 0, W, H);

  const z = view.z;
  const x0 = Math.floor(-ox / TILE_PX), x1 = Math.ceil((W - ox) / TILE_PX);
  const y0 = Math.floor(-oy / TILE_PX), y1 = Math.ceil((H - oy) / TILE_PX);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const img = tileImage(z, tx, ty);
      if (img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, ox + tx * TILE_PX, oy + ty * TILE_PX, TILE_PX, TILE_PX);
      }
    }
  }

  if (cbGrid.checked) {
    ctx.strokeStyle = "rgba(255,255,255,.5)";
    ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.font = "11px monospace";
    ctx.lineWidth = 1;
    for (let tx = x0; tx <= x1 + 1; tx++) {
      ctx.beginPath(); ctx.moveTo(ox + tx * TILE_PX, 0); ctx.lineTo(ox + tx * TILE_PX, H); ctx.stroke();
    }
    for (let ty = y0; ty <= y1 + 1; ty++) {
      ctx.beginPath(); ctx.moveTo(0, oy + ty * TILE_PX); ctx.lineTo(W, oy + ty * TILE_PX); ctx.stroke();
    }
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        ctx.fillText(`${z},${ty},${tx}`, ox + tx * TILE_PX + 4, oy + ty * TILE_PX + 12);
      }
    }
  }

  if (cbMarkers.checked) {
    for (const p of places) {
      if (p.x == null || p.y == null) continue;
      if (p.unnamed && !cbUnnamed.checked) continue;
      const [sx, sy] = worldToScreen(p.x, p.y);
      if (sx < -8 || sy < -8 || sx > W + 8 || sy > H + 8) continue;
      const isSel = selected && selected.id === p.id;
      ctx.beginPath();
      ctx.arc(sx, sy, isSel ? 6 : (p.unnamed ? 2 : 3), 0, Math.PI * 2);
      ctx.fillStyle = isSel ? "#ffdd00" : (p.unnamed ? "#7fb2c9" : "#cc2233");
      ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = "#fff"; ctx.stroke();
    }
  }

  hudZoom.textContent = `z=${z}（一格 ${8192 / Math.pow(2, z)} m）`;
}

function updateHudCursor(sx, sy) {
  const [wx, wy] = screenToWorld(sx, sy);
  const [tx, ty] = toTile(wx, wy, view.z);
  hudCursor.textContent = `游標：X ${wx.toFixed(0)}　Y ${wy.toFixed(0)}`;
  hudTile.textContent = `tile：${view.z},${ty},${tx}`;
}

function pick(sx, sy) {
  let best = null, bestD = 100;
  for (const p of places) {
    if (p.x == null || p.y == null) continue;
    if (p.unnamed && !cbUnnamed.checked) continue;
    const [px, py] = worldToScreen(p.x, p.y);
    const d = (px - sx) ** 2 + (py - sy) ** 2;
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function showInfo(p) {
  selected = p;
  const [tx, ty] = toTile(p.x, p.y, view.z);
  info.textContent =
    `${p.id}　${p.label_en || "（未命名）"}${p.uncertain ? "（名稱未核對）" : ""}\n` +
    `地區：${p.area_en || "—"}\n` +
    `座標：X ${p.x.toFixed(0)}　Y ${p.y.toFixed(0)}\n` +
    `tile(z${view.z})：${view.z},${ty},${tx}\n` +
    `tags：${(p.tags || []).join(", ") || "—"}\n` +
    `照片：ig=${p.photo_ig ? "有" : "無"} rl=${p.photo_rl ? "有" : "無"}`;
  render();
}

canvas.addEventListener("mousedown", (e) => {
  canvas.classList.add("dragging");
  const start = [e.clientX, e.clientY];
  const moved = { dx: 0, dy: 0 };
  const onMove = (ev) => {
    const { m } = offsets();
    moved.dx += ev.movementX; moved.dy += ev.movementY;
    view.cx -= ev.movementX / m;
    view.cy += ev.movementY / m;
    render(); updateHudCursor(ev.clientX, ev.clientY);
  };
  const onUp = () => {
    canvas.classList.remove("dragging");
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("mouseup", onUp);
    if (moved.dx === 0 && moved.dy === 0) {
      const p = pick(e.clientX, e.clientY);
      if (p) showInfo(p);
    }
  };
  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
});

canvas.addEventListener("mousemove", (e) => {
  updateHudCursor(e.clientX, e.clientY);
  const p = pick(e.clientX, e.clientY);
  if (p && p !== hover) {
    hover = p;
    tip.hidden = false;
    tip.textContent = `${p.id} ${p.label_en || "（未命名）"}`;
    tip.style.left = (e.clientX + 12) + "px";
    tip.style.top = (e.clientY + 12) + "px";
  } else if (!p && hover) {
    hover = null; tip.hidden = true;
  } else if (p) {
    tip.style.left = (e.clientX + 12) + "px";
    tip.style.top = (e.clientY + 12) + "px";
  }
});

canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  const dz = e.deltaY < 0 ? 1 : -1;
  const nz = Math.max(0, Math.min(MAX_Z, view.z + dz));
  if (nz === view.z) return;
  const [wx, wy] = screenToWorld(e.clientX, e.clientY);
  const m2 = mppx(nz);
  view.cx = (canvas.clientWidth / 2 - e.clientX) / m2 + wx;
  view.cy = wy + (e.clientY - canvas.clientHeight / 2) / m2;
  view.z = nz;
  render(); updateHudCursor(e.clientX, e.clientY);
}, { passive: false });

search.addEventListener("input", () => {
  const q = search.value.trim().toLowerCase();
  results.innerHTML = "";
  if (!q) return;
  const hits = places.filter((p) => (p.label_en || "").toLowerCase().includes(q)).slice(0, 25);
  for (const p of hits) {
    const li = document.createElement("li");
    li.textContent = `${p.id} ${p.label_en}（${p.area_en || "—"}）`;
    li.onclick = () => {
      view.cx = p.x; view.cy = p.y;
      if (view.z < 4) view.z = 4;
      showInfo(p); render();
    };
    results.appendChild(li);
  }
});

cbMarkers.addEventListener("change", render);
cbGrid.addEventListener("change", render);
cbUnnamed.addEventListener("change", render);
window.addEventListener("resize", render);

fetch("data/landmarks.json").then((r) => r.json()).then((d) => {
  places = d.places || [];
  unnamedCount.textContent = `（${places.filter((p) => p.unnamed).length}）`;
  render();
});
render();