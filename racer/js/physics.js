// Player car physics: single-track (bicycle) model with load transfer, aero,
// combined tyre slip, tyre temperature/wear, 8-speed gearbox, ERS boost and setup effects.
import { COMPOUNDS } from "./data.js";

const G = 9.81, RHO = 1.2;
export const REDLINE = 12500, IDLE = 4000, GEARS = 8;

export class CarPhysics {
  constructor(setup, opts = {}) {
    this.opts = opts; // {perf (team factor ~0.97..1.02), wearMul, assists}
    this.x = 0; this.z = 0; this.yaw = 0;
    this.u = 0; this.v = 0; this.r = 0;
    this.steer = 0; this.throttle = 0; this.brake = 0;
    this.gear = 1; this.rpm = IDLE; this.shiftTimer = 0;
    this.ax = 0; this.ay = 0;
    this.battery = 4.0; // MJ
    this.boostOn = false; this.straightMode = false;
    this.tyreT = [80, 80]; // front, rear (C)
    this.wear = [0, 0];
    this.slipF = 0; this.slipR = 0; this.lockF = false; this.lockR = false; this.spin = false;
    this.surface = "track";
    this.wingDamage = 0;
    this.fuelUsed = 0;
    this.distance = 0;
    this.applySetup(setup);
  }

  applySetup(s) {
    this.setup = { ...s };
    const p = this.opts.perf || 1;
    this.comp = COMPOUNDS[s.compound] || COMPOUNDS.S;
    this.fuel = s.fuel - this.fuelUsed;
    // aero
    const rake = s.rideR - s.rideF; // mm
    const heightGain = 1 + (26 - s.rideF) * 0.004 + (rake - 32) * 0.0015;
    const platform = 1 + ((s.suspF + s.suspR) / 2 - 20) * 0.0015;
    this.clF = (1.8 + 0.032 * s.frontWing) * heightGain * platform * (0.97 + 0.03 * p);
    this.clR = (2.3 + 0.036 * s.rearWing) * heightGain * platform * (0.97 + 0.03 * p);
    const balShift = (rake - 32) * 0.004;
    this.clF *= 1 + balShift; this.clR *= 1 - balShift;
    this.cdA = 0.78 + 0.0032 * s.frontWing + 0.0072 * s.rearWing + s.toeF * 0.04 + s.toeR * 0.04;
    // geometry
    this.camberLatF = 1 + (-s.camberF - 2.5) * 0.035;
    this.camberLatR = 1 + (-s.camberR - 1.0) * 0.03;
    this.camberLong = 1 - (-s.camberF - 2.5) * 0.035;
    this.turnIn = 1 + s.toeF * 0.35;
    this.rearStab = 1 + s.toeR * 0.12;
    // mechanical balance: positive = stiffer front = understeer
    const mb = ((s.suspF - s.suspR) / 40 + (s.arbF - s.arbR) / 20) / 2;
    this.mechF = (1 - 0.05 * mb) * (1 + (21 - s.suspF) * 0.0012);
    this.mechR = (1 + 0.05 * mb) * (1 + (21 - s.suspR) * 0.0012);
    // pressures
    this.pressF = 1 + (23 - s.pressF) * 0.012;
    this.pressR = 1 + (21 - s.pressR) * 0.012;
    this.wearMulF = (1 + (23 - s.pressF) * 0.08) * (1 + (-s.camberF - 3) * 0.2) * (1 + s.toeF * 0.4);
    this.wearMulR = (1 + (21 - s.pressR) * 0.08) * (1 + (-s.camberR - 1.5) * 0.2) * (1 + s.toeR * 0.3);
    this.rollRes = 0.012 + (25 - (s.pressF + s.pressR) / 2) * 0.0012;
    // gearbox: top gear speed at redline 300..350 km/h
    this.vTop = (300 + (s.finalDrive - 1) * 5) / 3.6;
    const v1 = this.vTop * 0.3;
    this.gearV = [];
    for (let g = 0; g < GEARS; g++) this.gearV.push(v1 * Math.pow(this.vTop / v1, g / (GEARS - 1)));
    this.power = 560000 * p; // W, ICE + baseline deploy
    this.boostPower = 150000;
    this.diffOn = s.diffOn / 100; this.diffOff = s.diffOff / 100;
    this.bias = s.brakeBias / 100; this.brakeP = s.brakePressure / 100;
  }

  get mass() { return 768 + Math.max(0, this.fuel) + 80; } // car + fuel + driver ballast approx
  get speed() { return Math.hypot(this.u, this.v); }

  // Simplified constants for the AI speed profile (same car on default setup)
  static profileCar(perf = 1) {
    const mass = 768 + 30 + 80;
    const cl = (1.8 + 0.032 * 26 + 2.3 + 0.036 * 24);
    return { mu: 1.95, dfK: (0.5 * RHO * cl) / mass, dragK: (0.5 * RHO * 1.06) / mass, power: 560000 * perf, mass, brakeK: 0.93, vmax: 330 / 3.6 };
  }

  tyreGrip(axle) {
    const T = this.tyreT[axle], c = this.comp;
    const dt = (T - c.ideal) / 45;
    const temp = Math.max(0.78, 1 - dt * dt * 0.22);
    const w = this.wear[axle];
    const wearF = 1 - w * 0.18 - Math.max(0, w - 0.7) * 0.9;
    return 2.05 * c.grip * temp * Math.max(0.5, wearF);
  }

  // inputs: {steer -1..1, throttle 0..1, brake 0..1, boost bool}, surface multipliers from track
  step(dt, inp, surf) {
    const s = this.setup, a = this.opts.assists || {};
    const m = this.mass, L = 3.6, aF = 1.95, bR = L - aF, h = 0.3, Iz = 1150;
    const speed = Math.max(0, this.u);
    // steering: speed-sensitive lock
    const lock = 0.32 / (1 + speed * speed / 1400) + 0.035;
    const target = inp.steer * lock * this.turnIn;
    const rate = 3.5;
    this.steer += Math.max(-rate * dt, Math.min(rate * dt, target - this.steer));
    let delta = this.steer;

    // fuel
    if (this.fuel <= 0) inp = { ...inp, throttle: 0 };
    this.throttle = inp.throttle; this.brake = inp.brake;

    // aero (active aero straight mode reduces drag and downforce)
    this.straightMode = a.activeAero !== false && inp.throttle > 0.97 && Math.abs(inp.steer) < 0.12 && speed > 45 && inp.brake < 0.05;
    const am = this.straightMode ? 0.7 : 1, ad = this.straightMode ? 0.72 : 1;
    const q = 0.5 * RHO * speed * speed;
    let bottom = 1;
    if (s.rideF < 20 && speed > 70) bottom = 1 - (20 - s.rideF) * 0.015 * (0.6 + 0.4 * Math.sin(this.distance * 0.09));
    const dfF = q * this.clF * am * bottom * (1 - this.wingDamage);
    const dfR = q * this.clR * am * bottom;
    const drag = q * this.cdA * ad * (1 - this.wingDamage * 0.2);

    // loads
    const W = m * G;
    let fzF = W * bR / L + dfF - m * this.ax * h / L;
    let fzR = W * aF / L + dfR + m * this.ax * h / L;
    fzF = Math.max(fzF, 300); fzR = Math.max(fzR, 300);
    const muS = surf.grip;
    const muF = this.tyreGrip(0) * muS * this.mechF * this.pressF;
    const muR = this.tyreGrip(1) * muS * this.mechR * this.pressR;
    const capF = muF * fzF, capR = muR * fzR;

    // gearbox & engine
    const vW = Math.max(speed, 0);
    if (this.shiftTimer > 0) this.shiftTimer -= dt;
    const gv = this.gearV[this.gear - 1];
    this.rpm = Math.max(IDLE, Math.min(REDLINE + 200, (vW / gv) * REDLINE));
    if (a.autoGears !== false) {
      if (this.rpm > REDLINE * 0.97 && this.gear < GEARS && this.shiftTimer <= 0) this.shiftUp();
      else if (this.gear > 1 && vW < this.gearV[this.gear - 2] * 0.72 && this.shiftTimer <= 0) this.shiftDown(true);
    }
    const rr = this.rpm / REDLINE;
    const curve = rr > 1 ? 0 : Math.max(0.35, 1 - Math.pow((rr - 0.88) / 0.62, 2));
    let pwr = this.power * curve;
    this.boostOn = !!inp.boost && this.battery > 0 && inp.throttle > 0.5;
    if (this.boostOn) { pwr += this.boostPower; this.battery = Math.max(0, this.battery - this.boostPower * dt / 1e6); }
    let fxDrive = this.shiftTimer > 0 ? 0 : (inp.throttle * pwr) / Math.max(vW, 6);
    // max force a gear can transmit (low gears limited by torque)
    fxDrive = Math.min(fxDrive, 14000 * (this.gearV[0] / gv));
    // traction (longitudinal capacity is higher than lateral: friction ellipse)
    const longK = 1.15;
    const tractionCap = capR * longK * (0.9 + 0.14 * this.diffOn) * this.camberLong;
    const latUse = Math.min(0.95, Math.abs(this.fyRprev || 0) / (capR || 1));
    this.spin = false;
    if (a.tc) {
      const lim = tractionCap * Math.sqrt(1 - latUse * latUse) * 0.95;
      if (fxDrive > lim) { fxDrive = Math.max(lim, 0); this.tcActive = true; } else this.tcActive = false;
    } else if (fxDrive > tractionCap) { fxDrive = tractionCap * 0.82; this.spin = true; }
    // brakes
    let fxBrakeF = 0, fxBrakeR = 0;
    this.lockF = this.lockR = false;
    if (inp.brake > 0 && this.u > 0.5) {
      const total = inp.brake * this.brakeP * 1.05 * (capF + capR) * this.camberLong;
      fxBrakeF = total * this.bias; fxBrakeR = total * (1 - this.bias);
      if (fxBrakeF > capF * 0.97) { if (a.abs) fxBrakeF = capF * 0.96; else { fxBrakeF = capF * 0.8; this.lockF = true; } }
      if (fxBrakeR > capR * 0.97) { if (a.abs) fxBrakeR = capR * 0.96; else { fxBrakeR = capR * 0.78; this.lockR = true; } }
      // harvest
      this.battery = Math.min(4, this.battery + 0.35 * inp.brake * dt * Math.min(1, speed / 30));
    } else if (inp.throttle < 0.05) {
      this.battery = Math.min(4, this.battery + 0.06 * dt);
    }
    // engine braking off-throttle
    const engBrake = inp.throttle < 0.05 ? 1600 * (this.rpm / REDLINE) * (1 + this.diffOff) : 0;

    // tyre lateral forces (combined slip)
    const uu = Math.max(Math.abs(this.u), 2.5);
    const aFslip = Math.atan2(this.v + aF * this.r, uu) - delta * Math.sign(this.u || 1);
    const aRslip = Math.atan2(this.v - bR * this.r, uu);
    this.slipF = aFslip; this.slipR = aRslip;
    const mf = (al, B) => Math.sin(1.4 * Math.atan(B * al));
    const eF = Math.min(1, fxBrakeF / (capF * longK)), eR = Math.min(1, (fxBrakeR + fxDrive) / (capR * longK));
    let fyFmax = capF * this.camberLatF * Math.sqrt(1 - eF * eF);
    let fyRmax = capR * this.camberLatR * Math.sqrt(1 - eR * eR);
    if (this.lockF) fyFmax *= 0.35;
    if (this.lockR) fyRmax *= 0.3;
    if (this.spin) fyRmax *= 0.55;
    const fyF = -fyFmax * mf(aFslip, 9.5);
    const fyR = -fyRmax * 1.08 * mf(aRslip, 9 * this.rearStab);
    this.fyRprev = fyR;

    // longitudinal sum
    const cosd = Math.cos(delta), sind = Math.sin(delta);
    const dirU = Math.sign(this.u) || 0;
    let fx = fxDrive - (fxBrakeF + fxBrakeR + engBrake) * (this.u > 0.3 ? 1 : 0)
      - drag * dirU - this.rollRes * m * G * dirU * (1 + surf.drag) - fyF * sind;
    if (inp.reverse && this.u < 1) fx = -2500 * inp.reverse - drag * dirU;
    const fy = fyR + fyF * cosd;
    let mz = aF * fyF * cosd - bR * fyR;
    // diff yaw damping (on-throttle understeer, off-throttle stability)
    const dYaw = (inp.throttle > 0.05 ? this.diffOn * inp.throttle : this.diffOff * 0.6) * 1800 * this.r * Math.min(1, speed / 20);
    mz -= dYaw;

    this.ax = fx / m; this.ay = fy / m;
    this.u += (this.ax + this.v * this.r) * dt;
    this.v += (this.ay - this.u * this.r) * dt;
    this.r += (mz / Iz) * dt;
    // low-speed kinematic blend to avoid jitter
    if (Math.abs(this.u) < 4) {
      const k = 1 - Math.abs(this.u) / 4;
      const rKin = (this.u * Math.tan(delta)) / L;
      this.r += (rKin - this.r) * k * 0.5;
      this.v *= 1 - k * 0.5;
      if (inp.brake > 0.1 && this.u > 0 && this.u < 1) this.u = Math.max(0, this.u - 8 * dt);
      if (inp.throttle < 0.02 && !inp.reverse && Math.abs(this.u) < 0.4) this.u *= 0.9;
    }
    if (this.u < -12) this.u = -12;
    this.yaw += this.r * dt;
    const c = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    const vx = this.u * c - this.v * sn, vz = this.u * sn + this.v * c;
    this.x += vx * dt; this.z += vz * dt;
    const ds = Math.hypot(vx, vz) * dt;
    this.distance += ds;

    // fuel: ~0.3 kg per km at full throttle (about 1.5 kg a lap)
    const burn = (0.00006 + 0.00026 * inp.throttle) * ds;
    this.fuelUsed += burn; this.fuel -= burn;

    // tyre temperature & wear
    const wm = this.opts.wearMul ?? 1;
    const slipEF = Math.abs(fyF * aFslip) + fxBrakeF * 0.06;
    const slipER = Math.abs(fyR * aRslip) + (fxBrakeR + fxDrive) * 0.05 + (this.spin ? 4000 : 0);
    const cool = 0.006 + speed * 0.00022;
    const amb = 32;
    this.tyreT[0] += (slipEF * 0.0011 - (this.tyreT[0] - amb) * cool) * dt + (this.lockF ? 18 * dt : 0);
    this.tyreT[1] += (slipER * 0.001 - (this.tyreT[1] - amb) * cool) * dt;
    const baseW = (this.comp.wear / 1000) * ds * wm;
    this.wear[0] = Math.min(1, this.wear[0] + baseW * this.wearMulF * (0.5 + slipEF / 8000) + (this.lockF ? 0.002 * dt * wm : 0));
    this.wear[1] = Math.min(1, this.wear[1] + baseW * this.wearMulR * (0.5 + slipER / 8000));
    return { vx, vz };
  }

  shiftUp() { if (this.gear < GEARS) { this.gear++; this.shiftTimer = 0.04; } }
  shiftDown(auto) {
    if (this.gear <= 1) return;
    const v = this.speed, nextV = this.gearV[this.gear - 2];
    if (!auto && v > nextV * 1.02) return; // would over-rev
    this.gear--; this.shiftTimer = 0.03;
  }
}
