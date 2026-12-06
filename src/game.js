// Game state and rules. No rendering in here.
import {
  MAP, PARCEL, PARCELS, CATALOG, RAW, GOODS, ITEMS, STORE_ITEMS, HOUSE_POP, HOUSE_LVL_REQ,
  upgradeCost, upgradeTime, upgradeSimoleons, BUILD_TIME, xpForLevel, houseCost, parcelCost, TAX_CYCLE, TAX_PER_POP, NEEDS,
  SPECIAL, SPECIAL_CASH, SPEC_CAP, parcelItems, storageItems,
} from './data.js';
import { mulberry32 } from './util.js';

const SAVE_KEY = 'simcity-web-save-v1';

// -------------------------------------------------------------------- tiny event bus
const handlers = {};
export const on = (evt, fn) => { (handlers[evt] ||= []).push(fn); };
export const emit = (evt, p) => { (handlers[evt] || []).forEach((f) => f(p)); };

export const FRONT = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // dx,dz the building front faces, by rot

export let S = null;               // persistent state
export const view = {              // derived, not saved
  occ: new Int32Array(MAP * MAP), road: new Uint8Array(MAP * MAP), byId: new Map(),
  stats: { pop: 0, happy: 0.5, supply: {}, demand: {}, sat: {}, used: 0 },
};

const idx = (x, z) => z * MAP + x;
export const inMap = (x, z) => x >= 0 && z >= 0 && x < MAP && z < MAP;
export const parcelOf = (x, z) => [Math.floor(x / PARCEL), Math.floor(z / PARCEL)];
export const isParcelOpen = (px, pz) => S.parcels.includes(px + ',' + pz);
export const tileOpen = (x, z) => inMap(x, z) && isParcelOpen(...parcelOf(x, z));
export const hasRoad = (x, z) => inMap(x, z) && view.road[idx(x, z)] === 1;
export const occAt = (x, z) => (inMap(x, z) ? view.occ[idx(x, z)] : -1);
export const dims = (b) => {
  const d = CATALOG[b.type];
  return b.rot % 2 ? [d.d, d.w] : [d.w, d.d];
};
export const centerTile = (b) => { const [w, d] = dims(b); return [b.x + w / 2, b.z + d / 2]; };

// -------------------------------------------------------------------- new game
function blank() {
  return {
    v: 1, gt: 0, tod: 0.34, sim: 3500, cash: 30, xp: 0, level: 1,
    items: { nails: 6, planks: 6, metal: 8, wood: 6 }, cap: 120,
    parcels: ['2,2', '1,2', '3,2', '2,1', '2,3'],
    roads: [], buildings: [], nextId: 1, orders: [], orderSeq: 1,
    goal: 0, settings: { quality: 'high', speed: 1, dayCycle: true, sound: true, music: true, weather: true },
    realTime: Date.now(), stats: { collected: 0, built: 0 },
    special: { camera: 1, lock: 1, bars: 1, dozer: 1, roller: 1, excav: 1 }, vu: 0,
  };
}

export function newGame() {
  S = blank();
  rebuildView();
  // starter district around the centre parcel
  const road = (x0, z0, x1, z1) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) addRoadRaw(x, z); };
  road(14, 19, 25, 19); road(19, 14, 19, 25); road(14, 23, 25, 23); road(23, 14, 23, 25);
  const mk = (type, x, z, rot) => { const b = createBuilding(type, x, z, rot, true); return b; };
  mk('house', 16, 17, 0); mk('house', 20, 17, 0); mk('house', 16, 20, 2); mk('house', 20, 20, 2);
  mk('wind', 22, 17, 0); mk('wtower', 24, 20, 3); mk('f_metal', 15, 24, 0); mk('f_wood', 20, 24, 0);
  mk('park1', 18, 21, 0);
  refillOrders();
  recalc();
  return S;
}

export function rebuildView() {
  view.occ.fill(0); view.road.fill(0); view.byId.clear();
  for (const r of S.roads) view.road[idx(r[0], r[1])] = 1;
  for (const b of S.buildings) { view.byId.set(b.id, b); stamp(b, b.id); }
}
function stamp(b, id) {
  const [w, d] = dims(b);
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) view.occ[idx(b.x + i, b.z + j)] = id;
}
function addRoadRaw(x, z) { if (!hasRoad(x, z)) { S.roads.push([x, z]); view.road[idx(x, z)] = 1; } }

// -------------------------------------------------------------------- placement
export function footprintFree(type, x, z, rot, ignoreId = 0) {
  const d = CATALOG[type], [w, h] = rot % 2 ? [d.d, d.w] : [d.w, d.d];
  for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
    const tx = x + i, tz = z + j;
    if (!tileOpen(tx, tz)) return false;
    if (view.road[idx(tx, tz)]) return false;
    const o = view.occ[idx(tx, tz)];
    if (o && o !== ignoreId) return false;
  }
  return true;
}
// count road tiles along each side to decide which way the building faces
export function bestRot(type, x, z, pref = 0) {
  const d = CATALOG[type];
  let best = -1, bestRot = pref;
  for (let rot = 0; rot < 4; rot++) {
    const [w, h] = rot % 2 ? [d.d, d.w] : [d.w, d.d];
    const [fx, fz] = FRONT[rot];
    let n = 0;
    if (fz === 1) for (let i = 0; i < w; i++) n += hasRoad(x + i, z + h) ? 1 : 0;
    if (fz === -1) for (let i = 0; i < w; i++) n += hasRoad(x + i, z - 1) ? 1 : 0;
    if (fx === 1) for (let j = 0; j < h; j++) n += hasRoad(x + w, z + j) ? 1 : 0;
    if (fx === -1) for (let j = 0; j < h; j++) n += hasRoad(x - 1, z + j) ? 1 : 0;
    if (n > best || (n === best && rot === pref)) { best = n; bestRot = rot; }
  }
  return { rot: bestRot, roadSides: best };
}
export function roadAdjacent(type, x, z, rot) {
  const d = CATALOG[type], [w, h] = rot % 2 ? [d.d, d.w] : [d.w, d.d];
  for (let i = 0; i < w; i++) if (hasRoad(x + i, z - 1) || hasRoad(x + i, z + h)) return true;
  for (let j = 0; j < h; j++) if (hasRoad(x - 1, z + j) || hasRoad(x + w, z + j)) return true;
  return false;
}
export function canPlace(type, x, z, rot, ignoreId = 0) {
  if (!footprintFree(type, x, z, rot, ignoreId)) return { ok: false, why: 'Tile is blocked or locked' };
  const d = CATALOG[type];
  if (d.cat !== 'park' && !roadAdjacent(type, x, z, rot)) return { ok: false, why: 'Needs a road next to it' };
  if (d.edge) {
    const [w, h] = rot % 2 ? [d.d, d.w] : [d.w, d.d];
    if (!(x === 0 || z === 0 || x + w === MAP || z + h === MAP)) return { ok: false, why: 'Must touch the coast (map edge)' };
  }
  return { ok: true };
}
export function cost(type) {
  if (type === 'house') return houseCost(S.buildings.filter((b) => b.type === 'house').length);
  return CATALOG[type].cost;
}

function createBuilding(type, x, z, rot, instant = false) {
  const d = CATALOG[type];
  const b = {
    id: S.nextId++, type, x, z, rot, lvl: 1, st: instant ? 'done' : 'build',
    t0: S.gt, t1: S.gt + (instant ? 0 : BUILD_TIME[d.kind] || 10), seed: Math.floor(Math.random() * 99999),
    coins: 0, nextCoin: S.gt + TAX_CYCLE * (0.3 + Math.random() * 0.7), queue: [], out: [], job: null,
  };
  S.buildings.push(b); view.byId.set(b.id, b); stamp(b, b.id);
  return b;
}

export function place(type, x, z, rot) {
  const d = CATALOG[type];
  if (S.level < d.lvl) return fail(`Reach level ${d.lvl} to unlock the ${d.n}.`);
  if (d.unique && S.buildings.some((b) => b.type === type)) return fail(`You already have a ${d.n}.`);
  const c = cost(type);
  if (S.sim < c) return fail('Not enough Simoleons.');
  const ok = canPlace(type, x, z, rot);
  if (!ok.ok) return fail(ok.why);
  S.sim -= c;
  const b = createBuilding(type, x, z, rot);
  S.stats.built++;
  emit('placed', b); emit('changed'); recalc();
  return b;
}
export function moveBuilding(id, x, z, rot) {
  const b = view.byId.get(id); if (!b) return false;
  const ok = canPlace(b.type, x, z, rot, id);
  if (!ok.ok) { fail(ok.why); return false; }
  const [w, d] = dims(b);
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) view.occ[idx(b.x + i, b.z + j)] = 0;
  b.x = x; b.z = z; b.rot = rot; stamp(b, id);
  emit('moved', b); emit('changed'); recalc();
  return true;
}
export function sell(id) {
  const b = view.byId.get(id); if (!b) return;
  const [w, d] = dims(b);
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) view.occ[idx(b.x + i, b.z + j)] = 0;
  S.buildings = S.buildings.filter((q) => q.id !== id); view.byId.delete(id);
  const refund = Math.round(cost(b.type) * 0.4);
  S.sim += refund; emit('removed', b); emit('changed'); recalc();
  toast(`Sold for ${refund} §`);
}
export function buildRoad(x, z) {
  if (!tileOpen(x, z) || hasRoad(x, z) || view.occ[idx(x, z)]) return false;
  if (S.sim < 8) { fail('Not enough Simoleons.'); return false; }
  S.sim -= 8; addRoadRaw(x, z); return true;
}
export function removeRoad(x, z) {
  if (!hasRoad(x, z)) return false;
  S.roads = S.roads.filter((r) => !(r[0] === x && r[1] === z)); view.road[idx(x, z)] = 0; return true;
}
export function roadsChanged() { emit('changed'); recalc(); }

export function unlockParcel(px, pz, useCash = false) {
  if (isParcelOpen(px, pz)) return false;
  const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isParcelOpen(px + a, pz + b));
  if (!adj) return fail('Expand next to land you already own.');
  const req = nextParcelItems();
  if (!paySpecial(req, useCash)) return false;
  S.parcels.push(px + ',' + pz);
  emit('parcels'); emit('changed'); toast('New land purchased!'); addXp(25);
  return true;
}
export const nextParcelCost = () => parcelCost(S.parcels.length - 5);
export const nextParcelItems = () => parcelItems(S.parcels.length - 5);

// -------------------------------------------------------------------- special items
export const spec = (k) => S.special[k] || 0;
export function addSpecial(k, n = 1) { S.special[k] = spec(k) + n; emit('special', k); }
export function missingCash(req) { let m = 0; for (const [k, v] of Object.entries(req)) m += Math.max(0, v - spec(k)); return m * SPECIAL_CASH; }
export function paySpecial(req, useCash) {
  const cash = missingCash(req);
  if (cash > 0 && !useCash) return fail('You are missing expansion items.');
  if (cash > S.cash) return fail('Not enough SimCash.');
  S.cash -= cash;
  for (const [k, v] of Object.entries(req)) S.special[k] = Math.max(0, spec(k) - v);
  return true;
}

// -------------------------------------------------------------------- inventory
export const used = () => Object.values(S.items).reduce((a, b) => a + b, 0);
export const have = (id) => S.items[id] || 0;
export function addItem(id, n = 1) {
  const room = S.cap - used(); const k = Math.max(0, Math.min(n, room));
  if (k) S.items[id] = (S.items[id] || 0) + k;
  return k;
}
export function takeItems(req) {
  for (const [k, v] of Object.entries(req)) if (have(k) < v) return false;
  for (const [k, v] of Object.entries(req)) { S.items[k] -= v; if (S.items[k] <= 0) delete S.items[k]; }
  return true;
}
export function hasItems(req) { return Object.entries(req).every(([k, v]) => have(k) >= v); }
export const capItems = () => storageItems(S.cap);
export function expandStorage(useCash = false) {
  if (!paySpecial(capItems(), useCash)) return false;
  S.cap += 30; toast('Warehouse expanded (+30)'); emit('changed'); return true;
}
export function sellItem(id, n = 1) {
  n = Math.min(n, have(id)); if (!n) return;
  S.items[id] -= n; if (S.items[id] <= 0) delete S.items[id];
  const gain = Math.round(ITEMS[id].price * 0.8 * n); S.sim += gain; toast(`Sold ${n} ${ITEMS[id].n} for ${gain} §`);
}

// -------------------------------------------------------------------- production
export const QUEUE_MAX = 4;
// Factories run every slot at once; stores make one item at a time from a queue. Both can buy extra slots.
export const SLOT_BASE = { factory: 3, store: 4 };
export const SLOT_MAX = { factory: 6, store: 9 };
export const slotsFor = (b) => b.slots || SLOT_BASE[CATALOG[b.type].kind] || QUEUE_MAX;
export const parallelFor = (b) => (CATALOG[b.type].kind === 'factory' ? slotsFor(b) : 1);
export function slotCost(b) {
  const k = CATALOG[b.type].kind, n = slotsFor(b) - SLOT_BASE[k];
  return k === 'factory' ? { sim: Math.round(1500 * Math.pow(2.2, n) / 50) * 50, cash: 8 + n * 6 } : { sim: Math.round(1200 * Math.pow(2, n) / 50) * 50, cash: 6 + n * 4 };
}
export function addProdSlot(bid, useCash = false) {
  const b = view.byId.get(bid); if (!b) return false;
  const k = CATALOG[b.type].kind; if (!SLOT_MAX[k]) return false;
  if (slotsFor(b) >= SLOT_MAX[k]) return fail('All slots unlocked.');
  const c = slotCost(b);
  if (useCash) { if (S.cash < c.cash) return fail('Not enough SimCash.'); S.cash -= c.cash; }
  else { if (S.sim < c.sim) return fail('Not enough Simoleons.'); S.sim -= c.sim; }
  b.slots = slotsFor(b) + 1; S.stats.slots = (S.stats.slots || 0) + 1;
  toast(k === 'factory' ? 'New factory slot: one more item made at the same time.' : 'New store slot unlocked.');
  emit('prod', b); emit('slot', b); return true;
}
function runProduction(b) {
  if (!b.jobs) b.jobs = b.job ? [b.job] : [];
  for (let i = 0; i < b.jobs.length; i++) {
    const j = b.jobs[i];
    if (S.gt < j.end) continue;
    b.out.push(j.item); S.stats.made = (S.stats.made || 0) + 1; emit('made', j.item);
    const qi = b.queue.indexOf(j.item); if (qi >= 0) b.queue.splice(qi, 1);
    b.jobs.splice(i, 1); i--; emit('prod', b);
  }
  if (b.st === 'done') {
    const par = parallelFor(b);
    while (b.jobs.length < par && b.jobs.length < b.queue.length) { const it = b.queue[b.jobs.length]; b.jobs.push({ item: it, end: S.gt + itemTime(it) }); }
  }
  b.job = b.jobs[0] || null;
}
export function itemsFor(b) {
  const d = CATALOG[b.type];
  if (d.kind === 'factory') return [d.makes];
  if (d.kind === 'store') return STORE_ITEMS[b.type] || [];
  return [];
}
export function itemTime(id) { return ITEMS[id].t; }
export function queueItem(bid, item) {
  const b = view.byId.get(bid); if (!b || b.st !== 'done') return false;
  if (b.queue.length >= slotsFor(b)) return fail('All production slots are busy.');
  const it = ITEMS[item];
  if (!it.raw) {
    if (!hasItems(it.need)) return fail('You are missing materials.');
    takeItems(it.need);
  }
  b.queue.push(item); emit('prod', b); return true;
}
export function cancelQueue(bid, i) {
  const b = view.byId.get(bid); if (!b) return;
  const item = b.queue[i]; if (!item) return;
  if (b.jobs && i < b.jobs.length) b.jobs.splice(i, 1);
  else if (!b.jobs && i === 0) b.job = null;
  b.job = b.jobs ? b.jobs[0] || null : b.job;
  b.queue.splice(i, 1);
  const it = ITEMS[item];
  if (!it.raw) for (const [k, v] of Object.entries(it.need)) addItem(k, v);
  emit('prod', b);
}

// -------------------------------------------------------------------- upgrades
export function houseMaxLevel() {
  let m = 1; for (let i = 0; i < HOUSE_LVL_REQ.length; i++) if (S.level >= HOUSE_LVL_REQ[i]) m = i + 1; return m;
}
export function upgradeHouse(bid) {
  const b = view.byId.get(bid); if (!b || b.type !== 'house' || b.st !== 'done') return false;
  if (b.lvl >= 8) return fail('Already at max level.');
  if (S.level < HOUSE_LVL_REQ[b.lvl]) return fail(`Reach city level ${HOUSE_LVL_REQ[b.lvl]} first.`);
  const req = upgradeCost(b.lvl), sim = upgradeSimoleons(b.lvl);
  if (S.sim < sim) return fail('Not enough Simoleons.');
  if (!hasItems(req)) return fail('Missing upgrade materials.');
  S.sim -= sim; takeItems(req);
  b.st = 'up'; b.t0 = S.gt; b.t1 = S.gt + upgradeTime(b.lvl);
  emit('prod', b); emit('toast', 'Upgrade started!');
  return true;
}
export function skipCost(b) { return Math.max(1, Math.ceil((b.t1 - S.gt) / 40)); }
export function skip(bid) {
  const b = view.byId.get(bid); if (!b || (b.st !== 'build' && b.st !== 'up')) return;
  const c = skipCost(b);
  if (S.cash < c) return fail('Not enough SimCash.');
  S.cash -= c; b.t1 = S.gt; tick(0);
}

// -------------------------------------------------------------------- collecting
export function collect(bid) {
  const b = view.byId.get(bid); if (!b || b.st === 'build' || b.dmg) return null;
  const res = { coins: 0, items: [] };
  if (b.coins > 0) {
    res.coins = b.coins; S.sim += b.coins; S.stats.collected += b.coins; addXp(Math.max(1, Math.round(b.coins / 25)));
    b.coins = 0; b.nextCoin = S.gt + TAX_CYCLE * (CATALOG[b.type].kind === 'land' ? 1.5 : 1);
  }
  while (b.out.length) {
    const it = b.out[0];
    if (!addItem(it, 1)) { emit('toast', 'Warehouse is full!'); break; }
    b.out.shift(); res.items.push(it); addXp(ITEMS[it].raw ? 1 : 3);
  }
  if (res.coins || res.items.length) { emit('collected', { b, res }); }
  return res;
}
export function collectAll() {
  let n = 0;
  for (const b of S.buildings) { const r = collect(b.id); if (r && (r.coins || r.items.length)) n++; }
  return n;
}
export const hasBubble = (b) => b.st !== 'build' && !b.dmg && (b.coins > 0 || b.out.length > 0);

// -------------------------------------------------------------------- xp
export function addXp(n) {
  S.xp += n;
  let up = false;
  while (S.xp >= xpForLevel(S.level)) {
    S.xp -= xpForLevel(S.level); S.level++; S.sim += 250 + S.level * 50; S.cash += 2 + (S.level % 5 === 0 ? 3 : 0); up = true;
  }
  if (up) emit('levelup', S.level);
}
export function unlocksAt(level) {
  return Object.values(CATALOG).filter((d) => d.lvl === level);
}

// -------------------------------------------------------------------- toast helpers
export function toast(msg) { emit('toast', msg); }
function fail(msg) { emit('toast', msg); emit('fail', msg); return false; }

// -------------------------------------------------------------------- orders (trade HQ)
export function unlockedItems() {
  const list = [];
  for (const [k, r] of Object.entries(RAW)) if (S.level >= r.lvl) list.push(k);
  for (const [k, g] of Object.entries(GOODS)) {
    if (S.level < CATALOG[g.store].lvl) continue;
    if (Object.keys(g.need).every((n) => list.includes(n) || (GOODS[n] && S.level >= CATALOG[GOODS[n].store].lvl))) list.push(k);
  }
  return list;
}
function genOrder() {
  const pool = unlockedItems(); const rnd = Math.random;
  const n = 1 + Math.floor(rnd() * Math.min(3, 1 + S.level / 5));
  const items = {}; let value = 0;
  for (let i = 0; i < n; i++) {
    const id = pool[Math.floor(rnd() * pool.length)];
    const q = 1 + Math.floor(rnd() * (ITEMS[id].raw ? 5 : 3));
    items[id] = (items[id] || 0) + q;
  }
  for (const [k, v] of Object.entries(items)) value += ITEMS[k].price * v;
  return { id: S.orderSeq++, items, sim: Math.round(value * (1.4 + rnd() * 0.5)), xp: Math.max(6, Math.round(value / 6)), cash: rnd() < 0.12 ? 1 : 0 };
}
export function refillOrders() { while (S.orders.length < 5) S.orders.push(genOrder()); }
export function completeOrder(i) {
  const o = S.orders[i]; if (!o) return false;
  if (!hasItems(o.items)) return fail('You do not have the items for this order.');
  takeItems(o.items); S.sim += o.sim; S.cash += o.cash; addXp(o.xp); emit('orderDone', o);
  S.orders[i] = genOrder(); S.stats.orders = (S.stats.orders || 0) + 1; toast(`Order delivered! +${o.sim} §`); emit('orders'); return true;
}
export function rerollOrder(i) { S.orders[i] = genOrder(); emit('orders'); }

// -------------------------------------------------------------------- city stats
export function recalc() {
  const st = view.stats;
  st.supply = { power: 0, water: 0, sewage: 0, waste: 0 }; st.demand = { power: 0, water: 0, sewage: 0, waste: 0 };
  const houses = [], svcs = [], parks = [], dirty = [], specs = [];
  let pop = 0;
  for (const b of S.buildings) {
    if (b.st === 'build') continue;
    const d = CATALOG[b.type];
    if (d.kind === 'house' && b.dmg) { b.pop = 0; b.happy = 0.05; continue; }
    if (b.dmg) continue;
    if (d.kind === 'spec') specs.push(b);
    if (d.kind === 'house') { houses.push(b); const p = HOUSE_POP[b.lvl - 1]; pop += p; b.pop = p; st.demand.power += p / 4; st.demand.water += p / 4; st.demand.sewage += p / 5; st.demand.waste += p / 6; }
    if (d.power) st.supply.power += d.power; if (d.water) st.supply.water += d.water;
    if (d.sewage) st.supply.sewage += d.sewage; if (d.waste) st.supply.waste += d.waste;
    if (d.kind === 'svc') svcs.push(b);
    if (d.joy) parks.push(b);
    if (d.pollute) dirty.push(b);
  }
  st.sat = {};
  for (const k of ['power', 'water', 'sewage', 'waste']) st.sat[k] = st.demand[k] <= 0 ? 1 : Math.min(1, st.supply[k] / st.demand[k]);
  let totH = 0;
  for (const h of houses) {
    const [hx, hz] = centerTile(h);
    const need = { power: st.sat.power, water: st.sat.water, sewage: st.sat.sewage, waste: st.sat.waste, fire: 0, police: 0, health: 0, edu: 0 };
    for (const s of svcs) {
      const d = CATALOG[s.type], [sx, sz] = centerTile(s);
      if (Math.hypot(sx - hx, sz - hz) <= d.r) need[d.svc] = 1;
    }
    let joy = 0;
    for (const p of parks) {
      const d = CATALOG[p.type], [px, pz] = centerTile(p), dist = Math.hypot(px - hx, pz - hz);
      if (dist <= d.r) joy += d.joy * (1 - dist / d.r * 0.5);
    }
    let pol = 0;
    for (const p of dirty) {
      const d = CATALOG[p.type], [px, pz] = centerTile(p), dist = Math.hypot(px - hx, pz - hz);
      if (dist < 8) pol += d.pollute * (1 - dist / 8) * 0.12;
    }
    joy = Math.min(joy, 0.25); pol = Math.min(pol, 0.22);
    const boost = {};
    for (const p of specs) {
      const d = CATALOG[p.type], [px, pz] = centerTile(p);
      if (Math.hypot(px - hx, pz - hz) <= d.r) boost[d.spec] = Math.min(SPEC_CAP, (boost[d.spec] || 0) + d.boost);
    }
    h.boost = boost;
    const bsum = Object.values(boost).reduce((a, v) => a + v, 0);
    if (bsum > 0) { const extra = Math.round(h.pop * bsum); h.pop += extra; pop += extra; }
    const happy = 0.22 + 0.15 * need.power + 0.15 * need.water + 0.07 * need.sewage + 0.06 * need.waste
      + 0.07 * need.fire + 0.07 * need.police + 0.07 * need.health + 0.06 * need.edu + joy - pol;
    h.need = need; h.happy = Math.max(0.05, Math.min(1, happy)); h.joy = joy; h.pol = pol;
    totH += h.happy;
  }
  st.happy = houses.length ? totH / houses.length : 0.5;
  st.pop = pop;
  st.used = used();
}

export function incomeFor(b) {
  const d = CATALOG[b.type];
  if (d.kind === 'house') return Math.max(1, Math.round((b.pop || HOUSE_POP[b.lvl - 1]) * TAX_PER_POP * (0.4 + 0.9 * (b.happy ?? 0.5))));
  if (d.kind === 'land') return Math.round(d.tour * (0.6 + view.stats.happy));
  return 0;
}

// -------------------------------------------------------------------- tick
let recalcT = 0;
export function tick(dt) {
  const speed = S.settings.speed;
  S.gt += dt * speed;
  if (S.settings.dayCycle) S.tod = (S.tod + dt / 360) % 1; // 6 minute day
  let changed = false;
  for (const b of S.buildings) {
    const d = CATALOG[b.type];
    if ((b.st === 'build' || b.st === 'up') && S.gt >= b.t1) {
      if (b.st === 'up') { b.lvl++; addXp(10 * b.lvl); } else addXp(Math.max(6, Math.round(cost(b.type) / 12)));
      b.st = 'done'; b.nextCoin = S.gt + TAX_CYCLE * 0.6; changed = true;
      emit('done', b);
    }
    if (b.dmg) continue;
    if (b.st === 'done' || b.st === 'up') {
      if (b.queue.length || b.job || (b.jobs && b.jobs.length)) runProduction(b);
      if ((d.kind === 'house' || d.kind === 'land') && b.st === 'done' && b.coins === 0 && S.gt >= b.nextCoin) {
        b.coins = incomeFor(b); emit('bubble', b);
      }
    }
  }
  recalcT += dt;
  if (changed) { recalc(); emit('changed'); } else if (recalcT > 1) { recalcT = 0; recalc(); }
  checkGoal();
}

// -------------------------------------------------------------------- goals (tutorial)
export const GOALS = [
  { t: 'Collect taxes from a house by tapping its coin bubble', ok: () => S.stats.collected > 0, sim: 100, xp: 10 },
  { t: 'Build a new House (Build menu > Homes)', ok: () => S.buildings.filter((b) => b.type === 'house').length >= 5, sim: 150, xp: 15 },
  { t: 'Tap the Metal Factory and produce 2 Metal', ok: () => S.stats.metal >= 2 || have('metal') >= 10, sim: 150, xp: 15 },
  { t: 'Build a Building Supplies store (reach level 2)', ok: () => S.buildings.some((b) => b.type === 'bsup'), sim: 300, xp: 25 },
  { t: 'Upgrade a house (needs Nails and Planks)', ok: () => S.buildings.some((b) => b.type === 'house' && (b.lvl > 1 || b.st === 'up')), sim: 400, xp: 40, cash: 3 },
  { t: 'Deliver a Trade order', ok: () => (S.stats.orders || 0) >= 1, sim: 400, xp: 40 },
  { t: 'Try Roam mode! Press the Roam button', ok: () => (S.stats.roams || 0) >= 1, sim: 500, xp: 50, cash: 5 },
  { t: 'Reach population 100', ok: () => view.stats.pop >= 100, sim: 1000, xp: 80, cash: 5 },
  { t: 'Finish a Roam mission (walk into a glowing marker)', ok: () => (S.stats.missions || 0) >= 1, sim: 800, xp: 60, cash: 3 },
  { t: 'Build the Global Trade HQ (level 6)', ok: () => S.buildings.some((b) => b.type === 'thq' && b.st === 'done'), sim: 900, xp: 70 },
  { t: 'Sell an item from your Trade HQ market stall', ok: () => (S.stats.stallSold || 0) >= 1, sim: 900, xp: 70, cash: 3 },
  { t: 'Build the Vu Tower and repair after a disaster', ok: () => (S.stats.repairs || 0) >= 1, sim: 2000, xp: 120, cash: 5 },
  { t: 'Build a specialization building (Specialize tab)', ok: () => S.buildings.some((b) => CATALOG[b.type].kind === 'spec' && b.st === 'done'), sim: 3000, xp: 150, cash: 5 },
  { t: 'Buy an extra production slot for a factory or store', ok: () => (S.stats.slots || 0) >= 1, sim: 1500, xp: 80 },
  { t: 'Finish a Contest of Mayors task (🏆 in the top bar)', ok: () => (S.stats.contestTasks || 0) >= 1, sim: 2000, xp: 100, cash: 5 },
  { t: 'Claim an achievement in your City profile (🏛️)', ok: () => (S.stats.achClaimed || 0) >= 1, sim: 1500, xp: 80 },
];
function checkGoal() {
  const g = GOALS[S.goal]; if (!g) return;
  if (g.ok()) { S.sim += g.sim; addXp(g.xp); S.cash += g.cash || 0; S.goal++; emit('goal', g); }
}

// -------------------------------------------------------------------- save / load
export function save() {
  if (!S) return;
  S.realTime = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage full */ }
}
export function load() {
  let raw; try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
  if (!raw) return false;
  try {
    const d = JSON.parse(raw);
    S = { ...blank(), ...d, settings: { ...blank().settings, ...(d.settings || {}) }, stats: { ...blank().stats, ...(d.stats || {}) } };
    if (!d.special) S.special = { camera: 3, lock: 3, bars: 3, dozer: 3, roller: 3, excav: 3 };
    rebuildView();
    const away = Math.min(3600, (Date.now() - (S.realTime || Date.now())) / 1000);
    if (away > 5) { for (let k = 0; k < 8; k++) tick(away / 8 / S.settings.speed); emit('toast', `Welcome back! ${Math.round(away / 60)} min of progress applied.`); }
    refillOrders(); recalc();
    return true;
  } catch (e) { console.warn('save corrupt', e); return false; }
}
export function resetSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } }
