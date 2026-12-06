// DOM user interface: HUD, build menu, building cards, modals.
import * as THREE from 'three';
import * as G from './game.js';
import { S, view, emit, on } from './game.js';
import {
  CATALOG, CATS, ITEMS, RAW, NEEDS, CHARACTERS, HOUSE_POP, HOUSE_NAMES, HOUSE_LVL_REQ, upgradeCost, upgradeTime, upgradeSimoleons, xpForLevel,
} from './data.js';
import { city, setTool, select, rotateGhost, confirmPlace, cancelTool, focusTile, setShowNeeds } from './city.js';
import { thumb, portrait } from './thumbs.js';
import * as Roam from './roam.js';
import { gfx, setQuality, applyTime } from './gfx.js';
import { fmt, fmtTime } from './util.js';
import { traffic } from './traffic.js';
import * as UI2 from './ui2.js';
import * as UI3 from './ui3.js';
import * as X from './extras.js';
import * as F from './features.js';
import { SPECIAL } from './data.js';

const $ = (id) => document.getElementById(id);
let drawerCat = 'res';
let modalKind = '';
let confirmCb = null;

export function initUI() {
  $('btnBuild').onclick = () => toggleDrawer();
  $('btnRoad').onclick = () => { if (city.tool.mode === 'road') cancelTool(); else { closeDrawer(); setTool('road'); } };
  $('btnBull').onclick = () => { if (city.tool.mode === 'bulldoze') cancelTool(); else { closeDrawer(); setTool('bulldoze'); } };
  $('btnCollect').onclick = () => { const n = G.collectAll(); if (!n) G.toast('Nothing to collect yet.'); };
  $('btnStorage').onclick = () => openModal('storage');
  $('chStore').onclick = () => openModal('storage');
  $('btnOrders').onclick = () => openModal('orders');
  $('btnRoam').onclick = () => openModal('chars');
  $('btnSettings').onclick = () => openModal('settings');
  $('btnSpeed').onclick = () => { const v = [1, 3, 10]; S.settings.speed = v[(v.indexOf(S.settings.speed) + 1) % v.length]; updateTop(); };
  $('btnClock').onclick = () => { S.settings.dayCycle = !S.settings.dayCycle; G.toast(S.settings.dayCycle ? 'Day and night cycle on' : 'Time frozen'); updateTop(); };
  $('meters').onclick = () => { city.showNeeds = !city.showNeeds; G.toast(city.showNeeds ? 'Showing unhappy homes' : 'Hiding warnings'); };
  $('gRot').onclick = rotateGhost; $('gYes').onclick = confirmPlace; $('gNo').onclick = cancelTool;
  $('roamExit').onclick = () => Roam.stop();
  $('btnDaily').onclick = () => openModal('daily');
  $('btnPass').onclick = () => openModal('pass');
  $('btnCity').onclick = () => openModal('city');
  $('btnContest').onclick = () => openModal('contest');
  on('contest', () => { if (modalKind === 'contest') renderModal(); });
  on('ach', () => { if (modalKind === 'city' && !document.activeElement?.dataset?.hasOwnProperty('cityname')) renderModal(); });
  on('weather', (k) => { if (k !== 'clear' && k !== 'cloudy' && S.settings.weather !== false) toast(`${X.WEATHER[k].i} ${X.WEATHER[k].n} rolling in`); });
  UI2.setApi({ openModal, focusDisaster: () => { select(0); } });
  on('market', () => { if (['market', 'depot', 'vushop', 'daily', 'pass', 'storage'].includes(modalKind)) renderModal(); $('card')._h = ''; });
  on('pass', () => { if (modalKind === 'pass') renderModal(); });
  on('special', () => { if (modalKind === 'storage') renderModal(); });
  on('drop', ({ k, b }) => {
    const e = b && city.ents.get(b.id);
    if (e) floatAt(e.root.position.x, e.model.bubbleY + 5, e.root.position.z, `${SPECIAL[k].i} ${SPECIAL[k].n}!`);
    else toast(`${SPECIAL[k].i} You found a ${SPECIAL[k].n}!`);
  });
  $('modal').addEventListener('pointerdown', (e) => { if (e.target === $('modal')) closeModal(); });
  $('modalBox').addEventListener('click', onModalClick);
  $('card').addEventListener('click', onCardClick);
  $('cards').addEventListener('click', onDrawerClick);
  $('tabs').addEventListener('click', (e) => { const t = e.target.closest('.tab'); if (t) { drawerCat = t.dataset.c; renderDrawer(); } });

  on('toast', toast);
  on('select', () => renderCard());
  on('tool', onTool);
  on('ghost', onGhost);
  on('confirm', ({ msg, ok }) => confirmDialog(msg, ok));
  on('openmodal', (k) => openModal(k));
  on('askparcel', ([px, pz]) => askExpand('land', () => G.nextParcelItems(), (cash) => G.unlockParcel(px, pz, cash)));
  on('levelup', onLevelUp);
  on('goal', (g) => toast(`✅ Goal complete! +${g.sim} §`));
  on('collected', ({ b, res }) => {
    const e = city.ents.get(b.id); if (!e) return;
    if (res.coins) floatAt(e.root.position.x, e.model.bubbleY, e.root.position.z, `+${fmt(res.coins)} §`);
    if (res.items.length) floatAt(e.root.position.x, e.model.bubbleY + 3, e.root.position.z, res.items.map((i) => ITEMS[i].i).join(''));
    emit('sfx', 'coin');
  });
  on('float', (f) => { if (f.coins) floatAt(f.x, f.y, f.z, `+${fmt(f.coins)} §`); if (f.items && f.items.length) floatAt(f.x, f.y + 3, f.z, f.items.map((i) => ITEMS[i].i).join('')); });
  on('prod', () => { if (modalKind === 'storage') renderModal(); });
  on('orders', () => { if (modalKind === 'orders') renderModal(); });
  on('roam', (a) => { if (!a) { renderCard(); } else { $('rhName').textContent = `${Roam.roam.char.n} · ${Roam.roam.char.role}`; } });
  on('inspect', (id) => { if (document.pointerLockElement) document.exitPointerLock(); select(id); });
  on('prompt', (m) => { const p = $('rhPrompt'); p.style.display = m ? 'block' : 'none'; if (m && p.textContent !== m) p.textContent = m; });
  renderDrawer();
}

// ------------------------------------------------------------------ top bar / HUD
let accum = 0, contestT = 0;
export function updateUI(dt) {
  accum += dt;
  if (accum < 0.25) return;
  accum = 0;
  updateTop();
  if (city.selected) renderCard();
  if (modalKind === 'contest') { contestT += 0.25; if (contestT >= 1) { contestT = 0; renderModal(); } }
  const g = G.GOALS[S.goal];
  const el = $('goal');
  if (g && !document.body.classList.contains('roam')) { el.style.display = 'block'; el.innerHTML = `🎯 ${g.t}<small>Reward: ${g.sim} § · ${g.xp} XP${g.cash ? ' · ' + g.cash + ' 💎' : ''}</small>`; } else el.style.display = 'none';
  if (document.body.classList.contains('roam')) $('rhSim').textContent = `§ ${fmt(S.sim)}`;
}
function updateTop() {
  $('lvlNum').textContent = S.level;
  const need = xpForLevel(S.level);
  $('xpbar').style.width = Math.min(100, (S.xp / need) * 100) + '%'; $('xpText').textContent = `${S.xp} / ${need}`;
  $('vSim').textContent = fmt(S.sim); $('vCash').textContent = S.cash; $('vPop').textContent = fmt(view.stats.pop);
  $('vHappy').textContent = Math.round(view.stats.happy * 100) + '%';
  $('vStore').textContent = `${G.used()}/${S.cap}`;
  $('btnSpeed').textContent = `⏩ ×${S.settings.speed}`;
  const wk = X.weatherNow(), wi = wk === 'clear' ? '' : X.WEATHER[wk].i;
  $('btnClock').textContent = (S.settings.dayCycle ? (gfx.night > 0.5 ? '🌙' : '☀️') : '⏸️') + wi;
  const st = view.stats.sat; const meters = [['⚡', 'power'], ['💧', 'water'], ['🚽', 'sewage'], ['🗑️', 'waste']];
  $('meters').innerHTML = meters.map(([i, k]) => {
    const v = st[k] ?? 1, col = v >= 0.99 ? '#4cc35a' : v > 0.6 ? '#f2a31a' : '#e8584b';
    return `<div class="meter"><span>${i}</span><div class="bar"><i style="width:${Math.round(v * 100)}%;background:${col}"></i></div></div>`;
  }).join('');
  const hasBub = S.buildings.some(G.hasBubble); $('btnCollect').classList.toggle('on', hasBub);
  $('btnRoad').classList.toggle('on', city.tool.mode === 'road'); $('btnBull').classList.toggle('on', city.tool.mode === 'bulldoze');
  $('btnBuild').classList.toggle('on', $('drawer').classList.contains('open'));
  $('btnDaily').classList.toggle('glow', F.dailyReady());
  $('btnPass').classList.toggle('glow', S.pass && S.pass.claimed < F.passTier());
  $('btnContest').classList.toggle('glow', X.contestAttention());
  $('btnCity').classList.toggle('glow', X.achAttention());
  const done = S.orders.filter((o) => G.hasItems(o.items)).length; const ob = $('ordBadge'); ob.style.display = done ? 'flex' : 'none'; ob.textContent = done;
}

export function drawRoamHud() {
  const k = Roam.speedKmh(); $('rhKmh').textContent = Math.round(k);
  $('rhSpeed').style.display = Roam.roam.car ? 'block' : 'none';
}

// ------------------------------------------------------------------ toasts / floats
function toast(msg) {
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; $('toasts').appendChild(d);
  setTimeout(() => d.remove(), 3300);
  const all = $('toasts').children; while (all.length > 4) all[0].remove();
}
const vv = new THREE.Vector3();
function floatAt(x, y, z, text) {
  vv.set(x, y, z).project(gfx.camera);
  if (vv.z > 1) return;
  const d = document.createElement('div'); d.className = 'float'; d.textContent = text;
  d.style.transform = `translate(${((vv.x + 1) / 2 * window.innerWidth).toFixed(0)}px,${((1 - vv.y) / 2 * window.innerHeight).toFixed(0)}px) translate(-50%,-50%)`;
  $('floats').appendChild(d); setTimeout(() => d.remove(), 1500);
}

// ------------------------------------------------------------------ drawer
function toggleDrawer() { const d = $('drawer'); if (d.classList.contains('open')) closeDrawer(); else { cancelTool(); renderDrawer(); d.classList.add('open'); } }
function closeDrawer() { $('drawer').classList.remove('open'); }
function renderDrawer() {
  $('tabs').innerHTML = CATS.map((c) => `<button class="tab ${c.id === drawerCat ? 'on' : ''}" data-c="${c.id}">${c.i} ${c.n}</button>`).join('');
  const list = Object.values(CATALOG).filter((d) => d.cat === drawerCat).sort((a, b) => a.lvl - b.lvl || a.cost - b.cost);
  $('cards').innerHTML = list.map((d) => {
    const locked = S.level < d.lvl, c = G.cost(d.id), built = d.unique && S.buildings.some((b) => b.type === d.id);
    return `<div class="bcard ${locked ? 'locked' : ''} ${!locked && (S.sim < c || built) ? 'poor' : ''}" data-id="${d.id}" data-lock="Level ${d.lvl}"><img data-t="${d.id}" alt=""/><div class="nm">${d.n}</div><div class="pr">${built ? 'Built' : fmt(c) + ' §'}</div></div>`;
  }).join('');
  // fill thumbnails over a few frames so the menu opens instantly
  const imgs = [...$('cards').querySelectorAll('img')]; let i = 0;
  const step = () => { if (i >= imgs.length) return; const im = imgs[i++]; try { im.src = thumb(im.dataset.t, 1); } catch (e) { console.warn(e); } setTimeout(step, 8); };
  setTimeout(step, 10);
}
function onDrawerClick(e) {
  const c = e.target.closest('.bcard'); if (!c) return;
  const d = CATALOG[c.dataset.id];
  if (S.level < d.lvl) { G.toast(`Reach level ${d.lvl} to unlock the ${d.n}.`); return; }
  if (d.unique && S.buildings.some((b) => b.type === d.id)) { G.toast(`You already have a ${d.n}.`); return; }
  closeDrawer(); setTool('place', { type: d.id });
}
function onTool(mode) {
  $('ghostbar').classList.toggle('show', mode === 'place' || mode === 'move');
  const hint = $('toolhint');
  const msgs = { road: 'Drag to draw roads (8 § each). Right-drag or two fingers to move the camera. Esc to stop.', bulldoze: 'Tap a building to sell it, or a road tile to remove it.' };
  hint.style.display = msgs[mode] ? 'block' : 'none'; hint.textContent = msgs[mode] || '';
  if (mode === 'place' || mode === 'move') $('card').classList.remove('show');
  updateTop();
}
function onGhost({ ok, why, type, cost }) {
  const d = CATALOG[type];
  $('ghostInfo').innerHTML = ok ? `<b>${d.n}</b> · ${cost ? fmt(cost) + ' §' : 'free'}` : `<b>${d.n}</b> · <span class="bad">${why}</span>`;
  $('gYes').disabled = !ok;
}

// ------------------------------------------------------------------ building card
const itemChips = (req) => Object.entries(req).map(([k, v]) => `<span class="it ${G.have(k) >= v ? '' : 'bad'}">${ITEMS[k].i} ${G.have(k)}/${v}</span>`).join('');
function renderCard() {
  const el = $('card');
  const b = view.byId.get(city.selected);
  if (!b || city.tool.mode === 'place' || city.tool.mode === 'move') { el.classList.remove('show'); return; }
  const d = CATALOG[b.type];
  let h = `<button class="x" data-a="close">✖</button>`;
  const title = d.kind === 'house' ? `${HOUSE_NAMES[b.lvl - 1]}` : d.n;
  h += `<h3>${title}</h3><div class="sub">${d.kind === 'house' ? `Level ${b.lvl} home · ${b.pop ?? HOUSE_POP[b.lvl - 1]} residents` : d.desc || d.n}</div>`;
  const fx = (b.dmg || b.st === 'done') ? UI2.cardHtml(b) : null;
  if (fx !== null) {
    h += fx;
  } else if (b.st === 'build' || b.st === 'up') {
    const left = (b.t1 - S.gt) / S.settings.speed, tot = (b.t1 - b.t0) / S.settings.speed;
    h += `<div class="row"><span>${b.st === 'build' ? '🔨 Under construction' : '⬆️ Upgrading'}</span><b>${fmtTime(left)}</b></div><div class="pbar"><i style="width:${Math.min(100, (1 - left / tot) * 100)}%"></i></div>`;
    h += `<div class="btns"><button class="btn gold" data-a="skip" ${S.cash < G.skipCost(b) ? 'disabled' : ''}>Skip 💎 ${G.skipCost(b)}</button></div>`;
  } else if (d.kind === 'house') {
    const hp = Math.round((b.happy ?? 0.5) * 100);
    h += `<div class="row"><span>😊 Happiness</span><b>${hp}%</b></div><div class="pbar"><i style="width:${hp}%"></i></div>`;
    h += `<div class="needs">${NEEDS.map((n) => { const v = b.need?.[n.id] ?? 0; return `<span class="need ${v >= 0.99 ? '' : 'bad'}">${n.i} ${n.n}</span>`; }).join('')}</div>`;
    h += `<div class="row"><span>💰 Taxes per cycle</span><b>${G.incomeFor(b)} §</b></div>`;
    const bo = Object.entries(b.boost || {}); if (bo.length) h += `<div class="row"><span>⭐ Specialization boost</span><b>+${Math.round(bo.reduce((a, [, v]) => a + v, 0) * 100)}% residents</b></div>`;
    if (b.coins > 0) h += `<div class="btns"><button class="btn gold" data-a="collect">Collect ${b.coins} §</button></div>`;
    if (b.lvl < 8) {
      const req = upgradeCost(b.lvl), sim = upgradeSimoleons(b.lvl), lvReq = HOUSE_LVL_REQ[b.lvl];
      h += `<hr/><div class="row"><b>Upgrade to ${HOUSE_NAMES[b.lvl]}</b><span>⏱ ${fmtTime(upgradeTime(b.lvl) / S.settings.speed)}</span></div>`;
      h += `<div>${itemChips(req)}<span class="it ${S.sim >= sim ? '' : 'bad'}">§ ${fmt(sim)}</span></div>`;
      h += `<div class="sub">+${HOUSE_POP[b.lvl] - HOUSE_POP[b.lvl - 1]} residents</div>`;
      if (S.level < lvReq) h += `<div class="need bad">Needs city level ${lvReq}</div>`;
      h += `<div class="btns"><button class="btn green ${S.level < lvReq ? 'off' : ''}" data-a="upgrade">⬆ Upgrade</button></div>`;
    } else h += `<div class="sub">Maximum level reached.</div>`;
  } else if (d.kind === 'factory' || d.kind === 'store') {
    const slots = [], n = G.slotsFor(b), jobs = b.jobs || (b.job ? [b.job] : []), fac = d.kind === 'factory';
    for (let i = 0; i < n; i++) {
      const it = b.queue[i], run = i < jobs.length;
      if (it) { const t = run ? fmtTime((jobs[i].end - S.gt) / S.settings.speed) : ''; slots.push(`<div class="qslot ${run ? 'act' : ''}" data-a="cancel" data-i="${i}" title="Tap to cancel">${ITEMS[it].i}${t ? `<small>${t}</small>` : ''}</div>`); }
      else slots.push(`<div class="qslot"></div>`);
    }
    h += `<div class="row"><b>${fac ? 'Production slots' : 'Production queue'}</b><span>${n} / ${G.SLOT_MAX[d.kind]}</span></div><div class="sub">${fac ? 'All slots work at the same time.' : 'Makes one item at a time, in order.'}</div><div>${slots.join('')}</div>`;
    if (n < G.SLOT_MAX[d.kind]) { const c = G.slotCost(b); h += `<div class="btns"><button class="btn ${S.sim >= c.sim ? '' : 'off'}" data-a="slot">＋ Slot ${fmt(c.sim)} §</button><button class="btn gold ${S.cash >= c.cash ? '' : 'off'}" data-a="slotcash">＋ Slot ${c.cash} 💎</button></div>`; }
    if (b.out.length) h += `<div class="btns"><button class="btn gold" data-a="collect">Collect ${b.out.map((i) => ITEMS[i].i).join('')}</button></div>`;
    h += `<hr/>`;
    for (const id of G.itemsFor(b)) {
      const it = ITEMS[id], can = it.raw || G.hasItems(it.need);
      h += `<div class="order" style="margin:5px 0;padding:6px 8px"><div style="font-size:30px">${it.i}</div><div class="items"><b>${it.n}</b> <small>⏱ ${fmtTime(it.t / S.settings.speed)} · sells ${it.price} §</small><div>${it.raw ? '<span class="it">Free</span>' : itemChips(it.need)}</div></div><button class="btn green ${can ? '' : 'off'}" data-a="prod" data-i="${id}">＋</button></div>`;
    }
  } else if (d.kind === 'util') {
    const rows = [['power', '⚡ Power'], ['water', '💧 Water'], ['sewage', '🚽 Sewage'], ['waste', '🗑️ Waste']];
    for (const [k, l] of rows) if (d[k]) { const sat = Math.round((view.stats.sat[k] ?? 1) * 100); h += `<div class="row"><span>${l} output</span><b>+${d[k]}</b></div><div class="row"><span>City coverage</span><b>${sat}%</b></div>`; }
    if (d.pollute) h += `<div class="need bad">☁️ Pollutes nearby homes</div>`;
  } else if (d.kind === 'svc') {
    h += `<div class="row"><span>Coverage radius</span><b>${d.r} tiles</b></div>`;
  } else if (d.kind === 'park' || d.kind === 'land') {
    h += `<div class="row"><span>😊 Happiness boost</span><b>+${Math.round(d.joy * 100)}%</b></div><div class="row"><span>Radius</span><b>${d.r} tiles</b></div>`;
    if (d.tour) { h += `<div class="row"><span>🧳 Tourist income</span><b>${G.incomeFor(b)} §</b></div>`; if (b.coins > 0) h += `<div class="btns"><button class="btn gold" data-a="collect">Collect ${b.coins} §</button></div>`; }
  }
  h += `<div class="btns"><button class="btn" data-a="move">✋ Move</button><button class="btn red" data-a="sell">Sell</button></div>`;
  // avoid re-rendering identical markup (keeps hover states)
  if (el._h !== h) { el.innerHTML = h; el._h = h; }
  el.classList.add('show');
}
function onCardClick(e) {
  const t = e.target.closest('[data-a]'); if (!t) return;
  const id = city.selected, a = t.dataset.a;
  if (a === 'close') { select(0); return; }
  if (a.startsWith('f:')) { UI2.cardAction(a, t, view.byId.get(id)); $('card')._h = ''; renderCard(); return; }
  if (a === 'collect') G.collect(id);
  if (a === 'upgrade') G.upgradeHouse(id);
  if (a === 'skip') G.skip(id);
  if (a === 'prod') G.queueItem(id, t.dataset.i);
  if (a === 'cancel') G.cancelQueue(id, +t.dataset.i);
  if (a === 'slot') G.addProdSlot(id, false);
  if (a === 'slotcash') G.addProdSlot(id, true);
  if (a === 'move') { if (Roam.roam.active) { G.toast('Go back to the builder to move buildings.'); return; } setTool('move', { moveId: id }); }
  if (a === 'sell') { const b = view.byId.get(id); confirmDialog(`Sell ${CATALOG[b.type].n} for ${Math.round(G.cost(b.type) * 0.4)} §?`, () => G.sell(id)); }
  $('card')._h = ''; renderCard();
}

// ------------------------------------------------------------------ modals
function openModal(kind) {
  modalKind = kind; renderModal(); $('modal').classList.add('show');
  if (document.pointerLockElement) document.exitPointerLock();
}
function closeModal() { $('modal').classList.remove('show'); modalKind = ''; confirmCb = null; }
function confirmDialog(msg, ok) {
  confirmCb = ok; modalKind = 'confirm';
  $('modalBox').innerHTML = `<h2>Are you sure?</h2><p style="font-size:18px">${msg}</p><div class="btns"><button class="btn red" data-m="yes">Yes</button><button class="btn" data-m="close">Cancel</button></div>`;
  $('modal').classList.add('show');
}
function renderModal() {
  const box = $('modalBox'); let h = `<button class="mx" data-m="close">✖</button>`;
  const x = UI2.modalHtml(modalKind) ?? UI3.modalHtml(modalKind);
  if (x !== null) h += x;
  else if (modalKind === 'storage') {
    const req = G.capItems();
    h += `<h2>📦 Warehouse</h2><div class="row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><b>${G.used()} / ${S.cap}</b><span>${specChips(req)}</span><button class="btn gold" data-m="expand">Expand +30</button></div><div class="pbar" style="margin:8px 0"><i style="width:${G.used() / S.cap * 100}%"></i></div>`;
    h += `<h3 style="margin:6px 0 2px">Expansion items <small style="font-weight:400;color:#5a6b7c">(no warehouse space; found when collecting, from orders, ships, planes and rewards)</small></h3><div class="igrid">${Object.entries(SPECIAL).map(([k, v]) => `<div class="icell" style="cursor:default"><span class="e">${v.i}</span>${v.n}<br/><b>×${G.spec(k)}</b><br/><small>${v.grp === 'land' ? 'for land' : 'for storage'}</small></div>`).join('')}</div><h3 style="margin:10px 0 2px">Goods</h3>`;
    const ids = Object.keys(S.items).sort();
    h += ids.length ? `<div class="igrid">${ids.map((k) => `<div class="icell" data-m="sell1" data-i="${k}" title="Tap to sell one"><span class="e">${ITEMS[k].i}</span>${ITEMS[k].n}<br/><b>×${S.items[k]}</b><br/><small>sell 1: ${Math.round(ITEMS[k].price * 0.8)} §</small></div>`).join('')}</div>` : `<p>Your warehouse is empty. Build factories to make materials!</p>`;
  } else if (modalKind === 'orders') {
    h += `<h2>📋 Trade Orders</h2><p style="margin:0 0 6px;color:#5a6b7c">Deliver goods to earn Simoleons and XP.</p>`;
    h += S.orders.map((o, i) => {
      const ok = G.hasItems(o.items);
      return `<div class="order"><div class="items">${itemChips(o.items)}</div><div class="rew">${fmt(o.sim)} §<br/><small>${o.xp} XP${o.cash ? ' · +1 💎' : ''}</small></div><button class="btn green ${ok ? '' : 'off'}" data-m="deliver" data-i="${i}">Deliver</button><button class="btn" data-m="reroll" data-i="${i}" title="New order">🔄</button></div>`;
    }).join('');
  } else if (modalKind === 'chars') {
    h += `<h2>🚶 Choose your character</h2><p style="margin:0 0 10px;color:#5a6b7c">Step into your city and explore at street level. Walk, run, jump, drive, and collect taxes by hand.</p><div class="chars">`;
    h += CHARACTERS.map((c) => `<div class="char" data-m="roam" data-i="${c.id}"><img src="${portrait(c)}" alt=""/><b>${c.n}</b><small>${c.role}. ${c.desc}</small></div>`).join('');
    h += `</div>`;
  } else if (modalKind === 'settings') {
    h += `<h2>⚙️ Settings</h2>
      <div class="set"><span>Graphics quality</span><select data-s="quality"><option value="high">High (shadows + bloom)</option><option value="medium">Medium</option><option value="low">Low</option></select></div>
      <div class="set"><span>Game speed</span><select data-s="speed"><option value="1">×1</option><option value="3">×3</option><option value="10">×10 (fast)</option></select></div>
      <div class="set"><span>Time of day</span><input type="range" min="0" max="1" step="0.01" value="${S.tod}" data-s="tod"/></div>
      <div class="set"><span>Day / night cycle</span><input type="checkbox" data-s="dayCycle" ${S.settings.dayCycle ? 'checked' : ''}/></div>
      <div class="set"><span>Music</span><input type="checkbox" data-s="music" ${S.settings.music !== false ? 'checked' : ''}/></div>
      <div class="set"><span>Sound effects</span><input type="checkbox" data-s="sound" ${S.settings.sound !== false ? 'checked' : ''}/></div>
      <div class="set"><span>Weather (rain, storms, winter snow)</span><input type="checkbox" data-s="weather" ${S.settings.weather !== false ? 'checked' : ''}/></div>
      <div class="set"><span>Ambient traffic and people</span><input type="checkbox" data-s="traffic" ${traffic.enabled ? 'checked' : ''}/></div>
      <div class="set"><span>Cheat: +10,000 §</span><button class="btn gold" data-m="cheat">Add</button></div>
      <div class="set"><span>Save now</span><button class="btn" data-m="save">Save</button></div>
      <div class="set"><span>Start a brand new city</span><button class="btn red" data-m="reset">Reset</button></div>
      <p style="color:#5a6b7c;font-size:13px;margin-top:12px"><b>Controls.</b> Builder: drag to pan, wheel/pinch to zoom, right-drag or Q/E to rotate, R to rotate a ghost. Roam: WASD, Shift, Space, mouse, E to drive, F to inspect, B to go back.</p>`;
  }
  box.innerHTML = h;
  const cn = box.querySelector('[data-cityname]');
  if (cn) { cn.addEventListener('change', (e) => X.setCityName(e.target.value)); cn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }); }
  if (modalKind === 'settings') {
    box.querySelector('[data-s=quality]').value = gfx.quality; box.querySelector('[data-s=speed]').value = String(S.settings.speed);
    box.querySelectorAll('[data-s]').forEach((el) => el.addEventListener('input', onSetting));
  }
}
function onSetting(e) {
  const k = e.target.dataset.s, v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (k === 'quality') { setQuality(v); S.settings.quality = v; }
  if (k === 'speed') S.settings.speed = +v;
  if (k === 'tod') { S.tod = +v; S.settings.dayCycle = false; }
  if (k === 'dayCycle') S.settings.dayCycle = v;
  if (k === 'traffic') traffic.enabled = v;
  if (k === 'music' || k === 'sound' || k === 'weather') { S.settings[k] = v; emit('settings', k); }
  updateTop();
}
function onModalClick(e) {
  const t = e.target.closest('[data-m]'); if (!t) return;
  const m = t.dataset.m;
  if (m === 'close') { closeModal(); return; }
  if (m.startsWith('f:')) { if (!UI2.modalAction(m, t)) renderModal(); return; }
  if (m.startsWith('x:')) { if (!UI3.modalAction(m, t)) renderModal(); return; }
  if (['market', 'depot', 'vushop', 'daily', 'pass'].includes(m)) { openModal(m); return; }
  if (m === 'yes') { const cb = confirmCb; closeModal(); cb && cb(); return; }
  if (m === 'expand') { askExpand('storage', G.capItems, (cash) => G.expandStorage(cash), 'storage'); return; }
  if (m === 'sell1') G.sellItem(t.dataset.i, 1);
  if (m === 'deliver') G.completeOrder(+t.dataset.i);
  if (m === 'reroll') G.rerollOrder(+t.dataset.i);
  if (m === 'roam') { closeModal(); startRoam(t.dataset.i); return; }
  if (m === 'cheat') { S.sim += 10000; S.cash += 20; G.toast('Cheater! +10,000 §'); }
  if (m === 'save') { G.save(); G.toast('Game saved.'); }
  if (m === 'reset') { confirmDialog('This erases your city. Really start over?', () => { emit('reset'); }); return; }
  renderModal();
}
const specChips = (req) => Object.entries(req).map(([k, v]) => `<span class="it ${G.spec(k) >= v ? '' : 'bad'}">${SPECIAL[k].i} ${G.spec(k)}/${v}</span>`).join('');
// land / storage expansion with special items, buying missing ones with SimCash
function askExpand(what, reqFn, doIt, back) {
  const req = reqFn(), miss = G.missingCash(req);
  modalKind = 'confirm';
  confirmCb = null;
  $('modalBox').innerHTML = `<h2>${what === 'land' ? '🗺️ Expand your land' : '📦 Expand the warehouse'}</h2><p>You need:</p><div style="font-size:18px">${specChips(req)}</div>
    ${miss ? `<p class="sub">Missing items can be bought for ${miss} 💎.</p>` : ''}
    <div class="btns">${miss ? `<button class="btn gold" data-m="xcash">Buy missing and expand · ${miss} 💎</button>` : '<button class="btn green" data-m="xgo">Expand</button>'}<button class="btn" data-m="close">Cancel</button></div>`;
  $('modal').classList.add('show');
  const box = $('modalBox');
  box.querySelectorAll('[data-m=xgo],[data-m=xcash]').forEach((bt) => bt.addEventListener('click', (ev) => {
    ev.stopPropagation(); const ok = doIt(bt.dataset.m === 'xcash');
    if (ok && back) openModal(back); else if (ok) closeModal();
  }));
}
function startRoam(id) { closeDrawer(); $('card').classList.remove('show'); Roam.start(id); }

// ------------------------------------------------------------------ level up
function onLevelUp(level) {
  const unl = G.unlocksAt(level);
  const body = unl.length ? `<div class="unl">${unl.map((d) => `<div><img src="${thumb(d.id, 1)}" alt=""/>${d.n}</div>`).join('')}</div>` : '';
  const hu = HOUSE_LVL_REQ.indexOf(level) >= 0 && level > 1 ? `<p>🏠 Houses can now be upgraded to <b>${HOUSE_NAMES[HOUSE_LVL_REQ.indexOf(level)]}</b>!</p>` : '';
  modalKind = 'levelup';
  $('modalBox').innerHTML = `<div class="lvlup"><h2>🎉 Level up!</h2><div class="big">${level}</div><p>+${250 + level * 50} § bonus</p>${hu}${unl.length ? '<b>New buildings unlocked</b>' : ''}${body}<div class="btns" style="justify-content:center"><button class="btn green" data-m="close">Awesome!</button></div></div>`;
  $('modal').classList.add('show'); emit('sfx', 'levelup');
}
