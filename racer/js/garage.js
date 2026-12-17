// Garage / car setup screen: preset cards, tabbed sliders, car drawing and "what this setup does".
import { CarPhysics } from "./physics.js";
import { COMPOUNDS, SETUP_FIELDS, SETUP_TABS, PRESETS, defaultSetup, driverPreset } from "./data.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const LS_PRESETS = "racer_presets";
const today = () => { const d = new Date(); return d.toLocaleDateString(undefined, { day: "numeric", month: "short" }); };

// ---------- estimates used by the right-hand panel ----------
export function setupMetrics(s) {
  const p = new CarPhysics(s, {});
  const m = p.mass, g = 9.81, L = 3.6, aF = 1.95, bR = L - aF, rho = 1.2;
  const grip = 2.05 * p.comp.grip;
  const muF = grip * p.mechF * p.pressF * p.camberLatF, muR = grip * p.mechR * p.pressR * p.camberLatR * 1.08;
  const lat = (kmh) => {
    const v = kmh / 3.6, q = 0.5 * rho * v * v;
    const fzF = m * g * bR / L + q * p.clF, fzR = m * g * aF / L + q * p.clR;
    return Math.min((muF * fzF) / ((m * bR) / L), (muR * fzR) / ((m * aF) / L)) / g;
  };
  // top speed: drag-limited (straight mode on) or gear-limited
  const cd = p.cdA * 0.72;
  let v = 60; for (let i = 0; i < 40; i++) v = Math.cbrt((p.power - p.rollRes * m * g * v) / (0.5 * rho * cd));
  const top = Math.min(v, p.vTop) * 3.6;
  // braking 300 -> 100 km/h with ABS-like limit per axle
  let dist = 0;
  for (let vv = 300 / 3.6; vv > 100 / 3.6; vv -= 0.25) {
    const q = 0.5 * rho * vv * vv;
    const capF = grip * (m * g * bR / L + q * p.clF) * p.pressF, capR = grip * (m * g * aF / L + q * p.clR) * p.pressR;
    const total = p.brakeP * 1.05 * (capF + capR) * p.camberLong;
    const F = Math.min(total * p.bias, capF * 0.96) + Math.min(total * (1 - p.bias), capR * 0.96) + q * p.cdA;
    dist += (vv * 0.25) / (F / m);
  }
  const wear = ((p.wearMulF + p.wearMulR) / 2) * p.comp.wear;
  return { top, fast: lat(240), slow: lat(90), brake: dist, wear };
}

const METRICS = [
  ["top", "Top speed", "km/h", 15, 1, 0],
  ["fast", "Fast corners", "g", 0.35, 1, 2],
  ["slow", "Slow corners", "g", 0.25, 1, 2],
  ["brake", "Braking 300→100", "m", 8, -1, 1],
  ["wear", "Tyre wear", "%", 40, -1, 0],
];

function summary(d) {
  const out = [];
  if (d.top > 0.8) out.push("more speed on the straights"); else if (d.top < -0.8) out.push("less speed on the straights");
  if (d.fast > 0.03) out.push("more grip in fast corners"); else if (d.fast < -0.03) out.push("less grip in fast corners");
  if (d.slow > 0.02) out.push("better in slow corners"); else if (d.slow < -0.02) out.push("slower through tight corners");
  if (d.brake < -0.6) out.push("shorter braking"); else if (d.brake > 0.6) out.push("longer braking");
  if (d.wear > 8) out.push("harder on the tyres"); else if (d.wear < -8) out.push("kinder to the tyres");
  if (!out.length) return "Very close to the balanced baseline.";
  const t = out.slice(0, 3).join(", ");
  return t[0].toUpperCase() + t.slice(1) + ".";
}

// ---------- the car drawing (side view, original line art) ----------
const CAR_SVG = `
<svg viewBox="0 0 480 124" class="carsvg" aria-label="Car drawing">
  <path class="dim" d="M8 113 H472"/>
  <g data-part="floor"><path d="M118 104 L394 104"/><path class="dash" d="M140 100 L382 100"/><path d="M128 104 v6 M380 104 v6"/></g>
  <g data-part="body">
    <path d="M36 92 L62 88 L150 78 L206 70 L224 66 L262 62 L270 44 L294 44 L302 56 L332 62 L360 66 L394 72"/>
    <path d="M52 96 L150 94 L200 98 L340 98 L394 92"/>
    <path d="M206 96 C216 80 246 74 286 76 L330 82 L352 96"/><path d="M209 86 L222 79 L225 93"/>
    <path d="M226 66 C232 52 252 49 268 58"/><path d="M231 66 L237 58"/><circle cx="249" cy="61" r="7"/>
    <path d="M271 44 L277 53"/><path d="M294 53 L362 66"/><path d="M150 84 L200 80"/>
  </g>
  <g data-part="fuel"><path class="dash" d="M262 67 H306 V95 H262 Z"/></g>
  <g data-part="gearbox"><path d="M330 72 H394 V91 H330 Z"/><path d="M342 72 V91 M356 72 V91"/></g>
  <g data-part="fw"><path d="M14 86 L30 84 L34 111 L16 111 Z"/><path d="M20 108 L82 106"/><path d="M22 102 L80 100"/><path d="M27 96 L72 95"/><path d="M56 96 L58 104"/></g>
  <g data-part="rw"><path d="M410 34 L452 30 L456 92 L414 96 Z"/><path d="M402 42 L456 36"/><path d="M404 53 L456 47"/><path d="M398 57 L392 86"/><path d="M392 89 L440 87"/></g>
  <g data-part="suspF"><path d="M100 86 L172 80"/><path d="M100 78 L166 90"/><path d="M104 73 L162 70"/></g>
  <g data-part="suspR"><path d="M372 84 L318 80"/><path d="M372 76 L320 92"/><path d="M368 70 L330 68"/></g>
  <g data-part="wheelF"><circle class="tyre" cx="100" cy="86" r="26"/><circle cx="100" cy="86" r="19"/><path d="M100 67 V105 M81 86 H119 M87 73 L113 99 M113 73 L87 99"/></g>
  <g data-part="wheelR"><circle class="tyre" cx="372" cy="84" r="28"/><circle cx="372" cy="84" r="20"/><path d="M372 64 V104 M352 84 H392 M358 70 L386 98 M386 70 L358 98"/></g>
  <g data-part="brakes"><circle cx="100" cy="86" r="10"/><circle cx="372" cy="84" r="11"/><path d="M90 78 A13 13 0 0 1 108 76"/><path d="M361 75 A14 14 0 0 1 381 73"/></g>
</svg>`;

function fmtVal(f, v) {
  const dec = f.step < 1 ? (f.step < 0.1 ? 2 : 1) : 0;
  return (+v).toFixed(dec) + (f.u || "");
}
const dfPos = (s) => 1 - ((s.frontWing + s.rearWing) - 2) / 98; // 0 = downforce, 1 = top speed

// ---------- the screen ----------
let G = null;

export function openGarageUI(opts) {
  // opts: { key, gp, setup, savedAt, driver, onDrive(s), onBack(), fromPause }
  G = { ...opts, s: { ...defaultSetup(), ...opts.setup }, tab: G?.tab || "aero", active: "my" };
  $("garTrack").textContent = opts.gp;
  $("garDriver").textContent = opts.driver.name;
  $("carSvgBox").innerHTML = CAR_SVG;
  $("btnDrive").textContent = opts.fromPause ? "Save & back to track →" : "Save & drive →";
  $("resetDrv").textContent = "Reset to " + opts.driver.name.split(" ").slice(-1)[0];
  $("btnDrive").onclick = () => G.onDrive({ ...G.s });
  $("garBack").onclick = () => G.onBack();
  $("resetDrv").onclick = () => applyPreset("drv");
  $("copyCode").onclick = copyCode;
  $("pasteCode").onclick = () => dialog("Paste a setup code", "", (v) => { const s = decode(v); if (s) { G.s = s; G.active = null; render(); toast("Setup code applied"); } else toast("That code is not valid"); });
  renderTabs(); render();
  requestAnimationFrame(() => { const r = document.querySelector("#setCards input"); r && r.focus({ preventScroll: true }); });
}

function presetList() {
  const base = defaultSetup();
  const list = [
    { id: "my", name: "My setup", sub: G.savedAt ? "Saved " + G.savedAt : "Not saved yet", v: G.setup, mine: true },
    { id: "drv", name: G.driver.name.split(" ").slice(-1)[0], sub: "Driver's choice", v: { ...base, ...driverPreset(G.driver) } },
    { id: "maxdf", name: PRESETS.maxdf.name, sub: "High-speed grip", v: { ...base, ...PRESETS.maxdf.v } },
    { id: "balanced", name: PRESETS.balanced.name, sub: "Baseline", v: base },
    { id: "lowdrag", name: PRESETS.lowdrag.name, sub: "Long straights", v: { ...base, ...PRESETS.lowdrag.v } },
  ];
  for (const [i, p] of loadPresets().entries()) list.push({ id: "c" + i, name: p.name, sub: "Saved " + p.date, v: { ...base, ...p.v }, custom: i });
  return list;
}
function loadPresets() { try { return JSON.parse(localStorage.getItem(LS_PRESETS) || "[]"); } catch (e) { return []; } }
function savePresets(l) { try { localStorage.setItem(LS_PRESETS, JSON.stringify(l)); } catch (e) {} }

function applyPreset(id) {
  const p = presetList().find((x) => x.id === id); if (!p) return;
  const comp = G.s.compound, fuel = G.s.fuel;
  G.s = { ...p.v, compound: p.mine ? p.v.compound : comp, fuel: p.mine ? p.v.fuel : fuel };
  G.active = id; render();
}

function renderPresets() {
  const row = $("presetRow");
  row.innerHTML = presetList().map((p) => `
    <button class="pcard${G.active === p.id ? " on" : ""}" data-p="${p.id}">
      <b>${esc(p.name)}</b><small>${esc(p.sub)}</small>
      <span class="dft"><i style="left:${(dfPos(p.v) * 100).toFixed(0)}%"></i></span>
      <span class="dfl"><em>Downforce</em><em>Top speed</em></span>
      ${p.custom !== undefined ? `<span class="pdel" data-del="${p.custom}" title="Delete">×</span>` : ""}
    </button>`).join("") + `<button class="pcard add" id="saveNew">+ Save as new</button>`;
  row.querySelectorAll("[data-p]").forEach((b) => (b.onclick = (e) => {
    const del = e.target.dataset.del;
    if (del !== undefined) { const l = loadPresets(); l.splice(+del, 1); savePresets(l); if (G.active === b.dataset.p) G.active = null; render(); return; }
    applyPreset(b.dataset.p);
  }));
  $("saveNew").onclick = () => dialog("Name this setup", `${G.gp} ${today()}`, (name) => {
    const l = loadPresets(); l.push({ name: name.slice(0, 24) || "My preset", v: { ...G.s }, date: today() }); savePresets(l.slice(-6));
    G.active = "c" + (Math.min(l.length, 6) - 1); render(); toast("Setup saved");
  });
}

function renderTabs() {
  $("setTabs").innerHTML = SETUP_TABS.map(([id, n]) => `<button class="stab${G.tab === id ? " on" : ""}" data-t="${id}">${n}</button>`).join("");
  $("setTabs").querySelectorAll("button").forEach((b) => (b.onclick = () => setTab(b.dataset.t)));
}
export function setTab(id, focus = true) {
  if (!G) return;
  G.tab = id; renderTabs(); render();
  if (focus) requestAnimationFrame(() => { const r = document.querySelector("#setCards input"); r && r.focus({ preventScroll: true }); });
}
export function stepTab(d) {
  if (!G) return;
  const i = SETUP_TABS.findIndex(([t]) => t === G.tab);
  setTab(SETUP_TABS[(i + d + SETUP_TABS.length) % SETUP_TABS.length][0]);
}

function render() {
  renderPresets();
  const s = G.s, fields = SETUP_FIELDS.filter((f) => f.t === G.tab);
  let html = "";
  if (G.tab === "tyres") {
    html += `<div class="scard"><div class="sh"><div><b>Tyre compound</b><p>Softer compounds grip more and wear faster.</p></div><span class="sv">${COMPOUNDS[s.compound].name}</span></div>
      <div class="tyres">${Object.entries(COMPOUNDS).map(([k, c]) => `<button class="tyre${s.compound === k ? " on" : ""}" data-c="${k}"><i style="border-color:${c.col}">${k}</i>${c.name}</button>`).join("")}</div></div>`;
  }
  for (const f of fields) {
    const pct = ((s[f.k] - f.min) / (f.max - f.min)) * 100, dpct = ((f.d - f.min) / (f.max - f.min)) * 100;
    html += `<div class="scard" data-part="${f.part}">
      <div class="sh"><div><b>${esc(f.n)}</b><p>${esc(f.hint)}</p></div><span class="sv" id="v_${f.k}">${fmtVal(f, s[f.k])}</span></div>
      <div class="sl"><div class="track"><input type="range" data-k="${f.k}" min="${f.min}" max="${f.max}" step="${f.step}" value="${s[f.k]}" style="--p:${pct}%" aria-label="${esc(f.n)}"><i class="def" style="left:${dpct}%"></i></div><span class="rng">${fmtVal(f, f.min).replace(f.u || "", "")} – ${fmtVal(f, f.max)}</span></div>
    </div>`;
  }
  $("setCards").innerHTML = html;
  $("setCards").querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { G.s.compound = b.dataset.c; G.active = null; render(); }));
  $("setCards").querySelectorAll("input[type=range]").forEach((inp) => {
    const f = SETUP_FIELDS.find((x) => x.k === inp.dataset.k);
    inp.oninput = () => {
      G.s[f.k] = +inp.value; G.active = null;
      inp.style.setProperty("--p", ((inp.value - f.min) / (f.max - f.min)) * 100 + "%");
      $("v_" + f.k).textContent = fmtVal(f, inp.value);
      renderPresets(); renderPanel();
    };
    inp.onfocus = () => highlight(f.part);
    inp.onkeydown = (e) => {
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const all = [...document.querySelectorAll("#setCards input")], i = all.indexOf(inp);
        const n = all[i + (e.key === "ArrowDown" ? 1 : -1)];
        if (n) n.focus();
      }
    };
  });
  highlight(fields[0]?.part || "body");
  renderPanel();
}

function highlight(part) {
  const tabParts = new Set(SETUP_FIELDS.filter((f) => f.t === G.tab).map((f) => f.part));
  document.querySelectorAll("#carSvgBox g[data-part]").forEach((g) => {
    g.classList.toggle("on", g.dataset.part === part);
    g.classList.toggle("tab", g.dataset.part !== part && tabParts.has(g.dataset.part));
  });
  document.querySelectorAll("#setCards .scard").forEach((c) => c.classList.toggle("focus", c.dataset.part === part && c.contains(document.activeElement)));
}

function renderPanel() {
  const m = setupMetrics(G.s), b = setupMetrics(defaultSetup());
  const d = { top: m.top - b.top, fast: m.fast - b.fast, slow: m.slow - b.slow, brake: m.brake - b.brake, wear: (m.wear / b.wear - 1) * 100 };
  $("metrics").innerHTML = METRICS.map(([k, n, u, range, good, dec]) => {
    const v = d[k], w = Math.min(50, (Math.abs(v) / range) * 50), better = v * good > 0;
    const shown = (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(dec) + " " + u;
    const cls = Math.abs(v) < Math.pow(10, -dec) / 2 ? "" : better ? "up" : "down";
    return `<div class="mrow"><span>${n}</span><span class="mbar"><i class="${cls}" style="${v >= 0 ? "left:50%" : `left:${50 - w}%`};width:${w}%"></i><em></em></span><b class="${cls}">${shown}</b></div>`;
  }).join("");
  $("summary").textContent = summary(d);
  $("limits").hidden = false;
}

// ---------- setup codes ----------
const CODE_KEYS = ["compound", ...SETUP_FIELDS.map((f) => f.k)];
function encode(s) { return "PWR1-" + btoa(CODE_KEYS.map((k) => s[k]).join(",")).replace(/=+$/, ""); }
function decode(code) {
  try {
    const raw = atob(code.trim().replace(/^PWR1-/, "")).split(",");
    if (raw.length !== CODE_KEYS.length || !COMPOUNDS[raw[0]]) return null;
    const s = { ...defaultSetup(), compound: raw[0] };
    SETUP_FIELDS.forEach((f, i) => { const v = +raw[i + 1]; if (isFinite(v)) s[f.k] = Math.max(f.min, Math.min(f.max, v)); });
    return s;
  } catch (e) { return null; }
}
async function copyCode() {
  const code = encode(G.s);
  try { await navigator.clipboard.writeText(code); toast("Setup code copied"); }
  catch (e) { dialog("Copy this setup code", code, () => {}); }
}

// ---------- small in-page dialog and toast ----------
function dialog(title, value, ok) {
  const d = $("gdlg"); d.hidden = false;
  $("gdlgT").textContent = title; const inp = $("gdlgIn"); inp.value = value; inp.focus(); inp.select();
  const close = () => { d.hidden = true; };
  $("gdlgOk").onclick = () => { close(); ok(inp.value); };
  $("gdlgCancel").onclick = close;
  inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); $("gdlgOk").click(); } if (e.key === "Escape") close(); e.stopPropagation(); };
}
let toastT;
function toast(t) { const el = $("gtoast"); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 1800); }

// Tab / Shift+Tab switch sections while the garage is open
addEventListener("keydown", (e) => {
  if (!G || $("garage").hidden || !$("gdlg").hidden) return;
  if (e.key === "Tab") { e.preventDefault(); stepTab(e.shiftKey ? -1 : 1); }
  else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !(document.activeElement && document.activeElement.type === "range")) {
    const r = document.querySelector("#setCards input"); if (r && document.activeElement === document.body) { e.preventDefault(); r.focus(); }
  }
});
