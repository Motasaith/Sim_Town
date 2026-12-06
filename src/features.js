// BuildIt-style systems on top of the core game: Trade HQ market stall, Trade Depot barter, Cargo Port ship,
// Cargo Airport planes, Vu Tower disasters and repairs, special-item drops, daily rewards and the Mayor's Pass.
// Pure rules: rendering lives in fx.js and the UI in ui2.js.
import * as G from './game.js';
import { S, view, emit, on } from './game.js';
import { CATALOG, ITEMS, GOODS, SPECIAL, T, HALF } from './data.js';

const rnd = Math.random;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const SPECIAL_IDS = Object.keys(SPECIAL);
export const has = (type) => S.buildings.find((b) => b.type === type && b.st === 'done' && !b.dmg);
const val = (items) => Object.entries(items).reduce((s, [k, n]) => s + ITEMS[k].price * n, 0);

// ------------------------------------------------------------------ state
export function ensure() {
  if (!S.special) S.special = { camera: 1, lock: 1, bars: 1, dozer: 1, roller: 1, excav: 1 };
  if (S.vu == null) S.vu = 0;
  S.market ||= { stall: [null, null, null, null, null], list: [], next: 0 };
  S.depot ||= { offers: [], next: 0 };
  S.ship ||= { st: 'away', t: 0, crates: [] };
  S.air ||= { routes: [] };
  S.vut ||= { next: 0 };
  S.daily ||= { last: '', streak: 0 };
  S.pass ||= { season: 1, pts: 0, claimed: 0, tasks: [] };
  while (S.pass.tasks.length < 5) S.pass.tasks.push(newTask());
}

// ------------------------------------------------------------------ special item drops
export function giveSpecial(k, n = 1, where) { G.addSpecial(k, n); emit('drop', { k, n, b: where }); }
function maybeDrop(chance, b) { if (rnd() < chance) giveSpecial(pick(SPECIAL_IDS), 1, b); }

// ------------------------------------------------------------------ Trade HQ: stall + market
const MAYORS = ['Mayor Lina', 'Mayor Omar', 'Mayor Kofi', 'Mayor Yuki', 'Mayor Sven', 'Mayor Ana', 'Mayor Ravi', 'Mayor Zara', 'Mayor Tom', 'Mayor Mei', 'Mayor Ali', 'Mayor Ines'];
export const fairPrice = (item, n) => (SPECIAL[item] ? specialPrice() : ITEMS[item].price) * n;
const specialPrice = () => 260 + S.level * 18;
export function stallList(slot, item, n, price) {
  const m = S.market;
  if (!has('thq')) return G.toast('Build the Global Trade HQ first.');
  if (m.stall[slot]) return G.toast('That shelf is taken.');
  if (SPECIAL[item]) { if (G.spec(item) < n) return G.toast('Not enough of that item.'); S.special[item] -= n; }
  else { if (!G.takeItems({ [item]: n })) return G.toast('Not enough of that item.'); }
  m.stall[slot] = { item, n, price: Math.max(1, Math.round(price)), t: S.gt, sold: false };
  emit('market'); return true;
}
export function stallTake(slot) {
  const e = S.market.stall[slot]; if (!e) return;
  if (e.sold) { S.sim += e.price; G.addXp(Math.max(2, Math.round(e.price / 40))); G.toast(`Sold ${e.n} ${name(e.item)} for ${e.price} §`); }
  else if (SPECIAL[e.item]) G.addSpecial(e.item, e.n);
  else if (G.addItem(e.item, e.n) < e.n) return G.toast('Warehouse is full!');
  S.market.stall[slot] = null; emit('market');
}
export function buySlot() {
  if (S.market.stall.length >= 12) return G.toast('Your stall is as big as it gets.');
  const c = 2 + S.market.stall.length - 5;
  if (S.cash < c) return G.toast('Not enough SimCash.');
  S.cash -= c; S.market.stall.push(null); emit('market');
}
function genListings() {
  const pool = G.unlockedItems(), out = [];
  for (let i = 0; i < 10; i++) {
    const special = rnd() < 0.18, item = special ? pick(SPECIAL_IDS) : pick(pool);
    const n = special ? 1 : ri(1, ITEMS[item].raw ? 6 : 3);
    out.push({ who: pick(MAYORS), item, n, price: Math.round(fairPrice(item, n) * (0.8 + rnd() * 0.7)) });
  }
  return out;
}
export function refreshMarket(paid) {
  if (paid) { if (S.cash < 1) return G.toast('Not enough SimCash.'); S.cash -= 1; }
  S.market.list = genListings(); S.market.next = S.gt + 150; emit('market');
}
export function buyListing(i) {
  const e = S.market.list[i]; if (!e) return;
  if (S.sim < e.price) return G.toast('Not enough Simoleons.');
  if (SPECIAL[e.item]) G.addSpecial(e.item, e.n);
  else if (G.addItem(e.item, e.n) < e.n) return G.toast('Warehouse is full!');
  S.sim -= e.price; S.market.list.splice(i, 1); bump('buy'); G.toast(`Bought ${e.n} ${name(e.item)} from ${e.who}`); emit('market');
}
export const name = (k) => (SPECIAL[k] ? SPECIAL[k].n : ITEMS[k].n);
export const icon = (k) => (SPECIAL[k] ? SPECIAL[k].i : ITEMS[k].i);

// ------------------------------------------------------------------ Trade Depot barter
function genOffer() {
  const pool = G.unlockedItems();
  const give = pick(pool), gn = ri(2, ITEMS[give].raw ? 8 : 4);
  const v = ITEMS[give].price * gn;
  if (rnd() < 0.3) return { give: { [give]: gn + 2 }, get: { [pick(SPECIAL_IDS)]: 1 }, sp: true };
  let get = pick(pool); if (get === give) get = pick(pool);
  const n = Math.max(1, Math.round(v * (1.1 + rnd() * 0.4) / ITEMS[get].price));
  return { give: { [give]: gn }, get: { [get]: n } };
}
export function refreshDepot() { S.depot.offers = [genOffer(), genOffer(), genOffer(), genOffer()]; S.depot.next = S.gt + 240; emit('market'); }
export function acceptOffer(i) {
  const o = S.depot.offers[i]; if (!o) return;
  if (!G.hasItems(o.give)) return G.toast('You do not have those items.');
  const [k, n] = Object.entries(o.get)[0];
  if (!o.sp && G.used() - Object.values(o.give).reduce((a, b) => a + b, 0) + n > S.cap) return G.toast('Warehouse is full!');
  G.takeItems(o.give);
  if (o.sp) G.addSpecial(k, n); else G.addItem(k, n);
  S.depot.offers[i] = null; bump('barter'); G.addXp(8); G.toast(`Traded for ${n} ${name(k)}`); emit('market');
}

// ------------------------------------------------------------------ Cargo Port ship
function crateFor() { const pool = G.unlockedItems(); const item = pick(pool); return { item, n: ri(2, ITEMS[item].raw ? 6 : 3), done: false }; }
export function fillCrate(i) {
  const sh = S.ship, c = sh.crates[i]; if (!c || c.done || sh.st !== 'docked') return;
  if (!G.takeItems({ [c.item]: c.n })) return G.toast(`You need ${c.n} ${ITEMS[c.item].n}.`);
  c.done = true; G.addXp(4); bump('crate'); emit('crate');
  if (sh.crates.every((q) => q.done)) {
    const v = sh.crates.reduce((s, q) => s + ITEMS[q.item].price * q.n, 0);
    const sim = Math.round(v * 2.2 + 200), xp = Math.round(30 + v / 5);
    S.sim += sim; G.addXp(xp);
    for (let k = 0; k < 2; k++) giveSpecial(pick(SPECIAL_IDS));
    let extra = ''; if (rnd() < 0.3) { S.cash += 2; extra = ' +2 💎'; }
    G.toast(`🚢 Ship loaded! +${sim} § +${xp} XP, 2 expansion items${extra}`);
    sh.st = 'away'; sh.t = S.gt + 200; sh.crates = []; bump('ship'); emit('sfx', 'levelup');
  }
  emit('market');
}

// ------------------------------------------------------------------ Cargo Airport
const CITIES = ['Green Valley', 'Cactus Canyon', 'Sunny Isles', 'Frosty Fjords', 'Limestone Cliffs', 'Capital City', 'Seaside Bay'];
function newRoute() {
  const pool = G.unlockedItems(), items = {};
  for (let k = 0; k < 2; k++) { const it = pick(pool); items[it] = (items[it] || 0) + ri(1, ITEMS[it].raw ? 5 : 2); }
  const v = val(items);
  return { to: pick(CITIES), items, st: 'ready', t: 0, sim: Math.round(v * 2.6 + 150), xp: Math.round(20 + v / 6), sp: rnd() < 0.7 ? pick(SPECIAL_IDS) : null, cash: rnd() < 0.25 ? 2 : 0 };
}
export function sendPlane(i) {
  const r = S.air.routes[i]; if (!r || r.st !== 'ready') return;
  if (!G.takeItems(r.items)) return G.toast('You are missing cargo for this flight.');
  r.st = 'flying'; r.t = S.gt + 240; bump('plane'); emit('market'); emit('sfx', 'done');
}
export function collectPlane(i) {
  const r = S.air.routes[i]; if (!r || r.st !== 'back') return;
  S.sim += r.sim; G.addXp(r.xp); S.cash += r.cash; if (r.sp) giveSpecial(r.sp);
  G.toast(`✈️ Back from ${r.to}! +${r.sim} §${r.cash ? ` +${r.cash} 💎` : ''}${r.sp ? ' +' + SPECIAL[r.sp].n : ''}`);
  S.air.routes[i] = newRoute(); emit('market'); emit('sfx', 'coin');
}

// ------------------------------------------------------------------ Vu Tower disasters
export const DISASTERS = {
  meteor: { n: 'Meteor Shower', i: '☄️', delay: 2.2 },
  tornado: { n: 'Tornado', i: '🌪️', delay: 5.5 },
  monster: { n: 'Giant Lizard', i: '🦎', delay: 6.5 },
};
const REPAIR_POOL = ['nails', 'planks', 'bricks', 'cement', 'glue', 'paint', 'hammer', 'shovel', 'ladder', 'drill'];
export const damaged = () => S.buildings.filter((b) => b.dmg);
export const vuReady = () => S.gt >= S.vut.next && !damaged().length && !S.vut.pending;
export function launchDisaster(type) {
  if (!has('vu')) return G.toast('Build the Vu Tower first.');
  if (damaged().length) return G.toast('Repair the damaged buildings first.');
  if (S.gt < S.vut.next) return G.toast('The Vu Tower is recharging.');
  const targets = S.buildings.filter((b) => b.st === 'done' && !['vu', 'thq', 'port', 'airport', 'depot'].includes(b.type) && CATALOG[b.type].kind !== 'park');
  if (targets.length < 2) return G.toast('Your city is too small for Dr. Vu.');
  const epi = pick(targets.filter((b) => b.type === 'house').concat(targets));
  const [ex, ez] = G.centerTile(epi);
  const near = targets.map((b) => { const [x, z] = G.centerTile(b); return { b, d: Math.hypot(x - ex, z - ez) }; }).filter((o) => o.d < 10).sort((a, b) => a.d - b.d);
  const n = Math.min(near.length, 3 + Math.floor(S.level / 10), 6);
  const ids = near.slice(0, n).map((o) => o.b.id);
  const pos = ids.map((id) => { const b = view.byId.get(id); const [x, z] = G.centerTile(b); return [x * T - HALF, z * T - HALF]; });
  S.vut.pending = { type, ids, left: DISASTERS[type].delay };
  S.vut.next = S.gt + 240;
  emit('disaster', { type, ids, pos, epi: [ex * T - HALF, ez * T - HALF] });
  return true;
}
function applyDamage(p) {
  const pool = REPAIR_POOL.filter((k) => G.unlockedItems().includes(k));
  for (const id of p.ids) {
    const b = view.byId.get(id); if (!b) continue;
    const need = {};
    for (let k = 0; k < (S.level > 15 ? 3 : 2); k++) { const it = pick(pool.length ? pool : ['metal', 'wood']); need[it] = (need[it] || 0) + 1; }
    b.dmg = { type: p.type, need };
    b.job = null; b.jobs = []; // production pauses; queue stays
  }
  G.recalc(); emit('changed'); emit('damaged', p.ids);
}
export function repair(id, useCash = false) {
  const b = view.byId.get(id); if (!b || !b.dmg) return;
  if (useCash) { if (S.cash < 3) return G.toast('Not enough SimCash.'); S.cash -= 3; }
  else if (!G.takeItems(b.dmg.need)) return G.toast('You are missing repair materials.');
  b.dmg = null; const vu = ri(2, 4); S.vu += vu;
  S.stats.repairs = (S.stats.repairs || 0) + 1; G.addXp(15); bump('repair');
  G.toast(`Repaired! +${vu} Vu Passes`); G.recalc(); emit('changed'); emit('repaired', id); emit('sfx', 'done');
}
export const VU_SHOP = [
  ...SPECIAL_IDS.map((k) => ({ id: k, n: SPECIAL[k].n, i: SPECIAL[k].i, cost: 3, give: { special: k } })),
  { id: 'cash5', n: '5 SimCash', i: '💎', cost: 8, give: { cash: 5 } },
  { id: 'sim', n: 'Simoleon chest', i: '💰', cost: 4, give: { sim: true } },
];
export function vuBuy(id) {
  const o = VU_SHOP.find((q) => q.id === id); if (!o) return;
  if (S.vu < o.cost) return G.toast('Not enough Vu Passes.');
  S.vu -= o.cost;
  if (o.give.special) G.addSpecial(o.give.special, 1);
  if (o.give.cash) S.cash += o.give.cash;
  if (o.give.sim) S.sim += 1000 + S.level * 120;
  G.toast(`Bought ${o.n}`); emit('market');
}

// ------------------------------------------------------------------ daily rewards
export const DAILY = [
  { sim: 1 }, { special: 2 }, { cash: 3 }, { sim: 3 }, { special: 3 }, { vu: 6 }, { cash: 10, special: 3 },
];
const today = () => new Date().toISOString().slice(0, 10);
const yesterday = () => new Date(Date.now() - 864e5).toISOString().slice(0, 10);
export const dailyReady = () => S.daily.last !== today();
export const dailyDay = () => (S.daily.last === yesterday() ? S.daily.streak % 7 : 0);
export function claimDaily() {
  if (!dailyReady()) return;
  const d = dailyDay(), r = DAILY[d];
  S.daily.streak = d + 1; S.daily.last = today();
  grant(r, 'Daily reward');
}
export function rewardText(r) {
  const p = [];
  if (r.sim) p.push(`${simAmount(r.sim)} §`); if (r.cash) p.push(`${r.cash} 💎`);
  if (r.special) p.push(`${r.special} expansion item${r.special > 1 ? 's' : ''}`); if (r.vu) p.push(`${r.vu} Vu Passes`);
  return p.join(' + ');
}
const simAmount = (k) => Math.round((400 + S.level * 80) * k / 10) * 10;
export function grant(r, label) {
  if (r.sim) S.sim += simAmount(r.sim); if (r.cash) S.cash += r.cash; if (r.vu) S.vu += r.vu;
  for (let k = 0; k < (r.special || 0); k++) G.addSpecial(pick(SPECIAL_IDS), 1);
  G.toast(`🎁 ${label}: ${rewardText(r)}`); emit('sfx', 'levelup'); emit('market');
}

// ------------------------------------------------------------------ Mayor's Pass
const TASKS = {
  taxes:   { t: (n) => `Collect taxes ${n} time${n > 1 ? 's' : ''}`, n: [8, 15], p: 30 },
  made:    { t: (n) => `Produce ${n} item${n > 1 ? 's' : ''}`, n: [10, 25], p: 35 },
  order:   { t: (n) => `Deliver ${n} trade order${n > 1 ? 's' : ''}`, n: [2, 4], p: 40 },
  upgrade: { t: (n) => `Upgrade ${n} home${n > 1 ? 's' : ''}`, n: [1, 3], p: 45 },
  build:   { t: (n) => `Build ${n} building${n > 1 ? 's' : ''}`, n: [2, 4], p: 30 },
  mission: { t: (n) => `Finish ${n} Roam mission${n > 1 ? 's' : ''}`, n: [1, 2], p: 50 },
  stall:   { t: (n) => `Sell ${n} time${n > 1 ? 's' : ''} from your stall`, n: [1, 3], p: 40, need: 'thq' },
  crate:   { t: (n) => `Fill ${n} cargo ship crate${n > 1 ? 's' : ''}`, n: [2, 3], p: 45, need: 'port' },
  plane:   { t: (n) => `Send ${n} cargo plane${n > 1 ? 's' : ''}`, n: [1, 2], p: 45, need: 'airport' },
  repair:  { t: (n) => `Repair ${n} building${n > 1 ? 's' : ''} after disasters`, n: [2, 4], p: 50, need: 'vu' },
  barter:  { t: (n) => `Make ${n} Trade Depot deal${n > 1 ? 's' : ''}`, n: [1, 2], p: 35, need: 'depot' },
};
export const PASS_TIERS = 25, TIER_PTS = 100;
export const tierReward = (i) => (i % 5 === 4 ? { cash: 5 + i, special: 2 } : [{ sim: 2 }, { special: 1 }, { vu: 3 }, { cash: 2 }][i % 4]);
function newTask() {
  const keys = Object.keys(TASKS).filter((k) => !TASKS[k].need || S.buildings.some((b) => b.type === TASKS[k].need));
  const cur = (S.pass?.tasks || []).map((t) => t.k);
  const k = pick(keys.filter((q) => !cur.includes(q)).concat(keys.length ? [] : ['taxes'])) || 'taxes';
  const d = TASKS[k], n = ri(d.n[0], d.n[1]);
  return { k, n, got: 0, p: d.p + n * 2 };
}
export const taskText = (t) => TASKS[t.k].t(t.n);
export function bump(k, n = 1) {
  if (!S.pass) return;
  for (let i = 0; i < S.pass.tasks.length; i++) {
    const t = S.pass.tasks[i]; if (t.k !== k) continue;
    t.got += n;
    if (t.got >= t.n) { S.pass.pts += t.p; G.toast(`🎟️ Pass task done: +${t.p} points`); S.pass.tasks[i] = newTask(); emit('pass'); }
  }
}
export const passTier = () => Math.min(PASS_TIERS, Math.floor(S.pass.pts / TIER_PTS));
export function claimTier() {
  const p = S.pass; if (p.claimed >= passTier()) return;
  grant(tierReward(p.claimed), `Mayor's Pass tier ${p.claimed + 1}`);
  p.claimed++;
  if (p.claimed >= PASS_TIERS) { p.season++; p.pts = 0; p.claimed = 0; G.toast(`New Mayor's Pass season ${p.season}!`); }
  emit('pass');
}

// ------------------------------------------------------------------ attention bubbles for the city view
export function attention(b) {
  if (b.dmg) return '🔧';
  if (b.st !== 'done') return '';
  if (b.type === 'thq' && S.market.stall.some((e) => e && e.sold)) return '💰';
  if (b.type === 'port' && S.ship.st === 'docked') return '🚢';
  if (b.type === 'airport' && S.air.routes.some((r) => r.st === 'back')) return '✈️';
  if (b.type === 'vu' && vuReady()) return '☄️';
  return '';
}

// ------------------------------------------------------------------ init / tick
export function initFeatures() {
  on('collected', ({ b, res }) => { if (res.coins) { bump('taxes'); maybeDrop(0.05, b); } });
  on('orderDone', () => { bump('order'); maybeDrop(0.25); });
  on('made', () => bump('made'));
  on('placed', () => bump('build'));
  on('done', (b) => { if (b.type === 'house' && b.lvl > 1) bump('upgrade'); });
  on('missionDone', () => { bump('mission'); maybeDrop(0.3); });
}
let acc = 0;
export function tickFeatures(dt) {
  if (!S) return;
  ensure();
  // disaster impact (real time, so the animation lines up)
  const p = S.vut.pending;
  if (p) { p.left -= dt; if (p.left <= 0) { S.vut.pending = null; applyDamage(p); } }
  acc += dt; if (acc < 0.5) return;
  const step = acc * S.settings.speed; acc = 0;
  const m = S.market;
  if (has('thq')) {
    if (!m.list.length || S.gt >= m.next) refreshMarket(false);
    for (const e of m.stall) {
      if (!e || e.sold) continue;
      const ratio = fairPrice(e.item, e.n) / e.price; // cheaper sells faster
      const chance = step / 45 * Math.pow(Math.max(0.05, ratio), 3);
      if (rnd() < chance && S.gt - e.t > 8) { e.sold = true; S.stats.stallSold = (S.stats.stallSold || 0) + 1; bump('stall'); emit('market'); }
    }
  }
  if (has('depot') && (!S.depot.offers.length || S.gt >= S.depot.next)) refreshDepot();
  if (has('port')) {
    const sh = S.ship;
    if (sh.st === 'away' && S.gt >= sh.t) { sh.st = 'docked'; sh.t = S.gt + 900; sh.crates = [crateFor(), crateFor(), crateFor()]; G.toast('🚢 A cargo ship has docked at your port!'); emit('market'); }
    else if (sh.st === 'docked' && S.gt >= sh.t) { sh.st = 'away'; sh.t = S.gt + 120; sh.crates = []; G.toast('The cargo ship left without its cargo.'); emit('market'); }
  }
  if (has('airport')) {
    const a = S.air;
    while (a.routes.length < 3) a.routes.push(newRoute());
    for (const r of a.routes) if (r.st === 'flying' && S.gt >= r.t) { r.st = 'back'; G.toast(`✈️ Your plane is back from ${r.to}!`); emit('market'); }
  }
}
