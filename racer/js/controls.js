// Controls screen: Controller tab (drawn Xbox-layout pad that lights up, click to remap)
// and Keyboard tab (two remappable keys per action).
import { ACTIONS, KB_ACTIONS, padType, bindLabel, keyLabel } from "./input.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Part positions on the drawing (standard layout). key = "b<i>" for buttons, "a<i>" for axes.
const PARTS = {
  b6: { x: 150, y: 46, lx: 0, ly: 30, side: "l" }, b7: { x: 450, y: 46, lx: 600, ly: 30, side: "r" },
  b4: { x: 175, y: 88, lx: 0, ly: 74, side: "l" }, b5: { x: 425, y: 88, lx: 600, ly: 74, side: "r" },
  a0: { x: 180, y: 168, lx: 0, ly: 150, side: "l" }, a1: { x: 180, y: 168, lx: 0, ly: 150, side: "l" }, b10: { x: 180, y: 168, lx: 0, ly: 170, side: "l" },
  a2: { x: 372, y: 246, lx: 600, ly: 300, side: "r" }, a3: { x: 372, y: 246, lx: 600, ly: 300, side: "r" }, b11: { x: 372, y: 246, lx: 600, ly: 320, side: "r" },
  b12: { x: 228, y: 226, lx: 0, ly: 214, side: "l" }, b13: { x: 228, y: 270, lx: 0, ly: 286, side: "l" },
  b14: { x: 206, y: 248, lx: 0, ly: 238, side: "l" }, b15: { x: 250, y: 248, lx: 0, ly: 262, side: "l" },
  b3: { x: 420, y: 132, lx: 600, ly: 118, side: "r" }, b1: { x: 454, y: 166, lx: 600, ly: 162, side: "r" },
  b0: { x: 420, y: 200, lx: 600, ly: 206, side: "r" }, b2: { x: 386, y: 166, lx: 600, ly: 140, side: "r" },
  b8: { x: 266, y: 166, lx: 0, ly: 110, side: "l" }, b9: { x: 334, y: 166, lx: 600, ly: 96, side: "r" },
  b16: { x: 300, y: 118, lx: 300, ly: 20, side: "c" },
};
const partKey = (b) => (!b ? null : b.b !== undefined ? "b" + b.b : "a" + b.a);

const PAD_SVG = `
<svg viewBox="-130 14 860 340" class="padsvg" aria-label="Controller">
  <path class="body" d="M150 96 C200 80 400 80 450 96 C520 116 556 200 570 280 C582 346 536 362 506 334 C482 312 462 282 420 276 L180 276 C138 282 118 312 94 334 C64 362 18 346 30 280 C44 200 80 116 150 96 Z"/>
  <g class="pt" data-p="b6"><path d="M112 58 C118 34 176 28 196 46 L194 70 L120 78 Z"/><rect class="fill" x="120" y="62" width="74" height="0"/><text x="156" y="58">LT</text></g>
  <g class="pt" data-p="b7"><path d="M488 58 C482 34 424 28 404 46 L406 70 L480 78 Z"/><rect class="fill" x="406" y="62" width="74" height="0"/><text x="444" y="58">RT</text></g>
  <g class="pt" data-p="b4"><path d="M118 98 C140 78 206 74 230 80 L226 96 C196 92 160 96 128 110 Z"/><text x="176" y="93">LB</text></g>
  <g class="pt" data-p="b5"><path d="M482 98 C460 78 394 74 370 80 L374 96 C404 92 440 96 472 110 Z"/><text x="424" y="93">RB</text></g>
  <g class="pt stick" data-p="a0"><circle cx="180" cy="168" r="34"/><circle class="knob" cx="180" cy="168" r="22"/><text x="180" y="172">LS</text></g>
  <g class="pt stick" data-p="a2"><circle cx="372" cy="246" r="30"/><circle class="knob" cx="372" cy="246" r="20"/><text x="372" y="250">RS</text></g>
  <g class="pt" data-p="b12"><rect x="217" y="215" width="22" height="22" rx="3"/></g>
  <g class="pt" data-p="b13"><rect x="217" y="259" width="22" height="22" rx="3"/></g>
  <g class="pt" data-p="b14"><rect x="195" y="237" width="22" height="22" rx="3"/></g>
  <g class="pt" data-p="b15"><rect x="239" y="237" width="22" height="22" rx="3"/></g>
  <rect class="body" x="217" y="237" width="22" height="22"/>
  <g class="pt face" data-p="b3"><circle cx="420" cy="132" r="16"/><text x="420" y="137">Y</text></g>
  <g class="pt face" data-p="b1"><circle cx="454" cy="166" r="16"/><text x="454" y="171">B</text></g>
  <g class="pt face" data-p="b0"><circle cx="420" cy="200" r="16"/><text x="420" y="205">A</text></g>
  <g class="pt face" data-p="b2"><circle cx="386" cy="166" r="16"/><text x="386" y="171">X</text></g>
  <g class="pt" data-p="b8"><rect x="254" y="158" width="24" height="16" rx="8"/></g>
  <g class="pt" data-p="b9"><rect x="322" y="158" width="24" height="16" rx="8"/></g>
  <g class="pt" data-p="b16"><circle cx="300" cy="118" r="17"/><text x="300" y="123">⊗</text></g>
  <g id="callouts"></g>
</svg>`;

let tab = "pad", sel = null;

export function renderControls(input) {
  document.querySelectorAll("#ctlTabs button").forEach((b) => {
    b.classList.toggle("on", b.dataset.t === tab);
    b.onclick = () => { tab = b.dataset.t; renderControls(input); };
  });
  $("ctlPad").hidden = tab !== "pad"; $("ctlKb").hidden = tab !== "kb";
  if (tab === "pad") renderPad(input); else renderKb(input);
}

function renderPad(input) {
  const p = input.pad();
  const type = p ? padType(p.id) : "xbox";
  $("padInfo").innerHTML = p
    ? `<b>${esc(p.id)}</b><br>${type === "ps" ? "PlayStation (DS4 / DualSense)" : type === "xbox" ? "Xbox / XInput" : "Third-party / generic"} · ${p.mapping === "standard" ? "standard layout ✓" : "non-standard layout: remap the actions below"}`
    : "No controller detected. Connect a DS4, DualSense, Xbox or other pad and press any button. You can still view the layout.";
  if (!$("padSvgBox").firstChild) $("padSvgBox").innerHTML = PAD_SVG;
  const m = input.mapFor(p);
  // callouts with the action name on the drawing
  const byPart = {};
  for (const [a, n] of ACTIONS) { const k = partKey(m[a]); if (k && PARTS[k]) (byPart[k] = byPart[k] || []).push({ a, n }); }
  let co = "";
  for (const [k, list] of Object.entries(byPart)) {
    const P = PARTS[k], anchor = P.side === "l" ? "start" : P.side === "r" ? "end" : "middle";
    const anchor2 = P.side === "l" ? "end" : P.side === "r" ? "start" : "middle";
    const tx = P.side === "l" ? -6 : P.side === "r" ? 606 : P.lx, ty = P.side === "c" ? P.ly : P.ly + 4;
    co += `<g class="co" data-p="${k}"><path d="M${P.x} ${P.y} L${P.lx} ${P.ly}"/><text x="${tx}" y="${ty}" style="text-anchor:${anchor2}">${esc(list.map((x) => x.n.replace(" (axis)", "")).join(" · "))}</text></g>`;
  }
  $("callouts").innerHTML = co;
  const list = $("bindList"); list.innerHTML = "";
  for (const [a, n] of ACTIONS) {
    const row = document.createElement("button"); row.className = "brow" + (sel === a ? " sel" : ""); row.dataset.a = a;
    row.innerHTML = `<span>${n}</span><b>${bindLabel(type, m[a])}</b><em>${p ? "Remap" : ""}</em>`;
    row.onmouseenter = row.onfocus = () => { sel = a; markSel(input); };
    row.onclick = () => {
      if (!input.pad()) return;
      row.classList.add("listen"); row.querySelector("em").textContent = "Press a button…";
      input.startListen(a, () => renderControls(input));
    };
    list.appendChild(row);
  }
  // svg parts are clickable to remap the action bound there
  document.querySelectorAll("#padSvgBox .pt").forEach((g) => (g.onclick = () => {
    const k = g.dataset.p, hit = ACTIONS.find(([a]) => { const pk = partKey(m[a]); return pk === k || (k === "a0" && pk === "a1") || (k === "a2" && pk === "a3"); });
    if (hit) { sel = hit[0]; const r = list.querySelector(`[data-a="${hit[0]}"]`); r && r.click(); }
  }));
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

function markSel(input) {
  const m = input.mapFor(input.pad());
  let k = sel && partKey(m[sel]);
  if (k === "a1") k = "a0"; if (k === "a3") k = "a2";
  document.querySelectorAll("#padSvgBox .pt, #padSvgBox .co").forEach((g) => g.classList.toggle("sel", g.dataset.p === k || (g.classList.contains("co") && g.dataset.p === partKey(m[sel]))));
  document.querySelectorAll("#bindList .brow").forEach((r) => r.classList.toggle("sel", r.dataset.a === sel));
}

// live highlight of pressed buttons, triggers and sticks (called every frame while visible)
export function tickControls(input) {
  if (tab !== "pad") return;
  const p = input.pad(); if (!p) return;
  document.querySelectorAll("#padSvgBox .pt").forEach((g) => {
    const k = g.dataset.p;
    if (k[0] === "b") {
      const b = p.buttons[+k.slice(1)]; const v = b ? b.value || (b.pressed ? 1 : 0) : 0;
      g.classList.toggle("on", v > 0.3);
      const f = g.querySelector(".fill"); if (f) { f.setAttribute("height", (v * 14).toFixed(1)); f.setAttribute("y", (76 - v * 14).toFixed(1)); }
    } else {
      const i = +k.slice(1), ax = p.axes[i] || 0, ay = p.axes[i + 1] || 0;
      const knob = g.querySelector(".knob"); if (knob) knob.setAttribute("transform", `translate(${(ax * 12).toFixed(1)} ${(ay * 12).toFixed(1)})`);
      const stickBtn = p.buttons[i === 0 ? 10 : 11];
      g.classList.toggle("on", Math.hypot(ax, ay) > 0.25 || !!(stickBtn && stickBtn.pressed));
    }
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
