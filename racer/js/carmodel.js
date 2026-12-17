// Procedural low-poly open-wheel race car (original design). Local frame: +x forward, +y up, +z right.
import * as THREE from "three";
import { mergeGeometries } from "../vendor/three/addons/BufferGeometryUtils.js";

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

function numberTexture(num, col, bg) {
  const c = document.createElement("canvas"); c.width = 128; c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = bg; g.fillRect(0, 0, 128, 64);
  g.fillStyle = col; g.font = "bold 48px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(String(num), 64, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const matCache = new Map();
function mat(color, opts = {}) {
  const k = color + JSON.stringify(opts);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25, ...opts }));
  return matCache.get(k);
}

export function buildCar(teamCol, teamCol2, num, compoundCol, lod = 0) {
  const g = new THREE.Group();
  const body = mat(teamCol), accent = mat(teamCol2), carbon = mat("#1a1c20", { roughness: 0.6, metalness: 0.1 });
  const tyreM = mat("#151515", { roughness: 0.9, metalness: 0 });
  const add = (geo, m, x, y, z, ry = 0, rz = 0, rx = 0) => {
    const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz);
    me.castShadow = lod === 0; g.add(me); return me;
  };
  // floor / plank
  add(box(4.4, 0.05, 1.5), carbon, -0.15, 0.07, 0);
  // survival cell + nose (tapered by stacking)
  add(box(1.9, 0.5, 0.78), body, 0.15, 0.42, 0);
  const nose = new THREE.CylinderGeometry(0.12, 0.3, 1.9, 8, 1);
  add(nose, body, 1.95, 0.32, 0, 0, Math.PI / 2 + 0.08);
  // cockpit rim & halo
  add(box(0.7, 0.08, 0.62), carbon, -0.05, 0.69, 0);
  const halo = new THREE.TorusGeometry(0.34, 0.035, 6, 14, Math.PI);
  add(halo, carbon, -0.05, 0.8, 0).rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  add(box(0.05, 0.22, 0.05), carbon, 0.33, 0.72, 0, 0, -0.5);
  // helmet
  add(new THREE.SphereGeometry(0.15, 10, 8), accent, -0.12, 0.8, 0);
  // sidepods
  add(box(1.6, 0.42, 0.5), body, -0.5, 0.35, 0.58);
  add(box(1.6, 0.42, 0.5), body, -0.5, 0.35, -0.58);
  add(box(0.06, 0.38, 0.46), carbon, 0.3, 0.36, 0.58);
  add(box(0.06, 0.38, 0.46), carbon, 0.3, 0.36, -0.58);
  // engine cover, airbox, fin
  add(box(1.9, 0.45, 0.6), body, -1.2, 0.55, 0);
  add(box(0.5, 0.35, 0.36), accent, -0.45, 0.92, 0);
  add(box(1.5, 0.3, 0.03), accent, -1.45, 0.88, 0);
  add(box(0.8, 0.25, 0.3), carbon, -2.2, 0.4, 0);
  // front wing: main plane + 2 flaps + endplates
  add(box(0.45, 0.03, 1.95), carbon, 2.75, 0.12, 0);
  add(box(0.28, 0.03, 1.9), accent, 2.55, 0.17, 0, 0, 0.22);
  add(box(0.22, 0.03, 1.9), body, 2.38, 0.22, 0, 0, 0.35);
  add(box(0.6, 0.22, 0.03), accent, 2.6, 0.18, 0.98);
  add(box(0.6, 0.22, 0.03), accent, 2.6, 0.18, -0.98);
  // rear wing: endplates, main plane, flap, beam wing, pylon
  add(box(0.7, 0.75, 0.04), accent, -2.45, 0.68, 0.5);
  add(box(0.7, 0.75, 0.04), accent, -2.45, 0.68, -0.5);
  add(box(0.4, 0.04, 1.0), body, -2.35, 0.92, 0);
  g.userData.flap = add(box(0.28, 0.04, 1.0), carbon, -2.6, 1.03, 0, 0, 0.35);
  add(box(0.3, 0.04, 0.9), carbon, -2.4, 0.4, 0);
  add(box(0.06, 0.4, 0.06), carbon, -2.3, 0.72, 0);
  // rain light
  g.userData.rain = add(box(0.03, 0.06, 0.12), new THREE.MeshBasicMaterial({ color: "#330000" }), -2.65, 0.32, 0);
  // merge the static body parts per material: a handful of draw calls per car
  const keep = new Set([g.userData.flap, g.userData.rain]);
  const byMat = new Map();
  for (const m of [...g.children]) {
    if (!m.isMesh || keep.has(m)) continue;
    m.updateMatrix();
    const geo = m.geometry.clone().applyMatrix4(m.matrix);
    if (!byMat.has(m.material)) byMat.set(m.material, []);
    byMat.get(m.material).push(geo);
    g.remove(m);
  }
  for (const [m, geos] of byMat) {
    const me = new THREE.Mesh(mergeGeometries(geos, false), m);
    me.castShadow = lod === 0; g.add(me);
    geos.forEach((x) => x.dispose());
  }
  // number on nose
  if (lod === 0) {
    const nt = numberTexture(num, "#ffffff", teamCol);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.18), new THREE.MeshBasicMaterial({ map: nt, transparent: false }));
    pl.rotation.x = -Math.PI / 2; pl.rotation.z = -Math.PI / 2; pl.position.set(1.6, 0.48, 0); g.add(pl);
  }
  // mirrors
  add(box(0.08, 0.06, 0.16), body, 0.3, 0.75, 0.45);
  add(box(0.08, 0.06, 0.16), body, 0.3, 0.75, -0.45);
  // suspension arms
  const arm = (x1, z1, x2, z2, y) => {
    const dx = x2 - x1, dz = z2 - z1, l = Math.hypot(dx, dz);
    const m = add(box(l, 0.035, 0.035), carbon, (x1 + x2) / 2, y, (z1 + z2) / 2, -Math.atan2(dz, dx));
    return m;
  };
  for (const sz of [1, -1]) {
    arm(1.55, 0.25 * sz, 1.85, 0.82 * sz, 0.38); arm(1.2, 0.3 * sz, 1.8, 0.82 * sz, 0.2);
    arm(-1.6, 0.35 * sz, -1.95, 0.8 * sz, 0.42); arm(-1.4, 0.4 * sz, -1.95, 0.8 * sz, 0.22);
  }
  // wheels
  const wheels = [];
  const tyreGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.38, lod ? 10 : 18, 1);
  const tyreGeoR = new THREE.CylinderGeometry(0.36, 0.36, 0.44, lod ? 10 : 18, 1);
  const stripe = mat(compoundCol, { roughness: 0.7, metalness: 0 });
  const stripeGeo = new THREE.TorusGeometry(0.27, 0.025, 4, lod ? 10 : 18);
  const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.4, 10);
  const rimM = mat("#30343a", { metalness: 0.7, roughness: 0.3 });
  for (const [x, z, front] of [[1.85, 0.82, true], [1.85, -0.82, true], [-1.95, 0.8, false], [-1.95, -0.8, false]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.36, z); g.add(pivot);
    const spin = new THREE.Group(); pivot.add(spin);
    const t = new THREE.Mesh(front ? tyreGeo : tyreGeoR, tyreM); t.rotation.x = Math.PI / 2; t.castShadow = lod === 0; spin.add(t);
    const r = new THREE.Mesh(rimGeo, rimM); r.rotation.x = Math.PI / 2; spin.add(r);
    const s1 = new THREE.Mesh(stripeGeo, stripe); s1.position.z = z > 0 ? 0.2 : -0.2; spin.add(s1);
    // spoke marker so rotation is visible
    const sp = new THREE.Mesh(box(0.05, 0.36, 0.42), rimM); spin.add(sp);
    wheels.push({ pivot, spin, front, stripe });
  }
  g.userData.wheels = wheels;
  g.userData.stripeMat = stripe;
  return g;
}

export function setCompound(car, col) {
  car.userData.stripeMat.color.set(col);
}

export function animateCar(car, steer, speed, dt) {
  const w = car.userData.wheels;
  const rot = (speed / 0.36) * dt;
  for (const wh of w) {
    wh.spin.rotation.z -= rot;
    if (wh.front) wh.pivot.rotation.y = -steer;
  }
}
