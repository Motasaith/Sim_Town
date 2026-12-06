// Procedural model toolkit: merged-geometry builder, cars, humans, small props.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gfx } from './gfx.js';
import { heroCar, heroHuman, heroPed } from './hero.js';

export const FLOOR = 3.2, BAY = 3;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export const mat4 = (pos, rotY = 0, scale = [1, 1, 1], rotX = 0, rotZ = 0) => {
  _e.set(rotX, rotY, rotZ, 'YXZ'); _q.setFromEuler(_e);
  return _m.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(scale[0], scale[1], scale[2])).clone();
};

export class Parts {
  constructor() { this.list = {}; this.extras = []; this.dyn = []; }

  _add(mat, geo, color, m) {
    if (m) geo.applyMatrix4(m);
    const g = geo.index ? geo.toNonIndexed() : geo;
    const n = g.attributes.position.count;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const col = new Float32Array(n * 3); const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') g.deleteAttribute(k);
    (this.list[mat] ||= []).push(g);
    return this;
  }
  // y is the bottom of the box
  box(mat, [w, h, d], [x, y, z], color = 0xffffff, rotY = 0) {
    return this._add(mat, new THREE.BoxGeometry(w, h, d), color, mat4([x, y + h / 2, z], rotY));
  }
  cyl(mat, [rt, rb, h], [x, y, z], color = 0xffffff, seg = 14) {
    return this._add(mat, new THREE.CylinderGeometry(rt, rb, h, seg), color, mat4([x, y + h / 2, z]));
  }
  cone(mat, [r, h], [x, y, z], color = 0xffffff, seg = 12) {
    return this._add(mat, new THREE.ConeGeometry(r, h, seg), color, mat4([x, y + h / 2, z]));
  }
  sph(mat, r, [x, y, z], color = 0xffffff, scale = [1, 1, 1], detail = 1) {
    return this._add(mat, new THREE.IcosahedronGeometry(r, detail), color, mat4([x, y, z], 0, scale));
  }
  tube(mat, [r, h], [x, y, z], color, rotX = 0, rotZ = 0, seg = 8) {
    return this._add(mat, new THREE.CylinderGeometry(r, r, h, seg), color, mat4([x, y, z], 0, [1, 1, 1], rotX, rotZ));
  }
  geo(mat, geometry, [x, y, z], color = 0xffffff, rotY = 0, scale = [1, 1, 1]) {
    return this._add(mat, geometry, color, mat4([x, y, z], rotY, scale));
  }
  // four textured walls (no top or bottom) so windows tile with world scale
  facade(mat, [w, h, d], [x, y, z], color = 0xffffff, uOff = 0) {
    const hw = w / 2, hd = d / 2, pos = [], nor = [], uv = [], idx = [];
    const side = (ax, az, bx, bz, nx, nz, len) => {
      const i = pos.length / 3;
      pos.push(ax, 0, az, bx, 0, bz, bx, h, bz, ax, h, az);
      for (let k = 0; k < 4; k++) nor.push(nx, 0, nz);
      const u = len / (BAY * 4), v = h / (FLOOR * 4);
      uv.push(uOff, 0, uOff + u, 0, uOff + u, v, uOff, v);
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    };
    side(-hw, hd, hw, hd, 0, 1, w); side(hw, hd, hw, -hd, 1, 0, d);
    side(hw, -hd, -hw, -hd, 0, -1, w); side(-hw, -hd, -hw, hd, -1, 0, d);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return this._add(mat, g, color, mat4([x, y, z]));
  }
  // ridge along X (alongX) or Z. h = roof rise, o = overhang
  gable(mat, w, d, h, o, [x, y, z], color, alongX = true, endColor = null) {
    const hw = w / 2 + o, hd = d / 2 + o;
    const v = [];
    const tri = (a, b, c) => v.push(...a, ...b, ...c);
    // y is shifted so local y=0 is exactly where the roof meets the wall top
    if (alongX) {
      const yb = h * (1 - (d / 2) / hd), e = -yb;
      const R1 = [-hw, h + e, 0], R2 = [hw, h + e, 0];
      tri([-hw, e, hd], [hw, e, hd], R2); tri([-hw, e, hd], R2, R1);
      tri([hw, e, -hd], [-hw, e, -hd], R1); tri([hw, e, -hd], R1, R2);
      const iw = w / 2, id = d / 2;
      tri([iw, 0, id], [iw, 0, -id], [iw, h + e, 0]);
      tri([-iw, 0, -id], [-iw, 0, id], [-iw, h + e, 0]);
    } else {
      const yb = h * (1 - (w / 2) / hw), e = -yb;
      const R1 = [0, h + e, -hd], R2 = [0, h + e, hd];
      tri([hw, e, hd], [hw, e, -hd], R1); tri([hw, e, hd], R1, R2);
      tri([-hw, e, -hd], [-hw, e, hd], R2); tri([-hw, e, -hd], R2, R1);
      const iw = w / 2, id = d / 2;
      tri([-iw, 0, id], [iw, 0, id], [0, h + e, id]);
      tri([iw, 0, -id], [-iw, 0, -id], [0, h + e, -id]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return this._add(mat, g, color, mat4([x, y, z]));
  }
  hip(mat, w, d, h, o, [x, y, z], color) {
    const hw = w / 2 + o, hd = d / 2 + o, v = [];
    const tri = (a, b, c) => v.push(...a, ...b, ...c);
    const rl = Math.max(Math.abs(w - d) / 2 - 0.0, 0);
    if (w >= d) {
      const R1 = [-rl, h, 0], R2 = [rl, h, 0];
      tri([-hw, 0, hd], [hw, 0, hd], R2); tri([-hw, 0, hd], R2, R1);
      tri([hw, 0, -hd], [-hw, 0, -hd], R1); tri([hw, 0, -hd], R1, R2);
      tri([hw, 0, hd], [hw, 0, -hd], R2); tri([-hw, 0, -hd], [-hw, 0, hd], R1);
    } else {
      const R1 = [0, h, -rl], R2 = [0, h, rl];
      tri([hw, 0, hd], [hw, 0, -hd], R1); tri([hw, 0, hd], R1, R2);
      tri([-hw, 0, -hd], [-hw, 0, hd], R2); tri([-hw, 0, -hd], R2, R1);
      tri([-hw, 0, hd], [hw, 0, hd], R2); tri([hw, 0, -hd], [-hw, 0, -hd], R1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return this._add(mat, g, color, mat4([x, y, z]));
  }
  extra(obj) { this.extras.push(obj); return this; }
  build(opts = {}) {
    const grp = new THREE.Group();
    for (const [key, list] of Object.entries(this.list)) {
      const merged = mergeGeometries(list, false);
      const mesh = new THREE.Mesh(merged, gfx.mats[key]);
      mesh.castShadow = key !== 'glow'; mesh.receiveShadow = true;
      grp.add(mesh);
      for (const g of list) g.dispose();
    }
    for (const e of this.extras) grp.add(e);
    return grp;
  }
}

// ------------------------------------------------------------------ canvas sign / label textures
const signCache = {};
export function signMaterial(text, bg = '#d33', fg = '#fff', w = 256, h = 64) {
  const key = text + bg + fg;
  if (signCache[key]) return signCache[key];
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10);
  g.fillStyle = fg; g.font = `bold ${Math.floor(h * 0.5)}px "Trebuchet MS", Verdana, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = h * 0.5; while (g.measureText(text).width > w - 24 && fs > 10) { fs -= 2; g.font = `bold ${fs}px "Trebuchet MS", Verdana, sans-serif`; }
  g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.0, roughness: 0.6 });
  signCache[key] = m; return m;
}
export function updateSigns(night) { for (const m of Object.values(signCache)) m.emissiveIntensity = 0.12 + night * 0.9; }

export function clockMaterial() {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
  g.fillStyle = '#f7f1dc'; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.fill();
  g.strokeStyle = '#3a3a3a'; g.lineWidth = 5; g.stroke();
  g.fillStyle = '#222'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillRect(S / 2 + Math.sin(a) * 48 - 3, S / 2 - Math.cos(a) * 48 - 3, 6, 6); }
  g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(S / 2 + 20, S / 2 - 22); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(S / 2 - 6, S / 2 - 40); g.stroke();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 });
}

// ------------------------------------------------------------------ cars
const CAR_COLORS = [0xd94b3d, 0x2f6fb5, 0xf2c230, 0xf5f5f0, 0x2b2f3a, 0x6aa84f, 0xe58b2c, 0x8a5ac8, 0x9aa5b1, 0x1fa8a0];
export { CAR_COLORS };
const CAR_DIMS = { sedan: [4.4, 1.5], taxi: [4.4, 1.5], police: [4.4, 1.5], hatch: [3.8, 1.5], van: [4.8, 2], truck: [6.8, 2.8], bus: [10, 3.3] };
export function makeCar(kind = 'sedan', color = 0xd94b3d) {
  const hc = heroCar(kind, color);
  if (hc) { hc.userData.len = CAR_DIMS[kind][0]; hc.userData.h = CAR_DIMS[kind][1]; return hc; }
  const P = new Parts();
  const dark = 0x1d2229, glassC = 0x253445;
  const wheels = (z0, z1, w = 0.98, r = 0.36) => {
    for (const z of [z0, z1]) for (const s of [-1, 1]) {
      P._add('plain', new THREE.CylinderGeometry(r, r, 0.3, 14), 0x15171a, mat4([s * w, r, z], 0, [1, 1, 1], 0, Math.PI / 2));
      P._add('metal', new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.32, 10), 0xc9ced4, mat4([s * w, r, z], 0, [1, 1, 1], 0, Math.PI / 2));
    }
  };
  const lights = (zf, zb, w, y) => {
    for (const s of [-1, 1]) {
      P.box('glow', [0.35, 0.2, 0.08], [s * w, y, zf], 0xfff2c0);
      P.box('glow', [0.35, 0.16, 0.08], [s * w, y, zb], 0xff2a2a);
    }
  };
  let len = 4.4, h = 1.5;
  if (kind === 'sedan' || kind === 'taxi' || kind === 'police') {
    P.box('plain', [1.9, 0.7, 4.4], [0, 0.42, 0], color);
    P.box('plain', [1.7, 0.62, 2.3], [0, 1.1, -0.15], color);
    P.box('glass', [1.74, 0.5, 2.1], [0, 1.14, -0.15], glassC);
    P.box('plain', [1.72, 0.06, 2.4], [0, 1.72, -0.15], color);
    wheels(1.35, -1.4); lights(2.22, -2.22, 0.65, 0.78);
    if (kind === 'taxi') { P.box('glow', [0.7, 0.22, 0.3], [0, 1.82, -0.1], 0xffe27a); }
    if (kind === 'police') {
      P.box('plain', [1.92, 0.3, 4.42], [0, 0.55, 0], 0xf4f4f4);
      P.box('glow', [0.45, 0.16, 0.3], [-0.35, 1.78, -0.1], 0xff3030); P.box('glow', [0.45, 0.16, 0.3], [0.35, 1.78, -0.1], 0x3060ff);
    }
  } else if (kind === 'hatch') {
    P.box('plain', [1.8, 0.7, 3.8], [0, 0.42, 0], color);
    P.box('plain', [1.66, 0.7, 2.4], [0, 1.08, -0.35], color);
    P.box('glass', [1.7, 0.52, 2.2], [0, 1.14, -0.35], glassC);
    wheels(1.15, -1.2, 0.92); lights(1.92, -1.92, 0.6, 0.78); len = 3.8;
  } else if (kind === 'van') {
    P.box('plain', [2.0, 1.55, 4.8], [0, 0.45, 0], color);
    P.box('glass', [1.96, 0.6, 1.2], [0, 1.15, 1.6], glassC);
    P.box('plain', [2.02, 0.12, 4.82], [0, 1.0, 0], 0xffffff);
    wheels(1.55, -1.55, 1.0); lights(2.42, -2.42, 0.7, 0.8); len = 4.8; h = 2;
  } else if (kind === 'truck') {
    P.box('plain', [2.1, 1.5, 1.7], [0, 0.55, 2.4], color);
    P.box('glass', [2.12, 0.6, 1.0], [0, 1.2, 2.55], glassC);
    P.box('plain', [2.2, 2.0, 4.8], [0, 0.7, -0.9], 0xeeeeee);
    P.box('plain', [2.0, 0.3, 6.6], [0, 0.35, 0], dark);
    wheels(2.6, -0.2, 1.0, 0.45); wheels(-2.4, -2.4, 1.0, 0.45); lights(3.26, -3.3, 0.7, 0.85); len = 6.8; h = 2.8;
  } else if (kind === 'bus') {
    P.box('plain', [2.5, 2.7, 10], [0, 0.55, 0], color);
    P.box('glass', [2.54, 0.9, 9.2], [0, 1.75, 0], glassC);
    P.box('glass', [2.54, 1.5, 0.15], [0, 1.3, 5.02], glassC);
    P.box('plain', [2.54, 0.2, 10.02], [0, 1.0, 0], 0xffffff);
    wheels(3.2, -3.2, 1.2, 0.5); lights(5.02, -5.02, 0.9, 0.95); len = 10; h = 3.3;
  }
  const grp = P.build();
  grp.userData.len = len; grp.userData.h = h;
  return grp;
}

// ------------------------------------------------------------------ humans
const hmCache = {};
const hm = (c) => (hmCache[c] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, envMapIntensity: 0.4 }));
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sph: new THREE.SphereGeometry(1, 16, 12),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  cone: new THREE.ConeGeometry(1, 1, 14),
};
function mesh(g, color, pos, scale, parent) {
  const m = new THREE.Mesh(G[g], typeof color === 'object' ? color : hm(color));
  m.position.set(pos[0], pos[1], pos[2]); m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = true; m.receiveShadow = false; parent.add(m); return m;
}
export function makeHuman(o) {
  if (o.id) { const hh = heroHuman(o.id); if (hh) return hh; }
  else if (o.ped) { const hp = heroPed(o); if (hp) return hp; }
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const skin = o.skin, top = o.top, bot = o.bottom;
  // legs (pivot at hip)
  const legs = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * 0.14, 0.85, 0); body.add(p);
    mesh('box', bot, [0, -0.38, 0], [0.19, 0.76, 0.22], p);
    mesh('box', 0x2a2420, [0, -0.78, 0.05], [0.2, 0.12, 0.34], p);
    legs.push(p);
  }
  // torso
  mesh('box', top, [0, 1.17, 0], [0.5, 0.62, 0.28], body);
  mesh('box', bot, [0, 0.9, 0], [0.5, 0.12, 0.29], body);
  // arms
  const arms = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group(); p.position.set(s * 0.33, 1.42, 0); body.add(p);
    mesh('box', top, [0, -0.18, 0], [0.14, 0.38, 0.16], p);
    mesh('box', skin, [0, -0.45, 0], [0.12, 0.2, 0.14], p);
    arms.push(p);
  }
  // head
  const head = new THREE.Group(); head.position.set(0, 1.62, 0); body.add(head);
  mesh('sph', skin, [0, 0.18, 0], [0.2, 0.22, 0.2], head);
  mesh('sph', 0x1b1b1b, [-0.075, 0.2, 0.17], [0.025, 0.03, 0.02], head);
  mesh('sph', 0x1b1b1b, [0.075, 0.2, 0.17], [0.025, 0.03, 0.02], head);
  mesh('box', 0xb86a5a, [0, 0.1, 0.19], [0.07, 0.015, 0.01], head);
  const hair = o.hair, hat = o.hat;
  if (hat === 'chef') {
    mesh('cyl', 0xffffff, [0, 0.38, 0], [0.19, 0.2, 0.19], head); mesh('sph', 0xffffff, [0, 0.55, 0], [0.24, 0.17, 0.24], head);
  } else if (hat === 'hard') {
    mesh('sph', 0xffc21a, [0, 0.27, 0], [0.22, 0.17, 0.22], head); mesh('cyl', 0xffc21a, [0, 0.25, 0.14], [0.22, 0.02, 0.22], head).scale.set(0.2, 0.03, 0.22);
  } else if (hat === 'cap' || hat === 'police') {
    const c = hat === 'cap' ? 0x1c2a4a : 0x1c2f66;
    mesh('cyl', c, [0, 0.33, 0], [0.22, 0.12, 0.22], head); mesh('box', 0x111111, [0, 0.27, 0.2], [0.2, 0.03, 0.15], head);
    mesh('box', 0xe8c24a, [0, 0.34, 0.2], [0.06, 0.06, 0.02], head);
  } else if (hat === 'shades') {
    mesh('box', 0x0a0a0a, [0, 0.22, 0.18], [0.28, 0.07, 0.04], head);
    for (let i = 0; i < 5; i++) mesh('cone', hair, [(i - 2) * 0.09, 0.45 + (i % 2) * 0.05, 0], [0.07, 0.24, 0.07], head);
    mesh('sph', hair, [0, 0.3, -0.02], [0.2, 0.14, 0.21], head);
  } else if (hat === 'straw') {
    mesh('cyl', 0xe3c36a, [0, 0.31, 0], [0.4, 0.02, 0.4], head); mesh('cyl', 0xe3c36a, [0, 0.39, 0], [0.2, 0.11, 0.2], head);
    mesh('cyl', 0xc0482f, [0, 0.36, 0], [0.205, 0.03, 0.205], head);
  } else if (hat === 'helmet') {
    const gl = new THREE.MeshStandardMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.3 });
    mesh('sph', gl, [0, 0.19, 0], [0.3, 0.3, 0.3], head);
    mesh('box', 0xdfe3e8, [0, 1.25, -0.22], [0.36, 0.5, 0.14], body);
  } else {
    mesh('sph', hair, [0, 0.26, -0.015], [0.215, 0.16, 0.225], head);
    mesh('box', hair, [0, 0.16, -0.17], [0.4 * 0.5, 0.2, 0.06], head);
  }
  if (hat === 'sash') {
    const s = mesh('box', 0xe84a5f, [0, 1.17, 0.145], [0.52, 0.1, 0.01], body); s.rotation.z = 0.7;
    mesh('box', 0xe84a5f, [0, 1.17, -0.145], [0.52, 0.1, 0.01], body).rotation.z = 0.7;
  }
  root.userData = { body, legs, arms, head };
  return root;
}
export function animateHuman(h, t, speed, state = {}) {
  const u = h.userData;
  const k = Math.min(speed / 3.2, 1.4);
  const sw = Math.sin(t * (6 + speed * 1.6)) * 0.85 * Math.min(k, 1.2);
  u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw;
  u.arms[0].rotation.x = -sw * 0.9; u.arms[1].rotation.x = sw * 0.9;
  u.body.position.y = Math.abs(Math.sin(t * (6 + speed * 1.6))) * 0.05 * k + (state.lift || 0);
}

// ------------------------------------------------------------------ trees (for instancing)
const ni = (g) => (g.index ? g.toNonIndexed() : g);
export function treeGeometries() {
  const trunk = new THREE.CylinderGeometry(0.28, 0.4, 2.2, 7).translate(0, 1.1, 0);
  const l1 = new THREE.IcosahedronGeometry(1.7, 1).translate(0, 3.4, 0);
  const l2 = new THREE.IcosahedronGeometry(1.2, 1).translate(0.8, 2.6, 0.4);
  const l3 = new THREE.IcosahedronGeometry(1.1, 1).translate(-0.7, 2.5, -0.5);
  const leaf = mergeGeometries([l1, l2, l3].map(ni), false);
  const pineTrunk = new THREE.CylinderGeometry(0.22, 0.32, 1.6, 6).translate(0, 0.8, 0);
  const cones = [new THREE.ConeGeometry(1.6, 2.2, 7).translate(0, 2.2, 0), new THREE.ConeGeometry(1.25, 2.0, 7).translate(0, 3.5, 0), new THREE.ConeGeometry(0.85, 1.8, 7).translate(0, 4.7, 0)];
  const pine = mergeGeometries(cones.map(ni), false);
  return { trunk: ni(trunk), leaf, pineTrunk: ni(pineTrunk), pine };
}

export function addTree(P, x, z, s = 1, rng = Math.random) {
  const greens = [0x5fae45, 0x6bbb4a, 0x4f9d3d, 0x7cc455, 0x56a866];
  const g = greens[Math.floor(rng() * greens.length)];
  P.cyl('plain', [0.22 * s, 0.32 * s, 1.8 * s], [x, 0, z], 0x7a5230, 6);
  P.sph('leaf', 1.35 * s, [x, 2.9 * s, z], g, [1, 0.95, 1], 1);
  P.sph('leaf', 0.95 * s, [x + 0.7 * s, 2.3 * s, z + 0.3 * s], g, [1, 1, 1], 1);
  P.sph('leaf', 0.9 * s, [x - 0.6 * s, 2.2 * s, z - 0.4 * s], g, [1, 1, 1], 1);
}
export function addBush(P, x, z, s = 1, color = 0x4f9d3d) { P.sph('leaf', 0.7 * s, [x, 0.5 * s, z], color, [1.2, 0.8, 1.1], 1); }
export function addLamp(P, x, z, h = 5.2) {
  P.cyl('metal', [0.07, 0.1, h], [x, 0, z], 0x4a5058, 6);
  P.box('metal', [0.9, 0.08, 0.08], [x, h, z], 0x4a5058);
  P.box('glow', [0.35, 0.12, 0.25], [x + 0.35, h - 0.1, z], 0xfff0c0);
}
export function addBench(P, x, z, rotY = 0) {
  P.box('plain', [1.6, 0.1, 0.5], [x, 0.45, z], 0x8a5a33, rotY);
  P.box('plain', [1.6, 0.4, 0.08], [x, 0.55, z - 0.22], 0x8a5a33, rotY);
  P.box('metal', [0.08, 0.45, 0.45], [x - 0.65, 0, z], 0x333, rotY); P.box('metal', [0.08, 0.45, 0.45], [x + 0.65, 0, z], 0x333, rotY);
}
export function addFence(P, x0, z0, x1, z1, h = 0.8, color = 0xf5f1e6) {
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), n = Math.max(1, Math.round(len / 0.6));
  const ang = Math.atan2(dx, dz);
  P.box('plain', [0.06, 0.06, len], [(x0 + x1) / 2, h * 0.75, (z0 + z1) / 2], color, ang);
  P.box('plain', [0.06, 0.06, len], [(x0 + x1) / 2, h * 0.3, (z0 + z1) / 2], color, ang);
  for (let i = 0; i <= n; i++) {
    const t = i / n; P.box('plain', [0.08, h, 0.08], [x0 + dx * t, 0, z0 + dz * t], color);
  }
}
