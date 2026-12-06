// Ambient life: AI cars on the road grid and wandering pedestrians.
import * as THREE from 'three';
import { gfx } from './gfx.js';
import { makeCar, makeHuman, animateHuman, CAR_COLORS } from './models.js';
import { T, HALF, CHARACTERS } from './data.js';
import * as G from './game.js';
import { view } from './game.js';
import { roadMask } from './city.js';
import { angDiff, clamp } from './util.js';

export const traffic = { cars: [], peds: [], focus: new THREE.Vector3(), enabled: true };
const tileC = (x, z) => [x * T - HALF + T / 2, z * T - HALF + T / 2];
const toTile = (wx, wz) => [Math.floor((wx + HALF) / T), Math.floor((wz + HALF) / T)];
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const KINDS = ['sedan', 'sedan', 'hatch', 'hatch', 'taxi', 'van', 'truck', 'bus'];
const LANE = 1.5;
const rnd = (a, b) => a + Math.random() * (b - a);

function roadTiles() { return G.S.roads; }

function randomRoad(minDistFrom, minD = 0) {
  const r = roadTiles(); if (!r.length) return null;
  for (let k = 0; k < 30; k++) {
    const [x, z] = r[Math.floor(Math.random() * r.length)];
    const [wx, wz] = tileC(x, z);
    if (minDistFrom && Math.hypot(wx - minDistFrom.x, wz - minDistFrom.z) < minD) continue;
    return [x, z];
  }
  return null;
}
function neighbors(x, z) {
  const out = [];
  for (let i = 0; i < 4; i++) { const nx = x + DIRS[i][0], nz = z + DIRS[i][1]; if (G.hasRoad(nx, nz)) out.push(i); }
  return out;
}

export function spawnCar(opts = {}) {
  const t = opts.tile || randomRoad(opts.avoid, opts.avoidDist || 60); if (!t) return null;
  const opt = neighbors(t[0], t[1]); if (!opt.length) return null;
  const d = opt[Math.floor(Math.random() * opt.length)];
  const kind = opts.kind || KINDS[Math.floor(Math.random() * KINDS.length)];
  const color = kind === 'taxi' ? 0xf5c518 : kind === 'bus' ? 0x2fa8d8 : kind === 'police' ? 0x2a4f9e : CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)];
  const model = makeCar(kind, color);
  const [cx, cz] = tileC(t[0], t[1]);
  const dir = DIRS[d];
  const car = {
    kind, color, model, ai: true, parked: false, x: cx + -dir[1] * LANE, z: cz + dir[0] * LANE, heading: Math.atan2(dir[0], dir[1]),
    dir: d, tx: t[0], tz: t[1], speed: 0, max: rnd(8, 12), len: model.userData.len, vx: 0, vz: 0, driver: false, wait: 0,
  };
  model.position.set(car.x, 0, car.z); model.rotation.y = car.heading;
  gfx.scene.add(model);
  traffic.cars.push(car);
  return car;
}
export function removeCar(car) {
  gfx.scene.remove(car.model); traffic.cars = traffic.cars.filter((c) => c !== car);
}

function pickNext(car) {
  const opts = neighbors(car.tx, car.tz);
  const rev = (car.dir + 2) % 4;
  let cand = opts.filter((o) => o !== rev);
  if (!cand.length) cand = opts.length ? opts : [];
  if (!cand.length) return false;
  let d = cand.includes(car.dir) && Math.random() < 0.65 ? car.dir : cand[Math.floor(Math.random() * cand.length)];
  car.dir = d; car.tx += DIRS[d][0]; car.tz += DIRS[d][1];
  return true;
}

function updateCar(car, dt) {
  if (!G.hasRoad(car.tx, car.tz)) { // road removed under us
    const [x, z] = toTile(car.x, car.z);
    if (G.hasRoad(x, z)) { car.tx = x; car.tz = z; } else { car.dead = true; return; }
  }
  const dir = DIRS[car.dir];
  let [cx, cz] = tileC(car.tx, car.tz);
  const r = [-dir[1], dir[0]];
  const gx = cx + r[0] * LANE, gz = cz + r[1] * LANE;
  const dx = gx - car.x, dz = gz - car.z, dist = Math.hypot(dx, dz);
  if (dist < 1.4) { if (!pickNext(car)) { car.speed = 0; return; } }
  const want = Math.atan2(dx, dz);
  car.heading += angDiff(car.heading, want) * Math.min(1, dt * 5);
  // obstacles ahead
  let target = car.max;
  const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
  for (const o of traffic.cars) {
    if (o === car || o.dead) continue;
    const ox = o.x - car.x, oz = o.z - car.z, along = ox * fx + oz * fz, side = Math.abs(ox * fz - oz * fx);
    if (along > 0 && along < 9 + car.len && side < 1.9) target = Math.min(target, Math.max(0, (along - car.len * 0.6 - 2.5) * 1.2));
  }
  for (const p of traffic.peds) {
    if (p.hit > 0) continue;
    const ox = p.x - car.x, oz = p.z - car.z, along = ox * fx + oz * fz, side = Math.abs(ox * fz - oz * fx);
    if (along > 0 && along < 7 && side < 1.8) target = Math.min(target, Math.max(0, (along - 3) * 1.5));
  }
  if (traffic.player) {
    const pl = traffic.player, ox = pl.x - car.x, oz = pl.z - car.z, along = ox * fx + oz * fz, side = Math.abs(ox * fz - oz * fx);
    if (along > 0 && along < 8 && side < 2) target = Math.min(target, Math.max(0, (along - 3.5) * 1.5));
  }
  const a = target > car.speed ? 5 : 14;
  car.speed += clamp(target - car.speed, -a * dt, a * dt * 0.7);
  car.x += Math.sin(car.heading) * car.speed * dt; car.z += Math.cos(car.heading) * car.speed * dt;
}

// ------------------------------------------------------------------ pedestrians
const PED_LOOKS = [
  { skin: 0xf0c4a0, hair: 0x3a2418, top: 0xe84a5f, bottom: 0x2b2f3a }, { skin: 0xd9a073, hair: 0x15110f, top: 0x2f9edc, bottom: 0x3a4a6a },
  { skin: 0xb27a54, hair: 0x120d0c, top: 0xf2c230, bottom: 0x4a4a52 }, { skin: 0xe8b88a, hair: 0x8a5a2a, top: 0x6aa84f, bottom: 0x2b2f3a },
  { skin: 0xf0c4a0, hair: 0xc0482f, top: 0xffffff, bottom: 0x6a1f9e }, { skin: 0xcf9a74, hair: 0x20202a, top: 0xe58b2c, bottom: 0x2f4f7f },
  { skin: 0xe2ae86, hair: 0x5a3a1e, top: 0x8a5ac8, bottom: 0x3a3a3a }, { skin: 0xd6a37a, hair: 0x2a1b12, top: 0x1fa8a0, bottom: 0x6b4b2a },
];
function walkable(x, z) {
  const [tx, tz] = toTile(x, z);
  if (!G.tileOpen(tx, tz)) return false;
  if (view.occ[tz * 40 + tx]) return false;
  return true;
}
function sidewalkPoint() {
  const t = randomRoad(); if (!t) return null;
  const [cx, cz] = tileC(t[0], t[1]);
  const m = roadMask(t[0], t[1]);
  const sides = [];
  if (!(m & 1)) sides.push([0, -1]); if (!(m & 2)) sides.push([1, 0]); if (!(m & 4)) sides.push([0, 1]); if (!(m & 8)) sides.push([-1, 0]);
  if (!sides.length) return [cx + rnd(-2.4, 2.4), cz + rnd(-2.4, 2.4)];
  const s = sides[Math.floor(Math.random() * sides.length)];
  const px = -s[1], pz = s[0];
  return [cx + s[0] * 2.5 + px * rnd(-2.4, 2.4), cz + s[1] * 2.5 + pz * rnd(-2.4, 2.4)];
}
export function spawnPed() {
  const p0 = sidewalkPoint(); if (!p0) return null;
  const look = PED_LOOKS[Math.floor(Math.random() * PED_LOOKS.length)];
  const model = makeHuman({ ...look, hat: 'none', ped: true });
  model.scale.setScalar(rnd(0.9, 1.05));
  const ped = { model, x: p0[0], z: p0[1], tx: p0[0], tz: p0[1], speed: rnd(1.4, 2.2), heading: Math.random() * 6.28, hit: 0, t: Math.random() * 10, wait: 0, stuck: 0 };
  model.position.set(ped.x, 0, ped.z);
  gfx.scene.add(model); traffic.peds.push(ped);
  return ped;
}
function updatePed(p, dt) {
  p.t += dt;
  if (p.hit > 0) {
    p.hit -= dt; p.x += (p.vx || 0) * dt; p.z += (p.vz || 0) * dt; p.vx *= 0.94; p.vz *= 0.94;
    const k = clamp(p.hit > 1.6 ? (2.4 - p.hit) / 0.8 : p.hit < 0.6 ? p.hit / 0.6 : 1, 0, 1);
    p.model.rotation.x = -1.45 * k; p.model.position.y = 0.25 * k;
    if (p.hit <= 0) { p.model.rotation.x = 0; p.model.position.y = 0; p.wait = 0; }
    p.model.position.x = p.x; p.model.position.z = p.z; return;
  }
  if (p.wait > 0) { p.wait -= dt; animateHuman(p.model, p.t, 0); return; }
  const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
  if (d < 0.6 || p.stuck > 1.2) {
    const np = sidewalkPoint();
    if (np && Math.hypot(np[0] - p.x, np[1] - p.z) < 70) { p.tx = np[0]; p.tz = np[1]; } p.stuck = 0; p.wait = Math.random() < 0.4 ? rnd(0.5, 3) : 0; return;
  }
  const want = Math.atan2(dx, dz);
  p.heading += angDiff(p.heading, want) * Math.min(1, dt * 8);
  const nx = p.x + Math.sin(p.heading) * p.speed * dt, nz = p.z + Math.cos(p.heading) * p.speed * dt;
  if (walkable(nx, nz)) { p.x = nx; p.z = nz; p.stuck = 0; } else p.stuck += dt;
  animateHuman(p.model, p.t, p.speed);
}
export function hitPed(p, vx, vz) { p.hit = 2.4; p.vx = vx; p.vz = vz; }

// ------------------------------------------------------------------ manage
export function updateTraffic(dt, focus, nightFactor = 0) {
  traffic.focus.copy(focus);
  const roads = G.S.roads.length;
  const wantCars = traffic.enabled ? clamp(Math.floor(roads * 0.35), 0, 34) : 0;
  const wantPeds = traffic.enabled ? clamp(Math.floor(G.view.stats.pop / 6) + 6, 0, 40) : 0;
  if (roads > 4) {
    const aiCount = traffic.cars.filter((c) => c.ai).length;
    if (aiCount < wantCars && Math.random() < dt * 3) spawnCar({ avoid: focus, avoidDist: 30 });
    if (traffic.peds.length < wantPeds && Math.random() < dt * 3) spawnPed();
  }
  for (const c of traffic.cars) {
    if (c.ai) {
      const near = Math.hypot(c.x - focus.x, c.z - focus.z) < 260;
      c.model.visible = near;
      if (near || true) updateCar(c, dt);
      if (c.dead) { removeCar(c); continue; }
      const ahead = c.speed * 0.0; c.model.position.set(c.x, 0, c.z); c.model.rotation.y = c.heading;
    }
  }
  traffic.cars = traffic.cars.filter((c) => !c.dead);
  if (traffic.cars.filter((c) => c.ai).length > wantCars + 2) { const c = traffic.cars.find((q) => q.ai && Math.hypot(q.x - focus.x, q.z - focus.z) > 120); if (c) removeCar(c); }
  for (const p of traffic.peds) {
    const d = Math.hypot(p.x - focus.x, p.z - focus.z);
    p.model.visible = d < 200;
    if (d < 260) updatePed(p, dt);
    if (p.hit <= 0 && !walkable(p.x, p.z)) { const np = sidewalkPoint(); if (np) { p.x = np[0]; p.z = np[1]; p.tx = np[0]; p.tz = np[1]; p.model.position.set(p.x, 0, p.z); } }
    if (p.hit <= 0) p.model.position.set(p.x, p.model.position.y, p.z);
    p.model.rotation.y = p.heading;
  }
  if (traffic.peds.length > wantPeds) { const p = traffic.peds.pop(); gfx.scene.remove(p.model); }
}
export function clearTraffic() {
  for (const c of traffic.cars) gfx.scene.remove(c.model); traffic.cars = [];
  for (const p of traffic.peds) gfx.scene.remove(p.model); traffic.peds = [];
}
