import * as THREE from "three";
import { TRACKS } from "./tracks.js";
import { Track } from "./track.js";
import { CarPhysics, REDLINE } from "./physics.js";
import { AIDriver, autopilot } from "./ai.js";
import { TEAMS, DRIVERS, COMPOUNDS, SETUP_FIELDS, defaultSetup, team, driver } from "./data.js";
import { buildCar, animateCar, setCompound } from "./carmodel.js";
import { buildWorld, gridSlot, buildLineOverlay } from "./scene.js";
import { Input, ACTIONS, padType, bindLabel } from "./input.js";
import { Sound } from "./audio.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (t) => { if (t == null || !isFinite(t)) return "--:--.---"; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(3).padStart(6, "0")}`; };
const fmtGap = (g) => (g == null ? "" : (g >= 0 ? "+" : "-") + Math.abs(g).toFixed(3));
const QUALITY = {
  low: { shadows: false, pr: 1, draw: 900, scenery: 0.35, aiLod: 1 },
  medium: { shadows: true, pr: 1, draw: 1500, scenery: 0.8, aiLod: 1 },
  high: { shadows: true, pr: Math.min(devicePixelRatio || 1, 2), draw: 2400, scenery: 1, aiLod: 0 },
};
const DIFF = { easy: 0.9, medium: 0.95, hard: 0.985, pro: 1.01 };
const PTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

// ---------- persistent settings ----------
const DEF_SETTINGS = {
  quality: "medium", units: "kmh", tc: true, abs: true, autoGears: true, line: false, activeAero: true,
  team: "rbr", driver: "ver", track: "bahrain", laps: 5, difficulty: "medium", grid: "rating",
  wearMul: 3, damage: true, ghost: true, traffic: 0, camera: 0, volume: 0.5,
};
let settings = { ...DEF_SETTINGS };
try { Object.assign(settings, JSON.parse(localStorage.getItem("racer_settings") || "{}")); } catch (e) {}
const saveSettings = () => localStorage.setItem("racer_settings", JSON.stringify(settings));
const setupKey = (k) => "racer_setup_" + k;
function loadSetup(k) { try { return { ...defaultSetup(), ...JSON.parse(localStorage.getItem(setupKey(k)) || "{}") }; } catch (e) { return defaultSetup(); } }
function saveSetup(k, s) { localStorage.setItem(setupKey(k), JSON.stringify(s)); }
const lbKey = (k) => "racer_lb_" + k;
function loadLB(k) { try { return JSON.parse(localStorage.getItem(lbKey(k)) || "[]"); } catch (e) { return []; } }
function addLB(k, e) { const l = loadLB(k); l.push(e); l.sort((a, b) => a.time - b.time); localStorage.setItem(lbKey(k), JSON.stringify(l.slice(0, 10))); }
function loadGhost(k) { try { return JSON.parse(localStorage.getItem("racer_ghost_" + k) || "null"); } catch (e) { return null; } }

// ---------- renderer ----------
const canvas = $("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 3000);
function resize() {
  const q = QUALITY[settings.quality];
  renderer.setPixelRatio(q.pr);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener("resize", resize);

const input = new Input();
const sound = new Sound();
sound.vol = settings.volume;

// ---------- screens ----------
const screens = ["menu", "session", "garage", "controls", "settings", "board", "hud"];
function show(id) {
  for (const s of screens) $(s).hidden = s !== id;
  document.body.dataset.mode = id === "hud" ? "drive" : "menu";
  $("pause").hidden = true; $("results").hidden = true;
  if (id !== "hud") { sound.silence(); focusFirst(); }
}
function currentPanel() {
  if (!$("results").hidden) return $("results");
  if (!$("pause").hidden) return $("pause");
  return screens.map($).find((e) => !e.hidden && e.id !== "hud");
}
function focusables() {
  const p = currentPanel(); if (!p) return [];
  return [...p.querySelectorAll("button, input, select")].filter((e) => !e.disabled && e.offsetParent !== null);
}
function focusFirst() { requestAnimationFrame(() => { const f = focusables(); if (f.length && input.pad()) f[0].focus(); }); }
function menuNav(nav) {
  if (!nav) return;
  const f = focusables(); if (!f.length) return;
  let i = f.indexOf(document.activeElement);
  const el = document.activeElement;
  if (nav.down) { f[(i + 1) % f.length].focus(); return; }
  if (nav.up) { f[(i - 1 + f.length) % f.length].focus(); return; }
  if ((nav.left || nav.right) && el && i >= 0) {
    const d = nav.right ? 1 : -1;
    if (el.type === "range") { el.value = +el.value + d * (+el.step || 1); el.dispatchEvent(new Event("input", { bubbles: true })); return; }
    if (el.tagName === "SELECT") { el.selectedIndex = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + d)); el.dispatchEvent(new Event("change", { bubbles: true })); return; }
    f[(i + d + f.length) % f.length].focus(); return;
  }
  if (nav.ok) { if (i < 0) { f[0].focus(); return; } if (el.type === "checkbox") { el.checked = !el.checked; el.dispatchEvent(new Event("change", { bubbles: true })); } else el.click(); return; }
  if (nav.back) { const b = currentPanel().querySelector("[data-back]"); if (b) b.click(); }
}

// ---------- menu wiring ----------
let pendingMode = "practice";
$("btnPractice").onclick = () => { pendingMode = "practice"; openSession(); };
$("btnRace").onclick = () => { pendingMode = "race"; openSession(); };
$("btnControls").onclick = () => { renderControls(); show("controls"); };
$("btnSettings").onclick = () => { renderSettings(); show("settings"); };
$("btnBoard").onclick = () => { renderBoard(); show("board"); };
document.querySelectorAll("[data-back]").forEach((b) => (b.onclick = () => show(b.dataset.back || "menu")));
document.addEventListener("pointerdown", () => sound.resume(), { once: false });

function openSession() {
  $("sessTitle").textContent = pendingMode === "race" ? "Race" : "Free Practice";
  const tc = $("trackCards"); tc.innerHTML = "";
  for (const t of TRACKS) {
    const b = document.createElement("button"); b.className = "card" + (t.key === settings.track ? " on" : "");
    b.innerHTML = `<canvas width="150" height="90"></canvas><b>${esc(t.gp)}</b><span>${esc(t.name)}</span><span class="mut">${(t.length / 1000).toFixed(3)} km · ref ${fmt(t.ref)}</span>`;
    drawMini(b.querySelector("canvas"), t);
    b.onclick = () => { settings.track = t.key; saveSettings(); [...tc.children].forEach((c) => c.classList.remove("on")); b.classList.add("on"); };
    tc.appendChild(b);
  }
  const ts = $("selTeam"); ts.innerHTML = TEAMS.map((t) => `<option value="${t.id}">${esc(t.name)} (car ${t.car})</option>`).join("");
  ts.value = settings.team;
  const fillDrivers = () => {
    const ds = DRIVERS.filter((d) => d.team === ts.value);
    $("selDriver").innerHTML = ds.map((d) => `<option value="${d.id}">#${d.num} ${esc(d.name)}</option>`).join("");
    if (!ds.find((d) => d.id === settings.driver)) settings.driver = ds[0].id;
    $("selDriver").value = settings.driver;
  };
  ts.onchange = () => { settings.team = ts.value; fillDrivers(); saveSettings(); };
  $("selDriver").onchange = (e) => { settings.driver = e.target.value; saveSettings(); };
  fillDrivers();
  $("raceOpts").hidden = pendingMode !== "race";
  $("pracOpts").hidden = pendingMode !== "practice";
  for (const [id, key] of [["optLaps", "laps"], ["optDiff", "difficulty"], ["optGrid", "grid"], ["optWear", "wearMul"], ["optTraffic", "traffic"]]) {
    const el = $(id); el.value = String(settings[key]);
    el.onchange = () => { settings[key] = isNaN(+el.value) ? el.value : +el.value; saveSettings(); };
  }
  for (const [id, key] of [["optDamage", "damage"], ["optGhost", "ghost"]]) {
    const el = $(id); el.checked = !!settings[key]; el.onchange = () => { settings[key] = el.checked; saveSettings(); };
  }
  show("session");
}
$("btnToGarage").onclick = () => openGarage(false);

function drawMini(cv, t, cars) {
  const g = cv.getContext("2d"), W = cv.width, H = cv.height;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of t.pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  const sc = Math.min((W - 12) / (maxX - minX), (H - 12) / (maxZ - minZ));
  const ox = (W - (maxX - minX) * sc) / 2 - minX * sc, oz = (H - (maxZ - minZ) * sc) / 2 - minZ * sc;
  cv._map = { sc, ox, oz };
  g.clearRect(0, 0, W, H);
  g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 2.5; g.lineJoin = "round"; g.beginPath();
  t.pts.forEach(([x, z], i) => (i ? g.lineTo(x * sc + ox, z * sc + oz) : g.moveTo(x * sc + ox, z * sc + oz)));
  g.closePath(); g.stroke();
  g.fillStyle = "#e10600"; g.fillRect(t.pts[0][0] * sc + ox - 2, t.pts[0][1] * sc + oz - 2, 5, 5);
}

// ---------- garage / setup ----------
let garageReturn = false;
function openGarage(fromPause) {
  garageReturn = fromPause;
  const key = settings.track;
  const s = fromPause && S ? { ...S.player.phys.setup } : loadSetup(key);
  const tdef = TRACKS.find((t) => t.key === key);
  $("garTitle").textContent = `Garage · ${tdef.gp}`;
  const wrap = $("setupList"); wrap.innerHTML = "";
  let group = "";
  for (const f of SETUP_FIELDS) {
    if (f.g !== group) { group = f.g; const h = document.createElement("h4"); h.textContent = group; wrap.appendChild(h); }
    const row = document.createElement("label"); row.className = "srow";
    const dec = f.step < 1 ? (f.step < 0.1 ? 2 : 1) : 0;
    row.innerHTML = `<span class="sn">${esc(f.n)}<small>${esc(f.hint)}</small></span><input type="range" min="${f.min}" max="${f.max}" step="${f.step}" value="${s[f.k]}"><output>${(+s[f.k]).toFixed(dec)}</output>`;
    const inp = row.querySelector("input"), out = row.querySelector("output");
    inp.oninput = () => { s[f.k] = +inp.value; out.textContent = (+inp.value).toFixed(dec); garageStats(s); };
    wrap.appendChild(row);
  }
  const cs = $("compoundSel"); cs.innerHTML = "";
  for (const [k, c] of Object.entries(COMPOUNDS)) {
    const b = document.createElement("button"); b.className = "tyre" + (s.compound === k ? " on" : "");
    b.innerHTML = `<i style="border-color:${c.col}">${k}</i>${c.name}`;
    b.onclick = () => { s.compound = k; [...cs.children].forEach((x) => x.classList.remove("on")); b.classList.add("on"); garageStats(s); };
    cs.appendChild(b);
  }
  const preset = (vals) => { Object.assign(s, vals); openGarageWith(s); };
  $("preLow").onclick = () => preset({ frontWing: 8, rearWing: 5, rideF: 24, rideR: 52, finalDrive: 11 });
  $("preMid").onclick = () => preset(defaultSetup());
  $("preHigh").onclick = () => preset({ frontWing: 44, rearWing: 46, rideF: 28, rideR: 62, finalDrive: 2, suspF: 14, suspR: 12 });
  $("btnDrive").textContent = fromPause ? "Back to track" : "Drive";
  $("btnDrive").onclick = () => {
    saveSetup(key, s);
    if (fromPause && S) { S.player.phys.applySetup(s); setCompound(S.player.mesh, COMPOUNDS[s.compound].col); resetPlayerToPit(); show("hud"); S.paused = false; }
    else startSession(pendingMode, s);
  };
  $("garBack").dataset.back = fromPause ? "hud" : "session";
  $("garBack").onclick = () => { if (fromPause) { show("hud"); S.paused = true; $("pause").hidden = false; } else show("session"); };
  garageStats(s);
  show("garage");
  function openGarageWith(v) { saveSetup(key, v); openGarage(fromPause); }
}
function garageStats(s) {
  const p = new CarPhysics(s, {});
  const v = 0.5 * 1.2 * 70 * 70;
  const df = ((p.clF + p.clR) * v) / 9.81, drag = p.cdA * v;
  const bal = (p.clF / (p.clF + p.clR)) * 100;
  const vmax = Math.min(p.vTop, Math.cbrt(p.power / (0.5 * 1.2 * p.cdA))) * 3.6;
  $("garStats").innerHTML = `
    <div><b>${Math.round(df)} kg</b><span>Downforce @252 km/h</span></div>
    <div><b>${bal.toFixed(1)}%</b><span>Aero balance (front)</span></div>
    <div><b>${Math.round(drag)} N</b><span>Drag @252 km/h</span></div>
    <div><b>${Math.round(vmax)} km/h</b><span>Est. top speed</span></div>
    <div><b>${(p.mechF / p.mechR * 100 - 100).toFixed(1)}%</b><span>Mech. balance (+ = more front grip)</span></div>
    <div><b>${s.fuel} kg</b><span>Fuel (≈${(s.fuel / 1.5).toFixed(0)} laps)</span></div>`;
}

// ---------- controls screen ----------
function renderControls() {
  const p = input.pad();
  const type = p ? padType(p.id) : "generic";
  $("padInfo").innerHTML = p
    ? `<b>${esc(p.id)}</b><br>Type: ${type === "ps" ? "PlayStation (DS4/DualSense)" : type === "xbox" ? "Xbox / XInput" : "Third-party / generic"} · mapping: ${p.mapping === "standard" ? "standard ✓" : "non-standard, remap below"}`
    : "No controller detected. Connect a DS4, Xbox or other pad and press any button.";
  const m = input.mapFor(p);
  const list = $("bindList"); list.innerHTML = "";
  for (const [a, n] of ACTIONS) {
    const row = document.createElement("div"); row.className = "brow";
    row.innerHTML = `<span>${n}</span><b>${bindLabel(type, m[a])}</b><button ${p ? "" : "disabled"}>Remap</button>`;
    row.querySelector("button").onclick = (e) => {
      const btn = e.target; btn.textContent = "Press…";
      input.startListen(a, () => renderControls());
    };
    list.appendChild(row);
  }
  const c = input.cfg;
  for (const [id, key] of [["cDead", "deadzone"], ["cLin", "steerLinearity"], ["cSens", "steerSens"], ["cTrig", "triggerDead"]]) {
    const el = $(id); el.value = c[key]; el.nextElementSibling.textContent = (+c[key]).toFixed(2);
    el.oninput = () => { c[key] = +el.value; el.nextElementSibling.textContent = (+el.value).toFixed(2); input.save(); };
  }
  for (const [id, key] of [["cVib", "vibration"], ["cInv", "invertSteer"]]) { const el = $(id); el.checked = !!c[key]; el.onchange = () => { c[key] = el.checked; input.save(); }; }
  $("cReset").onclick = () => { input.resetMap(); renderControls(); };
  $("cTest").onclick = () => input.rumble(0.8, 0.8, 300);
}
input.onPad = () => { if (!$("controls").hidden) renderControls(); $("padBadge").textContent = input.pad() ? "🎮 " + ({ ps: "PlayStation", xbox: "Xbox", generic: "Controller" })[padType(input.pad().id)] + " connected" : "⌨ Keyboard"; };
input.onPad();

function renderSettings() {
  const map = [["sQual", "quality"], ["sUnits", "units"]];
  for (const [id, key] of map) { const el = $(id); el.value = settings[key]; el.onchange = () => { settings[key] = el.value; saveSettings(); resize(); }; }
  for (const [id, key] of [["sTC", "tc"], ["sABS", "abs"], ["sAuto", "autoGears"], ["sLine", "line"], ["sAero", "activeAero"]]) {
    const el = $(id); el.checked = !!settings[key]; el.onchange = () => { settings[key] = el.checked; saveSettings(); };
  }
  const v = $("sVol"); v.value = settings.volume; v.oninput = () => { settings.volume = +v.value; sound.vol = +v.value; sound.setMuted(sound.muted); saveSettings(); };
  const mu = $("sMute"); mu.checked = sound.muted; mu.onchange = () => sound.setMuted(mu.checked);
}

function renderBoard() {
  const el = $("boardBody");
  el.innerHTML = TRACKS.map((t) => {
    const l = loadLB(t.key);
    return `<div class="lb"><h4>${esc(t.gp)} <small>${esc(t.name)}</small></h4>${l.length ? `<table>${l.map((e, i) => `<tr><td>${i + 1}</td><td><b>${fmt(e.time)}</b></td><td>${esc(e.driver)}</td><td><i class="tc" style="background:${team(e.team)?.col}"></i>${esc(team(e.team)?.name || "")}</td><td>${esc(e.compound)}</td><td class="mut">${esc(e.date)}</td></tr>`).join("")}</table>` : `<p class="mut">No laps yet.</p>`}</div>`;
  }).join("");
}

// ---------- session ----------
let S = null;
const tmpLoc = {};

function disposeScene(scene) {
  scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => { m.map && m.map.dispose(); m.dispose(); }); } });
}

function startSession(mode, setup) {
  if (S) { disposeScene(S.scene); S = null; }
  sound.resume();
  resize();
  const def = TRACKS.find((t) => t.key === settings.track);
  const tr = new Track(def);
  const scene = new THREE.Scene();
  const q = QUALITY[settings.quality];
  renderer.shadowMap.enabled = q.shadows;
  camera.far = q.draw + 400; camera.updateProjectionMatrix();
  const world = buildWorld(scene, tr, q);
  const pc = CarPhysics.profileCar();
  const profile = tr.speedProfile(pc).v;
  const lineMesh = buildLineOverlay(tr, profile); lineMesh.visible = settings.line; scene.add(lineMesh);

  const me = driver(settings.driver), myTeam = team(settings.team);
  const perf = 1 + (myTeam.car - 85) * 0.0025;
  const phys = new CarPhysics(setup, { perf, wearMul: mode === "race" ? settings.wearMul : 1, assists: { tc: settings.tc, abs: settings.abs, autoGears: settings.autoGears, activeAero: settings.activeAero } });
  const mesh = buildCar(myTeam.col, myTeam.col2, me.num, COMPOUNDS[setup.compound].col, 0);
  scene.add(mesh);

  // grid order
  let field = DRIVERS.filter((d) => d.id !== me.id);
  if (mode === "practice") field = field.sort(() => Math.random() - 0.5).slice(0, settings.traffic);
  const rate = (d) => team(d.team).car * 0.55 + d.st[0] * 0.45;
  let order = [...field, me];
  if (mode === "race") {
    if (settings.grid === "rating") order.sort((a, b) => rate(b) + Math.random() * 2.5 - (rate(a) + Math.random() * 2.5));
    else if (settings.grid === "random") order.sort(() => Math.random() - 0.5);
    else { order = [...field].sort((a, b) => rate(b) - rate(a)); if (settings.grid === "pole") order.unshift(me); else order.push(me); }
  } else order = [me, ...field];

  const ai = [];
  const shadowGeo = new THREE.PlaneGeometry(5.2, 2.0);
  const shadowMat = new THREE.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.35, depthWrite: false });
  order.forEach((d, k) => {
    const slot = gridSlot(tr, mode === "race" ? k : 0);
    if (d === me) {
      phys.x = slot.x; phys.z = slot.z; phys.yaw = slot.yaw;
      if (mode === "practice") { const p = tr.at(tr.length - 60, 0); phys.x = p.x; phys.z = p.z; phys.yaw = Math.atan2(p.tz, p.tx); }
      return;
    }
    const t = team(d.team);
    const a = new AIDriver(tr, profile, { ...d, carRating: t.car }, { difficulty: DIFF[settings.difficulty] });
    if (mode === "race") a.place(slot.s, slot.lat);
    else { a.place(tr.length * (0.15 + 0.7 * Math.random()), 0); a.react = 0; }
    a.mesh = buildCar(t.col, t.col2, d.num, COMPOUNDS[["S", "M", "H"][k % 3]].col, q.aiLod);
    const sh = new THREE.Mesh(shadowGeo, shadowMat); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; a.mesh.add(sh); sh.rotation.z = 0;
    a.lapCount = mode === "race" ? -1 : 0; a.tp = []; a.finished = null; a.prevS = a.s; a.code = d.code; a.team = t;
    scene.add(a.mesh); ai.push(a);
  });

  // ghost
  let ghost = null;
  const gdata = mode === "practice" && settings.ghost ? loadGhost(def.key) : null;
  if (gdata) {
    ghost = buildCar("#ffffff", "#ffffff", "", "#ffffff", 1);
    ghost.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.28; o.material.depthWrite = false; o.castShadow = false; } });
    scene.add(ghost);
  }

  S = {
    mode, tr, def, scene, world, profile, lineMesh, ai, ghost, gdata,
    player: { phys, mesh, hint: -1, lapCount: mode === "race" ? -1 : -1, lapStart: null, sectors: [], sectorStart: 0, sectorIdx: 0, valid: true, prevS: 0, tp: [], finished: null, d: me, team: myTeam, warnings: 0, penalty: 0, rec: [], recT: 0, distAt: null },
    laps: [], best: null, bestSectors: [null, null, null], lastLap: null, bestAt: null,
    t: 0, paused: false, started: mode === "practice", lights: { phase: 0, t: 0, n: 0, hold: 0 },
    camMode: settings.camera, camPos: new THREE.Vector3(), camLook: new THREE.Vector3(), camInit: false,
    msg: [], over: false, finishT: null,
  };
  const best = loadLB(def.key)[0];
  if (best) S.best = best.time;
  if (gdata && gdata.at) S.bestAt = gdata.at;
  const p0 = tr.locate(phys.x, phys.z); S.player.hint = p0.i; S.player.prevS = p0.s;
  $("hudMode").textContent = mode === "race" ? "RACE" : "FREE PRACTICE";
  $("tower").hidden = mode !== "race";
  $("lightsBox").hidden = mode !== "race";
  drawMini($("mini"), def);
  show("hud");
  if (mode === "race") flash("Get ready…", 2);
  else flash("Out lap. Cross the line to start timing.", 3);
}

function flash(text, secs = 2, cls = "") { S.msg.push({ text, until: S.t + secs, cls }); }

function resetPlayerToPit() {
  const ph = S.player.phys, tr = S.tr;
  const p = tr.at(tr.length - 60, 0);
  ph.x = p.x; ph.z = p.z; ph.yaw = Math.atan2(p.tz, p.tx); ph.u = ph.v = ph.r = 0; ph.gear = 1;
  ph.wear = [0, 0]; ph.tyreT = [80, 80]; ph.fuelUsed = 0; ph.fuel = ph.setup.fuel; ph.battery = 4; ph.wingDamage = 0;
  S.player.hint = -1; S.player.lapStart = null; S.player.valid = true; S.player.prevS = tr.length - 60; S.player.rec = [];
  flash("Out lap", 2);
}

function resetToTrack() {
  const ph = S.player.phys, tr = S.tr, pl = S.player;
  const loc = tr.locate(ph.x, ph.z, pl.hint);
  const p = tr.at(loc.s, Math.max(-tr.width / 2 + 2, Math.min(tr.width / 2 - 2, loc.lat)));
  ph.x = p.x; ph.z = p.z; ph.yaw = Math.atan2(p.tz, p.tx); ph.u = Math.min(ph.u, 10); ph.v = 0; ph.r = 0;
  if (S.mode === "practice") pl.valid = false;
  flash("Car reset", 1.2);
}

// ---------- main loop ----------
let last = performance.now();
const DT = 1 / 240;
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dtR = Math.min(0.1, (now - last) / 1000); last = now;
  const inp = input.poll(dtR);
  if (!S || $("hud").hidden || !$("pause").hidden || !$("results").hidden) {
    menuNav(inp.nav);
    if (S && !$("pause").hidden && ((inp.nav && (inp.nav.start || inp.nav.back)) || inp.events.has("pause"))) resume();
    if (S && !$("hud").hidden) render();
    return;
  }
  if (inp.events.has("pause")) { pause(); return; }
  if (inp.events.has("camera")) { S.camMode = (S.camMode + 1) % 4; settings.camera = S.camMode; saveSettings(); }
  if (inp.events.has("mute")) sound.setMuted(!sound.muted);
  if (inp.events.has("line")) { settings.line = !settings.line; S.lineMesh.visible = settings.line; saveSettings(); }
  if (inp.events.has("ghost") && S.ghost) S.ghost.visible = !S.ghost.visible;
  if (inp.events.has("reset")) resetToTrack();
  const ph = S.player.phys;
  if (inp.events.has("up")) ph.shiftUp();
  if (inp.events.has("down")) ph.shiftDown(false);
  // reverse when stopped and holding brake
  inp.reverse = ph.u < 0.5 && inp.brake > 0.5 && inp.throttle < 0.1 ? 1 : 0;
  if (window.__autopilot) { const a = autopilot(S.tr, ph, S.profile, S.player.hint); Object.assign(inp, { steer: a.steer, throttle: a.throttle, brake: a.brake, reverse: 0 }); }
  acc += dtR;
  while (acc >= DT) { step(DT, inp); acc -= DT; }
  updateHUD(inp);
  render(inp, dtR);
}
requestAnimationFrame(frame);

function pause() { S.paused = true; $("pause").hidden = false; $("pGarage").hidden = S.mode !== "practice"; renderPauseLaps(); sound.silence(); focusFirst(); }
function resume() { $("pause").hidden = true; S.paused = false; last = performance.now(); }
$("pResume").onclick = resume;
$("pRestart").onclick = () => { const s = { ...S.player.phys.setup }; startSession(S.mode, s); };
$("pGarage").onclick = () => openGarage(true);
$("pQuit").onclick = () => { if (S) { disposeScene(S.scene); S = null; } show("menu"); };
$("rAgain").onclick = () => { const s = { ...S.player.phys.setup }; startSession(S.mode, s); };
$("rMenu").onclick = () => { if (S) { disposeScene(S.scene); S = null; } show("menu"); };
function renderPauseLaps() {
  $("pLaps").innerHTML = S.laps.length ? `<table>${S.laps.map((l, i) => `<tr class="${l.valid ? "" : "inv"}"><td>Lap ${i + 1}</td><td><b>${fmt(l.time)}</b></td>${l.sectors.map((x) => `<td>${x.toFixed(3)}</td>`).join("")}<td>${l.valid ? "" : "invalid"}</td></tr>`).join("")}</table>` : `<p class="mut">No completed laps yet.</p>`;
}

function surfaceAt(lat, i) {
  const tr = S.tr, half = tr.width / 2, a = Math.abs(lat);
  if (a <= half + 0.4) return { grip: 1, drag: 0, kind: "track" };
  if (a <= half + 1.5 && tr.kerbMask[i]) return { grip: 0.96, drag: 0.2, kind: "kerb" };
  if (S.def.street) return { grip: 0.9, drag: 0.3, kind: "runoff" };
  if (S.def.key === "bahrain") return { grip: 0.82, drag: 0.8, kind: "runoff" };
  return { grip: 0.55, drag: 6, kind: "grass" };
}

function step(dt, inp) {
  const pl = S.player, ph = pl.phys, tr = S.tr;
  S.t += dt;
  // race start lights
  if (S.mode === "race" && !S.started) {
    const L = S.lights; L.t += dt;
    if (L.phase === 0 && L.t > 2) { L.phase = 1; L.t = 0; L.n = 1; sound.beep(600); }
    else if (L.phase === 1 && L.t > 1) { L.t = 0; if (L.n < 5) { L.n++; sound.beep(600); } else { L.phase = 2; L.hold = 0.4 + Math.random() * 2.2; } }
    else if (L.phase === 2 && L.t > L.hold) { L.phase = 3; L.n = 0; S.started = true; S.raceStart = S.t; sound.beep(1200, 0.4); flash("LIGHTS OUT!", 1.5, "go"); }
    for (let i = 0; i < 5; i++) S.world.lights[i].color.set(i < L.n ? "#ff1a1a" : "#220000");
    // cars are held on the grid until the lights go out (revving is allowed)
    inp = { ...inp, throttle: 0, brake: 1, boost: false };
  } else if (S.mode === "race" && S.lights.phase === 3) {
    S.lights.t += dt; if (S.lights.t > 3) { S.lights.phase = 4; }
  }
  if (pl.finished != null && S.mode === "race") inp = { ...inp, throttle: Math.min(inp.throttle, 0.35) };

  // surface & physics
  const loc = tr.locate(ph.x, ph.z, pl.hint, tmpLoc); pl.hint = loc.i;
  const surf = surfaceAt(loc.lat, loc.i);
  pl.surface = surf.kind;
  ph.step(dt, inp, surf);
  // walls
  const loc2 = tr.locate(ph.x, ph.z, pl.hint); pl.hint = loc2.i;
  const wl = tr.wallL[loc2.i] - 1.0, wr = tr.wallR[loc2.i] - 1.0;
  if (loc2.lat > wr || loc2.lat < -wl) {
    const side = loc2.lat > 0 ? 1 : -1, lim = side > 0 ? wr : -wl;
    const rx = tr.rx[loc2.i], rz = tr.rz[loc2.i];
    const push = loc2.lat - lim;
    ph.x -= rx * push; ph.z -= rz * push;
    // world velocity
    const c = Math.cos(ph.yaw), sn = Math.sin(ph.yaw);
    let vx = ph.u * c - ph.v * sn, vz = ph.u * sn + ph.v * c;
    const vn = vx * rx + vz * rz;
    if (vn * side > 0) {
      const impact = Math.abs(vn);
      vx -= rx * vn * 1.3; vz -= rz * vn * 1.3;
      const fr = Math.max(0.55, 1 - impact * 0.035); vx *= fr; vz *= fr;
      ph.u = vx * c + vz * sn; ph.v = -vx * sn + vz * c; ph.r *= 0.5;
      if (impact > 2) { input.rumble(Math.min(1, impact / 15), 0.6, 180); sound.thump(impact); }
      if (impact > 9 && settings.damage && S.mode === "race") { ph.wingDamage = Math.min(0.5, ph.wingDamage + 0.12); flash("Front wing damage", 2, "bad"); }
    }
  }
  if (surf.kind === "kerb" && ph.speed > 10) input.rumble(0.1, 0.35, 60);
  if (surf.kind === "grass" && ph.speed > 5) input.rumble(0.35, 0.2, 60);

  // AI
  const others = [];
  const pS = tr.locate(ph.x, ph.z, pl.hint);
  others.push({ s: pS.s, lat: pS.lat, v: ph.u });
  for (const a of S.ai) others.push({ s: a.s, lat: a.lat, v: a.v, ref: a });
  for (const a of S.ai) {
    const o = others.filter((x) => x.ref !== a);
    if (a.finished != null && S.mode === "race") { a.v = Math.max(0, a.v - 3 * dt); a.pace = 0.7; }
    a.update(dt, o, S.started);
  }
  collide(pS);

  // lap timing
  timing(pS);
  // ghost record
  if (pl.lapStart != null) { pl.recT += dt; if (pl.recT >= 0.05) { pl.recT = 0; pl.rec.push([+ph.x.toFixed(2), +ph.z.toFixed(2), +ph.yaw.toFixed(3)]); } }
  // AI timing
  if (S.mode === "race") for (const a of S.ai) aiTiming(a);
}

function collide(pS) {
  const ph = S.player.phys, tr = S.tr;
  const c = Math.cos(ph.yaw), sn = Math.sin(ph.yaw);
  for (const a of S.ai) {
    const dx = a.x - ph.x, dz = a.z - ph.z;
    if (dx * dx + dz * dz > 49) continue;
    // two circles per car
    const ac = Math.cos(a.yaw), as = Math.sin(a.yaw);
    for (const pf of [1.5, -1.5]) for (const af of [1.5, -1.5]) {
      const px = ph.x + c * pf, pz = ph.z + sn * pf, qx = a.x + ac * af, qz = a.z + as * af;
      const ddx = qx - px, ddz = qz - pz, d = Math.hypot(ddx, ddz), R = 2.0;
      if (d < R && d > 0.01) {
        const nx = ddx / d, nz = ddz / d, o = R - d;
        ph.x -= nx * o * 0.5; ph.z -= nz * o * 0.5;
        // move AI along track normal
        const lat = nx * tr.lerpArr(tr.rx, a.s) + nz * tr.lerpArr(tr.rz, a.s);
        a.lat += lat * o * 0.5; a.latV += lat * 2;
        // relative velocity
        const vx = ph.u * c - ph.v * sn, vz = ph.u * sn + ph.v * c;
        const avx = a.v * ac, avz = a.v * as;
        const rel = (vx - avx) * nx + (vz - avz) * nz;
        if (rel > 0) {
          const j = rel * 0.55;
          const nvx = vx - nx * j, nvz = vz - nz * j;
          ph.u = nvx * c + nvz * sn; ph.v = -nvx * sn + nvz * c;
          const along = nx * ac + nz * as; a.v = Math.max(0, a.v + j * along);
          ph.r += (Math.random() - 0.5) * rel * 0.05;
          if (rel > 1.5) { input.rumble(Math.min(1, rel / 10), 0.8, 150); sound.thump(rel); }
          if (rel > 8 && settings.damage && S.mode === "race") { ph.wingDamage = Math.min(0.5, ph.wingDamage + 0.08); flash("Contact · wing damage", 2, "bad"); }
        }
      }
    }
  }
}

function crossed(prevS, s, L) { return prevS > L - 80 && s < 80; }

function timing(loc) {
  const pl = S.player, tr = S.tr, L = tr.length, ph = pl.phys;
  const s = loc.s;
  // track limits
  if (Math.abs(loc.lat) > tr.width / 2 + 1.6 && pl.lapStart != null) {
    if (S.mode === "practice" && pl.valid) { pl.valid = false; flash("TRACK LIMITS · lap deleted", 2, "bad"); }
    if (S.mode === "race" && !pl._tl) { pl._tl = true; pl.warnings++; if (pl.warnings >= 4 && pl.warnings % 4 === 0) { pl.penalty += 5; flash("Track limits · +5 s penalty", 2.5, "bad"); } else flash(`Track limits warning ${pl.warnings}`, 1.6, "bad"); }
  } else if (Math.abs(loc.lat) < tr.width / 2) pl._tl = false;
  // sectors
  if (pl.lapStart != null) {
    const secB = [L / 3, (2 * L) / 3];
    if (pl.sectorIdx < 2 && s >= secB[pl.sectorIdx] && s < secB[pl.sectorIdx] + 200) {
      const st = S.t - pl.sectorStart; pl.sectors[pl.sectorIdx] = st; pl.sectorStart = S.t;
      sectorFlash(pl.sectorIdx, st); pl.sectorIdx++;
    }
    // live delta
    if (S.bestAt) { const k = Math.floor(s / L * S.bestAt.length) % S.bestAt.length; pl.delta = (S.t - pl.lapStart) - S.bestAt[k]; }
    // distance samples for this lap (for delta of next laps)
    if (!pl.distAt) pl.distAt = [];
    const k = Math.floor((s / L) * 200); if (pl.distAt[k] == null) pl.distAt[k] = +(S.t - pl.lapStart).toFixed(3);
  }
  // race timing points
  if (S.mode === "race") {
    const prog = (pl.lapCount) * L + s;
    const key = Math.floor(prog / (L / 20)); if (pl.tp[key] == null && S.started) pl.tp[key] = S.t;
    pl.progress = prog;
  }
  if (crossed(pl.prevS, s, L)) {
    // only count if moving forward with sectors done (or out lap / start)
    if (pl.lapStart != null && pl.sectorIdx >= 2) {
      const lt = S.t - pl.lapStart; const st = S.t - pl.sectorStart; pl.sectors[2] = st; sectorFlash(2, st);
      const lap = { time: lt, sectors: pl.sectors.slice(0, 3), valid: pl.valid };
      S.laps.push(lap); S.lastLap = lt;
      if (lap.valid) {
        lap.sectors.forEach((x, i) => { if (S.bestSectors[i] == null || x < S.bestSectors[i]) S.bestSectors[i] = x; });
        if (S.best == null || lt < S.best) {
          const prev = S.best; S.best = lt;
          flash(prev == null ? `Lap ${fmt(lt)}` : `PERSONAL BEST ${fmt(lt)} (${fmtGap(lt - prev)})`, 3, "pb");
          const at = []; for (let k = 0; k < 200; k++) at[k] = pl.distAt?.[k] ?? (k ? at[k - 1] : 0);
          S.bestAt = at;
          if (S.mode === "practice") {
            try { localStorage.setItem("racer_ghost_" + S.def.key, JSON.stringify({ time: lt, dt: 0.05, f: pl.rec, at })); } catch (e) {}
            S.gdata = { time: lt, dt: 0.05, f: pl.rec, at };
            if (!S.ghost && settings.ghost) { S.ghost = buildCar("#ffffff", "#ffffff", "", "#ffffff", 1); S.ghost.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.28; o.material.depthWrite = false; } }); S.scene.add(S.ghost); }
          }
        } else flash(`Lap ${fmt(lt)} (${fmtGap(lt - S.best)})`, 2.5);
        const tm = pl.team, d = pl.d;
        if (loadLB(S.def.key).length < 10 || lt < loadLB(S.def.key).slice(-1)[0].time) addLB(S.def.key, { time: lt, driver: d.name, team: tm.id, compound: ph.setup.compound, date: new Date().toISOString().slice(0, 10), mode: S.mode });
      } else flash(`Lap ${fmt(lt)} · invalid`, 2.5, "bad");
    }
    if (S.mode === "race" && S.started) {
      pl.lapCount++;
      if (pl.lapCount >= settings.laps && pl.finished == null) { pl.finished = S.t - S.raceStart + pl.penalty; flash("CHEQUERED FLAG", 3, "pb"); S.finishT = S.t; }
    }
    pl.lapStart = S.t; pl.sectorStart = S.t; pl.sectorIdx = 0; pl.sectors = []; pl.valid = true; pl.rec = []; pl.distAt = [];
  }
  pl.prevS = s;
  if (S.mode === "race" && S.finishT != null && (S.t - S.finishT > 4 && S.ai.every((a) => a.finished != null) || S.t - S.finishT > 25)) showResults();
}

function aiTiming(a) {
  const L = S.tr.length;
  if (crossed(a.prevS, a.s, L) && S.started) {
    a.lapCount++;
    const leaderDone = S.player.finished != null || S.ai.some((x) => x.finished != null);
    if ((a.lapCount >= settings.laps || (leaderDone && a.lapCount >= 1)) && a.finished == null) a.finished = S.t - S.raceStart;
  }
  a.prevS = a.s;
  a.progress = a.lapCount * L + a.s;
  const key = Math.floor(a.progress / (L / 20)); if (a.tp[key] == null && S.started) a.tp[key] = S.t;
}

function sectorFlash(i, t) {
  const el = $("sec" + i); const b = S.bestSectors[i];
  el.className = "sec " + (b == null || t < b ? "purple" : t - b < 0.2 ? "green" : "yellow");
  el.textContent = t.toFixed(3);
}

function standings() {
  const L = S.tr.length;
  const list = [{ me: true, code: S.player.d.code, team: S.player.team, progress: S.player.progress ?? 0, tp: S.player.tp, finished: S.player.finished, penalty: S.player.penalty }]
    .concat(S.ai.map((a) => ({ me: false, code: a.code, team: a.team, progress: a.progress ?? (a.lapCount * L + a.s), tp: a.tp, finished: a.finished, name: a.d.name })));
  list.sort((a, b) => {
    if (a.finished != null && b.finished != null) return a.finished - b.finished;
    if (a.finished != null) return -1; if (b.finished != null) return 1;
    return b.progress - a.progress;
  });
  // gaps to the car ahead/leader using timing points
  const lead = list[0];
  for (const c of list) {
    const k = Math.floor(c.progress / (L / 20));
    c.gap = c === lead ? null : lead.tp[k] != null && c.tp[k] != null ? c.tp[k] - lead.tp[k] : null;
  }
  return list;
}

function showResults() {
  if (S.over) return; S.over = true;
  const list = standings();
  const leadT = list.find((c) => c.finished != null)?.finished || 0;
  const L = S.tr.length;
  const rows = list.map((c, i) => {
    let time;
    if (c.finished != null) time = i === 0 ? fmt(c.finished) : fmtGap(c.finished - leadT);
    else { const lapsDown = Math.max(0, settings.laps - Math.floor(c.progress / L)); time = lapsDown >= 1 ? `+${lapsDown} lap${lapsDown > 1 ? "s" : ""}` : "+ " + (c.gap ?? 0).toFixed(1); }
    const d = c.me ? S.player.d : DRIVERS.find((x) => x.code === c.code);
    return `<tr class="${c.me ? "me" : ""}"><td>${i + 1}</td><td><i class="tc" style="background:${c.team.col}"></i>${esc(d.name)}</td><td>${esc(c.team.name)}</td><td>${time}${c.me && c.penalty ? ` <small class="bad">(incl. +${c.penalty}s)</small>` : ""}</td><td>${PTS[i] || 0}</td></tr>`;
  });
  const myPos = list.findIndex((c) => c.me) + 1;
  $("resTitle").textContent = `Finished P${myPos} · ${S.def.gp}`;
  $("resBody").innerHTML = `<table><tr><th>Pos</th><th>Driver</th><th>Team</th><th>Time</th><th>Pts</th></tr>${rows.join("")}</table><p class="mut">Fastest lap (you): ${fmt(S.best)}</p>`;
  $("results").hidden = false; sound.silence(); focusFirst();
}

// ---------- HUD ----------
let hudT = 0;
function updateHUD(inp) {
  const pl = S.player, ph = pl.phys;
  const spd = ph.speed * (settings.units === "mph" ? 2.23694 : 3.6);
  $("spd").textContent = Math.round(spd);
  $("spdU").textContent = settings.units === "mph" ? "MPH" : "KM/H";
  $("gear").textContent = ph.u < -0.5 ? "R" : ph.speed < 0.5 && ph.throttle < 0.05 ? "N" : ph.gear;
  const leds = Math.max(0, Math.min(15, Math.round(((ph.rpm - 8000) / (REDLINE - 8000)) * 15)));
  const ledEls = $("leds").children;
  for (let i = 0; i < 15; i++) ledEls[i].className = i < leds ? (i < 5 ? "g" : i < 10 ? "r" : "b") : "";
  $("ersBar").style.width = (ph.battery / 4) * 100 + "%";
  $("ers").className = "ers" + (ph.boostOn ? " on" : "");
  $("aero").className = "tag" + (ph.straightMode ? " on" : "");
  $("tcTag").className = "tag" + (ph.tcActive ? " on" : "") + (settings.tc ? "" : " off");
  $("absTag").className = "tag" + (settings.abs ? (inp.brake > 0.9 && ph.speed > 20 ? " on" : "") : " off");
  $("thrBar").style.height = ph.throttle * 100 + "%";
  $("brkBar").style.height = ph.brake * 100 + "%";
  hudT -= 1 / 60;
  if (hudT <= 0) {
    hudT = 0.1;
    const c = COMPOUNDS[ph.setup.compound];
    const tcol = (T) => (T < c.ideal - 25 ? "#3a8bff" : T > c.ideal + 25 ? "#ff4040" : "#3fd06a");
    $("tyre").innerHTML = `<i style="border-color:${c.col}">${ph.setup.compound}</i>
      <div><span style="color:${tcol(ph.tyreT[0])}">F ${Math.round(ph.tyreT[0])}°</span> <span>${Math.round((1 - ph.wear[0]) * 100)}%</span></div>
      <div><span style="color:${tcol(ph.tyreT[1])}">R ${Math.round(ph.tyreT[1])}°</span> <span>${Math.round((1 - ph.wear[1]) * 100)}%</span></div>`;
    $("fuel").textContent = `Fuel ${Math.max(0, ph.fuel).toFixed(1)} kg${ph.wingDamage ? ` · wing −${Math.round(ph.wingDamage * 100)}%` : ""}`;
    const cur = pl.lapStart != null ? S.t - pl.lapStart : null;
    $("lapNow").textContent = fmt(cur);
    $("lapNow").className = pl.valid ? "" : "bad";
    $("lapLast").textContent = fmt(S.lastLap);
    $("lapBest").textContent = fmt(S.best);
    const dEl = $("delta");
    if (pl.delta != null && cur != null && S.bestAt) { dEl.textContent = fmtGap(pl.delta); dEl.className = pl.delta <= 0 ? "good" : "bad"; } else { dEl.textContent = ""; }
    if (S.mode === "race") {
      const list = standings();
      const pos = list.findIndex((c) => c.me) + 1;
      $("pos").innerHTML = `P${pos}<small>/${list.length}</small>`;
      $("lapCnt").textContent = `LAP ${Math.max(1, Math.min(settings.laps, pl.lapCount + 1))}/${settings.laps}`;
      $("tower").innerHTML = list.map((c, i) => `<div class="${c.me ? "me" : ""}"><span>${i + 1}</span><i style="background:${c.team.col}"></i><b>${c.code}</b><em>${i === 0 ? (c.finished != null ? "FIN" : "Leader") : c.gap != null ? "+" + c.gap.toFixed(1) : ""}</em></div>`).join("");
    } else {
      $("pos").innerHTML = "";
      $("lapCnt").textContent = `LAPS ${S.laps.length}`;
    }
    // messages
    S.msg = S.msg.filter((m) => m.until > S.t);
    const m = S.msg[S.msg.length - 1];
    $("msg").textContent = m ? m.text : ""; $("msg").className = m ? "msg " + m.cls : "msg";
    // lights
    if (S.mode === "race") {
      const n = S.lights.n, lb = $("lightsBox").children;
      for (let i = 0; i < 5; i++) lb[i].className = i < n ? "on" : "";
      $("lightsBox").hidden = S.lights.phase >= 4 || (S.lights.phase === 3 && S.lights.t > 1.5);
    }
    // minimap
    const mc = $("mini"), g = mc.getContext("2d"); drawMini(mc, S.def);
    const M = mc._map;
    for (const a of S.ai) { g.fillStyle = a.team.col; g.beginPath(); g.arc(a.x * M.sc + M.ox, a.z * M.sc + M.oz, 3, 0, 7); g.fill(); }
    g.fillStyle = "#fff"; g.strokeStyle = "#000"; g.lineWidth = 2; g.beginPath(); g.arc(ph.x * M.sc + M.ox, ph.z * M.sc + M.oz, 5, 0, 7); g.fill(); g.stroke();
  }
}

// ---------- render ----------
const tmpV = new THREE.Vector3();
function render(inp, dtR = 1 / 60) {
  if (!S) return;
  const ph = S.player.phys, mesh = S.player.mesh;
  mesh.position.set(ph.x, 0, ph.z); mesh.rotation.y = -ph.yaw;
  // small body roll/pitch
  mesh.rotation.z = THREE.MathUtils.clamp(-ph.ax * 0.0018, -0.03, 0.03);
  mesh.rotation.x = THREE.MathUtils.clamp(ph.ay * 0.0012, -0.03, 0.03);
  animateCar(mesh, ph.steer * 1.5, ph.u, dtR);
  mesh.userData.flap.rotation.z = ph.straightMode ? 0.05 : 0.35;
  for (const a of S.ai) {
    a.mesh.position.set(a.x, 0, a.z); a.mesh.rotation.y = -a.yaw;
    animateCar(a.mesh, a.steer, a.v, dtR);
  }
  // ghost playback
  if (S.ghost && S.gdata && S.player.lapStart != null) {
    const t = S.t - S.player.lapStart, f = S.gdata.f, k = Math.min(f.length - 1, Math.floor(t / S.gdata.dt));
    if (f.length && t < S.gdata.time) { const [x, z, y] = f[k]; S.ghost.position.set(x, 0, z); S.ghost.rotation.y = -y; S.ghost.visible = true; }
    else S.ghost.visible = false;
  } else if (S.ghost) S.ghost.visible = false;

  // camera
  const c = Math.cos(ph.yaw), sn = Math.sin(ph.yaw);
  const look = inp && inp.look ? -1 : 1;
  let want = tmpV, lookAt = new THREE.Vector3();
  const sp = ph.speed;
  switch (S.camMode) {
    case 0: want.set(ph.x - c * 6.2 * look, 2.0, ph.z - sn * 6.2 * look); lookAt.set(ph.x + c * 5 * look, 0.9, ph.z + sn * 5 * look); break;
    case 1: want.set(ph.x - c * 12 * look, 4.2, ph.z - sn * 12 * look); lookAt.set(ph.x + c * 6 * look, 0.8, ph.z + sn * 6 * look); break;
    case 2: want.set(ph.x - c * 0.6, 1.35, ph.z - sn * 0.6); lookAt.set(ph.x + c * 20 * look, 0.9, ph.z + sn * 20 * look); break;
    default: want.set(ph.x + c * 0.2, 0.95, ph.z + sn * 0.2); lookAt.set(ph.x + c * 20 * look, 0.7, ph.z + sn * 20 * look);
  }
  if (!S.camInit || S.camMode >= 2 || look < 0) { S.camPos.copy(want); S.camLook.copy(lookAt); S.camInit = true; }
  else { S.camPos.lerp(want, 1 - Math.exp(-dtR * 14)); S.camLook.lerp(lookAt, 1 - Math.exp(-dtR * 22)); }
  camera.position.copy(S.camPos); camera.lookAt(S.camLook);
  camera.fov = 60 + Math.min(14, sp * 0.1); camera.updateProjectionMatrix();
  mesh.visible = S.camMode !== 3;
  // sun follows the player for shadows
  const sun = S.world.sun; sun.position.set(ph.x + 60, 120, ph.z + 40); sun.target.position.set(ph.x, 0, ph.z);
  renderer.render(S.scene, camera);
  // sound
  if (!S.paused) {
    let near = null, nd = 1e9;
    for (const a of S.ai) { const d = Math.hypot(a.x - ph.x, a.z - ph.z); if (d < nd) { nd = d; near = a; } }
    sound.update(ph, near ? { rpm: near.rpm, dist: nd } : null);
  }
}

show("menu");
resize();
// debug helpers (used by automated tests): fast-forward the simulation with the autopilot
window.__racer = {
  get S() { return S; }, settings, startSession, loadSetup,
  ff(sec) {
    const n = Math.round(sec / DT);
    for (let i = 0; i < n && S && !S.over; i++) {
      const a = autopilot(S.tr, S.player.phys, S.profile, S.player.hint);
      step(DT, { steer: a.steer, throttle: a.throttle, brake: a.brake, boost: false, reverse: 0, events: new Set() });
    }
  },
};
