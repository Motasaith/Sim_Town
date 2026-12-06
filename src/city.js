// The 3D city: roads, buildings, trees, camera, placement tools, bubbles, smoke.
import * as THREE from 'three';
import { gfx, roadTexture, paintTerrain } from './gfx.js';
import { buildModel } from './buildings.js';
import { treeGeometries } from './models.js';
import { T, MAP, HALF, PARCEL, PARCELS, CATALOG, ITEMS, SPECIAL } from './data.js';
import * as F from './features.js';
import * as G from './game.js';
import { S, view, emit, on } from './game.js';
import { clamp, fmtTime, fmt } from './util.js';

export const city = {
  ents: new Map(), cam: null, active: true, tool: { mode: 'idle' }, selected: 0, spinners: [],
};

const tileCenter = (x, z) => [x * T - HALF + T / 2, z * T - HALF + T / 2];
export const worldToTile = (wx, wz) => [Math.floor((wx + HALF) / T), Math.floor((wz + HALF) / T)];
export const tileToWorld = tileCenter;

let scene, camera, canvas, bubbleLayer, labelLayer;
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

// ------------------------------------------------------------------ camera rig
const cam = city.cam = {
  target: new THREE.Vector3(0, 0, 0), yaw: 0.78, pitch: 0.82, dist: 150,
  gTarget: new THREE.Vector3(0, 0, 0), gYaw: 0.78, gPitch: 0.82, gDist: 150,
  shake: 0,
};
export function updateCamera(dt) {
  const k = 1 - Math.exp(-dt * 10);
  cam.target.lerp(cam.gTarget, k);
  cam.yaw += (cam.gYaw - cam.yaw) * k; cam.pitch += (cam.gPitch - cam.pitch) * k; cam.dist += (cam.gDist - cam.dist) * k;
  const cp = Math.cos(cam.pitch);
  camera.position.set(cam.target.x + Math.sin(cam.yaw) * cp * cam.dist, cam.target.y + Math.sin(cam.pitch) * cam.dist, cam.target.z + Math.cos(cam.yaw) * cp * cam.dist);
  if (cam.shake > 0) { cam.shake = Math.max(0, cam.shake - dt); camera.position.x += (Math.random() - 0.5) * cam.shake * 3; camera.position.y += (Math.random() - 0.5) * cam.shake * 3; }
  camera.lookAt(cam.target);
}
export function focusTile(x, z, dist) {
  const [wx, wz] = tileCenter(x, z); cam.gTarget.set(wx, 0, wz); if (dist) cam.gDist = dist;
}

function groundHit(cx, cy) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const p = new THREE.Vector3();
  return ray.ray.intersectPlane(groundPlane, p) ? p : null;
}

// ------------------------------------------------------------------ roads
let roadMeshes = [];
const planeGeo = new THREE.PlaneGeometry(T, T).rotateX(-Math.PI / 2);
function initRoads() {
  for (let m = 0; m < 16; m++) {
    const mat = new THREE.MeshStandardMaterial({ map: roadTexture(m, 8), roughness: 0.95, envMapIntensity: 0.15, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const inst = new THREE.InstancedMesh(planeGeo, mat, 1700); inst.count = 0; inst.receiveShadow = true; inst.frustumCulled = false;
    scene.add(inst); roadMeshes.push(inst);
  }
}
export const roadMask = (x, z) => (G.hasRoad(x, z - 1) ? 1 : 0) | (G.hasRoad(x + 1, z) ? 2 : 0) | (G.hasRoad(x, z + 1) ? 4 : 0) | (G.hasRoad(x - 1, z) ? 8 : 0);
const lampPole = { inst: null }, lampHead = { inst: null };
function rebuildRoads() {
  const counts = new Array(16).fill(0), m4 = new THREE.Matrix4();
  const lamps = [];
  for (const [x, z] of S.roads) {
    const mask = roadMask(x, z), [wx, wz] = tileCenter(x, z);
    m4.makeTranslation(wx, 0.06, wz); roadMeshes[mask].setMatrixAt(counts[mask]++, m4);
    if ((x + z) % 2 === 0) {
      // straight pieces only
      if (mask === 5) { lamps.push([wx + 2.55, wz, Math.PI / 2], [wx - 2.55, wz + 0, -Math.PI / 2]); }
      if (mask === 10) { lamps.push([wx, wz + 2.55, Math.PI], [wx, wz - 2.55, 0]); }
    }
  }
  for (let m = 0; m < 16; m++) { roadMeshes[m].count = counts[m]; roadMeshes[m].instanceMatrix.needsUpdate = true; }
  if (!lampPole.inst) {
    const pole = new THREE.CylinderGeometry(0.07, 0.1, 5.2, 6).translate(0, 2.6, 0);
    const head = new THREE.BoxGeometry(1.0, 0.12, 0.3).translate(0.45, 5.15, 0);
    lampPole.inst = new THREE.InstancedMesh(pole, gfx.mats.metal.clone(), 600); lampPole.inst.material.vertexColors = false; lampPole.inst.material.color.set(0x4a5058);
    lampHead.inst = new THREE.InstancedMesh(head, new THREE.MeshBasicMaterial({ color: 0xfff0c0 }), 600);
    lampPole.inst.castShadow = true; lampPole.inst.frustumCulled = false; lampHead.inst.frustumCulled = false;
    scene.add(lampPole.inst, lampHead.inst);
  }
  const n = Math.min(lamps.length, 600);
  for (let i = 0; i < n; i++) {
    const [lx, lz, a] = lamps[i];
    m4.makeRotationY(a); m4.setPosition(lx, 0, lz);
    // face the road: head points toward tile centre
    lampPole.inst.setMatrixAt(i, m4); lampHead.inst.setMatrixAt(i, m4);
  }
  lampPole.inst.count = n; lampHead.inst.count = n;
  lampPole.inst.instanceMatrix.needsUpdate = true; lampHead.inst.instanceMatrix.needsUpdate = true;
  city.lamps = lamps;
}

// ------------------------------------------------------------------ trees
let treeInst = null;
const treeG = { };
function hash(x, z) { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); }
function initTrees() {
  const g = treeGeometries();
  treeG.oak = { trunk: g.trunk, leaf: g.leaf }; treeG.pine = { trunk: g.pineTrunk, leaf: g.pine };
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.9, flatShading: true });
  const leafMat = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true, envMapIntensity: 0.3 });
  treeInst = { group: new THREE.Group() };
  for (const k of ['oak', 'pine']) {
    const t = new THREE.InstancedMesh(treeG[k].trunk, trunkMat, 2200), l = new THREE.InstancedMesh(treeG[k].leaf, leafMat, 2200);
    for (const m of [t, l]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; treeInst.group.add(m); }
    treeInst[k] = { t, l };
  }
  scene.add(treeInst.group);
}
const OAKS = [0x5fae45, 0x6bbb4a, 0x4f9d3d, 0x7cc455, 0x56a866], PINES = [0x2f7d4a, 0x3a8a52, 0x28704a, 0x347a40];
function rebuildTrees() {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  const cnt = { oak: 0, pine: 0 };
  city.treeTiles = new Set();
  for (let z = 0; z < MAP; z++) for (let x = 0; x < MAP; x++) {
    const open = G.tileOpen(x, z);
    const free = !G.view.occ[z * MAP + x] && !G.hasRoad(x, z);
    if (!free) continue;
    let nearRoad = false;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (G.hasRoad(x + a, z + b)) nearRoad = true;
    const h = hash(x, z), h2 = hash(z + 3, x - 7);
    const n = open ? (nearRoad ? 0 : h < 0.05 ? 1 : 0) : (h < 0.75 ? (h < 0.3 ? 2 : 1) : 0);
    if (!open) city.treeTiles.add(z * MAP + x);
    for (let i = 0; i < n; i++) {
      const hh = hash(x * 3 + i, z * 5 - i), kind = (open ? h2 < 0.35 : h2 < 0.55) ? 'pine' : 'oak';
      const [wx, wz] = tileCenter(x, z);
      const s = (open ? 0.9 : 1.0) + hash(x + i, z * 2) * 0.55;
      e.set(0, hh * 6.28, 0); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(wx + (hh - 0.5) * 3.6, 0, wz + (hash(z, x + i) - 0.5) * 3.6), q, new THREE.Vector3(s, s * (0.9 + hh * 0.4), s));
      const ti = treeInst[kind];
      if (cnt[kind] >= 2200) continue;
      ti.t.setMatrixAt(cnt[kind], m4); ti.l.setMatrixAt(cnt[kind], m4);
      const pal = kind === 'oak' ? OAKS : PINES; ti.l.setColorAt(cnt[kind], c.setHex(pal[Math.floor(hh * 99) % pal.length]));
      cnt[kind]++;
    }
  }
  for (const k of ['oak', 'pine']) {
    const ti = treeInst[k]; ti.t.count = ti.l.count = cnt[k];
    ti.t.instanceMatrix.needsUpdate = ti.l.instanceMatrix.needsUpdate = true;
    if (ti.l.instanceColor) ti.l.instanceColor.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ grid overlay
let gridLines;
function rebuildGrid() {
  if (gridLines) { scene.remove(gridLines); gridLines.geometry.dispose(); }
  const pts = [];
  for (const key of S.parcels) {
    const [px, pz] = key.split(',').map(Number);
    const x0 = px * PARCEL * T - HALF, z0 = pz * PARCEL * T - HALF, L = PARCEL * T;
    for (let i = 0; i <= PARCEL; i++) {
      pts.push(x0 + i * T, 0.12, z0, x0 + i * T, 0.12, z0 + L);
      pts.push(x0, 0.12, z0 + i * T, x0 + L, 0.12, z0 + i * T);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  gridLines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }));
  gridLines.visible = false; gridLines.frustumCulled = false;
  scene.add(gridLines);
}

// ------------------------------------------------------------------ building entities
const scaffoldMat = new THREE.LineBasicMaterial({ color: 0xf5b82e });
function makeScaffold(w, d, h) {
  const pts = [], add = (a, b) => pts.push(...a, ...b);
  const x = w / 2, z = d / 2;
  const corners = [[-x, -z], [x, -z], [x, z], [-x, z]];
  for (const [cx, cz] of corners) add([cx, 0, cz], [cx, h, cz]);
  for (let y = 0; y <= h + 0.01; y += 3) for (let i = 0; i < 4; i++) { const a = corners[i], b = corners[(i + 1) % 4]; add([a[0], y, a[1]], [b[0], y, b[1]]); }
  for (let i = 0; i < 4; i++) { const a = corners[i], b = corners[(i + 1) % 4]; for (let y = 0; y < h - 0.5; y += 6) { add([a[0], y, a[1]], [b[0], Math.min(y + 6, h), b[1]]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, scaffoldMat);
}
function entCenter(b) {
  const [w, d] = G.dims(b); return [(b.x + w / 2) * T - HALF, (b.z + d / 2) * T - HALF];
}
function makeEntity(b) {
  const def = CATALOG[b.type];
  const m = buildModel(b.type, { lvl: b.lvl, seed: b.seed });
  const root = new THREE.Group();
  const [cx, cz] = entCenter(b);
  root.position.set(cx, 0, cz); root.rotation.y = b.rot * Math.PI / 2;
  root.add(m.group);
  const h = Math.max(8, m.bubbleY);
  const pick = new THREE.Mesh(new THREE.BoxGeometry(def.w * T, h, def.d * T), new THREE.MeshBasicMaterial());
  pick.position.y = h / 2; pick.visible = false; pick.userData.bid = b.id; root.add(pick);
  scene.add(root);
  const e = { b, root, model: m, pick, h, lvl: b.lvl, scaffold: null, scaffoldKey: '', smokeT: 0, el: null };
  city.ents.set(b.id, e);
  return e;
}
function removeEntity(id) {
  const e = city.ents.get(id); if (!e) return;
  scene.remove(e.root);
  e.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  if (e.el) e.el.remove();
  city.ents.delete(id);
}
function refreshEntity(b) {
  removeEntity(b.id); makeEntity(b);
}
function syncEntities() {
  for (const id of [...city.ents.keys()]) if (!view.byId.has(id)) removeEntity(id);
  for (const b of S.buildings) {
    const e = city.ents.get(b.id);
    if (!e) makeEntity(b);
    else {
      const [cx, cz] = entCenter(b);
      e.root.position.set(cx, 0, cz); e.root.rotation.y = b.rot * Math.PI / 2;
      if (e.lvl !== b.lvl) refreshEntity(b);
    }
  }
  city.spinners = [];
  for (const e of city.ents.values()) for (const s of e.model.spin) city.spinners.push(s);
}

// ------------------------------------------------------------------ HTML bubbles
function bubbleEl(id) {
  const e = city.ents.get(id);
  if (!e.el) {
    const el = document.createElement('div'); el.className = 'bub';
    el.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    el.addEventListener('click', (ev) => { ev.stopPropagation(); onBubble(id); });
    bubbleLayer.appendChild(el); e.el = el;
  }
  return e.el;
}
function onBubble(id) {
  const b = view.byId.get(id); if (!b) return;
  if (G.hasBubble(b)) G.collect(id);
  else if (F.attention(b) === '💰') { select(id); emit('openmodal', 'market'); }
  else select(id);
}
const vp = new THREE.Vector3();
const frustum = new THREE.Frustum(), pm = new THREE.Matrix4();
function updateBubbles(time) {
  pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
  const w = window.innerWidth, h = window.innerHeight;
  for (const e of city.ents.values()) {
    const b = e.b;
    let html = '', cls = 'bub';
    const near = cam.dist < 190 || !city.active;
    const att = F.attention(b);
    if (att && b.st === 'done') { html = `<span class="ic">${att}</span>`; cls += b.dmg ? ' chip warn' : ' coin'; }
    else if (b.st === 'build') { html = `<span class="ic">🔨</span><span class="tm">${fmtTime((b.t1 - S.gt) / S.settings.speed)}</span>`; cls += ' chip'; }
    else if (b.st === 'up') { html = `<span class="ic">⬆️</span><span class="tm">${fmtTime((b.t1 - S.gt) / S.settings.speed)}</span>`; cls += ' chip'; }
    else if (b.coins > 0) { html = `<span class="ic">💰</span><span class="tm">${fmt(b.coins)}</span>`; cls += ' coin'; }
    else if (b.out.length) { const it = ITEMS[b.out[0]]; html = `<span class="ic">${it.i}</span>${b.out.length > 1 ? `<span class="tm">×${b.out.length}</span>` : ''}`; cls += ' item'; }
    else if (b.job && (near && (city.selected === b.id || cam.dist < 120))) { html = `<span class="ic">${ITEMS[b.job.item].i}</span><span class="tm">${fmtTime((b.job.end - S.gt) / S.settings.speed)}</span>`; cls += ' chip small'; }
    else if (b.st === 'done' && b.type === 'house' && cam.dist < 110 && city.showNeeds) {
      const bad = Object.entries(b.need || {}).filter(([, v]) => v < 0.99).slice(0, 3).map(([k]) => ({ power: '⚡', water: '💧', sewage: '🚽', waste: '🗑️', fire: '🚒', police: '🚓', health: '🏥', edu: '🎓' }[k])).join('');
      if (bad) { html = `<span class="ic">${bad}</span>`; cls += ' chip small warn'; }
    }
    if (!html) { if (e.el) { e.el.style.display = 'none'; e._h = ''; } continue; }
    const el = bubbleEl(b.id);
    vp.set(e.root.position.x, e.model.bubbleY + 3 + (cls.includes('coin') || cls.includes('item') ? Math.sin(time * 3 + b.id) * 0.8 : 0), e.root.position.z);
    if (!frustum.containsPoint(vp)) { el.style.display = 'none'; continue; }
    vp.project(camera);
    el.style.display = '';
    el.style.transform = `translate(${((vp.x + 1) / 2 * w).toFixed(1)}px,${((1 - vp.y) / 2 * h).toFixed(1)}px) translate(-50%,-100%)`;
    const key = cls + html; if (e._h !== key) { e._h = key; el.className = cls; el.innerHTML = html; }
  }
}
// parcel purchase labels
let parcelEls = [];
function updateParcelLabels() {
  const show = city.active && !city.tool.mode.startsWith('place') && cam.dist < 330;
  const wanted = [];
  if (show) for (let pz = 0; pz < PARCELS; pz++) for (let px = 0; px < PARCELS; px++) {
    if (G.isParcelOpen(px, pz)) continue;
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => G.isParcelOpen(px + a, pz + b))) continue;
    wanted.push([px, pz]);
  }
  const w = window.innerWidth, h = window.innerHeight;
  while (parcelEls.length < wanted.length) {
    const el = document.createElement('button'); el.className = 'parcel-btn';
    el.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    el.addEventListener('click', (ev) => { ev.stopPropagation(); const [a, b] = el.dataset.p.split(',').map(Number); emit('askparcel', [a, b]); });
    labelLayer.appendChild(el); parcelEls.push(el);
  }
  parcelEls.forEach((el, i) => {
    if (i >= wanted.length) { el.style.display = 'none'; return; }
    const [px, pz] = wanted[i];
    vp.set((px + 0.5) * PARCEL * T - HALF, 2, (pz + 0.5) * PARCEL * T - HALF);
    if (!frustum.containsPoint(vp)) { el.style.display = 'none'; return; }
    vp.project(camera); el.style.display = '';
    el.dataset.p = px + ',' + pz;
    el.style.transform = `translate(${((vp.x + 1) / 2 * w).toFixed(1)}px,${((1 - vp.y) / 2 * h).toFixed(1)}px) translate(-50%,-50%)`;
    const txt = `🔒 ${Object.entries(G.nextParcelItems()).map(([k, v]) => SPECIAL[k].i + v).join(' ')}`; if (el.textContent !== txt) el.textContent = txt;
  });
}

// ------------------------------------------------------------------ smoke
let smoke;
const SMOKE_N = 260;
function initSmoke() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SMOKE_N * 3), 3));
  g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(SMOKE_N), 1));
  g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(SMOKE_N), 1));
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
  const gr = c.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { map: { value: new THREE.CanvasTexture(cv) }, col: { value: new THREE.Color(0xdddddd) }, scale: { value: 600 } },
    vertexShader: 'attribute float alpha; attribute float size; varying float vA; uniform float scale; void main(){ vA = alpha; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = size*scale/(-mv.z); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform sampler2D map; uniform vec3 col; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(col, t.a*vA); }',
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts);
  smoke = { pts, p: Array.from({ length: SMOKE_N }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1 })), i: 0, mat };
}
const wp = new THREE.Vector3();
function updateSmoke(dt) {
  const pos = smoke.pts.geometry.attributes.position, al = smoke.pts.geometry.attributes.alpha, sz = smoke.pts.geometry.attributes.size;
  smoke.mat.uniforms.scale.value = window.innerHeight * 0.9;
  smoke.mat.uniforms.col.value.setHex(gfx.night > 0.5 ? 0x58607a : 0xe6e6e6);
  if (city.active || true) for (const e of city.ents.values()) {
    const b = e.b; if (!e.model.smoke.length || b.st === 'build') continue;
    const active = CATALOG[b.type].kind === 'util' || (b.job || b.queue.length);
    if (!active) continue;
    e.smokeT -= dt;
    if (e.smokeT <= 0) {
      e.smokeT = 0.28;
      for (const [x, y, z, s] of e.model.smoke) {
        wp.set(x, y, z).applyMatrix4(e.root.matrixWorld);
        const p = smoke.p[smoke.i++ % SMOKE_N];
        p.life = 0; p.max = 3.5 + Math.random() * 1.5; p.x = wp.x; p.y = wp.y; p.z = wp.z; p.vx = 1.0 + Math.random() * 0.6; p.vz = 0.3 + Math.random() * 0.3; p.vy = 2.0 + Math.random(); p.s = s;
      }
    }
  }
  for (let i = 0; i < SMOKE_N; i++) {
    const p = smoke.p[i]; p.life += dt;
    if (p.life >= p.max) { al.setX(i, 0); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const k = p.life / p.max;
    pos.setXYZ(i, p.x, p.y, p.z); al.setX(i, (1 - k) * 0.55 * Math.min(1, k * 6)); sz.setX(i, (2.2 + k * 7) * p.s);
  }
  pos.needsUpdate = al.needsUpdate = sz.needsUpdate = true;
}

// ------------------------------------------------------------------ selection
let selRing;
function initSelection() {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
  c.strokeStyle = '#ffffff'; c.lineWidth = 10; c.strokeRect(5, 5, 118, 118);
  c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(5, 5, 118, 118);
  const t = new THREE.CanvasTexture(cv);
  selRing = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, color: 0x7fe0ff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  selRing.visible = false; selRing.renderOrder = 5; scene.add(selRing);
  ghostPlane = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, color: 0x44ff66, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  ghostPlane.visible = false; ghostPlane.renderOrder = 6; scene.add(ghostPlane);
}
let ghostPlane;
export function select(id) {
  city.selected = id || 0;
  const e = city.ents.get(id);
  if (!e) { selRing.visible = false; emit('select', 0); return; }
  const def = CATALOG[e.b.type], [w, d] = G.dims(e.b);
  selRing.visible = true; selRing.scale.set(w * T + 0.6, 1, d * T + 0.6); selRing.position.set(e.root.position.x, 0.25, e.root.position.z);
  emit('select', id);
}

// ------------------------------------------------------------------ tools
const tool = city.tool;
let ghost = null;
function clearGhost() { if (ghost) { scene.remove(ghost); ghost.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); ghost = null; } ghostPlane.visible = false; }
function makeGhost(type) {
  clearGhost();
  const m = buildModel(type, { lvl: 1, seed: 7 });
  ghost = new THREE.Group(); ghost.add(m.group);
  m.group.traverse((o) => {
    if (o.isMesh) { const mats = Array.isArray(o.material) ? o.material : [o.material]; o.material = mats.map((mm) => { const c = mm.clone(); c.transparent = true; c.opacity = 0.72; c.depthWrite = false; return c; })[0]; o.castShadow = false; }
  });
  scene.add(ghost);
}
export function setTool(mode, arg = {}) {
  tool.mode = mode; tool.type = arg.type || null; tool.moveId = arg.moveId || 0; tool.userRot = arg.rot || 0; tool.manual = false; tool.ok = false;
  tool.confirmPending = false;
  clearGhost();
  gridLines.visible = mode !== 'idle' && mode !== 'roam';
  if (mode === 'place' || mode === 'move') {
    const type = mode === 'place' ? arg.type : view.byId.get(arg.moveId).type;
    tool.type = type; makeGhost(type);
    if (mode === 'move') { const b = view.byId.get(tool.moveId); tool.userRot = b.rot; tool.manual = true; tool.tx = b.x; tool.tz = b.z; positionGhost(b.x, b.z); }
    else { const [wx, wz] = [cam.target.x, cam.target.z]; const [tx, tz] = worldToTile(wx, wz); const d = CATALOG[type]; positionGhost(tx - Math.floor(d.w / 2), tz - Math.floor(d.d / 2)); }
    select(0);
  }
  if (mode === 'road') select(0);
  emit('tool', mode);
}
function positionGhost(ax, az) {
  const type = tool.type, d = CATALOG[type];
  let rot = tool.userRot;
  if (!tool.manual) rot = G.bestRot(type, ax, az, tool.userRot).rot;
  tool.rot = rot; tool.tx = ax; tool.tz = az;
  const [w, h] = rot % 2 ? [d.d, d.w] : [d.w, d.d];
  const wx = (ax + w / 2) * T - HALF, wz = (az + h / 2) * T - HALF;
  ghost.position.set(wx, 0, wz); ghost.rotation.y = rot * Math.PI / 2;
  const chk = G.canPlace(type, ax, az, rot, tool.moveId || 0);
  tool.ok = chk.ok; tool.why = chk.why;
  ghostPlane.visible = true; ghostPlane.position.set(wx, 0.3, wz); ghostPlane.scale.set(w * T, 1, h * T);
  ghostPlane.material.color.setHex(chk.ok ? 0x44ff66 : 0xff4444);
  emit('ghost', { ok: chk.ok, why: chk.why, type, cost: tool.mode === 'move' ? 0 : G.cost(type) });
}
export function rotateGhost() {
  if (!ghost) return; tool.userRot = (tool.rot + 1) % 4; tool.manual = true; positionGhost(tool.tx, tool.tz);
}
export function confirmPlace() {
  if (tool.mode === 'place') {
    const b = G.place(tool.type, tool.tx, tool.tz, tool.rot);
    if (b) {
      emit('sfx', 'place');
      const repeat = tool.type === 'house' || CATALOG[tool.type].kind === 'park';
      if (repeat) positionGhost(tool.tx, tool.tz); else { setTool('idle'); select(b.id); }
    }
  } else if (tool.mode === 'move') {
    if (G.moveBuilding(tool.moveId, tool.tx, tool.tz, tool.rot)) { const id = tool.moveId; setTool('idle'); select(id); }
  }
}
export function cancelTool() { setTool('idle'); }

// ------------------------------------------------------------------ pointer handling
const ptrs = new Map();
let drag = null, pinch = null, lastTouch = false;
function onDown(ev) {
  if (!city.active) return;
  canvas.setPointerCapture?.(ev.pointerId);
  ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY, button: ev.button, type: ev.pointerType, moved: false });
  lastTouch = ev.pointerType !== 'mouse';
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x), dist: cam.gDist, yaw: cam.gYaw }; }
  if (ptrs.size === 1) {
    drag = { id: ev.pointerId, button: ev.button, mode: ev.button === 2 || ev.button === 1 ? 'rot' : 'pan' };
    if (tool.mode === 'road' && ev.button === 0) { drag.mode = 'road'; drag.last = null; roadStroke(ev); }
  }
}
function onMove(ev) {
  const p = ptrs.get(ev.pointerId);
  if (!city.active) return;
  if (!p) { if (ev.pointerType === 'mouse') hover(ev); return; }
  const dx = ev.clientX - p.x, dy = ev.clientY - p.y;
  p.x = ev.clientX; p.y = ev.clientY;
  if (Math.hypot(p.x - p.sx, p.y - p.sy) > 6) p.moved = true;
  if (ptrs.size === 2 && pinch) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
    cam.gDist = clamp(pinch.dist * pinch.d / Math.max(d, 10), 28, 420);
    cam.gYaw = pinch.yaw - (ang - pinch.ang);
    return;
  }
  if (!drag || drag.id !== ev.pointerId) return;
  if (drag.mode === 'road') { roadStroke(ev); return; }
  if (!p.moved) return;
  if (drag.mode === 'rot') { cam.gYaw -= dx * 0.006; cam.gPitch = clamp(cam.gPitch + dy * 0.004, 0.25, 1.4); }
  else {
    const wpp = 2 * cam.gDist * Math.tan(camera.fov * Math.PI / 360) / window.innerHeight;
    const rx = Math.cos(cam.gYaw), rz = -Math.sin(cam.gYaw), fx = -Math.sin(cam.gYaw), fz = -Math.cos(cam.gYaw);
    cam.gTarget.x -= rx * dx * wpp; cam.gTarget.z -= rz * dx * wpp;
    const k = wpp / Math.max(Math.sin(cam.gPitch), 0.3);
    cam.gTarget.x += fx * dy * k; cam.gTarget.z += fz * dy * k;
    clampTarget();
  }
  if ((tool.mode === 'place' || tool.mode === 'move') && ev.pointerType === 'mouse') hover(ev);
}
function clampTarget() { const L = HALF + 10; cam.gTarget.x = clamp(cam.gTarget.x, -L, L); cam.gTarget.z = clamp(cam.gTarget.z, -L, L); }
function hover(ev) {
  if (tool.mode === 'place' || tool.mode === 'move') {
    const hit = groundHit(ev.clientX, ev.clientY); if (!hit) return;
    const d = CATALOG[tool.type], [tx, tz] = [(hit.x + HALF) / T, (hit.z + HALF) / T];
    const [w, h] = tool.rot % 2 ? [d.d, d.w] : [d.w, d.d];
    positionGhost(Math.round(tx - w / 2), Math.round(tz - h / 2));
  } else if (tool.mode === 'road' || tool.mode === 'bulldoze') {
    const hit = groundHit(ev.clientX, ev.clientY); if (!hit) return;
    const [tx, tz] = worldToTile(hit.x, hit.z);
    ghostPlane.visible = G.inMap(tx, tz); const [wx, wz] = tileCenter(tx, tz);
    ghostPlane.position.set(wx, 0.3, wz); ghostPlane.scale.set(T, 1, T);
    ghostPlane.material.color.setHex(tool.mode === 'road' ? (G.tileOpen(tx, tz) ? 0x66ccff : 0xff4444) : 0xff8844);
  }
}
function onUp(ev) {
  const p = ptrs.get(ev.pointerId);
  ptrs.delete(ev.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (!p || !city.active) return;
  if (drag && drag.id === ev.pointerId) {
    if (drag.mode === 'road') { G.roadsChanged(); drag = null; return; }
    drag = null;
  }
  if (p.moved || p.button !== 0) return;
  click(ev);
}
function roadStroke(ev) {
  const hit = groundHit(ev.clientX, ev.clientY); if (!hit) return;
  const [tx, tz] = worldToTile(hit.x, hit.z);
  if (!drag.last) { drag.last = [tx, tz]; if (G.buildRoad(tx, tz)) { rebuildRoads(); rebuildTrees(); } return; }
  let [x, z] = drag.last, changed = false;
  while (x !== tx || z !== tz) {
    if (Math.abs(tx - x) >= Math.abs(tz - z)) x += Math.sign(tx - x); else z += Math.sign(tz - z);
    if (G.buildRoad(x, z)) changed = true;
  }
  drag.last = [tx, tz];
  if (changed) { rebuildRoads(); rebuildTrees(); }
}
function click(ev) {
  const hit = groundHit(ev.clientX, ev.clientY);
  if (tool.mode === 'place' || tool.mode === 'move') {
    if (hit) { const d = CATALOG[tool.type], [tx, tz] = [(hit.x + HALF) / T, (hit.z + HALF) / T]; const [w, h] = tool.rot % 2 ? [d.d, d.w] : [d.w, d.d]; positionGhost(Math.round(tx - w / 2), Math.round(tz - h / 2)); }
    if (ev.pointerType === 'mouse') confirmPlace();
    return;
  }
  if (tool.mode === 'bulldoze') {
    const id = pickBuilding(ev); if (id) { const b = view.byId.get(id); emit('confirm', { msg: `Sell ${CATALOG[b.type].n} for ${Math.round(G.cost(b.type) * 0.4)} §?`, ok: () => { G.sell(id); } }); return; }
    if (hit) { const [tx, tz] = worldToTile(hit.x, hit.z); if (G.removeRoad(tx, tz)) { rebuildRoads(); rebuildTrees(); G.roadsChanged(); } }
    return;
  }
  if (tool.mode === 'road') return;
  const id = pickBuilding(ev); select(id || 0);
}
function pickBuilding(ev) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const picks = []; for (const e of city.ents.values()) picks.push(e.pick);
  const hits = ray.intersectObjects(picks, false);
  return hits.length ? hits[0].object.userData.bid : 0;
}
function onWheel(ev) {
  if (!city.active) return; ev.preventDefault();
  cam.gDist = clamp(cam.gDist * Math.exp(ev.deltaY * 0.0012), 28, 420);
}
const keys = new Set();
function onKey(ev, down) {
  if (ev.target.tagName === 'INPUT') return;
  if (down) keys.add(ev.code); else keys.delete(ev.code);
  if (!down || !city.active) return;
  if (ev.code === 'Escape') { if (tool.mode !== 'idle') cancelTool(); else select(0); }
  if (ev.code === 'KeyR' && (tool.mode === 'place' || tool.mode === 'move')) rotateGhost();
  if (ev.code === 'Enter' && (tool.mode === 'place' || tool.mode === 'move')) confirmPlace();
}
function updateKeys(dt) {
  if (!city.active) return;
  let mx = 0, mz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (mx || mz) {
    const sp = cam.gDist * 0.9 * dt, c = Math.cos(cam.gYaw), s = Math.sin(cam.gYaw);
    cam.gTarget.x += (mx * c + mz * s) * sp; cam.gTarget.z += (-mx * s + mz * c) * sp; clampTarget();
  }
  if (keys.has('KeyQ')) cam.gYaw += dt * 1.6; if (keys.has('KeyE')) cam.gYaw -= dt * 1.6;
  if (keys.has('KeyZ')) cam.gDist = clamp(cam.gDist * (1 - dt * 1.2), 28, 420); if (keys.has('KeyX')) cam.gDist = clamp(cam.gDist * (1 + dt * 1.2), 28, 420);
  if (keys.has('KeyF')) cam.gPitch = clamp(cam.gPitch - dt, 0.25, 1.4); if (keys.has('KeyG')) cam.gPitch = clamp(cam.gPitch + dt, 0.25, 1.4);
}

// ------------------------------------------------------------------ init + frame
export function initCity(canvasEl, bubblesEl, labelsEl) {
  canvas = canvasEl; bubbleLayer = bubblesEl; labelLayer = labelsEl;
  scene = gfx.scene; camera = gfx.camera;
  initRoads(); initTrees(); initSmoke(); initSelection();
  rebuildGrid();
  canvas.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', (e) => onKey(e, true)); window.addEventListener('keyup', (e) => onKey(e, false));
  on('changed', refresh); on('parcels', () => { rebuildGrid(); paintTerrain((px, pz) => G.isParcelOpen(px, pz)); rebuildTrees(); });
  on('removed', (b) => { if (city.selected === b.id) select(0); });
  on('done', (b) => { const e = city.ents.get(b.id); if (e) { if (e.lvl !== b.lvl) refreshEntity(b); } emit('sfx', 'done'); });
  fullRefresh();
}
function refresh() { rebuildRoads(); syncEntities(); rebuildTrees(); if (city.selected) select(city.selected); }
export function fullRefresh() {
  for (const id of [...city.ents.keys()]) removeEntity(id);
  rebuildGrid(); paintTerrain((px, pz) => G.isParcelOpen(px, pz));
  rebuildRoads(); syncEntities(); rebuildTrees();
  select(0); setTool('idle');
}
export function setActive(a) { city.active = a; if (!a) { ptrs.clear(); drag = null; pinch = null; } }

let timeAcc = 0;
export function updateCity(dt) {
  timeAcc += dt;
  if (city.active) { updateKeys(dt); updateCamera(dt); }
  camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  // construction visuals + selection ring pulse
  for (const e of city.ents.values()) {
    const b = e.b;
    e.root.updateMatrixWorld();
    if (b.st === 'build') {
      const k = clamp(1 - (b.t1 - S.gt) / Math.max(0.1, b.t1 - b.t0), 0, 1);
      e.root.children[0].scale.y = 0.12 + 0.88 * k; e.root.children[0].visible = true;
    } else e.root.children[0].scale.y = 1;
    const needScaf = b.st === 'build' || b.st === 'up';
    if (needScaf && !e.scaffold) { const def = CATALOG[b.type]; e.scaffold = makeScaffold(def.w * T - 1, def.d * T - 1, Math.max(6, e.model.bubbleY * 0.75)); e.root.add(e.scaffold); }
    if (!needScaf && e.scaffold) { e.root.remove(e.scaffold); e.scaffold.geometry.dispose(); e.scaffold = null; }
  }
  for (const s of city.spinners) {
    s.obj.rotation[s.axis] += s.speed * dt;
    if (s.counter) for (const g of s.counter) g.rotation.z = -s.obj.rotation.z;
  }
  if (selRing.visible) { selRing.material.opacity = 0.65 + Math.sin(timeAcc * 4) * 0.25; }
  lampHead.inst && (lampHead.inst.material.color.setScalar(0.35 + gfx.night * 1.4));
  updateSmoke(dt);
  updateBubbles(timeAcc); updateParcelLabels();
}
export function setShowNeeds(v) { city.showNeeds = v; }
export const cityTarget = () => cam.target;
