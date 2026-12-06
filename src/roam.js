// Roam mode: walk or drive around the city you built (third person, GTA style).
import * as THREE from 'three';
import { gfx } from './gfx.js';
import { makeHuman, animateHuman } from './models.js';
import { T, HALF, MAP, CATALOG, CHARACTERS } from './data.js';
import * as G from './game.js';
import { S, view, emit, on } from './game.js';
import { city, setActive, select, cityTarget, roadMask } from './city.js';
import { traffic, spawnCar, removeCar, hitPed } from './traffic.js';
import { clamp, angDiff } from './util.js';
import { initMissions, updateMissions, drawMissionMarkers } from './missions.js';

export const roam = { active: false, char: null, p: null, car: null, yaw: 0, pitch: 0.28, locked: false, nearCar: null, nearB: null };
const keys = new Set();
let mouseDX = 0, mouseDY = 0, dragLook = false, lastLookT = 0;
let model = null, headlights = [];
const joy = { x: 0, y: 0, active: false, id: -1 };

const tileC = (x, z) => [x * T - HALF + T / 2, z * T - HALF + T / 2];

// ------------------------------------------------------------------ colliders
const rectCache = new Map();
on('changed', () => rectCache.clear());
function rectOf(b) {
  let r = rectCache.get(b.id); if (r !== undefined) return r;
  const d = CATALOG[b.type];
  if (d.kind === 'park') { rectCache.set(b.id, null); return null; }
  const [w, h] = G.dims(b);
  let inset = d.kind === 'house' ? 1.7 : 0.8;
  if (b.type === 'wind') inset = 2.3;
  r = { x0: b.x * T - HALF + inset, z0: b.z * T - HALF + inset, x1: (b.x + w) * T - HALF - inset, z1: (b.z + h) * T - HALF - inset };
  rectCache.set(b.id, r); return r;
}
// push a circle out of buildings and locked land; returns number of contacts
function pushOut(pos, r) {
  let hits = 0;
  const tx0 = Math.floor((pos.x - r + HALF) / T), tx1 = Math.floor((pos.x + r + HALF) / T);
  const tz0 = Math.floor((pos.z - r + HALF) / T), tz1 = Math.floor((pos.z + r + HALF) / T);
  const done = new Set();
  const rects = [];
  for (let tz = tz0 - 1; tz <= tz1 + 1; tz++) for (let tx = tx0 - 1; tx <= tx1 + 1; tx++) {
    if (!G.tileOpen(tx, tz)) { rects.push({ x0: tx * T - HALF, z0: tz * T - HALF, x1: (tx + 1) * T - HALF, z1: (tz + 1) * T - HALF }); continue; }
    const id = G.view.occ[tz * MAP + tx];
    if (id && !done.has(id)) { done.add(id); const b = view.byId.get(id); if (b) { const rc = rectOf(b); if (rc) rects.push(rc); } }
  }
  for (const rc of rects) {
    const cx = clamp(pos.x, rc.x0, rc.x1), cz = clamp(pos.z, rc.z0, rc.z1);
    let dx = pos.x - cx, dz = pos.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      hits++;
      if (d2 < 1e-6) { // inside the rect: push along the shortest axis
        const l = pos.x - rc.x0, rr = rc.x1 - pos.x, t = pos.z - rc.z0, b2 = rc.z1 - pos.z, m = Math.min(l, rr, t, b2);
        if (m === l) pos.x = rc.x0 - r; else if (m === rr) pos.x = rc.x1 + r; else if (m === t) pos.z = rc.z0 - r; else pos.z = rc.z1 + r;
      } else { const d = Math.sqrt(d2), k = (r - d) / d; pos.x += dx * k; pos.z += dz * k; }
    }
  }
  return hits;
}

// ------------------------------------------------------------------ start / stop
function spawnPoint() {
  const c = cityTarget();
  let best = null, bd = 1e9;
  for (const [x, z] of S.roads) {
    if (!G.tileOpen(x, z)) continue;
    const [wx, wz] = tileC(x, z), d = Math.hypot(wx - c.x, wz - c.z);
    if (d < bd) { bd = d; best = [x, z]; }
  }
  if (!best) return [0, 0];
  const [cx, cz] = tileC(best[0], best[1]); const m = roadMask(best[0], best[1]);
  if (!(m & 1)) return [cx, cz - 2.5]; if (!(m & 2)) return [cx + 2.5, cz]; if (!(m & 4)) return [cx, cz + 2.5]; if (!(m & 8)) return [cx - 2.5, cz];
  return [cx, cz];
}

export function start(charId) {
  const ch = CHARACTERS.find((c) => c.id === charId) || CHARACTERS[0];
  roam.char = ch; roam.active = true; select(0);
  const [x, z] = spawnPoint();
  model = makeHuman(ch); gfx.scene.add(model);
  roam.p = { x, z, y: 0, vy: 0, heading: 0, speed: 0, vx: 0, vz: 0, t: 0, air: false };
  roam.car = null; roam.yaw = Math.PI * 0.0; roam.pitch = 0.28;
  setActive(false);
  traffic.player = roam.p;
  // a few parked cars near the spawn so there is something to drive
  const near = S.roads.filter(([rx, rz]) => { const [wx, wz] = tileC(rx, rz); return Math.hypot(wx - x, wz - z) < 40; });
  for (let i = 0; i < 3 && near.length; i++) { const t = near[Math.floor(Math.random() * near.length)]; const c = spawnCar({ tile: t, kind: i === 0 ? 'sedan' : undefined }); if (c) { c.ai = false; c.parked = true; c.speed = 0; } }
  S.stats.roams = (S.stats.roams || 0) + 1;
  document.body.classList.add('roam');
  emit('roam', true);
  hideTouch(false);
}
export function stop() {
  if (!roam.active) return;
  if (roam.car) exitCar(true);
  roam.active = false; gfx.scene.remove(model); model = null;
  traffic.player = null;
  for (const c of traffic.cars) if (c.parked) { c.parked = false; c.ai = true; c.speed = 0; c.max = 8 + Math.random() * 4; }
  cityTarget().x; // keep
  const t = roam.p; const cam = city.cam; cam.gTarget.set(t.x, 0, t.z); cam.target.set(t.x, 0, t.z); cam.gDist = 110; cam.dist = 110; cam.gPitch = 0.85; cam.pitch = 0.85;
  setActive(true);
  if (document.pointerLockElement) document.exitPointerLock();
  for (const l of headlights) l.intensity = 0;
  document.body.classList.remove('roam');
  emit('roam', false);
}

// ------------------------------------------------------------------ cars
function nearestCar(maxD) {
  let best = null, bd = maxD;
  for (const c of traffic.cars) { const d = Math.hypot(c.x - roam.p.x, c.z - roam.p.z); if (d < bd) { bd = d; best = c; } }
  return best;
}
function enterCar(c) {
  roam.car = c; c.ai = false; c.parked = false; c.driver = true; c.speed = c.speed || 0; c.vel = c.vel || 0;
  model.visible = false; roam.p.x = c.x; roam.p.z = c.z;
  ensureLights();
  roam.camYawAuto = true;
  emit('prompt', null);
}
function exitCar(silent) {
  const c = roam.car; if (!c) return;
  const side = new THREE.Vector3(Math.cos(c.heading), 0, -Math.sin(c.heading)).multiplyScalar(-2.3);
  roam.p.x = c.x + side.x; roam.p.z = c.z + side.z; roam.p.heading = c.heading; roam.p.y = 0;
  pushOut(roam.p, 0.5);
  c.driver = false; c.parked = true; c.vel = 0; c.speed = 0; roam.car = null;
  model.visible = true;
  for (const l of headlights) l.intensity = 0;
  // cap the number of parked cars
  const parked = traffic.cars.filter((q) => q.parked); while (parked.length > 10) removeCar(parked.shift());
}

// ------------------------------------------------------------------ input
function onKeyDown(e) {
  if (!roam.active || e.target.tagName === 'INPUT') return;
  keys.add(e.code);
  if (e.code === 'KeyE') { if (roam.car) exitCar(); else if (roam.nearCar) enterCar(roam.nearCar); }
  if (e.code === 'KeyF' && roam.nearB && !roam.car) { emit('inspect', roam.nearB.id); }
  if (e.code === 'KeyB' || e.code === 'Backspace') stop();
  if (e.code === 'Escape' && !document.pointerLockElement && !roam.escArmed) { roam.escArmed = true; setTimeout(() => (roam.escArmed = false), 300); }
  if (e.code === 'Space') e.preventDefault();
  if (e.code === 'KeyH' && roam.car) emit('sfx', 'horn');
}
function onKeyUp(e) { keys.delete(e.code); }
function onMouseMove(e) {
  if (!roam.active) return;
  if (document.pointerLockElement || dragLook) { roam.yaw -= e.movementX * 0.0032; roam.pitch = clamp(roam.pitch + e.movementY * 0.0028, -0.25, 1.15); lastLookT = performance.now(); }
}
let canvasEl;
export function initRoam(canvas) {
  canvasEl = canvas;
  window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', (e) => {
    if (!roam.active) return;
    if (e.button === 0 && !document.pointerLockElement && canvas.requestPointerLock && !('ontouchstart' in window)) { canvas.requestPointerLock(); }
    dragLook = true;
  });
  window.addEventListener('mouseup', () => { dragLook = false; });
  window.addEventListener('blur', () => keys.clear());
  setupTouch();
  initMissions(roam);
}
function setupTouch() {
  const pad = document.getElementById('joy'), knob = document.getElementById('joyknob'), look = document.getElementById('lookpad');
  if (!pad) return;
  const R = 50;
  pad.addEventListener('pointerdown', (e) => { joy.active = true; joy.id = e.pointerId; pad.setPointerCapture(e.pointerId); mv(e); });
  pad.addEventListener('pointermove', (e) => { if (joy.active && e.pointerId === joy.id) mv(e); });
  const end = (e) => { if (e.pointerId === joy.id) { joy.active = false; joy.x = joy.y = 0; knob.style.transform = 'translate(-50%,-50%)'; } };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  function mv(e) {
    const r = pad.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
    joy.x = dx / R; joy.y = dy / R; knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }
  let lp = null;
  look.addEventListener('pointerdown', (e) => { lp = { id: e.pointerId, x: e.clientX, y: e.clientY }; look.setPointerCapture(e.pointerId); });
  look.addEventListener('pointermove', (e) => { if (lp && e.pointerId === lp.id) { roam.yaw -= (e.clientX - lp.x) * 0.006; roam.pitch = clamp(roam.pitch + (e.clientY - lp.y) * 0.004, -0.25, 1.15); lp.x = e.clientX; lp.y = e.clientY; lastLookT = performance.now(); } });
  look.addEventListener('pointerup', () => (lp = null)); look.addEventListener('pointercancel', () => (lp = null));
  document.getElementById('btnJump').addEventListener('pointerdown', () => keys.add('Space')); document.getElementById('btnJump').addEventListener('pointerup', () => keys.delete('Space'));
  document.getElementById('btnAct').addEventListener('pointerdown', () => { if (roam.car) exitCar(); else if (roam.nearCar) enterCar(roam.nearCar); else if (roam.nearB) emit('inspect', roam.nearB.id); });
  document.getElementById('btnRun').addEventListener('pointerdown', () => keys.add('ShiftLeft')); document.getElementById('btnRun').addEventListener('pointerup', () => keys.delete('ShiftLeft'));
}
function hideTouch() {}
function ensureLights() {
  if (headlights.length) return;
  for (let i = 0; i < 2; i++) { const l = new THREE.SpotLight(0xfff2c8, 0, 60, 0.5, 0.6, 1.2); gfx.scene.add(l, l.target); headlights.push(l); }
}

// ------------------------------------------------------------------ update
const fwd = new THREE.Vector3(), tmp = new THREE.Vector3();
export function updateRoam(dt) {
  if (!roam.active) return;
  const p = roam.p;
  // input vector (camera relative)
  let ix = 0, iz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) iz -= 1; if (keys.has('KeyS') || keys.has('ArrowDown')) iz += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1; if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  if (joy.active) { ix += joy.x; iz += joy.y; }
  const mag = Math.min(1, Math.hypot(ix, iz));
  if (roam.car) updateDriving(dt, ix, iz); else updateWalking(dt, ix, iz, mag);
  updatePickups(dt);
  updateMissions(dt);
  updateCameraRoam(dt);
  updatePrompts();
  // arrow keys rotate camera when not used for movement? (Q/E)
  if (keys.has('KeyQ')) roam.yaw += dt * 1.8; if (keys.has('KeyE') && false) roam.yaw -= dt * 1.8;
}

function updateWalking(dt, ix, iz, mag) {
  const p = roam.p, ch = roam.char;
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const topSpeed = (run ? 8.6 : 4.4) * ch.speed;
  let tx = 0, tz = 0;
  if (mag > 0.05) {
    const s = Math.sin(roam.yaw), c = Math.cos(roam.yaw);
    // camera forward is (-sin yaw, -cos yaw) toward the target
    const fx = -s, fz = -c, rx = c, rz = -s;
    tx = (rx * ix + fx * -iz); tz = (rz * ix + fz * -iz);
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    p.heading += angDiff(p.heading, Math.atan2(tx, tz)) * Math.min(1, dt * 14);
  }
  const target = mag > 0.05 ? topSpeed * Math.min(1, mag) : 0;
  p.speed += (target - p.speed) * Math.min(1, dt * (target > p.speed ? 9 : 12));
  const dirx = mag > 0.05 ? tx : Math.sin(p.heading), dirz = mag > 0.05 ? tz : Math.cos(p.heading);
  p.x += dirx * p.speed * dt * (mag > 0.05 ? 1 : 0.5); p.z += dirz * p.speed * dt * (mag > 0.05 ? 1 : 0.5);
  // jump
  if (keys.has('Space') && !p.air) { p.vy = 7.6; p.air = true; }
  if (p.air) { p.vy -= 22 * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; p.air = false; } }
  pushOut(p, 0.5);
  const lim = HALF + 20; p.x = clamp(p.x, -lim, lim); p.z = clamp(p.z, -lim, lim);
  // knocked around by cars
  for (const c of traffic.cars) {
    if (Math.abs(c.speed) < 3 && !c.vel) continue;
    const dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz < 6) { const l = Math.hypot(dx, dz) || 1; p.x += dx / l * 4 * dt * 10; p.z += dz / l * 4 * dt * 10; }
  }
  p.t += dt;
  model.position.set(p.x, p.y, p.z); model.rotation.y = p.heading;
  animateHuman(model, p.t, p.air ? 1 : p.speed, { lift: p.air ? 0.1 : 0 });
  if (p.air) { model.userData.legs[0].rotation.x = -0.6; model.userData.legs[1].rotation.x = 0.4; model.userData.arms[0].rotation.x = -2.2; model.userData.arms[1].rotation.x = -2.2; }
}

function updateDriving(dt, ix, iz) {
  const c = roam.car;
  const throttle = -iz; // W = forward
  c.vel = c.vel || 0;
  const maxF = 26, maxR = -8;
  const hand = keys.has('Space');
  if (throttle > 0.05) c.vel += (c.vel < 0 ? 30 : 12 + (1 - Math.max(0, c.vel) / maxF) * 8) * throttle * dt;
  else if (throttle < -0.05) c.vel += (c.vel > 0 ? -28 : -9) * -throttle * dt;
  else c.vel -= Math.sign(c.vel) * Math.min(Math.abs(c.vel), 5 * dt);
  if (hand) c.vel -= Math.sign(c.vel) * Math.min(Math.abs(c.vel), 32 * dt);
  c.vel = clamp(c.vel, maxR, maxF * (keys.has('ShiftLeft') ? 1.25 : 1));
  const steer = -ix; // A = left
  const turn = steer * (1.9 - Math.min(Math.abs(c.vel) / 26, 1) * 1.1) * clamp(c.vel / 5, -1, 1) * (hand ? 1.4 : 1);
  c.heading += turn * dt;
  c.speed = c.vel;
  c.x += Math.sin(c.heading) * c.vel * dt; c.z += Math.cos(c.heading) * c.vel * dt;
  // collisions: two circles along the car
  const hp = new THREE.Vector3();
  for (const off of [c.len * 0.3, -c.len * 0.3]) {
    hp.set(c.x + Math.sin(c.heading) * off, 0, c.z + Math.cos(c.heading) * off);
    const bx = hp.x, bz = hp.z;
    const n = pushOut(hp, 1.25);
    if (n) { c.x += hp.x - bx; c.z += hp.z - bz; c.vel *= 0.55; if (Math.abs(c.vel) > 6) cam().shake = 0.25; }
  }
  // other cars
  for (const o of traffic.cars) {
    if (o === c) continue;
    const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz), min = (c.len + o.len) * 0.34;
    if (d < min && d > 0.01) {
      const push = (min - d); c.x += dx / d * push * 0.6; c.z += dz / d * push * 0.6;
      if (!o.ai || o.parked) { o.x -= dx / d * push * 0.4; o.z -= dz / d * push * 0.4; } else { o.x -= dx / d * push * 0.4; o.z -= dz / d * push * 0.4; o.speed *= 0.5; }
      if (Math.abs(c.vel) > 5) { c.vel *= 0.6; cam().shake = 0.2; }
      if (!o.driver) { o.model.position.set(o.x, 0, o.z); }
    }
  }
  // pedestrians
  for (const pd of traffic.peds) {
    if (pd.hit > 0) continue;
    const dx = pd.x - c.x, dz = pd.z - c.z;
    if (dx * dx + dz * dz < 3.8 && Math.abs(c.vel) > 3.5) { hitPed(pd, Math.sin(c.heading) * c.vel * 0.7 + dx, Math.cos(c.heading) * c.vel * 0.7 + dz); emit('sfx', 'thud'); }
  }
  const lim = HALF + 20; c.x = clamp(c.x, -lim, lim); c.z = clamp(c.z, -lim, lim);
  c.model.position.set(c.x, 0, c.z); c.model.rotation.y = c.heading;
  roam.p.x = c.x; roam.p.z = c.z; roam.p.heading = c.heading; roam.p.speed = Math.abs(c.vel);
  // lights
  const on_ = gfx.night > 0.35;
  ensureLights();
  headlights.forEach((l, i) => {
    const s = i ? 0.65 : -0.65, sn = Math.sin(c.heading), cs = Math.cos(c.heading);
    l.position.set(c.x + sn * 2.2 + cs * s, 0.8, c.z + cs * 2.2 - sn * s);
    l.target.position.set(c.x + sn * 16 + cs * s, 0.2, c.z + cs * 16 - sn * s); l.target.updateMatrixWorld();
    l.intensity = on_ ? 140 : 0;
  });
  // keep parked cars out of the AI loop
}
const cam = () => city.cam;

function updatePickups() {
  const p = roam.p;
  for (const b of S.buildings) {
    if (!G.hasBubble(b)) continue;
    const r = rectOf(b) || { x0: b.x * T - HALF, z0: b.z * T - HALF, x1: (b.x + 1) * T - HALF, z1: (b.z + 1) * T - HALF };
    const cx = clamp(p.x, r.x0, r.x1), cz = clamp(p.z, r.z0, r.z1);
    if (Math.hypot(p.x - cx, p.z - cz) < (roam.car ? 6.5 : 4.2)) {
      const e = city.ents.get(b.id); const res = G.collect(b.id);
      if (res && (res.coins || res.items.length) && e) {
        emit('float', { x: e.root.position.x, y: e.model.bubbleY, z: e.root.position.z, coins: res.coins, items: res.items });
        emit('sfx', 'coin');
      }
    }
  }
}

function updateCameraRoam(dt) {
  const p = roam.p, c = gfx.camera, car = roam.car;
  // chase: ease camera yaw behind the car when driving and not looking around
  if (car && performance.now() - lastLookT > 1200 && Math.abs(car.vel) > 2) {
    // camera looks along (-sin yaw, -cos yaw); to look along the car heading, yaw = heading + PI
    roam.yaw += angDiff(roam.yaw, car.heading + Math.PI) * Math.min(1, dt * (car.vel > 0 ? 2.2 : 0));
  }
  const dist = car ? 9.5 + Math.abs(car.vel) * 0.12 : 5.6, height = car ? 1.5 : 1.55;
  const tx = p.x, ty = (car ? 0 : p.y) + height, tz = p.z;
  const cp = Math.cos(roam.pitch);
  const wantX = tx + Math.sin(roam.yaw) * cp * dist, wantY = ty + Math.sin(roam.pitch) * dist + (car ? 1.0 : 0.3), wantZ = tz + Math.cos(roam.yaw) * cp * dist;
  const k = 1 - Math.exp(-dt * 14);
  c.position.x += (wantX - c.position.x) * k; c.position.y += (Math.max(wantY, 0.7) - c.position.y) * k; c.position.z += (wantZ - c.position.z) * k;
  c.lookAt(tx, ty + 0.15, tz);
  if (city.cam.shake > 0) { city.cam.shake = Math.max(0, city.cam.shake - dt); c.position.x += (Math.random() - 0.5) * 0.4; c.position.y += (Math.random() - 0.5) * 0.4; }
  gfx.camera.fov += ((car ? 52 + Math.min(Math.abs(car.vel), 26) * 0.5 : 55) - gfx.camera.fov) * Math.min(1, dt * 4); gfx.camera.updateProjectionMatrix();
  city.cam.target.set(tx, 0, tz);
  // keep the builder camera ready for when we leave
}

function updatePrompts() {
  const p = roam.p;
  roam.nearCar = roam.car ? null : nearestCar(5.5);
  let nb = null, bd = 7;
  if (!roam.car) for (const b of S.buildings) {
    const r = rectOf(b); if (!r) continue;
    const d = Math.hypot(p.x - clamp(p.x, r.x0, r.x1), p.z - clamp(p.z, r.z0, r.z1)); if (d < bd) { bd = d; nb = b; }
  }
  roam.nearB = nb;
  const msg = roam.car ? 'E  Exit car   Space  Handbrake   H  Horn' : (roam.nearCar ? 'E  Enter car' : '') + (nb ? `${roam.nearCar ? '    ' : ''}F  Inspect ${CATALOG[nb.type].n}` : '');
  const full = [roam.mPrompt, msg].filter(Boolean).join('    ');
  emit('prompt', full || null);
}

// ------------------------------------------------------------------ minimap
let mmStatic = null, mmDirty = true;
on('changed', () => { mmDirty = true; });
const CAT_COL = { res: '#e8b04a', ind: '#8a8f99', com: '#e8584b', util: '#4aa6d9', svc: '#6a7fe0', park: '#4caf50', land: '#c78bd8' };
function buildStatic() {
  const px = 8, cv = document.createElement('canvas'); cv.width = cv.height = MAP * px; const g = cv.getContext('2d');
  g.fillStyle = '#35552f'; g.fillRect(0, 0, cv.width, cv.height);
  for (let z = 0; z < MAP; z++) for (let x = 0; x < MAP; x++) { g.fillStyle = G.tileOpen(x, z) ? '#6fb14e' : '#3f6a38'; g.fillRect(x * px, z * px, px, px); }
  g.fillStyle = '#5c616b'; for (const [x, z] of S.roads) g.fillRect(x * px, z * px, px, px);
  for (const b of S.buildings) { const [w, h] = G.dims(b); g.fillStyle = CAT_COL[CATALOG[b.type].cat] || '#ddd'; g.fillRect(b.x * px + 0.5, b.z * px + 0.5, w * px - 1, h * px - 1); }
  mmStatic = cv; mmDirty = false;
}
export function drawMinimap(canvas) {
  if (!roam.active) return;
  if (mmDirty || !mmStatic) buildStatic();
  const g = canvas.getContext('2d'), W = canvas.width, p = roam.p, px = 8, scale = 1.6;
  g.clearRect(0, 0, W, W);
  g.save(); g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, 7); g.clip();
  g.fillStyle = '#243024'; g.fillRect(0, 0, W, W);
  g.translate(W / 2, W / 2); g.rotate(roam.yaw); g.scale(scale, scale);
  const mx = (p.x + HALF) / T * px, mz = (p.z + HALF) / T * px;
  g.translate(-mx, -mz); g.drawImage(mmStatic, 0, 0);
  for (const c of traffic.cars) { g.fillStyle = c.driver ? '#fff' : '#ffd24a'; g.fillRect((c.x + HALF) / T * px - 1.2, (c.z + HALF) / T * px - 1.2, 2.4, 2.4); }
  for (const b of S.buildings) if (G.hasBubble(b)) { g.fillStyle = '#ffd24a'; g.beginPath(); g.arc((b.x + 1) * px, (b.z + 1) * px, 3, 0, 7); g.fill(); g.strokeStyle = '#7a5a00'; g.stroke(); }
  drawMissionMarkers(g, px);
  g.restore();
  g.save(); g.translate(W / 2, W / 2);
  g.rotate(roam.yaw + Math.PI - p.heading);
  g.fillStyle = '#35d0ff'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -9); g.lineTo(6.5, 7); g.lineTo(0, 3.5); g.lineTo(-6.5, 7); g.closePath();
  g.fill(); g.stroke(); g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3; g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, 7); g.stroke();
}
export const speedKmh = () => (roam.car ? Math.abs(roam.car.vel || 0) * 3.6 : Math.abs(roam.p?.speed || 0) * 3.6);
