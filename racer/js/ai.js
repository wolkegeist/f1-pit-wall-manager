// AI cars: kinematic drivers following the racing line with a speed profile,
// overtaking, defending and avoiding each other and the player.

export class AIDriver {
  constructor(track, profile, d, opts) {
    this.track = track; this.profile = profile; this.d = d;
    // pace factor from car and driver ratings, then difficulty
    const rating = d.carRating * 0.55 + d.st[0] * 0.45; // ~70..95
    this.pace = (0.955 + (rating - 70) * 0.0019) * (opts.difficulty || 1);
    this.consistency = d.st[2];
    this.racecraft = d.st[1];
    this.s = 0; this.lat = 0; this.v = 0; this.latV = 0;
    this.overtakeOff = 0; this.otTimer = 0;
    this.mistake = 0; this.react = 0.15 + Math.random() * 0.35 * (1 - d.st[3] / 140);
    this.x = 0; this.z = 0; this.yaw = 0; this.steer = 0;
    this.gear = 1; this.rpm = 5000;
    this.lapDist = 0; // total distance covered (for race order)
    this.wear = 0;
  }

  place(s, lat) {
    this.s = this.track.wrapS(s); this.lat = lat; this.v = 0;
    this._pose(0);
  }

  targetSpeed(s) {
    const tr = this.track;
    const p = tr.lerpArr(this.profile, s);
    // tyre wear slowly reduces pace
    return p * this.pace * (1 - this.wear * 0.04) * (this.mistake > 0 ? 0.82 : 1);
  }

  // others: array of {s, lat, v, len} of every other car incl. player
  update(dt, others, started) {
    const tr = this.track;
    if (!started) { this._pose(dt); return; }
    if (this.react > 0) { this.react -= dt; this._pose(dt); return; }
    // look ahead for braking
    let vt = this.targetSpeed(this.s);
    const look = Math.max(10, this.v * 0.6);
    for (let d = 8; d < look; d += 8) vt = Math.min(vt, Math.sqrt(this.targetSpeed(this.s + d) ** 2 + 2 * 38 * d));
    // traffic
    const lineLat = tr.lerpArr(tr.lineO, this.s);
    let wantLat = lineLat + this.overtakeOff;
    let follow = Infinity;
    for (const o of others) {
      let ds = o.s - this.s;
      if (ds < -tr.length / 2) ds += tr.length; else if (ds > tr.length / 2) ds -= tr.length;
      const dl = o.lat - this.lat;
      if (ds > 0 && ds < 30 && Math.abs(dl) < 2.4) {
        // car ahead in our lane
        if (o.v < this.v + 1 && this.otTimer <= 0) {
          // try to pass on the side with more room
          const half = tr.width / 2 - 1.3;
          const left = o.lat - 2.8, right = o.lat + 2.8;
          const side = Math.abs(left) <= half && (Math.abs(right) > half || Math.abs(left - lineLat) < Math.abs(right - lineLat)) ? left : right;
          if (Math.abs(side) <= half + 0.3 && this.racecraft + Math.random() * 20 > 80) {
            this.overtakeOff = side - lineLat; this.otTimer = 3 + Math.random() * 2;
          }
        }
        if (ds < 14 && Math.abs(dl) < 2.0) follow = Math.min(follow, o.v + (ds - 9) * 0.6);
      }
      // side-by-side: keep lateral distance
      if (Math.abs(ds) < 6 && Math.abs(dl) < 2.3) {
        wantLat += dl > 0 ? -1.2 : 1.2;
      }
    }
    if (this.otTimer > 0) { this.otTimer -= dt; if (this.otTimer <= 0) this.overtakeOff = 0; }
    vt = Math.min(vt, follow);
    // random mistakes
    if (this.mistake > 0) this.mistake -= dt;
    else if (Math.random() < dt * (100 - this.consistency) * 0.00012) this.mistake = 0.6 + Math.random();
    // longitudinal
    const acc = Math.min(15, 560000 / (870 * Math.max(this.v, 6))) * this.pace - 0.0006 * this.v * this.v;
    if (this.v < vt) this.v = Math.min(vt, this.v + acc * dt);
    else this.v = Math.max(vt, this.v - 45 * dt);
    this.v = Math.max(0, this.v);
    // lateral
    const half = tr.width / 2 - 1.1;
    wantLat = Math.max(-half, Math.min(half, wantLat));
    const latAcc = (wantLat - this.lat) * 2.2 - this.latV * 2.4;
    this.latV += latAcc * dt;
    this.latV = Math.max(-4, Math.min(4, this.latV));
    this.lat += this.latV * dt;
    // progress along the centre line (line is longer/shorter than centre; scale)
    const ds = this.v * dt;
    this.s = tr.wrapS(this.s + ds);
    this.lapDist += ds;
    this.wear += ds * 0.0000035;
    this._pose(dt);
  }

  _pose(dt) {
    const tr = this.track, p = tr.at(this.s, this.lat);
    const yaw = Math.atan2(p.tz, p.tx) + Math.atan2(this.latV, Math.max(this.v, 1));
    const k = tr.lerpArr(tr.k, this.s);
    this.steer = Math.max(-0.35, Math.min(0.35, k * 3.6 * 2.5));
    this.x = p.x; this.z = p.z; this.yaw = yaw;
    // fake gearbox for sound/visuals
    const vTop = 330 / 3.6, v1 = vTop * 0.3;
    let g = 1; while (g < 8 && this.v > v1 * Math.pow(vTop / v1, (g - 1) / 7) * 0.97) g++;
    this.gear = g;
    this.rpm = 4000 + 8500 * Math.min(1, this.v / (v1 * Math.pow(vTop / v1, (g - 1) / 7)));
  }
}

// Autopilot that drives the player physics along the racing line (testing & demo).
export function autopilot(track, phys, profile, hintIdx) {
  const tr = track;
  const loc = tr.locate(phys.x, phys.z, hintIdx);
  const v = Math.max(phys.u, 1);
  const ld = Math.max(9, v * 0.42);
  const sAhead = loc.s + ld;
  const lat = tr.lerpArr(tr.lineO, sAhead);
  const p = tr.at(sAhead, lat);
  const dx = p.x - phys.x, dz = p.z - phys.z;
  const c = Math.cos(phys.yaw), s = Math.sin(phys.yaw);
  const fwd = dx * c + dz * s, side = -dx * s + dz * c;
  const alpha = Math.atan2(side, fwd);
  const delta = Math.atan((2 * 3.6 * Math.sin(alpha)) / Math.hypot(dx, dz));
  const lock = 0.32 / (1 + v * v / 1400) + 0.035;
  let vt = tr.lerpArr(profile, loc.s);
  for (let d = 5; d < Math.max(20, v * 1.2); d += 5) vt = Math.min(vt, Math.sqrt(tr.lerpArr(profile, loc.s + d) ** 2 + 2 * 32 * d));
  const err = vt - v;
  return {
    steer: Math.max(-1, Math.min(1, delta / lock - phys.r * 0.02)),
    throttle: err > 0 ? Math.min(1, err * 0.6 + 0.2) : 0,
    brake: err < -1 ? Math.min(1, -err * 0.25) : 0,
    boost: false, loc,
  };
}
