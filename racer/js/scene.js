// World building: road, kerbs, run-off, barriers, start gantry, grandstands, scenery.
import * as THREE from "three";

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 8;
  return t;
}

function noise(g, w, h, base, amp, n = 6000, size = 2) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const v = (Math.random() - 0.5) * amp;
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    g.fillRect(Math.random() * w, Math.random() * h, size, size);
  }
}

// ribbon between two lateral offsets (from centre line). Returns BufferGeometry with uv.x across, uv.y = s / uvLen
function ribbon(tr, offA, offB, y, uvLen, opts = {}) {
  const n = tr.n, pos = [], uv = [], idx = [];
  const A = typeof offA === "number" ? () => offA : offA, B = typeof offB === "number" ? () => offB : offB;
  for (let i = 0; i <= n; i++) {
    const k = i % n;
    const a = A(k), b = B(k);
    pos.push(tr.x[k] + tr.rx[k] * a, y, tr.z[k] + tr.rz[k] * a);
    pos.push(tr.x[k] + tr.rx[k] * b, y + (opts.h || 0), tr.z[k] + tr.rz[k] * b);
    const v = tr.s[i] / uvLen;
    uv.push(0, v, 1, v);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    if (opts.mask && !opts.mask(i)) continue;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (opts.flip) idx.reverse();
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function buildWorld(scene, tr, quality) {
  const def = tr.def, half = tr.width / 2;
  const group = new THREE.Group(); scene.add(group);
  // sky & fog
  const sky = canvasTex(4, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, def.sky[0]); gr.addColorStop(1, def.sky[1]);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, false);
  scene.background = sky;
  scene.fog = new THREE.Fog(def.sky[1], 400, quality.draw);

  // bounds
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < tr.n; i++) { minX = Math.min(minX, tr.x[i]); maxX = Math.max(maxX, tr.x[i]); minZ = Math.min(minZ, tr.z[i]); maxZ = Math.max(maxZ, tr.z[i]); }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, size = Math.max(maxX - minX, maxZ - minZ) + 1200;

  // ground
  const groundTex = canvasTex(256, 256, (g, w, h) => noise(g, w, h, def.ground, 0.12, 9000, 3));
  groundTex.repeat.set(size / 40, size / 40);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(cx, -0.05, cz); ground.receiveShadow = true; group.add(ground);

  // run-off (asphalt or gravel/grass strip between kerb and wall)
  const runCol = def.street ? "#6b6d70" : def.key === "bahrain" ? "#7a7470" : "#4e7a33";
  const runTex = canvasTex(128, 128, (g, w, h) => noise(g, w, h, runCol, 0.15, 3000, 2));
  const runMat = new THREE.MeshStandardMaterial({ map: runTex, roughness: 1 });
  const kerbW = 1.3;
  for (const side of [1, -1]) {
    const W = side > 0 ? tr.wallR : tr.wallL;
    const g = ribbon(tr, side * (half + 0.01), (k) => side * W[k], 0.005, 20, { flip: side < 0 });
    const m = new THREE.Mesh(g, runMat); m.receiveShadow = true; group.add(m);
  }

  // asphalt
  const roadTex = canvasTex(256, 256, (g, w, h) => {
    noise(g, w, h, "#3b3d40", 0.12, 14000, 2);
    // darker racing groove in the middle
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.5, "rgba(0,0,0,0.12)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // white edge lines
    g.fillStyle = "#e8e8e8"; g.fillRect(0, 0, 6, h); g.fillRect(w - 6, 0, 6, h);
  });
  const road = new THREE.Mesh(ribbon(tr, -half, half, 0.02, 20), new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 }));
  road.receiveShadow = true; group.add(road);

  // kerbs where the corner is tight enough
  const kerbTex = canvasTex(64, 64, (g, w, h) => { g.fillStyle = "#d8262b"; g.fillRect(0, 0, w, h); g.fillStyle = "#f4f4f4"; g.fillRect(0, 0, w, h / 2); });
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.7 });
  const kerbMask = new Uint8Array(tr.n);
  for (let i = 0; i < tr.n; i++) if (Math.abs(tr.k[i]) > 1 / 400) for (let d = -4; d <= 4; d++) kerbMask[tr.wrap(i + d)] = 1;
  tr.kerbMask = kerbMask;
  for (const side of [1, -1]) {
    const g = ribbon(tr, side * half, side * (half + kerbW), 0.04, 2.4, { mask: (i) => kerbMask[i], flip: side < 0 });
    group.add(new THREE.Mesh(g, kerbMat));
  }

  // barriers
  const wallTex = canvasTex(128, 32, (g, w, h) => {
    if (def.street) { g.fillStyle = "#c9ccd1"; g.fillRect(0, 0, w, h); g.fillStyle = "#8a8f96"; g.fillRect(0, h * 0.45, w, h * 0.1); }
    else { // tyre wall with coloured conveyor belt
      g.fillStyle = "#1a1a1a"; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) { g.fillStyle = (x / 16) % 2 ? "#e23b2e" : "#f2f2f2"; g.fillRect(x, 0, 16, h * 0.55); }
    }
  });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.8, side: THREE.DoubleSide });
  for (const side of [1, -1]) {
    const W = side > 0 ? tr.wallR : tr.wallL;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= tr.n; i++) {
      const k = i % tr.n, o = side * W[k];
      const x = tr.x[k] + tr.rx[k] * o, z = tr.z[k] + tr.rz[k] * o;
      pos.push(x, 0, z, x, 1.1, z); const v = tr.s[i] / 8; uv.push(v, 0, v, 1);
    }
    for (let i = 0; i < tr.n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, wallMat));
    // catch fence on the outside for permanent circuits
    if (!def.street) {
      const fp = [], fi = [];
      for (let i = 0; i <= tr.n; i++) { const k = i % tr.n, o = side * (W[k] + 0.3); const x = tr.x[k] + tr.rx[k] * o, z = tr.z[k] + tr.rz[k] * o; fp.push(x, 1.1, z, x, 3.6, z); }
      for (let i = 0; i < tr.n; i++) { const a = i * 2; fi.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const fg = new THREE.BufferGeometry(); fg.setAttribute("position", new THREE.Float32BufferAttribute(fp, 3)); fg.setIndex(fi);
      group.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: "#9aa3ad", transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })));
    }
  }

  // start/finish line, grid slots
  const checker = canvasTex(16, 64, (g, w, h) => { for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { g.fillStyle = ((x + y) / 8) % 2 ? "#111" : "#fff"; g.fillRect(x, y, 8, 8); } }, false);
  const sf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.01, tr.width), new THREE.MeshBasicMaterial({ map: checker }));
  sf.rotation.y = -Math.atan2(tr.tz[0], tr.tx[0]);
  sf.position.set(tr.x[0], 0.03, tr.z[0]); group.add(sf);
  const slotMat = new THREE.MeshBasicMaterial({ color: "#f0f0f0" });
  const slotGeo = new THREE.BoxGeometry(0.25, 0.01, 2.2);
  for (let k = 0; k < 22; k++) {
    const p = gridSlot(tr, k);
    const m = new THREE.Mesh(slotGeo, slotMat);
    m.rotation.y = -p.yaw; m.position.set(p.x + Math.cos(p.yaw) * 2.9, 0.03, p.z + Math.sin(p.yaw) * 2.9); group.add(m);
  }

  // gantry with start lights
  const gantry = new THREE.Group();
  const gm = new THREE.MeshStandardMaterial({ color: "#2b2f36", metalness: 0.5, roughness: 0.4 });
  const span = tr.width + 4;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, span), gm); beam.position.set(0, 7, 0); gantry.add(beam);
  for (const sz of [1, -1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 7, 0.5), gm); post.position.set(0, 3.5, sz * span / 2); gantry.add(post); }
  const lights = [];
  for (let i = 0; i < 5; i++) {
    const lm = new THREE.MeshBasicMaterial({ color: "#220000" });
    const l = new THREE.Mesh(new THREE.CircleGeometry(0.28, 14), lm);
    l.position.set(-0.32, 7, (i - 2) * 0.8); l.rotation.y = -Math.PI / 2; gantry.add(l); lights.push(lm);
  }
  gantry.position.set(tr.x[0] + tr.tx[0] * 1, 0, tr.z[0] + tr.tz[0] * 1);
  gantry.rotation.y = -Math.atan2(tr.tz[0], tr.tx[0]);
  group.add(gantry);

  // pit building & grandstands along the start straight
  const bmat = new THREE.MeshStandardMaterial({ color: "#d9dde2", roughness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({ color: "#2b4c6f", roughness: 0.1, metalness: 0.6 });
  const standMat = new THREE.MeshStandardMaterial({ color: "#5b6470", roughness: 0.8 });
  const crowd = canvasTex(64, 64, (g, w, h) => { g.fillStyle = "#333"; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = `hsl(${Math.random() * 360},60%,${40 + Math.random() * 40}%)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
  crowd.repeat.set(8, 1);
  const crowdMat = new THREE.MeshStandardMaterial({ map: crowd, roughness: 1 });
  const place = (s0, side, dist, w, h, d, m) => {
    const p = tr.at(s0, 0); const yaw = Math.atan2(p.tz, p.tx);
    const W = side > 0 ? tr.wallR : tr.wallL; const off = side * (W[p.i] + dist + d / 2);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(p.x - Math.sin(yaw) * off, h / 2, p.z + Math.cos(yaw) * off); mesh.rotation.y = -yaw;
    mesh.castShadow = quality.shadows; mesh.receiveShadow = true; group.add(mesh); return { mesh, yaw, off };
  };
  // pit building on the left (or right for street) of the straight
  const pitSide = -1;
  for (let k = -1; k < 3; k++) {
    place(tr.length + k * 60 - 60, pitSide, 14, 58, 7, 12, bmat);
    place(tr.length + k * 60 - 60, pitSide, 13.5, 56, 2, 0.4, glass).mesh.position.y = 5;
  }
  // grandstands opposite the pits and at heavy braking zones
  const stands = [tr.length - 120, 40];
  for (let i = 0; i < tr.n; i += 3) if (Math.abs(tr.k[i]) > 1 / 30 && Math.random() < 0.25) stands.push(tr.s[i] - 60);
  for (const s0 of stands.slice(0, 9)) {
    const side = s0 > tr.length - 200 || s0 < 100 ? -pitSide : (tr.lerpArr(tr.k, s0 + 60) > 0 ? -1 : 1);
    place(s0, side, 6, 60, 9, 14, [standMat, standMat, standMat, standMat, crowdMat, crowdMat]);
  }

  // scenery: instanced trees / palms / buildings outside the walls
  const rand = mulberry(def.key.length * 977);
  const spots = [];
  const tries = def.street ? 900 : Math.round(1500 * def.trees * quality.scenery) + (def.palms ? 300 : 0);
  for (let t = 0; t < tries; t++) {
    const i = Math.floor(rand() * tr.n), side = rand() < 0.5 ? 1 : -1;
    const W = side > 0 ? tr.wallR[i] : tr.wallL[i];
    const off = side * (W + (def.street ? 6 + rand() * 30 : 8 + rand() * 120));
    const x = tr.x[i] + tr.rx[i] * off, z = tr.z[i] + tr.rz[i] * off;
    const loc = tr.locate(x, z);
    if (Math.abs(loc.lat) < (Math.max(tr.wallL[loc.i], tr.wallR[loc.i]) + 4)) continue;
    spots.push([x, z, rand()]);
  }
  const dummy = new THREE.Object3D();
  if (def.street) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), spots.length);
    const cols = ["#e8d9c0", "#f1e6d2", "#d9b99b", "#cfd6dd", "#f0efe9", "#e3c7a8"];
    spots.forEach(([x, z, r], i) => {
      const h = 10 + r * 40;
      dummy.position.set(x, h / 2, z); dummy.scale.set(14 + r * 10, h, 14 + r * 8); dummy.rotation.y = r * 6; dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix); im.setColorAt(i, new THREE.Color(cols[Math.floor(r * 97) % cols.length]));
    });
    group.add(im);
  } else {
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 1, 5), new THREE.MeshStandardMaterial({ color: "#5a4230" }), spots.length);
    const crownGeo = def.palms && def.trees < 0.3 ? new THREE.IcosahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, 0);
    const crown = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ color: def.palms ? "#4f7a2f" : "#3c6b2a", flatShading: true }), spots.length);
    spots.forEach(([x, z, r], i) => {
      const palm = def.palms && def.trees < 0.3;
      const h = palm ? 7 + r * 5 : 4 + r * 4;
      dummy.position.set(x, h / 2, z); dummy.scale.set(1, h, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); trunk.setMatrixAt(i, dummy.matrix);
      if (palm) { dummy.position.set(x, h + 0.3, z); dummy.scale.set(3.2, 1.1, 3.2); dummy.rotation.set(0, r * 6, 0); }
      else { const c = 3 + r * 3; dummy.position.set(x, h + c * 0.6, z); dummy.scale.set(c, c * 1.3, c); dummy.rotation.set(0, r * 6, 0); }
      dummy.updateMatrix(); crown.setMatrixAt(i, dummy.matrix);
    });
    group.add(trunk, crown);
  }

  // lights
  const hemi = new THREE.HemisphereLight("#dfeaff", "#5c5040", 1.1); scene.add(hemi);
  const sun = new THREE.DirectionalLight("#fff4e0", 2.2);
  sun.position.set(80, 140, 60);
  if (quality.shadows) {
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera; c.left = -40; c.right = 40; c.top = 40; c.bottom = -40; c.near = 1; c.far = 400;
    sun.shadow.bias = -0.0005;
  }
  scene.add(sun, sun.target);
  return { group, lights, sun };
}

// Grid slot k (0 = pole). Cars line up behind the start line, staggered left/right.
export function gridSlot(tr, k) {
  const s = tr.wrapS(-8 - k * 8);
  const lat = (k % 2 === 0 ? -1 : 1) * Math.min(2.6, tr.width / 2 - 1.6);
  const p = tr.at(s, lat);
  return { s, lat, x: p.x, z: p.z, yaw: Math.atan2(p.tz, p.tx) };
}

export function mulberry(a) {
  return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Racing-line overlay coloured by braking need (assist)
export function buildLineOverlay(tr, profile) {
  const n = tr.n, pos = [], col = [], idx = [];
  const c = new THREE.Color();
  for (let i = 0; i <= n; i++) {
    const k = i % n, o = tr.lineO[k];
    for (const d of [-0.45, 0.45]) pos.push(tr.x[k] + tr.rx[k] * (o + d), 0.035, tr.z[k] + tr.rz[k] * (o + d));
    const nxt = profile[tr.wrap(k + 12)], cur = profile[k];
    const brake = cur - nxt;
    if (brake > 4) c.set("#ff2a2a"); else if (brake > 1) c.set("#ffcc00"); else c.set("#29d16a");
    col.push(c.r, c.g, c.b, c.r, c.g, c.b);
  }
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
}
