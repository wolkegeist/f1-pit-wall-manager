// Controls screen: Controller tab (drawn Xbox-layout pad that lights up, click to remap)
// and Keyboard tab (two remappable keys per action).
import { ACTIONS, KB_ACTIONS, padType, bindLabel, keyLabel } from "./input.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Pad drawing (original, Xbox layout). Pad coordinates are in a 900x470 view.
// Each part: where it sits on the pad (x,y), which side its chip is on, the chip's row y and glyph.
const PARTS = {
  b4: { x: 330, y: 150, side: "l", cy: 64, g: "LB", shape: "bump" },
  b6: { x: 318, y: 118, side: "l", cy: 108, g: "LT", shape: "trig" },
  a0: { x: 364, y: 214, side: "l", cy: 184, g: "L", shape: "stick" },
  b12: { x: 417, y: 266, side: "l", cy: 244, g: "up", shape: "dpad" },
  b14: { x: 398, y: 285, side: "l", cy: 282, g: "left", shape: "dpad" },
  b15: { x: 436, y: 285, side: "l", cy: 320, g: "right", shape: "dpad" },
  b13: { x: 417, y: 304, side: "l", cy: 358, g: "down", shape: "dpad" },
  b8: { x: 424, y: 212, side: "l", cy: 404, g: "view", shape: "small" },
  b5: { x: 570, y: 150, side: "r", cy: 64, g: "RB", shape: "bump" },
  b7: { x: 582, y: 118, side: "r", cy: 108, g: "RT", shape: "trig" },
  b9: { x: 476, y: 212, side: "r", cy: 160, g: "menu", shape: "small" },
  b3: { x: 559, y: 181, side: "r", cy: 204, g: "Y", shape: "face" },
  b1: { x: 590, y: 212, side: "r", cy: 244, g: "B", shape: "face" },
  b0: { x: 559, y: 243, side: "r", cy: 284, g: "A", shape: "face" },
  b2: { x: 528, y: 212, side: "r", cy: 324, g: "X", shape: "face" },
  a2: { x: 503, y: 285, side: "r", cy: 364, g: "R", shape: "stick" },
  b16: { x: 450, y: 166, side: "c", cy: 30, g: "home", shape: "home" },
};
const partKey = (b) => { if (!b) return null; if (b.b !== undefined) return "b" + b.b; return b.a <= 1 ? "a0" : b.a <= 3 ? "a2" : "a" + b.a; };
const L_CHIP = 150, R_CHIP = 750, L_ELB = 196, R_ELB = 704;

function chip(P, x, y) {
  const t = (s, dy = 5, fs = 13) => `<text x="${x}" y="${y + dy}" style="font-size:${fs}px">${s}</text>`;
  switch (P.shape) {
    case "bump": return `<path class="cbg" d="M${x - 24} ${y + 10} Q${x - 24} ${y - 12} ${x} ${y - 12} Q${x + 24} ${y - 12} ${x + 24} ${y + 10} Z"/>${t(P.g, 4, 12)}`;
    case "trig": return `<path class="cbg" d="M${x - 20} ${y - 14} H${x + 20} V${y + 4} Q${x} ${y + 18} ${x - 20} ${y + 4} Z"/>${t(P.g, 2, 12)}`;
    case "dpad": {
      const arm = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[P.g];
      let d = ""; for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) d += `<rect class="${dx === arm[0] && dy === arm[1] ? "arm on" : "arm"}" x="${x + dx * 9 - 4.5}" y="${y + dy * 9 - 4.5}" width="9" height="9" rx="2"/>`;
      return `<circle class="cbg" cx="${x}" cy="${y}" r="18"/>${d}`;
    }
    case "small": return `<circle class="cbg" cx="${x}" cy="${y}" r="16"/>${P.g === "menu" ? `<path class="ico" d="M${x - 6} ${y - 4} h12 M${x - 6} ${y} h12 M${x - 6} ${y + 4} h12"/>` : `<rect class="ico" x="${x - 6}" y="${y - 5}" width="8" height="7"/><rect class="ico" x="${x - 2}" y="${y - 2}" width="8" height="7"/>`}`;
    case "home": return `<circle class="cbg" cx="${x}" cy="${y}" r="17"/><circle class="ico" cx="${x}" cy="${y}" r="8"/><path class="ico" d="M${x - 5} ${y - 5} L${x + 5} ${y + 5} M${x + 5} ${y - 5} L${x - 5} ${y + 5}"/>`;
    default: return `<circle class="cbg" cx="${x}" cy="${y}" r="17"/>${t(P.g, 5, 14)}`;
  }
}

const PAD = `
  <g class="pad">
    <path class="trigger" data-p="b6" d="M296 98 C300 78 340 72 356 84 L354 118 L300 124 Z"/>
    <path class="trigger" data-p="b7" d="M604 98 C600 78 560 72 544 84 L546 118 L600 124 Z"/>
    <path class="bumper" data-p="b4" d="M286 150 C300 128 350 120 386 124 L384 140 C350 138 316 146 296 160 Z"/>
    <path class="bumper" data-p="b5" d="M614 150 C600 128 550 120 514 124 L516 140 C550 138 584 146 604 160 Z"/>
    <path class="shell" d="M318 140 C360 128 540 128 582 140 C640 156 672 230 684 300 C694 356 656 372 630 348 C608 328 592 304 556 300 L344 300 C308 304 292 328 270 348 C244 372 206 356 216 300 C228 230 260 156 318 140 Z"/>
    <path class="shell inner" d="M330 150 C370 140 530 140 570 150"/>
    <g class="pt" data-p="b16"><circle cx="450" cy="166" r="17"/><circle class="ico" cx="450" cy="166" r="8"/><path class="ico" d="M445 161 L455 171 M455 161 L445 171"/></g>
    <g class="pt" data-p="a0"><circle cx="364" cy="214" r="28"/><circle class="knob" cx="364" cy="214" r="18"/><text x="364" y="219">L</text></g>
    <g class="pt" data-p="a2"><circle cx="503" cy="285" r="26"/><circle class="knob" cx="503" cy="285" r="17"/><text x="503" y="290">R</text></g>
    <g class="pt" data-p="b12"><rect x="408" y="257" width="18" height="18" rx="3"/></g>
    <g class="pt" data-p="b13"><rect x="408" y="295" width="18" height="18" rx="3"/></g>
    <g class="pt" data-p="b14"><rect x="389" y="276" width="18" height="18" rx="3"/></g>
    <g class="pt" data-p="b15"><rect x="427" y="276" width="18" height="18" rx="3"/></g>
    <rect class="hub" x="408" y="276" width="18" height="18"/>
    <g class="pt" data-p="b8"><circle cx="424" cy="212" r="9"/></g>
    <g class="pt" data-p="b9"><circle cx="476" cy="212" r="9"/></g>
    <g class="pt" data-p="b3"><circle cx="559" cy="181" r="14"/><text x="559" y="186">Y</text></g>
    <g class="pt" data-p="b1"><circle cx="590" cy="212" r="14"/><text x="590" y="217">B</text></g>
    <g class="pt" data-p="b0"><circle cx="559" cy="243" r="14"/><text x="559" y="248">A</text></g>
    <g class="pt" data-p="b2"><circle cx="528" cy="212" r="14"/><text x="528" y="217">X</text></g>
    <rect class="fill" data-f="b6" x="304" y="120" width="48" height="0"/>
    <rect class="fill" data-f="b7" x="548" y="120" width="48" height="0"/>
  </g>`;

let tab = "pad", sel = null;

export function renderControls(input) {
  document.querySelectorAll("#ctlTabs button").forEach((b) => {
    b.classList.toggle("on", b.dataset.t === tab);
    b.onclick = () => { tab = b.dataset.t; renderControls(input); };
  });
  $("ctlPad").hidden = tab !== "pad"; $("ctlKb").hidden = tab !== "kb";
  if (tab === "pad") renderPad(input); else renderKb(input);
}
export function stepCtlTab(input) { tab = tab === "pad" ? "kb" : "pad"; renderControls(input); }

function renderPad(input) {
  const p = input.pad();
  const type = p ? padType(p.id) : "xbox";
  $("padInfo").textContent = p
    ? `${p.id} · ${type === "ps" ? "PlayStation layout (✕=A ○=B □=X △=Y)" : type === "xbox" ? "Xbox / XInput" : "Third-party pad"} · ${p.mapping === "standard" ? "standard layout" : "non-standard layout, remap below"}`
    : "No controller detected: connect a pad and press any button.";
  const m = input.mapFor(p);
  const byPart = {};
  for (const [a, n] of ACTIONS) { const k = partKey(m[a]); (byPart[k] = byPart[k] || []).push({ a, n: n.replace(" (axis)", "") }); }
  let svg = `<svg viewBox="0 0 900 450" class="padsvg" aria-label="Controller layout">`;
  // leaders first (under the pad)
  for (const [k, P] of Object.entries(PARTS)) {
    const used = !!byPart[k];
    let d;
    if (P.side === "l") d = `M${L_CHIP + 22} ${P.cy} H${L_ELB} L${P.x} ${P.y}`;
    else if (P.side === "r") d = `M${R_CHIP - 22} ${P.cy} H${R_ELB} L${P.x} ${P.y}`;
    else d = `M450 ${P.cy + 18} V${P.y - 18}`;
    svg += `<path class="lead${used ? "" : " unused"}" data-k="${k}" d="${d}"/>`;
  }
  svg += PAD;
  for (const [k, P] of Object.entries(PARTS)) {
    const list = byPart[k], label = list ? list.map((x) => x.n).join(" · ") : "Not used";
    const x = P.side === "l" ? L_CHIP : P.side === "r" ? R_CHIP : 450;
    const lx = P.side === "l" ? L_CHIP - 30 : R_CHIP + 30;
    const anchor = P.side === "l" ? "end" : "start";
    const lab = P.side === "c" ? `<text class="lab" x="${x + 30}" y="${P.cy + 5}" style="text-anchor:start">${esc(label)}</text>` : `<text class="lab" x="${lx}" y="${P.cy + 5}" style="text-anchor:${anchor}">${esc(label)}</text>`;
    svg += `<g class="chip${list ? "" : " unused"}" data-k="${k}" data-a="${list ? list[0].a : ""}" tabindex="0" role="button" aria-label="${esc(label)}">${chip(P, x, P.cy)}${lab}</g>`;
  }
  svg += `</svg>`;
  $("padSvgBox").innerHTML = svg;
  // bindings without a spot on the drawing (non-standard pads)
  const extra = Object.entries(byPart).filter(([k]) => !PARTS[k]);
  $("bindExtra").innerHTML = extra.length ? "Other bindings: " + extra.map(([k, l]) => `${esc(l.map((x) => x.n).join(", "))} → ${bindLabel(type, m[l[0].a])}`).join(" · ") : "";
  // actions not bound anywhere can be assigned from this list
  $("bindList").innerHTML = ACTIONS.map(([a, n]) => `<button class="bchip${sel === a ? " sel" : ""}" data-a="${a}">${esc(n.replace(" (axis)", ""))} <b>${bindLabel(type, m[a])}</b></button>`).join("");
  const remap = (a, el) => {
    if (!a) return;
    sel = a;
    if (!input.pad()) { markSel(input); return; }
    el.classList.add("listen");
    const lab = el.querySelector(".lab") || el; lab.textContent = "Press a button…";
    input.startListen(a, () => renderControls(input));
  };
  document.querySelectorAll("#padSvgBox .chip").forEach((g) => {
    g.onclick = () => remap(g.dataset.a, g);
    g.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); g.onclick(); } };
    g.onmouseenter = g.onfocus = () => { sel = g.dataset.a || null; markSel(input, g.dataset.k); };
  });
  document.querySelectorAll("#bindList .bchip").forEach((b) => {
    b.onclick = () => remap(b.dataset.a, b);
    b.onmouseenter = b.onfocus = () => { sel = b.dataset.a; markSel(input); };
  });
  const c = input.cfg;
  for (const [id, key] of [["cDead", "deadzone"], ["cLin", "steerLinearity"], ["cSens", "steerSens"], ["cTrig", "triggerDead"]]) {
    const el = $(id); el.value = c[key]; el.nextElementSibling.textContent = (+c[key]).toFixed(2);
    el.oninput = () => { c[key] = +el.value; el.nextElementSibling.textContent = (+el.value).toFixed(2); input.save(); };
  }
  for (const [id, key] of [["cVib", "vibration"], ["cInv", "invertSteer"]]) { const el = $(id); el.checked = !!c[key]; el.onchange = () => { c[key] = el.checked; input.save(); }; }
  $("cReset").onclick = () => { input.resetMap(); renderControls(input); };
  $("cTest").onclick = () => input.rumble(0.8, 0.8, 300);
  markSel(input);
}

function markSel(input, kForce) {
  const m = input.mapFor(input.pad());
  const k = kForce || (sel && partKey(m[sel]));
  document.querySelectorAll("#padSvgBox [data-k], #padSvgBox [data-p]").forEach((g) => g.classList.toggle("sel", (g.dataset.k || g.dataset.p) === k));
  document.querySelectorAll("#bindList .bchip").forEach((r) => r.classList.toggle("sel", r.dataset.a === sel));
}

// live highlight of pressed buttons, triggers and sticks (called every frame while visible)
export function tickControls(input) {
  if (tab !== "pad") return;
  const p = input.pad(); if (!p) return;
  const val = (i) => { const b = p.buttons[i]; return b ? b.value || (b.pressed ? 1 : 0) : 0; };
  document.querySelectorAll("#padSvgBox [data-p]").forEach((g) => {
    const k = g.dataset.p;
    if (k[0] === "b") g.classList.toggle("on", val(+k.slice(1)) > 0.3);
    else {
      const i = +k.slice(1), ax = p.axes[i] || 0, ay = p.axes[i + 1] || 0;
      const knob = g.querySelector(".knob"); if (knob) knob.setAttribute("transform", `translate(${(ax * 10).toFixed(1)} ${(ay * 10).toFixed(1)})`);
      g.classList.toggle("on", Math.hypot(ax, ay) > 0.25 || val(i === 0 ? 10 : 11) > 0.5);
    }
  });
  for (const f of document.querySelectorAll("#padSvgBox .fill")) {
    const v = val(+f.dataset.f.slice(1)); f.setAttribute("height", (v * 30).toFixed(1)); f.setAttribute("y", (118 - v * 30).toFixed(1));
  }
  document.querySelectorAll("#padSvgBox .chip").forEach((c) => {
    const k = c.dataset.k; let on = false;
    if (k[0] === "b") on = val(+k.slice(1)) > 0.3; else { const i = +k.slice(1); on = Math.hypot(p.axes[i] || 0, p.axes[i + 1] || 0) > 0.25; }
    c.classList.toggle("on", on);
  });
}

function renderKb(input) {
  const list = $("kbList");
  list.innerHTML = KB_ACTIONS.map(([a, n]) => `<div class="krow"><span>${n}</span>${[0, 1].map((slot) => `<button class="kkey" data-a="${a}" data-s="${slot}">${esc(keyLabel(input.kb[a][slot]))}</button>`).join("")}</div>`).join("");
  list.querySelectorAll(".kkey").forEach((b) => (b.onclick = () => {
    b.classList.add("listen"); b.textContent = "Press a key…";
    input.listenKey(b.dataset.a, +b.dataset.s, () => renderControls(input));
  }));
  $("kReset").onclick = () => { input.resetKeys(); renderControls(input); };
}
