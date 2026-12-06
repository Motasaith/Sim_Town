// Visual effects for the BuildIt systems: Vu Tower disasters (meteor, tornado, giant lizard),
// damage overlays (rubble and fires) on broken buildings, and the docked ship / parked plane at port and airport.
import * as THREE from 'three';
import { gfx } from './gfx.js';
import { S, on } from './game.js';
import { city } from './city.js';
import { roam } from './roam.js';
import { DISASTERS } from './features.js';

let scene, root;
const live = []; // running effects: { update(dt) -> bool alive }
const add = (fx) => live.push(fx);
const glowMat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, toneMapped: false, depthWrite: o >= 1 });
const addMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending });

export function initFx() {
  scene = gfx.scene; root = new THREE.Group(); scene.add(root);
  on('disaster', play);
}

// ------------------------------------------------------------------ shared pieces
function shockwave(x, z, color = 0xffb347, size = 14) {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.35, 8, 40).rotateX(Math.PI / 2), addMat(color, 0.9));
  ring.position.set(x, 0.6, z); root.add(ring);
  const dust = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshStandardMaterial({ color: 0x8a7a66, transparent: true, opacity: 0.7, roughness: 1, depthWrite: false }));
  dust.position.set(x, 1, z); root.add(dust);
  const light = new THREE.PointLight(color, 4000, 90, 2); light.position.set(x, 6, z); root.add(light);
  let t = 0;
  add({ update(dt) {
    t += dt; const k = t / 1.6;
    ring.scale.setScalar(1 + k * size); ring.material.opacity = Math.max(0, 0.9 * (1 - k));
    dust.scale.set(2 + k * size * 0.6, 1.5 + k * 7, 2 + k * size * 0.6); dust.material.opacity = Math.max(0, 0.7 * (1 - k));
    light.intensity = Math.max(0, 4000 * (1 - t * 2.2));
    if (k >= 1) { root.remove(ring, dust, light); ring.geometry.dispose(); dust.geometry.dispose(); return false; }
    return true;
  } });
  shake(0.5);
}
const shake = (s) => { if (!roam.active) city.cam.shake = Math.max(city.cam.shake, s); };

// ------------------------------------------------------------------ meteor shower
function meteor(x, z, delay, flight) {
  const g = new THREE.Group();
  const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 1), new THREE.MeshStandardMaterial({ color: 0x4a3426, emissive: 0xff5a1a, emissiveIntensity: 2.2, roughness: 0.9, flatShading: true }));
  g.add(rock);
  const trail = [];
  for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(1.9 - i * 0.16, 10, 8), addMat(i < 3 ? 0xffd27a : 0xff6a1a, 0.55 - i * 0.05)); g.add(s); trail.push(s); }
  const from = new THREE.Vector3(x + 70, 140, z - 50), to = new THREE.Vector3(x, 1, z), dir = to.clone().sub(from).normalize();
  g.visible = false; root.add(g);
  let t = -delay;
  add({ update(dt) {
    t += dt; if (t < 0) return true;
    g.visible = true;
    const k = Math.min(1, t / flight);
    g.position.lerpVectors(from, to, k * k);
    rock.rotation.x += dt * 4; rock.rotation.y += dt * 3;
    trail.forEach((s, i) => s.position.copy(dir).multiplyScalar(-(i + 1) * 2.4));
    if (k >= 1) { root.remove(g); g.traverse((o) => o.geometry && o.geometry.dispose()); shockwave(x, z); return false; }
    return true;
  } });
}

// ------------------------------------------------------------------ tornado
function tornado(path, dur) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, transparent: true, opacity: 0.55, roughness: 1, depthWrite: false, side: THREE.DoubleSide });
  const rings = [];
  for (let i = 0; i < 14; i++) {
    const r = 1.2 + Math.pow(i / 13, 1.7) * 13;
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.9 + i * 0.12, 6, 22).rotateX(Math.PI / 2), mat);
    m.position.y = i * 3.2; g.add(m); rings.push(m);
  }
  const debris = [];
  const dm = new THREE.MeshStandardMaterial({ color: 0x6a5a48, roughness: 1 });
  for (let i = 0; i < 26; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.6), dm); d.userData = { a: Math.random() * 6.28, r: 3 + Math.random() * 9, h: Math.random() * 30, s: 2 + Math.random() * 3 }; g.add(d); debris.push(d); }
  root.add(g);
  const pts = path.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const start = pts[0].clone().add(new THREE.Vector3(-45, 0, -30)), end = pts[pts.length - 1].clone().add(new THREE.Vector3(45, 0, 30));
  const curve = new THREE.CatmullRomCurve3([start, ...pts, end]);
  const total = dur + 3; let t = 0;
  add({ update(dt) {
    t += dt;
    const k = Math.min(1, t / total);
    g.position.copy(curve.getPoint(k));
    rings.forEach((m, i) => { m.rotation.y += dt * (3 + i * 0.25); m.position.x = Math.sin(t * 2 + i * 0.4) * i * 0.25; });
    debris.forEach((d) => { const u = d.userData; u.a += dt * u.s; d.position.set(Math.cos(u.a) * u.r, u.h + Math.sin(t * 2 + u.a) * 2, Math.sin(u.a) * u.r); d.rotation.x += dt * 5; });
    const fade = k < 0.08 ? k / 0.08 : k > 0.9 ? (1 - k) / 0.1 : 1;
    mat.opacity = 0.55 * fade; g.scale.setScalar(0.4 + fade * 0.6);
    if (Math.random() < dt * 3) shake(0.2);
    if (k >= 1) { root.remove(g); g.traverse((o) => o.geometry && o.geometry.dispose()); return false; }
    return true;
  } });
}

// ------------------------------------------------------------------ giant lizard
function lizard() {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x4f9e3a, roughness: 0.7, flatShading: true });
  const belly = new THREE.MeshStandardMaterial({ color: 0xc8d878, roughness: 0.8, flatShading: true });
  const spike = new THREE.MeshStandardMaterial({ color: 0xe8a23c, roughness: 0.6, flatShading: true });
  const box = (w, h, d, m, x, y, z, p = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  const body = new THREE.Group(); body.position.y = 13; g.add(body);
  box(7, 10, 6, skin, 0, 0, 0, body); box(5, 8, 1, belly, 0, -0.5, 3.1, body);
  const head = new THREE.Group(); head.position.set(0, 6.5, 1.5); body.add(head);
  box(5, 4, 6, skin, 0, 0, 1.5, head);
  const jaw = box(4.4, 1.4, 5, belly, 0, -2.4, 1.8, head);
  for (const s of [-1, 1]) {
    box(1.1, 1.1, 0.4, glowMat(0xfff27a), s * 1.5, 1, 4.6, head); box(0.5, 0.6, 0.2, glowMat(0x111111), s * 1.5, 1, 4.82, head);
  }
  for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.9 - i * 0.05, 2.4, 4), spike); sp.position.set(0, 4.5 - i * 1.8, -3.2); sp.rotation.x = -0.6; body.add(sp); }
  const tail = []; let par = body;
  for (let i = 0; i < 5; i++) { const t = new THREE.Group(); t.position.set(0, i ? 0 : -4, i ? -3 : -3); par.add(t); box(4.2 - i * 0.7, 3 - i * 0.4, 3.6, skin, 0, 0, -1.6, t); tail.push(t); par = t; }
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const l = new THREE.Group(); l.position.set(s * 2.6, -4.5, 0); body.add(l); box(2.6, 8.6, 3, skin, 0, -4.3, 0, l); box(3, 1, 4, belly, 0, -8.6, 0.8, l); legs.push(l);
    const a = new THREE.Group(); a.position.set(s * 4, 3, 1); body.add(a); box(1.6, 5, 1.6, skin, 0, -2.4, 0.4, a); arms.push(a);
  }
  return { g, body, jaw, tail, legs, arms };
}
function monster(path, dur) {
  const L = lizard(); root.add(L.g);
  const pts = path.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const start = pts[0].clone().add(new THREE.Vector3(-70, 0, 10)), end = pts[pts.length - 1].clone().add(new THREE.Vector3(70, 0, -10));
  const curve = new THREE.CatmullRomCurve3([start, ...pts, end]);
  const total = dur + 3.5; let t = 0, lastStep = 0;
  add({ update(dt) {
    t += dt;
    const k = Math.min(1, t / total);
    const p = curve.getPoint(k), ahead = curve.getPoint(Math.min(1, k + 0.01));
    L.g.position.copy(p); L.g.rotation.y = Math.atan2(ahead.x - p.x, ahead.z - p.z);
    const w = t * 5;
    L.legs[0].rotation.x = Math.sin(w) * 0.5; L.legs[1].rotation.x = -Math.sin(w) * 0.5;
    L.arms[0].rotation.x = -0.8 + Math.sin(w * 0.5) * 0.4; L.arms[1].rotation.x = -0.8 - Math.sin(w * 0.5) * 0.4;
    L.body.position.y = 13 + Math.abs(Math.sin(w)) * 0.8; L.body.rotation.z = Math.sin(w) * 0.06;
    L.jaw.position.y = -2.4 - Math.max(0, Math.sin(t * 2.3)) * 1.2;
    L.tail.forEach((s, i) => (s.rotation.y = Math.sin(t * 2 - i * 0.6) * 0.25));
    if (Math.floor(w / Math.PI) !== lastStep) { lastStep = Math.floor(w / Math.PI); shake(0.25); }
    if (k >= 1) { root.remove(L.g); L.g.traverse((o) => o.geometry && o.geometry.dispose()); return false; }
    return true;
  } });
}

function play({ type, pos, epi }) {
  if (!roam.active) { city.cam.gTarget.set(epi[0], 0, epi[1]); city.cam.gDist = Math.max(140, Math.min(city.cam.gDist, 200)); }
  const delay = DISASTERS[type].delay;
  if (type === 'meteor') pos.forEach(([x, z], i) => meteor(x, z, Math.max(0, delay - 1.3 - (pos.length - 1 - i) * 0.12), 1.3));
  if (type === 'tornado') tornado(pos, delay);
  if (type === 'monster') monster(pos, delay);
}

// ------------------------------------------------------------------ damage overlays and port / airport props
const fireMat = addMat(0xff7a1a, 0.85), fireMat2 = addMat(0xffd25a, 0.9);
const rubbleMat = new THREE.MeshStandardMaterial({ color: 0x5a524a, roughness: 1, flatShading: true });
function overlay(e) {
  const g = new THREE.Group(); const def = e.b, [w, d] = [e.pick.geometry.parameters.width, e.pick.geometry.parameters.depth];
  const fires = [];
  for (let i = 0; i < 7; i++) {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8 + Math.random() * 1.2, 0), rubbleMat);
    r.position.set((Math.random() - 0.5) * w * 0.8, 0.5, (Math.random() - 0.5) * d * 0.8); r.rotation.set(Math.random() * 3, Math.random() * 3, 0); g.add(r);
  }
  const n = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < n; i++) {
    const f = new THREE.Group(); f.position.set((Math.random() - 0.5) * w * 0.6, Math.random() * Math.min(e.model.bubbleY * 0.5, 8) + 1, (Math.random() - 0.5) * d * 0.6);
    const a = new THREE.Mesh(new THREE.ConeGeometry(1.3, 3.6, 7), fireMat); a.position.y = 1.8;
    const b = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.2, 6), fireMat2); b.position.y = 1.2;
    f.add(a, b); g.add(f); fires.push(f);
  }
  const light = new THREE.PointLight(0xff7a2a, 600, 30, 2); light.position.set(0, 6, 0); g.add(light);
  g.userData = { fires, light, t: Math.random() * 10 }; void def;
  return g;
}
let tAcc = 0;
export function updateFx(dt) {
  for (let i = live.length - 1; i >= 0; i--) if (!live[i].update(dt)) live.splice(i, 1);
  tAcc += dt;
  for (const e of city.ents.values()) {
    const b = e.b;
    if (b.dmg && !e.dmgFx) { e.dmgFx = overlay(e); e.root.add(e.dmgFx); }
    if (!b.dmg && e.dmgFx) { e.root.remove(e.dmgFx); e.dmgFx.traverse((o) => o.geometry && o.geometry.dispose()); e.dmgFx = null; }
    if (e.dmgFx) {
      const u = e.dmgFx.userData; u.t += dt;
      u.fires.forEach((f, i) => { const s = 0.85 + Math.sin(u.t * 9 + i * 2) * 0.15 + Math.random() * 0.08; f.scale.set(s, s * (1 + Math.sin(u.t * 13 + i) * 0.15), s); f.rotation.y += dt * 2; });
      u.light.intensity = 450 + Math.random() * 300;
    }
    if (b.type === 'port' && S.ship) {
      const ship = e.model.group.getObjectByName('ship');
      if (ship) { ship.visible = S.ship.st === 'docked' && b.st === 'done'; ship.position.y = Math.sin(tAcc * 1.3) * 0.12; ship.rotation.z = Math.sin(tAcc * 0.9) * 0.015; }
    }
    if (b.type === 'airport' && S.air) {
      const plane = e.model.group.getObjectByName('plane');
      if (plane) plane.visible = b.st === 'done' && !(S.air.routes.length && S.air.routes.every((r) => r.st === 'flying'));
    }
  }
}
