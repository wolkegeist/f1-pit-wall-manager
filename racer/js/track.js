// Track geometry: centre line, edges, walls, racing line, speed profile and lookups.
// Coordinates: x = east, z = south, metres. Racing direction = increasing index.

export class Track {
  constructor(def) {
    this.def = def;
    this.key = def.key;
    this.width = def.width;
    const P = def.pts;
    const n = (this.n = P.length);
    this.x = new Float32Array(n);
    this.z = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.x[i] = P[i][0]; this.z[i] = P[i][1]; }
    this.s = new Float32Array(n + 1);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.s[i + 1] = this.s[i] + Math.hypot(this.x[j] - this.x[i], this.z[j] - this.z[i]);
    }
    this.length = this.s[n];
    this.step = this.length / n;
    // tangents and right normals
    this.tx = new Float32Array(n); this.tz = new Float32Array(n);
    this.rx = new Float32Array(n); this.rz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i - 1 + n) % n, b = (i + 1) % n;
      let dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a];
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      this.tx[i] = dx; this.tz[i] = dz;
      this.rx[i] = -dz; this.rz[i] = dx;
    }
    this.k = this._curv(this.x, this.z, 3);
    this._walls();
    this._racingLine();
  }

  wrap(i) { return ((i % this.n) + this.n) % this.n; }
  wrapS(s) { const L = this.length; return ((s % L) + L) % L; }

  // signed curvature (positive = turning right) with a +/- w point stencil
  _curv(X, Z, w) {
    const n = this.n, k = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = this.wrap(i - w), b = this.wrap(i + w);
      const h1 = Math.atan2(Z[i] - Z[a], X[i] - X[a]);
      const h2 = Math.atan2(Z[b] - Z[i], X[b] - X[i]);
      let d = h2 - h1;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      const ds = Math.hypot(X[i] - X[a], Z[i] - Z[a]) + Math.hypot(X[b] - X[i], Z[b] - Z[i]);
      k[i] = d / (ds / 2 || 1);
    }
    return k;
  }

  // Barrier offsets either side, clamped so walls never cross other parts of the track
  // or fold inside tight corners.
  _walls() {
    const n = this.n, half = this.width / 2, base = this.def.walls;
    const L = new Float32Array(n).fill(half + base), R = new Float32Array(n).fill(half + base);
    for (let i = 0; i < n; i++) {
      const kk = this.k[i];
      if (Math.abs(kk) > 1e-4) {
        const lim = 0.85 / Math.abs(kk);
        if (kk > 0) R[i] = Math.min(R[i], Math.max(half + 1.0, lim)); // right-hand bend: right side is inside
        else L[i] = Math.min(L[i], Math.max(half + 1.0, lim));
      }
    }
    // proximity of other track sections
    const gapS = 150;
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 2) {
        let ds = Math.abs(this.s[i] - this.s[j]);
        ds = Math.min(ds, this.length - ds);
        if (ds < gapS) continue;
        const dx = this.x[j] - this.x[i], dz = this.z[j] - this.z[i];
        const d = Math.hypot(dx, dz);
        if (d > 2 * (half + base) + 10) continue;
        const side = dx * this.rx[i] + dz * this.rz[i];
        const lim = Math.max(half + 1.0, d / 2 - 1);
        if (side > 0) R[i] = Math.min(R[i], lim); else L[i] = Math.min(L[i], lim);
      }
    }
    // smooth (min-preserving-ish)
    for (let it = 0; it < 6; it++) {
      for (const A of [L, R]) {
        const c = A.slice();
        for (let i = 0; i < n; i++) A[i] = Math.min(c[i], (c[this.wrap(i - 1)] + c[i] + c[this.wrap(i + 1)]) / 3 + 0.5);
      }
    }
    this.wallL = L; this.wallR = R;
  }

  // Elastic-band relaxation for a minimum-curvature line within the track edges.
  _racingLine() {
    const n = this.n, lim = this.width / 2 - 1.4;
    const o = new Float32Array(n);
    const px = new Float32Array(n), pz = new Float32Array(n);
    for (let it = 0; it < 1400; it++) {
      for (let i = 0; i < n; i++) { px[i] = this.x[i] + o[i] * this.rx[i]; pz[i] = this.z[i] + o[i] * this.rz[i]; }
      for (let i = 0; i < n; i++) {
        const a = this.wrap(i - 2), b = this.wrap(i + 2);
        const mx = (px[a] + px[b]) / 2, mz = (pz[a] + pz[b]) / 2;
        const d = (mx - px[i]) * this.rx[i] + (mz - pz[i]) * this.rz[i];
        o[i] = Math.max(-lim, Math.min(lim, o[i] + d * 0.45));
      }
    }
    // smooth offsets a little
    for (let it = 0; it < 4; it++) {
      const c = o.slice();
      for (let i = 0; i < n; i++) o[i] = Math.max(-lim, Math.min(lim, (c[this.wrap(i - 1)] + 2 * c[i] + c[this.wrap(i + 1)]) / 4));
    }
    this.lineO = o;
    this.lx = new Float32Array(n); this.lz = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.lx[i] = this.x[i] + o[i] * this.rx[i]; this.lz[i] = this.z[i] + o[i] * this.rz[i]; }
    this.lk = this._curv(this.lx, this.lz, 4);
    // line segment lengths (for converting centre-line s to line distance)
    this.lds = new Float32Array(n);
    for (let i = 0; i < n; i++) { const j = this.wrap(i + 1); this.lds[i] = Math.hypot(this.lx[j] - this.lx[i], this.lz[j] - this.lz[i]); }
  }

  // Speed profile along the racing line for a car model {mu, g, dfK, dragK, power, mass, brakeK}
  speedProfile(car) {
    const n = this.n, v = new Float32Array(n), g = 9.81;
    const vmax = car.vmax;
    for (let i = 0; i < n; i++) {
      // smooth curvature over a window to avoid spikes
      let k = 0; for (let d = -2; d <= 2; d++) k = Math.max(k, Math.abs(this.lk[this.wrap(i + d)]));
      const den = k - car.mu * car.dfK;
      v[i] = den <= 0 ? vmax : Math.min(vmax, Math.sqrt((car.mu * g) / den));
    }
    // forward (acceleration) and backward (braking) passes, twice round the lap
    for (let pass = 0; pass < 2; pass++) {
      for (let c = 0; c < n * 2; c++) {
        const i = c % n, j = (i + 1) % n, vi = v[i];
        const a = Math.min(car.mu * g * 0.95, car.power / (car.mass * Math.max(vi, 8))) - car.dragK * vi * vi;
        const vj = Math.sqrt(Math.max(0, vi * vi + 2 * Math.max(a, 0) * this.lds[i]));
        if (vj < v[j]) v[j] = vj;
      }
      for (let c = n * 2; c > 0; c--) {
        const i = c % n, j = (i - 1 + n) % n, vi = v[i];
        const dec = car.mu * (g + car.dfK * vi * vi) * car.brakeK + car.dragK * vi * vi;
        const vj = Math.sqrt(vi * vi + 2 * dec * this.lds[j]);
        if (vj < v[j]) v[j] = vj;
      }
    }
    let t = 0; for (let i = 0; i < n; i++) t += this.lds[i] / Math.max(v[i], 1);
    return { v, time: t };
  }

  // Nearest centre-line position near hint index. Returns {i, s, lat}
  locate(x, z, hint = -1, out = {}) {
    const n = this.n;
    let best = -1, bd = Infinity;
    if (hint < 0) {
      for (let i = 0; i < n; i++) { const d = (x - this.x[i]) ** 2 + (z - this.z[i]) ** 2; if (d < bd) { bd = d; best = i; } }
    } else {
      for (let d0 = -25; d0 <= 25; d0++) {
        const i = this.wrap(hint + d0); const d = (x - this.x[i]) ** 2 + (z - this.z[i]) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
    // project onto segment best -> best+1 or best-1 -> best
    let i = best, j = this.wrap(best + 1);
    let sx = this.x[j] - this.x[i], sz = this.z[j] - this.z[i];
    let u = ((x - this.x[i]) * sx + (z - this.z[i]) * sz) / (sx * sx + sz * sz || 1);
    if (u < 0) { i = this.wrap(best - 1); j = best; sx = this.x[j] - this.x[i]; sz = this.z[j] - this.z[i]; u = ((x - this.x[i]) * sx + (z - this.z[i]) * sz) / (sx * sx + sz * sz || 1); }
    u = Math.max(0, Math.min(1, u));
    const cx = this.x[i] + sx * u, cz = this.z[i] + sz * u;
    const rx = this.rx[i] + (this.rx[j] - this.rx[i]) * u, rz = this.rz[i] + (this.rz[j] - this.rz[i]) * u;
    out.i = i; out.u = u;
    out.s = this.s[i] + (this.s[i + 1] - this.s[i]) * u;
    out.lat = (x - cx) * rx + (z - cz) * rz;
    return out;
  }

  // Point at distance s with lateral offset lat (from centre). Writes {x,z,tx,tz,i}
  at(s, lat = 0, out = {}) {
    s = this.wrapS(s);
    let i = Math.min(this.n - 1, Math.floor(s / this.step));
    while (i > 0 && this.s[i] > s) i--;
    while (i < this.n - 1 && this.s[i + 1] < s) i++;
    const j = this.wrap(i + 1), u = (s - this.s[i]) / ((this.s[i + 1] - this.s[i]) || 1);
    const rx = this.rx[i] + (this.rx[j] - this.rx[i]) * u, rz = this.rz[i] + (this.rz[j] - this.rz[i]) * u;
    out.x = this.x[i] + (this.x[j] - this.x[i]) * u + rx * lat;
    out.z = this.z[i] + (this.z[j] - this.z[i]) * u + rz * lat;
    out.tx = this.tx[i] + (this.tx[j] - this.tx[i]) * u;
    out.tz = this.tz[i] + (this.tz[j] - this.tz[i]) * u;
    out.i = i; out.u = u;
    return out;
  }

  lerpArr(A, s) {
    s = this.wrapS(s);
    const f = s / this.step; const i = Math.floor(f) % this.n, j = (i + 1) % this.n, u = f - Math.floor(f);
    return A[i] + (A[j] - A[i]) * u;
  }
}
