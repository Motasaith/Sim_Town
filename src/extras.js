// Contest of Mayors (a league against AI mayors), achievements, city profile and the weather state.
// Pure rules: the UI lives in ui3.js and the weather visuals in weather.js.
import * as G from './game.js';
import { S, view, emit, on } from './game.js';
import { CATALOG } from './data.js';
import * as F from './features.js';
import { fmt } from './util.js';

const rnd = Math.random;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const HOUR = 3600e3;

// ------------------------------------------------------------------ state
export function ensureExtras() {
  S.city ||= { name: 'SimTown', founded: Date.now(), play: 0 };
  S.ach ||= {};
  S.weather ||= { k: 'clear', left: 120 };
  if (!S.contest) newContest(0);
}

// ------------------------------------------------------------------ Contest of Mayors
export const CONTEST_LVL = 5;
export const LEAGUES = [
  { n: 'Bronze', i: '🥉', c: '#c98a4b' }, { n: 'Silver', i: '🥈', c: '#9aa6b2' }, { n: 'Gold', i: '🥇', c: '#e3b84a' },
  { n: 'Platinum', i: '💠', c: '#5fb8c9' }, { n: 'Legends', i: '👑', c: '#9b5ad8' },
];
export const CONTEST_TASKS = 12;
const CONTEST_LEN = 48 * HOUR;
const RIVALS = ['Mayor Lina', 'Mayor Omar', 'Mayor Kofi', 'Mayor Yuki', 'Mayor Sven', 'Mayor Ana', 'Mayor Ravi', 'Mayor Zara', 'Mayor Tom', 'Mayor Mei', 'Mayor Ali', 'Mayor Ines', 'Mayor Hana', 'Mayor Bilal', 'Mayor Noor'];
const CT = {
  taxes:   { t: (n) => `Collect taxes ${n} time${n > 1 ? 's' : ''}`, n: [6, 14], p: 8 },
  made:    { t: (n) => `Produce ${n} item${n > 1 ? 's' : ''}`, n: [8, 24], p: 6 },
  order:   { t: (n) => `Deliver ${n} trade order${n > 1 ? 's' : ''}`, n: [2, 5], p: 30 },
  upgrade: { t: (n) => `Upgrade ${n} home${n > 1 ? 's' : ''}`, n: [1, 3], p: 45 },
  build:   { t: (n) => `Build ${n} building${n > 1 ? 's' : ''}`, n: [1, 3], p: 35 },
  mission: { t: (n) => `Finish ${n} Roam mission${n > 1 ? 's' : ''}`, n: [1, 2], p: 60 },
  coins:   { t: (n) => `Collect ${fmt(n)} § in taxes`, n: [1, 3], p: 40, scale: true },
  repair:  { t: (n) => `Repair ${n} building${n > 1 ? 's' : ''} after disasters`, n: [1, 3], p: 55, need: 'vu' },
  crate:   { t: (n) => `Fill ${n} cargo ship crate${n > 1 ? 's' : ''}`, n: [1, 3], p: 45, need: 'port' },
};
const coinUnit = () => 500 + S.level * 150;

function newContest(league) {
  const now = Date.now(), base = 1000 + league * 350;
  const names = [...RIVALS].sort(() => rnd() - 0.5).slice(0, 9);
  S.contest = {
    id: (S.contest?.id || 0) + 1, league, start: now, end: now + CONTEST_LEN, pts: 0, used: 0,
    offers: [], cur: null, result: null,
    rivals: names.map((n) => ({ n, fin: Math.round(base * (0.35 + rnd() * 1.15)), exp: 0.7 + rnd() * 0.7, seed: rnd() * 10 })),
  };
  refillOffers();
}
function newOffer() {
  const c = S.contest;
  const keys = Object.keys(CT).filter((k) => !CT[k].need || S.buildings.some((b) => b.type === CT[k].need && b.st === 'done'));
  const k = pick(keys), d = CT[k], mult = 1 + c.league * 0.25;
  let n = Math.max(1, Math.round(ri(d.n[0], d.n[1]) * mult));
  const pts = Math.round((d.scale ? d.p * n : d.p * n) * (0.9 + rnd() * 0.3) / 5) * 5 + 20;
  if (d.scale) n *= coinUnit();
  const mins = Math.round((20 + rnd() * 40) * (d.scale ? 1.2 : 1));
  return { k, n, pts, mins };
}
function refillOffers() { const c = S.contest; while (c.offers.length < 3) c.offers.push(newOffer()); }
export const contestUnlocked = () => S.level >= CONTEST_LVL;
export const contestText = (t) => CT[t.k].t(t.n);
export const contestLeft = () => Math.max(0, S.contest.end - Date.now());
export const tasksLeft = () => CONTEST_TASKS - S.contest.used - (S.contest.cur ? 1 : 0);

export function takeTask(i) {
  const c = S.contest;
  if (!contestUnlocked()) return G.toast(`The Contest of Mayors opens at level ${CONTEST_LVL}.`);
  if (c.cur) return G.toast('Finish or drop your current task first.');
  if (tasksLeft() <= 0) return G.toast('No tasks left in this contest. Wait for the results!');
  const o = c.offers.splice(i, 1)[0]; if (!o) return;
  c.cur = { ...o, got: 0, until: Date.now() + o.mins * 60e3 };
  refillOffers(); emit('contest');
}
export function dropTask() {
  const c = S.contest; if (!c.cur) return;
  c.cur = null; c.used++; G.toast('Task dropped. It still counts as used.'); emit('contest');
}
export function newOffers() {
  const c = S.contest; if (S.cash < 2) return G.toast('Not enough SimCash.');
  S.cash -= 2; c.offers = []; refillOffers(); emit('contest');
}
function cBump(k, n = 1) {
  const c = S.contest; if (!c || !c.cur || c.cur.k !== k || c.result) return;
  c.cur.got += n;
  if (c.cur.got >= c.cur.n) {
    c.pts += c.cur.pts; c.used++; S.stats.contestTasks = (S.stats.contestTasks || 0) + 1;
    G.toast(`🏆 Contest task done: +${c.cur.pts} points`); emit('sfx', 'done');
    c.cur = null; emit('contest');
  }
}
// rivals climb along a smooth curve with a little jitter, so the board moves while you watch
function rivalPts(r, now) {
  const c = S.contest, f = Math.min(1, Math.max(0, (now - c.start) / (c.end - c.start)));
  const jit = 1 + 0.04 * Math.sin(r.seed + f * 40);
  return Math.max(0, Math.round(r.fin * Math.pow(f, r.exp) * jit / 5) * 5);
}
export function board() {
  const c = S.contest, now = Math.min(Date.now(), c.end);
  const rows = c.rivals.map((r) => ({ n: r.n, pts: rivalPts(r, now) }));
  rows.push({ n: S.city.name || 'You', pts: c.pts, me: true });
  rows.sort((a, b) => b.pts - a.pts || (a.me ? -1 : 1));
  return rows;
}
export const rankReward = (rank, league) => {
  const m = 1 + league * 0.5;
  const cash = Math.round([25, 18, 14, 10, 8, 6, 5, 4, 3, 2][rank - 1] * m);
  return { cash, special: rank <= 3 ? 3 : rank <= 6 ? 1 : 0, vu: rank <= 5 ? Math.round(4 * m) : 0 };
};
function finishContest() {
  if (!contestUnlocked()) { newContest(S.contest.league); return; }
  const c = S.contest, rows = board(), rank = rows.findIndex((r) => r.me) + 1;
  let move = 0;
  if (c.pts > 0 && rank <= 3 && c.league < LEAGUES.length - 1) move = 1;
  if ((c.pts === 0 || rank >= 9) && c.league > 0) move = -1;
  c.result = { rank, move, reward: c.pts > 0 ? rankReward(rank, c.league) : null, board: rows };
  c.cur = null;
  if (rank <= 3 && c.pts > 0) S.stats.contestWins = (S.stats.contestWins || 0) + 1;
  G.toast(`🏆 The Contest of Mayors ended. You placed #${rank}!`); emit('contest');
}
export function claimContest() {
  const c = S.contest; if (!c.result) return;
  const r = c.result;
  if (r.reward) F.grant({ cash: r.reward.cash, special: r.reward.special, vu: r.reward.vu }, `Contest #${r.rank}`);
  const league = Math.max(0, Math.min(LEAGUES.length - 1, c.league + r.move));
  if (r.move > 0) G.toast(`Promoted to the ${LEAGUES[league].n} League!`);
  if (r.move < 0) G.toast(`Moved down to the ${LEAGUES[league].n} League.`);
  newContest(league); emit('contest');
}
export const contestAttention = () => !!S.contest?.result || (contestUnlocked() && !S.contest.cur && tasksLeft() > 0);

// ------------------------------------------------------------------ achievements
const homesAt = (lv) => S.buildings.filter((b) => b.type === 'house' && b.lvl >= lv).length;
export const ACH = [
  { id: 'pop', n: 'Metropolis', i: '👥', d: (g) => `Reach ${fmt(g)} residents`, v: () => view.stats.pop, t: [100, 500, 2000, 8000, 25000] },
  { id: 'level', n: 'Veteran Mayor', i: '⭐', d: (g) => `Reach city level ${g}`, v: () => S.level, t: [5, 10, 20, 30, 40] },
  { id: 'built', n: 'Builder', i: '🏗️', d: (g) => `Build ${g} buildings`, v: () => S.stats.built || 0, t: [5, 25, 75, 150, 300] },
  { id: 'taxes', n: 'Tax Collector', i: '💰', d: (g) => `Collect ${fmt(g)} § in taxes`, v: () => S.stats.collected || 0, t: [1000, 10000, 100000, 500000, 2000000] },
  { id: 'made', n: 'Industrialist', i: '🏭', d: (g) => `Produce ${fmt(g)} items`, v: () => S.stats.made || 0, t: [25, 200, 800, 2500, 8000] },
  { id: 'orders', n: 'Trader', i: '📋', d: (g) => `Deliver ${g} trade orders`, v: () => S.stats.orders || 0, t: [3, 20, 60, 150, 400] },
  { id: 'sky', n: 'Skyline', i: '🏙️', d: (g) => `Own ${g} skyscraper home${g > 1 ? 's' : ''} (level 8)`, v: () => homesAt(8), t: [1, 3, 8, 20, 40] },
  { id: 'land', n: 'Landowner', i: '🗺️', d: (g) => `Own ${g} land parcels`, v: () => S.parcels.length, t: [6, 8, 12, 17, 25] },
  { id: 'spec', n: 'Specialist', i: '🎭', d: (g) => `Build ${g} specialization building${g > 1 ? 's' : ''}`, v: () => S.buildings.filter((b) => CATALOG[b.type].kind === 'spec' && b.st === 'done').length, t: [1, 3, 6, 10, 14] },
  { id: 'missions', n: 'Street Hero', i: '🚶', d: (g) => `Finish ${g} Roam mission${g > 1 ? 's' : ''}`, v: () => S.stats.missions || 0, t: [1, 5, 20, 50, 120] },
  { id: 'repairs', n: 'Survivor', i: '🔧', d: (g) => `Repair ${g} building${g > 1 ? 's' : ''} after disasters`, v: () => S.stats.repairs || 0, t: [1, 5, 15, 40, 100] },
  { id: 'contest', n: 'Champion', i: '🏆', d: (g) => `Finish in the top 3 of ${g} contest${g > 1 ? 's' : ''}`, v: () => S.stats.contestWins || 0, t: [1, 3, 8, 15, 30] },
  { id: 'happy', n: 'Happy Town', i: '😊', d: (g) => `Reach ${g}% happiness with 200+ residents`, v: () => S.stats.bestHappy || 0, t: [60, 70, 80, 90, 95] },
];
export const achTier = (a) => S.ach[a.id] || 0;
export const achReward = (tier) => ({ cash: 2 + tier * 3, xp: 40 * (tier + 1) });
export const achReady = (a) => achTier(a) < a.t.length && a.v() >= a.t[achTier(a)];
export const achAttention = () => ACH.some(achReady);
export function claimAch(id) {
  const a = ACH.find((x) => x.id === id); if (!a || !achReady(a)) return;
  const r = achReward(achTier(a));
  S.ach[id] = achTier(a) + 1; S.cash += r.cash; G.addXp(r.xp); S.stats.achClaimed = (S.stats.achClaimed || 0) + 1;
  G.toast(`${a.i} ${a.n} ${'★'.repeat(S.ach[id])}: +${r.cash} 💎 +${r.xp} XP`); emit('sfx', 'levelup'); emit('ach');
}
export function setCityName(n) {
  n = String(n || '').replace(/[<>&"]/g, '').trim().slice(0, 24);
  if (!n) return;
  S.city.name = n; document.title = `${n} - SimTown Web`; G.toast(`Welcome to ${n}!`); emit('ach');
}
export function cityStats() {
  const b = S.buildings, k = (kind) => b.filter((x) => CATALOG[x.type].kind === kind).length;
  const days = Math.max(1, Math.round((Date.now() - S.city.founded) / 864e5));
  return [
    ['👥 Residents', fmt(view.stats.pop)], ['😊 Happiness', Math.round(view.stats.happy * 100) + '%'], ['⭐ Level', S.level],
    ['🏠 Homes', k('house')], ['🏭 Factories', k('factory')], ['🏪 Stores', k('store')], ['🎭 Specializations', k('spec')],
    ['🛣️ Road tiles', S.roads.length], ['🗺️ Land parcels', S.parcels.length], ['💰 Taxes collected', fmt(S.stats.collected || 0) + ' §'],
    ['📦 Items made', fmt(S.stats.made || 0)], ['📋 Orders delivered', S.stats.orders || 0], ['🚶 Missions', S.stats.missions || 0],
    ['🔧 Repairs', S.stats.repairs || 0], ['🏆 Contest podiums', S.stats.contestWins || 0], ['⏱️ Played', fmtPlay(S.city.play)], ['📅 Founded', `${days} day${days > 1 ? 's' : ''} ago`],
  ];
}
const fmtPlay = (s) => (s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);

// ------------------------------------------------------------------ weather (real time, not game speed)
export const WEATHER = {
  clear: { n: 'Clear', i: '☀️' }, cloudy: { n: 'Cloudy', i: '⛅' }, rain: { n: 'Rain', i: '🌧️' },
  storm: { n: 'Thunderstorm', i: '⛈️' }, snow: { n: 'Snow', i: '❄️' },
};
const winter = () => [11, 0, 1].includes(new Date().getMonth());
function rollWeather() {
  const r = rnd(), w = winter();
  let k = 'clear';
  if (r < 0.5) k = 'clear'; else if (r < 0.7) k = 'cloudy'; else if (r < 0.9) k = w ? 'snow' : 'rain'; else k = w ? 'snow' : 'storm';
  S.weather = { k, left: k === 'clear' ? 150 + rnd() * 200 : 80 + rnd() * 120 };
  emit('weather', k);
}
export function setWeather(k) { S.weather = { k, left: 200 }; emit('weather', k); }
export const weatherNow = () => (S.settings.weather === false ? 'clear' : S.weather.k);

// ------------------------------------------------------------------ init / tick
export function initExtras() {
  on('collected', ({ res }) => { if (res.coins) { cBump('taxes'); cBump('coins', res.coins); } });
  on('made', () => cBump('made'));
  on('orderDone', () => cBump('order'));
  on('placed', () => cBump('build'));
  on('done', (b) => { if (b.type === 'house' && b.lvl > 1) cBump('upgrade'); });
  on('missionDone', () => cBump('mission'));
  on('repaired', () => cBump('repair'));
  on('crate', () => cBump('crate'));
  if (S.city?.name) document.title = `${S.city.name} - SimTown Web`;
}
let acc = 0;
export function tickExtras(dt) {
  if (!S) return;
  ensureExtras();
  S.city.play += dt;
  S.weather.left -= dt; if (S.weather.left <= 0) rollWeather();
  acc += dt; if (acc < 1) return; acc = 0;
  const c = S.contest;
  if (c.cur && Date.now() > c.cur.until) { G.toast('⏰ Contest task ran out of time.'); c.cur = null; c.used++; emit('contest'); }
  if (!c.result && Date.now() >= c.end) finishContest();
  if (view.stats.pop >= 200) S.stats.bestHappy = Math.max(S.stats.bestHappy || 0, Math.round(view.stats.happy * 100));
}
