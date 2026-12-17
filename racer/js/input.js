// Keyboard + gamepad input. Works with the browser "standard" mapping (Xbox, DualShock 4,
// DualSense and most third-party pads in XInput mode) and with non-standard pads through
// a per-controller remap stored in localStorage.

const LS_KEY = "racer_pads";
export const ACTIONS = [
  ["steer", "Steer (axis)"], ["throttle", "Throttle"], ["brake", "Brake"],
  ["up", "Shift up"], ["down", "Shift down"], ["boost", "Boost (ERS)"],
  ["camera", "Change camera"], ["look", "Look back"], ["reset", "Reset to track"], ["pause", "Pause"],
];
// Keyboard defaults (two slots per action). Escape always pauses as a safety key.
export const KB_ACTIONS = [
  ["throttle", "Throttle"], ["brake", "Brake / reverse"], ["left", "Steer left"], ["right", "Steer right"],
  ["up", "Shift up"], ["down", "Shift down"], ["boost", "Boost (ERS)"], ["camera", "Change camera"],
  ["look", "Look back"], ["reset", "Reset to track"], ["pause", "Pause"], ["line", "Racing line"], ["ghost", "Ghost car"], ["mute", "Mute"],
];
export const KB_DEFAULT = {
  throttle: ["ArrowUp", "KeyW"], brake: ["ArrowDown", "KeyS"], left: ["ArrowLeft", "KeyA"], right: ["ArrowRight", "KeyD"],
  up: ["KeyE", "KeyX"], down: ["KeyQ", "KeyZ"], boost: ["Space", ""], camera: ["KeyC", ""], look: ["KeyB", ""],
  reset: ["KeyR", ""], pause: ["KeyP", "Escape"], line: ["KeyL", ""], ghost: ["KeyG", ""], mute: ["KeyM", ""],
};
export const keyLabel = (c) => !c ? "—" : c.replace(/^Key/, "").replace(/^Digit/, "").replace(/^Arrow(.*)/, (m, d) => ({ Up: "↑", Down: "↓", Left: "←", Right: "→" })[d]).replace("Space", "Space").replace("Escape", "Esc");

// Standard mapping defaults: b = button index, a = axis index
const STD = {
  steer: { a: 0 }, throttle: { b: 7 }, brake: { b: 6 },
  up: { b: 5 }, down: { b: 4 }, boost: { b: 0 }, camera: { b: 3 }, look: { b: 1 }, reset: { b: 2 }, pause: { b: 9 },
};

export function padType(id = "") {
  const s = id.toLowerCase();
  if (/054c|dualshock|dualsense|wireless controller|playstation|ps4|ps5/.test(s)) return "ps";
  if (/045e|xbox|xinput|x-box/.test(s)) return "xbox";
  return "generic";
}
const GLYPH = {
  ps: { 0: "✕", 1: "○", 2: "□", 3: "△", 4: "L1", 5: "R1", 6: "L2", 7: "R2", 9: "Options", 8: "Share" },
  xbox: { 0: "A", 1: "B", 2: "X", 3: "Y", 4: "LB", 5: "RB", 6: "LT", 7: "RT", 9: "Menu", 8: "View" },
  generic: {},
};
export function bindLabel(type, b) {
  if (!b) return "—";
  if (b.b !== undefined) return GLYPH[type][b.b] || `Button ${b.b}`;
  return `Axis ${b.a}${b.dir ? (b.dir > 0 ? "+" : "−") : ""}`;
}

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered this frame
    this.cfg = { deadzone: 0.08, steerLinearity: 1.4, triggerDead: 0.04, vibration: true, invertSteer: false, steerSens: 1 };
    this.maps = {};
    try { const d = JSON.parse(localStorage.getItem(LS_KEY) || "{}"); this.maps = d.maps || {}; Object.assign(this.cfg, d.cfg || {}); } catch (e) {}
    this.kb = JSON.parse(JSON.stringify(KB_DEFAULT));
    try { const k = JSON.parse(localStorage.getItem("racer_keys") || "null"); if (k) for (const a in KB_DEFAULT) if (Array.isArray(k[a])) this.kb[a] = k[a]; } catch (e) {}
    this.keyListen = null;
    this.prevBtn = {};
    this.kSteer = 0;
    this.listening = null; // remap in progress
    this.padIndex = -1;
    addEventListener("keydown", (e) => {
      if (this.keyListen) {
        e.preventDefault(); e.stopPropagation();
        const L = this.keyListen; this.keyListen = null;
        if (e.code !== "Escape" || L.action === "pause") {
          for (const a in this.kb) this.kb[a] = this.kb[a].map((c) => (c === e.code ? "" : c)); // no duplicates
          this.kb[L.action][L.slot] = e.code; this.saveKeys();
        }
        L.cb && L.cb(); return;
      }
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.key !== "Escape") return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (/Arrow|Space/.test(e.code) && document.body.dataset.mode === "drive") e.preventDefault();
    });
    addEventListener("keyup", (e) => this.keys.delete(e.code));
    addEventListener("blur", () => this.keys.clear());
    addEventListener("gamepadconnected", (e) => { this.padIndex = e.gamepad.index; this.onPad && this.onPad(e.gamepad); });
    addEventListener("gamepaddisconnected", () => { this.padIndex = -1; this.onPad && this.onPad(null); });
  }

  saveKeys() { try { localStorage.setItem("racer_keys", JSON.stringify(this.kb)); } catch (e) {} }
  resetKeys() { this.kb = JSON.parse(JSON.stringify(KB_DEFAULT)); this.saveKeys(); }
  listenKey(action, slot, cb) { this.keyListen = { action, slot, cb }; }
  save() { localStorage.setItem(LS_KEY, JSON.stringify({ maps: this.maps, cfg: this.cfg })); }

  pad() {
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { pads = []; }
    if (this.padIndex >= 0 && pads[this.padIndex]) return pads[this.padIndex];
    for (const p of pads) if (p && p.connected) { this.padIndex = p.index; return p; }
    return null;
  }

  mapFor(p) {
    if (!p) return STD;
    const m = this.maps[p.id];
    if (m) return { ...STD, ...m };
    return STD; // standard mapping or best guess for non-standard pads
  }

  // value of a binding 0..1 (buttons/triggers) or -1..1 for steer axis
  _val(p, b, kind) {
    if (!b) return 0;
    if (b.b !== undefined) { const bt = p.buttons[b.b]; return bt ? (typeof bt === "object" ? bt.value || (bt.pressed ? 1 : 0) : bt) : 0; }
    const v = p.axes[b.a] || 0;
    if (kind === "axis") return b.inv ? -v : v;
    // axis used as trigger/button: rest..full mapping
    if (b.rest !== undefined) { const r = (v - b.rest) / ((b.full ?? 1) - b.rest); return Math.max(0, Math.min(1, r)); }
    return Math.max(0, (b.dir || 1) * v);
  }

  // Remap: call startListen(action, cb). Next significant pad change binds it.
  startListen(action, cb) {
    const p = this.pad(); if (!p) return false;
    this.listening = { action, cb, rest: p.axes.slice(), id: p.id, t: performance.now() };
    return true;
  }
  _listen(p) {
    const L = this.listening; if (!L || performance.now() - L.t < 250) return;
    for (let i = 0; i < p.buttons.length; i++) {
      const b = p.buttons[i]; if (b.pressed || b.value > 0.5) return this._bind(p, { b: i });
    }
    for (let i = 0; i < p.axes.length; i++) {
      const d = p.axes[i] - (L.rest[i] || 0);
      if (Math.abs(d) > 0.6) {
        if (L.action === "steer") return this._bind(p, { a: i, inv: d < 0 });
        return this._bind(p, { a: i, rest: L.rest[i] || 0, full: Math.sign(d) * 1 });
      }
    }
  }
  _bind(p, bind) {
    const L = this.listening; this.listening = null;
    const m = (this.maps[p.id] = this.maps[p.id] || {});
    m[L.action] = bind; this.save(); L.cb && L.cb(bind);
  }
  resetMap() { const p = this.pad(); if (p) { delete this.maps[p.id]; this.save(); } }

  rumble(strong, weak, ms = 120) {
    if (!this.cfg.vibration) return;
    const p = this.pad(); const a = p && p.vibrationActuator;
    if (a && a.playEffect) a.playEffect("dual-rumble", { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {});
  }

  // Called once per frame. Returns driving inputs + edge-triggered actions.
  poll(dt) {
    const k = this.keys, out = { steer: 0, throttle: 0, brake: 0, boost: false, reverse: 0, events: new Set(), source: "kb" };
    // keyboard (remappable)
    const K = this.kb, has = (a) => K[a].some((c) => c && k.has(c)), hit = (a) => K[a].some((c) => c && this.pressed.has(c));
    const left = has("left"), right = has("right");
    const target = (right ? 1 : 0) - (left ? 1 : 0);
    const rate = target === 0 ? 6 : (Math.sign(target) !== Math.sign(this.kSteer) ? 7 : 3.2);
    this.kSteer += Math.max(-rate * dt, Math.min(rate * dt, target - this.kSteer));
    let steer = this.kSteer;
    let thr = has("throttle") ? 1 : 0;
    let brk = has("brake") ? 1 : 0;
    let boost = has("boost");
    const ev = out.events;
    const P = this.pressed;
    for (const a of ["up", "down", "camera", "reset", "pause", "mute", "ghost", "line"]) if (hit(a)) ev.add(a);
    if (P.has("Escape")) ev.add("pause");
    out.look = has("look");
    P.clear();

    // gamepad
    const p = this.pad();
    if (p) {
      if (this.listening) { this._listen(p); return out; }
      const m = this.mapFor(p), c = this.cfg;
      let sx = this._val(p, m.steer, "axis");
      if (c.invertSteer) sx = -sx;
      const dz = c.deadzone;
      sx = Math.abs(sx) < dz ? 0 : Math.sign(sx) * (Math.abs(sx) - dz) / (1 - dz);
      sx = Math.sign(sx) * Math.pow(Math.abs(sx), c.steerLinearity) * c.steerSens;
      const t = this._val(p, m.throttle), b = this._val(p, m.brake);
      const td = c.triggerDead;
      const tv = t < td ? 0 : (t - td) / (1 - td), bv = b < td ? 0 : (b - td) / (1 - td);
      if (Math.abs(sx) > 0.001 || tv > 0 || bv > 0) out.source = "pad";
      if (Math.abs(sx) > Math.abs(steer)) steer = Math.max(-1, Math.min(1, sx));
      thr = Math.max(thr, tv); brk = Math.max(brk, bv);
      const btn = (name) => { const v = this._val(p, m[name]) > 0.5; const was = this.prevBtn[name]; this.prevBtn[name] = v; return v && !was; };
      for (const a of ["up", "down", "camera", "reset", "pause"]) if (btn(a)) ev.add(a);
      if (this._val(p, m.boost) > 0.5) boost = true;
      if (this._val(p, m.look) > 0.5) out.look = true;
      out.padBrake = bv;
      // d-pad for menus (standard mapping 12-15)
      out.nav = { up: btn2(this, p, 12), down: btn2(this, p, 13), left: btn2(this, p, 14), right: btn2(this, p, 15), ok: btn2(this, p, 0), back: btn2(this, p, 1), start: btn2(this, p, 9), lb: btn2(this, p, 4), rb: btn2(this, p, 5) };
      // left stick as menu nav too
      const ay = p.axes[1] || 0, ax = p.axes[0] || 0;
      const nav = out.nav;
      const st = (this._stick = this._stick || { t: 0 });
      st.t -= dt;
      if (st.t <= 0) {
        if (ay < -0.6) { nav.up = true; st.t = 0.22; } else if (ay > 0.6) { nav.down = true; st.t = 0.22; }
        else if (ax < -0.6) { nav.left = true; st.t = 0.18; } else if (ax > 0.6) { nav.right = true; st.t = 0.18; }
      }
      if (Math.abs(ay) < 0.3 && Math.abs(ax) < 0.3) st.t = 0;
    }
    out.steer = steer; out.throttle = thr; out.brake = brk; out.boost = boost;
    return out;
  }
}

function btn2(self, p, i) {
  const key = "_b" + i; const b = p.buttons[i]; const v = !!(b && (b.pressed || b.value > 0.5));
  const was = self.prevBtn[key]; self.prevBtn[key] = v; return v && !was;
}
