// 人生格子：一格一周，一行一年
const LIFE_YEARS = 90;
const WEEKS = 52;
const DAY = 864e5;
const KEY = "life-in-weeks:v1";
const MS_COLORS = ["#6f9e6a", "#5b8fb9", "#b67fc9", "#e8a93a", "#4a3a2c"];
// 白天：米黄纸 + 赤陶色；夜晚：深蓝纸 + 台灯暖黄
const THEMES = {
  day: {
    paper: "#f7f0e1", ink: "#4a3a2c", soft: "#8a7560", line: "#b9a17f",
    future: "#c9b38f", pencil: "#5a4636", pencilAlpha: 0.38, wash: 1, now: "#d9483b",
    pastFrom: "#f3b383", pastTo: "#c75b3b", pastLight: "#fff3df", pastDark: "#8f3b26",
    glow: ["rgba(255,214,160,.5)", "rgba(255,214,160,0)"],
    noise: ["rgba(120,90,60,.07)", "rgba(255,255,255,.25)"],
    highlight: "rgba(224,122,79,.32)", labelBg: "rgba(250,245,233,.92)",
  },
  night: {
    paper: "#1f2942", ink: "#f1e6cf", soft: "#a8b2c8", line: "#56648a",
    future: "#4b5880", pencil: "#7a5528", pencilAlpha: 0.3, wash: 1.18, now: "#ff8a65",
    pastFrom: "#ffe2a0", pastTo: "#e89a45", pastLight: "#fff6dc", pastDark: "#b8702e",
    glow: ["rgba(255,196,110,.22)", "rgba(255,196,110,0)"],
    noise: ["rgba(0,0,0,.12)", "rgba(255,240,210,.05)"],
    highlight: "rgba(255,196,110,.28)", labelBg: "rgba(31,41,66,.92)",
  },
};
let T = THEMES.day;

const $ = (s) => document.querySelector(s);

// ---------- 存储 ----------
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.milestones)) return s;
  } catch {}
  return { birth: null, milestones: [] };
}
const state = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(state));

// ---------- 日期工具 ----------
function parseDate(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
const fmt = (d) => `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`;
function addYears(d, n) {
  const r = new Date(d);
  r.setFullYear(d.getFullYear() + n);
  return r;
}
// 某个日期落在第几行（岁）第几列（周）
function cellOf(birth, date) {
  let age = date.getFullYear() - birth.getFullYear();
  if (addYears(birth, age) > date) age--;
  const col = Math.min(WEEKS - 1, Math.floor((date - addYears(birth, age)) / (7 * DAY)));
  return { row: age, col };
}
function cellStart(birth, row, col) {
  const d = addYears(birth, row);
  d.setDate(d.getDate() + col * 7);
  return d;
}

// ---------- 进度条 ----------
const DECIMALS = { day: 3, week: 4, month: 5, year: 6 };
const bars = [...document.querySelectorAll(".bar-row")].map((el) => ({
  unit: el.dataset.unit,
  fill: el.querySelector(".bar-fill"),
  pct: el.querySelector(".bar-pct"),
}));
function ranges(now) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const dow = (now.getDay() + 6) % 7; // 周一开始
  return {
    day: [new Date(y, m, d), new Date(y, m, d + 1)],
    week: [new Date(y, m, d - dow), new Date(y, m, d - dow + 7)],
    month: [new Date(y, m, 1), new Date(y, m + 1, 1)],
    year: [new Date(y, 0, 1), new Date(y + 1, 0, 1)],
  };
}

function tickBars() {
  const now = new Date();
  const r = ranges(now);
  for (const b of bars) {
    const [s, e] = r[b.unit];
    const p = ((now - s) / (e - s)) * 100;
    b.fill.style.width = p + "%";
    b.pct.textContent = p.toFixed(DECIMALS[b.unit]) + "%";
  }
  requestAnimationFrame(tickBars);
}

// ---------- 小文案 ----------
function notes() {
  const now = new Date();
  const y = now.getFullYear();
  const list = [];

  let weekends = 0;
  for (let d = new Date(y, now.getMonth(), now.getDate() + 1); d.getFullYear() === y; d.setDate(d.getDate() + 1)) {
    if (d.getDay() === 6) weekends++;
  }
  list.push(`${y} 年还剩 <b>${weekends}</b> 个周末`);

  const left = new Date(y, now.getMonth(), now.getDate() + 1) - now;
  const h = Math.floor(left / 36e5), mi = Math.floor((left % 36e5) / 6e4);
  list.push(`今天还剩 <b>${h}</b> 小时 <b>${mi}</b> 分钟`);

  const passed = Math.floor((now - new Date(y, 0, 1)) / DAY) + 1;
  list.push(`今年你已经过了 <b>${passed}</b> 天`);

  if (state.birth) {
    const birth = parseDate(state.birth);
    const { row } = cellOf(birth, now);
    const next = addYears(birth, row + 1);
    const days = Math.ceil((next - now) / DAY);
    list.push(`离下一个生日还有 <b>${days}</b> 天`);
    list.push(`你已经看过大约 <b>${Math.floor((now - birth) / DAY)}</b> 次日出`);
  }
  return list;
}
let noteIdx = 0;
function showNote() {
  const list = notes();
  const el = $("#note");
  el.innerHTML = list[noteIdx % list.length];
}
function rotateNote() {
  noteIdx++;
  showNote();
}

// ---------- 手绘格子 ----------
function rand(seed) {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function roughRect(g, x, y, s, seed, jit = 0.07) {
  const j = s * jit;
  const r = (k) => (rand(seed * 11 + k) - 0.5) * 2 * j;
  g.beginPath();
  g.moveTo(x + r(1), y + r(2));
  g.lineTo(x + s + r(3), y + r(4));
  g.lineTo(x + s + r(5), y + s + r(6));
  g.lineTo(x + r(7), y + s + r(8));
  g.closePath();
}

// 颜色工具
function hexRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",")})`;
}
// 走过的周：童年偏桃色，越往后越深的赤陶色，每格再随机深浅
function pastColor(row, seed) {
  const base = mix(T.pastFrom, T.pastTo, Math.min(1, row / 55));
  const t = rand(seed + 77);
  if (t < 0.25) return mixRgb(base, T.pastLight, 0.22);
  if (t > 0.85) return mixRgb(base, T.pastDark, 0.18);
  return base;
}
function mixRgb(rgb, hex, t) {
  const A = rgb.match(/\d+/g).map(Number), B = hexRgb(hex);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",")})`;
}

// 水彩：一层淡底色 + 一小块颜料沉积
function wash(g, x, y, s, seed, color) {
  g.fillStyle = color;
  g.globalAlpha = Math.min(1, (0.6 + rand(seed + 1) * 0.25) * T.wash);
  roughRect(g, x - s * 0.04, y - s * 0.04, s * 1.08, seed + 3, 0.12);
  g.fill();
  g.globalAlpha = 0.28;
  const ox = rand(seed + 5) * s * 0.3, oy = rand(seed + 6) * s * 0.3;
  roughRect(g, x + ox, y + oy, s * 0.62, seed + 7, 0.15);
  g.fill();
}

// 铅笔线：两遍轻描，略微错开
function pencil(g, x, y, s, seed, color, alpha, lw) {
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.globalAlpha = alpha;
  roughRect(g, x, y, s, seed + 11, 0.06);
  g.stroke();
  g.globalAlpha = alpha * 0.6;
  roughRect(g, x, y, s, seed + 13, 0.09);
  g.stroke();
}

// 手绘圈：绕两圈的歪椭圆
function scribbleCircle(g, cx, cy, r, seed) {
  g.beginPath();
  const turns = 1.85, steps = 60;
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * turns * Math.PI * 2;
    const rr = r * (1 + (rand(seed + i) - 0.5) * 0.12 + i / steps * 0.1);
    const px = cx + Math.cos(a) * rr * 1.15, py = cy + Math.sin(a) * rr;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  }
  g.stroke();
}

// 格子布局：左侧留年龄刻度，每十年多一点空隙
function makeLayout(width, cellSize, gap, labelW) {
  const cell = cellSize ?? Math.max(3, (width - labelW - gap * (WEEKS - 1)) / WEEKS);
  const decadeGap = Math.max(4, cell * 0.7);
  const height = LIFE_YEARS * (cell + gap) + Math.floor((LIFE_YEARS - 1) / 10) * decadeGap;
  return { cell, gap, labelW, decadeGap, width, height };
}
const cellXY = (L, row, col) => ({
  x: L.labelW + col * (L.cell + L.gap),
  y: row * (L.cell + L.gap) + Math.floor(row / 10) * L.decadeGap,
});
function milestoneMap(birth) {
  const map = new Map();
  for (const m of state.milestones) {
    const d = parseDate(m.date);
    if (d < birth) continue;
    const { row, col } = cellOf(birth, d);
    if (row < LIFE_YEARS) map.set(`${row},${col}`, { ...m });
  }
  return map;
}

function gridInfo() {
  const birth = state.birth ? parseDate(state.birth) : null;
  const now = birth ? cellOf(birth, new Date()) : { row: -1, col: -1 };
  return {
    now,
    nowIdx: birth ? Math.min(LIFE_YEARS * WEEKS, now.row * WEEKS + now.col) : 0,
    ms: birth ? milestoneMap(birth) : new Map(),
  };
}

// 画一格：past 表示按"走过的周"上色
function drawCell(g, L, row, col, past, ms) {
  const { x, y } = cellXY(L, row, col);
  const seed = row * WEEKS + col;
  const lw = Math.max(0.6, L.cell / 12);
  const m = ms.get(`${row},${col}`);
  if (m && (past || !m.isPast)) {
    wash(g, x, y, L.cell, seed, m.color);
    pencil(g, x, y, L.cell, seed, T.ink, 0.7, lw * 1.2);
  } else if (past) {
    wash(g, x, y, L.cell, seed, pastColor(row, seed));
    pencil(g, x, y, L.cell, seed, T.pencil, T.pencilAlpha, lw);
  } else {
    pencil(g, x, y, L.cell, seed, T.future, 0.75, lw * 0.9);
  }
  g.globalAlpha = 1;
}

function drawNowMark(g, L, now) {
  if (now.row < 0 || now.row >= LIFE_YEARS) return;
  const { x, y } = cellXY(L, now.row, now.col);
  wash(g, x, y, L.cell, 4242, T.now);
  g.strokeStyle = T.now;
  g.lineWidth = Math.max(1.2, L.cell / 7);
  g.globalAlpha = 0.85;
  scribbleCircle(g, x + L.cell / 2, y + L.cell / 2, L.cell * 1.15, 42);
  g.globalAlpha = 1;
}

function withGrid(g, ox, oy, fn) {
  g.save();
  g.translate(ox, oy);
  g.lineJoin = "round";
  g.lineCap = "round";
  fn();
  g.restore();
}

// 把整张格子画到任意 canvas 上（页面和分享卡片共用）
// reveal：前多少格已经"晕开"，用于入场动画
function drawGrid(g, L, ox, oy, labelFont, reveal = Infinity) {
  const info = gridInfo();
  for (const [, m] of info.ms) m.isPast = true;
  withGrid(g, ox, oy, () => {
    for (let row = 0; row < LIFE_YEARS; row++) {
      if (row % 10 === 0 && L.labelW > 0) {
        const { y } = cellXY(L, row, 0);
        g.fillStyle = T.soft;
        g.font = labelFont;
        g.textAlign = "right";
        g.textBaseline = "middle";
        g.fillText(String(row), L.labelW - 6, y + L.cell / 2);
      }
      for (let col = 0; col < WEEKS; col++) {
        const idx = row * WEEKS + col;
        const isPast = idx < info.nowIdx;
        const m = info.ms.get(`${row},${col}`);
        if (m) m.isPast = isPast;
        drawCell(g, L, row, col, isPast && idx < reveal, info.ms);
      }
    }
    if (reveal >= info.nowIdx) drawNowMark(g, L, info.now);
  });
  return info;
}

// 只补画 [from, to) 这几格，动画每帧用
function revealCells(g, L, from, to, info) {
  withGrid(g, 0, 0, () => {
    for (let i = from; i < to; i++) drawCell(g, L, Math.floor(i / WEEKS), i % WEEKS, true, info.ms);
    if (to >= info.nowIdx) drawNowMark(g, L, info.now);
  });
}

// ---------- 页面上的格子 ----------
const canvas = $("#grid");
const ctx = canvas.getContext("2d");
const wrap = $("#gridWrap");
const nowDot = $("#nowDot");
const tip = $("#tip");
const here = $("#here");
let L = null;

let revealed = state.birth ? 0 : Infinity; // 入场动画进行到第几格
let animId = 0;

function renderGrid() {
  const w = wrap.clientWidth;
  const small = w < 500;
  L = makeLayout(w, null, small ? 1 : 2, small ? 20 : 28);
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(L.height * dpr);
  canvas.style.height = L.height + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, L.height);
  const font = `${small ? 13 : 16}px Caveat, "LXGW WenKai Screen", cursive`;
  const info = drawGrid(ctx, L, 0, 0, font, revealed);
  placeNowMarks(info, revealed >= info.nowIdx);
  return info;
}

function placeNowMarks(info, visible) {
  const { now } = info;
  if (visible && now.row >= 0 && now.row < LIFE_YEARS) {
    const { x, y } = cellXY(L, now.row, now.col);
    Object.assign(nowDot.style, {
      left: x + "px", top: y + "px", width: L.cell + "px", height: L.cell + "px",
    });
    nowDot.hidden = false;
    // "你在这里"标注：放在空间更大、放得下的那一侧
    here.hidden = false;
    const need = here.offsetWidth + L.cell * 2.6;
    const right = x + need <= L.width || (x < L.width / 2 && x - need < 0);
    here.classList.toggle("flip", !right);
    here.style.top = y + L.cell / 2 + "px";
    here.style.left = (right ? x + L.cell * 2.6 : x - L.cell * 1.6) + "px";
  } else {
    nowDot.hidden = true;
    here.hidden = true;
  }
}

// 入场动画：走过的格子从第 0 周开始一格格晕开
function playReveal() {
  const id = ++animId;
  if (!state.birth || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    revealed = Infinity;
    renderGrid();
    return;
  }
  revealed = 0;
  const info = renderGrid();
  const total = info.nowIdx;
  const dur = Math.min(2600, 900 + total * 0.6);
  const t0 = performance.now();
  const step = (t) => {
    if (id !== animId) return;
    const p = Math.min(1, (t - t0) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    const next = p >= 1 ? total : Math.floor(total * eased);
    if (next > revealed) {
      revealCells(ctx, L, revealed, next, info);
      revealed = next;
    }
    if (p < 1) requestAnimationFrame(step);
    else {
      revealed = Infinity;
      placeNowMarks(info, true);
      here.classList.remove("pop");
      void here.offsetWidth;
      here.classList.add("pop");
    }
  };
  requestAnimationFrame(step);
}

function hitTest(px, py) {
  const col = Math.floor((px - L.labelW) / (L.cell + L.gap));
  if (col < 0 || col >= WEEKS) return null;
  for (let row = 0; row < LIFE_YEARS; row++) {
    const { y } = cellXY(L, row, 0);
    if (py >= y && py < y + L.cell + L.gap) return { row, col };
  }
  return null;
}

function showTip(e) {
  if (!state.birth || !L) return;
  const rect = canvas.getBoundingClientRect();
  const hit = hitTest(e.clientX - rect.left, e.clientY - rect.top);
  if (!hit) { tip.hidden = true; return; }
  const birth = parseDate(state.birth);
  const start = cellStart(birth, hit.row, hit.col);
  const m = milestoneMap(birth).get(`${hit.row},${hit.col}`);
  tip.innerHTML = `${hit.row} 岁 · 第 ${hit.col + 1} 周 · ${fmt(start)}` +
    (m ? `<br>★ ${escapeHtml(m.label)}` : "");
  const { x, y } = cellXY(L, hit.row, hit.col);
  tip.style.left = Math.min(Math.max(x + L.cell / 2, 90), L.width - 90) + "px";
  tip.style.top = y + "px";
  tip.hidden = false;
}
canvas.addEventListener("mousemove", showTip);
canvas.addEventListener("click", showTip);
canvas.addEventListener("mouseleave", () => (tip.hidden = true));

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
// ---------- 统计 ----------
function lifeStats() {
  if (!state.birth) return null;
  const { row, col } = cellOf(parseDate(state.birth), new Date());
  const total = LIFE_YEARS * WEEKS;
  const lived = Math.min(total, Math.max(0, row * WEEKS + col));
  return { lived, left: total - lived, pct: (lived / total) * 100 };
}
function renderStats() {
  const s = lifeStats();
  $("#stats").innerHTML = s
    ? `你已经走过 <b>${s.lived}</b> 周，大约 <b>${s.pct.toFixed(1)}%</b>，前面还有 <b>${s.left}</b> 格。`
    : "先告诉我你的生日吧。";
}

// ---------- 人生节点 ----------
let pickedColor = MS_COLORS[0];
function renderColors() {
  const box = $("#msColors");
  box.innerHTML = "";
  for (const c of MS_COLORS) {
    const b = document.createElement("button");
    b.type = "button";
    b.style.background = c;
    b.setAttribute("role", "radio");
    b.setAttribute("aria-label", c);
    b.setAttribute("aria-checked", String(c === pickedColor));
    b.onclick = () => { pickedColor = c; renderColors(); };
    box.appendChild(b);
  }
}

function renderMilestones() {
  const ul = $("#msList");
  ul.innerHTML = "";
  if (!state.milestones.length) {
    ul.innerHTML = `<li class="ms-empty">还没有记号。毕业、搬家、遇见某个人……都可以写下来。</li>`;
    return;
  }
  state.milestones.forEach((m, i) => {
    const li = document.createElement("li");
    li.innerHTML = `<i class="sw" style="background:${m.color}"></i>
      <span class="date">${fmt(parseDate(m.date))}</span>
      <span class="label">${escapeHtml(m.label)}</span>
      <button class="del" type="button" aria-label="删除">×</button>`;
    li.querySelector(".del").onclick = () => {
      state.milestones.splice(i, 1);
      save();
      renderAll();
    };
    ul.appendChild(li);
  });
}

$("#msForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const date = $("#msDate").value;
  const label = $("#msLabel").value.trim();
  if (!date || !label) return;
  state.milestones.push({ date, label, color: pickedColor });
  state.milestones.sort((a, b) => a.date.localeCompare(b.date));
  save();
  $("#msLabel").value = "";
  renderAll();
});

// ---------- 生日 ----------
const dialog = $("#birthDialog");
function askBirth() {
  const today = new Date();
  $("#birthInput").max = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  $("#birthInput").value = state.birth || "";
  dialog.showModal();
}
$("#birthForm").addEventListener("submit", () => {
  const v = $("#birthInput").value;
  if (!v) return;
  state.birth = v;
  save();
  renderAll();
  playReveal();
  showNote();
});
$("#editBirth").addEventListener("click", askBirth);
// ---------- 卡片上的手绘元素 ----------
function wobblyRect(g, x, y, w, h, seed) {
  const pts = [];
  const edge = (x1, y1, x2, y2, k) => {
    const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 60));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      pts.push([x1 + (x2 - x1) * t + (rand(seed * 97 + k * 31 + i) - 0.5) * 3,
                y1 + (y2 - y1) * t + (rand(seed * 89 + k * 37 + i) - 0.5) * 3]);
    }
  };
  edge(x, y, x + w, y, 1); edge(x + w, y, x + w, y + h, 2);
  edge(x + w, y + h, x, y + h, 3); edge(x, y + h, x, y, 4);
  g.beginPath();
  pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.closePath();
}

function tape(g, cx, cy, w, h, angle, color) {
  g.save();
  g.translate(cx, cy);
  g.rotate(angle);
  g.beginPath();
  g.moveTo(-w / 2, -h / 2);
  for (let i = 0; i <= 4; i++) g.lineTo(w / 2 + (i % 2 ? -5 : 0), -h / 2 + (h * i) / 4);
  for (let i = 4; i >= 0; i--) g.lineTo(-w / 2 + (i % 2 ? 5 : 0), -h / 2 + (h * i) / 4);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.clip();
  g.fillStyle = "rgba(255,255,255,.3)";
  for (let x = -w / 2; x < w / 2; x += 14) g.fillRect(x, -h / 2, 7, h);
  g.restore();
}

function drawSun(g, cx, cy, r) {
  g.save();
  g.lineCap = "round";
  g.strokeStyle = T.ink;
  g.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r * 1.35, cy + Math.sin(a) * r * 1.35);
    g.lineTo(cx + Math.cos(a) * r * 1.85, cy + Math.sin(a) * r * 1.85);
    g.stroke();
  }
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fillStyle = "#f6c35b";
  g.fill();
  g.stroke();
  g.lineWidth = 2.4;
  g.beginPath();
  g.arc(cx - r * 0.35, cy - r * 0.05, r * 0.14, Math.PI, 0);
  g.moveTo(cx + r * 0.21, cy - r * 0.05);
  g.arc(cx + r * 0.35, cy - r * 0.05, r * 0.14, Math.PI, 0);
  g.moveTo(cx - r * 0.3, cy + r * 0.3);
  g.quadraticCurveTo(cx, cy + r * 0.55, cx + r * 0.3, cy + r * 0.3);
  g.stroke();
  g.restore();
}

function drawMoon(g, cx, cy, r) {
  g.save();
  g.lineJoin = "round";
  g.lineCap = "round";
  g.beginPath();
  g.arc(cx, cy, r * 1.25, Math.PI * 0.32, Math.PI * 1.68);
  g.arc(cx + r * 0.55, cy - r * 0.15, r * 0.95, Math.PI * 1.45, Math.PI * 0.6, true);
  g.closePath();
  g.fillStyle = "#ffe2a0";
  g.fill();
  g.strokeStyle = "#2a2216";
  g.lineWidth = 3;
  g.stroke();
  g.lineWidth = 2.4;
  g.beginPath();
  g.arc(cx - r * 0.55, cy + r * 0.05, r * 0.13, 0, Math.PI);
  g.stroke();
  g.beginPath();
  g.arc(cx - r * 0.2, cy + r * 0.45, r * 0.2, 0.1, Math.PI - 0.1);
  g.stroke();
  g.restore();
}

function star(g, cx, cy, r, fill) {
  g.save();
  g.beginPath();
  g.moveTo(cx, cy - r);
  g.quadraticCurveTo(cx + r * 0.12, cy - r * 0.12, cx + r, cy);
  g.quadraticCurveTo(cx + r * 0.12, cy + r * 0.12, cx, cy + r);
  g.quadraticCurveTo(cx - r * 0.12, cy + r * 0.12, cx - r, cy);
  g.quadraticCurveTo(cx - r * 0.12, cy - r * 0.12, cx, cy - r);
  g.fillStyle = fill;
  g.fill();
  g.strokeStyle = T.ink;
  g.lineWidth = 2;
  g.lineJoin = "round";
  g.stroke();
  g.restore();
}

function squiggle(g, x, y, w, seed) {
  g.save();
  g.strokeStyle = T.line;
  g.lineWidth = 2.5;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x, y);
  for (let i = 1; i <= 12; i++) {
    const px = x + (w * i) / 12;
    g.quadraticCurveTo(px - w / 24, y + (i % 2 ? -6 : 6) + (rand(seed * 13 + i) - 0.5) * 3, px, y);
  }
  g.stroke();
  g.restore();
}

function drawSprout(g, cx, by, k) {
  g.save();
  g.translate(cx, by);
  g.scale(k * 1.6, k * 1.6);
  g.strokeStyle = T.ink;
  g.lineWidth = 2.2;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -22); g.stroke();
  g.beginPath(); g.moveTo(0, -18); g.quadraticCurveTo(-16, -18, -18, -32); g.quadraticCurveTo(-2, -32, 0, -18);
  g.fillStyle = "#9cc58f"; g.fill(); g.stroke();
  g.beginPath(); g.moveTo(0, -22); g.quadraticCurveTo(2, -34, 18, -34); g.quadraticCurveTo(16, -22, 0, -22);
  g.fillStyle = "#b9d9a8"; g.fill(); g.stroke();
  g.strokeStyle = T.soft; g.beginPath(); g.moveTo(-10, 0); g.lineTo(10, 0); g.stroke();
  g.restore();
}

// ---------- 分享卡片 ----------
async function saveCard() {
  if (!state.birth) { askBirth(); return; }
  await document.fonts.ready;
  const W = 1200, H = 1600;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  const hand = `"LXGW WenKai Screen", KaiTi, serif`;
  const num = `Caveat, ${hand}`;
  const SOFT = T.soft, RED = T.now;

  // 纸张：底色、暖光、细小纸纹
  g.fillStyle = T.paper;
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(220, 160, 40, 220, 160, 1000);
  glow.addColorStop(0, T.glow[0]);
  glow.addColorStop(1, T.glow[1]);
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = rand(i * 3 + 3) > 0.5 ? T.noise[0] : T.noise[1];
    g.fillRect(rand(i * 3 + 1) * W, rand(i * 3 + 2) * H, 1.6, 1.6);
  }

  // 铅笔边框（描两遍）
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = T.ink;
  for (const [lw, a, k] of [[3, 0.9, 1], [1.4, 0.4, 9]]) {
    g.lineWidth = lw;
    g.globalAlpha = a;
    wobblyRect(g, 46, 46, W - 92, H - 92, k);
    g.stroke();
  }
  g.globalAlpha = 1;
  tape(g, 120, 46, 150, 38, -0.07, "rgba(240,180,110,.6)");
  tape(g, W - 210, 50, 140, 36, 0.06, "rgba(140,190,160,.6)");

  const s = lifeStats();
  const nowCell = cellOf(parseDate(state.birth), new Date());

  // 标题 + 荧光笔底纹
  g.save();
  g.translate(96, 150);
  g.rotate(-0.02);
  g.fillStyle = T.highlight;
  wobblyRect(g, -8, 0, 470, 26, 3);
  g.fill();
  g.restore();
  g.fillStyle = T.ink;
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  g.font = `bold 78px ${hand}`;
  g.fillText("我的人生格子", 96, 168);
  g.fillStyle = SOFT;
  g.font = `30px ${hand}`;
  g.fillText("一格是一周，一行是一年。", 100, 222);
  if (appliedMode === "night") {
    drawMoon(g, 1035, 165, 34);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(255,233,184,${0.25 + rand(i + 500) * 0.6})`;
      g.beginPath();
      g.arc(70 + rand(i + 600) * (W - 140), 70 + rand(i + 700) * (H - 140), 1 + rand(i + 800) * 1.6, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    drawSun(g, 1035, 165, 34);
  }
  star(g, 905, 120, 16, "#ffe3b8");
  star(g, 945, 205, 10, "#e07a4f");

  // 格子
  const cardL = makeLayout(0, 11, 2, 38);
  const gx = 90, gy = 270;
  drawGrid(g, cardL, gx, gy, `22px ${num}`);
  if (nowCell.row < LIFE_YEARS) {
    const { x, y } = cellXY(cardL, nowCell.row, nowCell.col);
    const right = nowCell.col < WEEKS / 2;
    g.fillStyle = RED;
    g.font = `24px ${hand}`;
    g.textAlign = right ? "left" : "right";
    g.textBaseline = "middle";
    const text = right ? "← 你在这里" : "你在这里 →";
    const tx = gx + x + (right ? 30 : -20), ty = gy + y + 6;
    const tw = g.measureText(text).width;
    g.fillStyle = T.labelBg;
    g.fillRect(right ? tx - 6 : tx - tw - 6, ty - 17, tw + 12, 34);
    g.fillStyle = RED;
    g.fillText(text, tx, ty);
  }

  // 右栏
  const rx = 860;
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  g.fillStyle = SOFT;
  g.font = `30px ${hand}`;
  g.fillText("已经走过", rx, 330);
  g.fillStyle = RED;
  g.font = `bold 120px ${num}`;
  g.fillText(`${s.pct.toFixed(1)}%`, rx - 4, 445);
  g.fillStyle = T.ink;
  g.font = `34px ${hand}`;
  g.fillText(`${s.lived} 周 · ${nowCell.row} 岁`, rx, 500);
  squiggle(g, rx, 548, 250, 1);

  g.fillStyle = SOFT;
  g.font = `30px ${hand}`;
  g.fillText("前面还有", rx, 610);
  g.fillStyle = T.ink;
  g.font = `bold 100px ${num}`;
  g.fillText(String(s.left), rx - 4, 705);
  g.fillStyle = SOFT;
  g.font = `30px ${hand}`;
  g.fillText("格空白", rx, 750);
  squiggle(g, rx, 798, 250, 2);

  g.fillStyle = T.ink;
  g.font = `32px ${hand}`;
  star(g, rx + 12, 850, 11, "#f6c35b");
  g.fillStyle = T.ink;
  g.fillText("记号", rx + 34, 862);
  const list = state.milestones.slice(-8);
  if (!list.length) {
    g.fillStyle = SOFT;
    g.font = `26px ${hand}`;
    g.fillText("还没有记号", rx, 915);
  }
  list.forEach((m, i) => {
    const y = 915 + i * 50;
    g.fillStyle = m.color;
    g.globalAlpha = 0.85;
    roughRect(g, rx, y - 20, 20, i + 5, 0.15);
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = T.ink;
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = SOFT;
    g.font = `28px ${num}`;
    g.fillText(m.date.slice(0, 4), rx + 32, y);
    g.fillStyle = T.ink;
    g.font = `26px ${hand}`;
    const label = m.label.length > 7 ? m.label.slice(0, 6) + "…" : m.label;
    g.fillText(label, rx + 96, y);
  });

  const quotes = [["剩下的格子，", "慢慢填。"], ["每一格，", "都是新的一周。"], ["今天这一格，", "也很重要。"]];
  const q = quotes[Math.floor(Math.random() * quotes.length)];
  g.fillStyle = T.ink;
  g.font = `34px ${hand}`;
  g.fillText(q[0], rx, 1385);
  g.fillText(q[1], rx, 1430);
  drawSprout(g, 1090, 1515, 1);
  g.fillStyle = SOFT;
  g.font = `28px ${num}`;
  g.fillText(fmt(new Date()), rx, 1500);

  c.toBlob((blob) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "我的人生格子.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
}
$("#saveCard").addEventListener("click", saveCard);

// ---------- 白天 / 夜晚 ----------
const THEME_KEY = "life-in-weeks:theme";
const isNightHour = (d = new Date()) => d.getHours() >= 19 || d.getHours() < 6;
function currentMode() {
  const pref = localStorage.getItem(THEME_KEY);
  return pref === "day" || pref === "night" ? pref : isNightHour() ? "night" : "day";
}
let appliedMode = null;
function applyTheme(redraw = true) {
  const mode = currentMode();
  if (mode === appliedMode) return;
  appliedMode = mode;
  T = THEMES[mode];
  document.body.classList.toggle("night", mode === "night");
  if (redraw) renderGrid();
}
$("#themeToggle").addEventListener("click", () => {
  const next = currentMode() === "night" ? "day" : "night";
  // 选的正好是按时间自动会得到的结果，就回到自动模式
  if ((next === "night") === isNightHour()) localStorage.removeItem(THEME_KEY);
  else localStorage.setItem(THEME_KEY, next);
  applyTheme();
});
(function makeStars() {
  const box = $("#nightStars");
  for (let i = 0; i < 45; i++) {
    const s = document.createElement("i");
    s.style.left = rand(i * 5 + 1) * 100 + "%";
    s.style.top = rand(i * 5 + 2) * 100 + "%";
    s.style.animationDelay = rand(i * 5 + 3) * 3 + "s";
    s.style.opacity = 0.3 + rand(i * 5 + 4) * 0.7;
    box.appendChild(s);
  }
})();

// ---------- 启动 ----------
function renderAll() {
  renderStats();
  renderMilestones();
  renderGrid();
}

$("#yearLabel").textContent = `${new Date().getFullYear()}`;
applyTheme(false);
renderColors();
renderAll();
showNote();
requestAnimationFrame(tickBars);
setInterval(rotateNote, 6000);
setInterval(() => { renderStats(); applyTheme(false); renderGrid(); }, 60_000);
new ResizeObserver(() => renderGrid()).observe(wrap);
Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))]).then(playReveal);
document.fonts.ready.then(() => { if (revealed === Infinity) renderGrid(); });
if (!state.birth) askBirth();
