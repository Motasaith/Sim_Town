// UI for the BuildIt systems: building card sections and modals (market, depot, Vu shop, daily, pass, listing).
import * as G from './game.js';
import { S, view } from './game.js';
import { CATALOG, ITEMS, SPECIAL, SPECS, SPEC_CAP } from './data.js';
import * as F from './features.js';
import { fmt, fmtTime } from './util.js';

let api = null; // { openModal, renderModal, closeModal, focusDisaster }
export function setApi(a) { api = a; }

const chip = (k, need) => { const h = SPECIAL[k] ? G.spec(k) : G.have(k); return `<span class="it ${h >= need ? '' : 'bad'}">${F.icon(k)} ${h}/${need}</span>`; };
const chips = (req) => Object.entries(req).map(([k, v]) => chip(k, v)).join('');
const tLeft = (t) => fmtTime(Math.max(0, (t - S.gt) / S.settings.speed));
const rew = (o) => `${fmt(o.sim)} §${o.cash ? ` · ${o.cash} 💎` : ''}${o.sp ? ` · ${SPECIAL[o.sp].i}` : ''}`;

// ------------------------------------------------------------------ building card sections
export function cardHtml(b) {
  const d = CATALOG[b.type];
  if (b.dmg) {
    const dz = F.DISASTERS[b.dmg.type];
    return `<div class="need bad">${dz.i} Damaged by the ${dz.n}. No taxes or production until repaired.</div>
      <div class="row"><b>Repair needs</b></div><div>${chips(b.dmg.need)}</div>
      <div class="btns"><button class="btn green ${G.hasItems(b.dmg.need) ? '' : 'off'}" data-a="f:repair">🔧 Repair</button><button class="btn gold" data-a="f:repaircash">Repair 💎 3</button></div>`;
  }
  if (b.st !== 'done') return null;
  if (d.kind === 'spec') {
    const homes = S.buildings.filter((h) => h.type === 'house' && h.boost && h.boost[d.spec]).length;
    return `<div class="row"><span>${SPECS[d.spec].i} ${SPECS[d.spec].n} boost</span><b>+${Math.round(d.boost * 100)}% population</b></div>
      <div class="row"><span>Radius</span><b>${d.r} tiles</b></div><div class="row"><span>Homes boosted (any ${SPECS[d.spec].n} building)</span><b>${homes}</b></div>
      <div class="sub">Boosts from the same type stack up to +${Math.round(SPEC_CAP * 100)}% per home.</div>`;
  }
  if (d.kind === 'thq') {
    const st = S.market.stall, sold = st.filter((e) => e && e.sold).length, used = st.filter(Boolean).length;
    return `<div class="row"><span>🏪 Stall shelves used</span><b>${used}/${st.length}</b></div>${sold ? `<div class="need">💰 ${sold} sold, collect in the market</div>` : ''}
      <div class="btns"><button class="btn gold" data-a="f:market">Open market</button></div>`;
  }
  if (d.kind === 'depot') return `<div class="sub">Travelling traders swap goods. New offers in ${tLeft(S.depot.next)}.</div><div class="btns"><button class="btn gold" data-a="f:depot">See offers</button></div>`;
  if (d.kind === 'vu') {
    let h = `<div class="row"><span>🎫 Vu Passes</span><b>${S.vu}</b></div>`;
    const dm = F.damaged().length;
    if (dm) h += `<div class="need bad">${dm} buildings still need repair.</div>`;
    else if (S.vut.pending) h += `<div class="need">Disaster incoming!</div>`;
    else if (S.gt < S.vut.next) h += `<div class="row"><span>Recharging</span><b>${tLeft(S.vut.next)}</b></div>`;
    h += `<div class="row"><b>Launch a disaster</b></div><div class="btns">${Object.entries(F.DISASTERS).map(([k, z]) => `<button class="btn red ${F.vuReady() ? '' : 'off'}" data-a="f:launch" data-i="${k}">${z.i} ${z.n}</button>`).join('')}</div>`;
    h += `<div class="sub">Damaged buildings stop paying until you repair them. Each repair pays Vu Passes.</div><div class="btns"><button class="btn gold" data-a="f:vushop">Vu Shop</button></div>`;
    return h;
  }
  if (d.kind === 'port') {
    const sh = S.ship;
    if (sh.st !== 'docked') return `<div class="row"><span>🚢 Next ship arrives in</span><b>${tLeft(sh.t)}</b></div>`;
    return `<div class="row"><span>🚢 Ship leaves in</span><b>${tLeft(sh.t)}</b></div><div class="sub">Fill all three crates for Simoleons, XP and two expansion items.</div>
      ${sh.crates.map((c, i) => `<div class="order" style="margin:5px 0;padding:6px 8px"><div style="font-size:26px">📦</div><div class="items">${c.done ? '<b>Loaded ✔</b>' : chips({ [c.item]: c.n })}</div>${c.done ? '' : `<button class="btn green ${G.have(c.item) >= c.n ? '' : 'off'}" data-a="f:crate" data-i="${i}">Load</button>`}</div>`).join('')}`;
  }
  if (d.kind === 'airport') {
    return `<div class="sub">Load a plane to send it. It returns with rewards.</div>${S.air.routes.map((r, i) => {
      let right = '';
      if (r.st === 'ready') right = `<button class="btn green ${G.hasItems(r.items) ? '' : 'off'}" data-a="f:plane" data-i="${i}">Send</button>`;
      if (r.st === 'flying') right = `<b>✈️ ${tLeft(r.t)}</b>`;
      if (r.st === 'back') right = `<button class="btn gold" data-a="f:planeback" data-i="${i}">Collect</button>`;
      return `<div class="order" style="margin:5px 0;padding:6px 8px"><div class="items"><b>${r.to}</b><div>${r.st === 'ready' ? chips(r.items) : ''}</div><small>${rew(r)}</small></div>${right}</div>`;
    }).join('')}`;
  }
  return null;
}
export function cardAction(a, el, b) {
  const i = el.dataset.i;
  if (a === 'f:repair') F.repair(b.id);
  if (a === 'f:repaircash') F.repair(b.id, true);
  if (a === 'f:market') api.openModal('market');
  if (a === 'f:depot') api.openModal('depot');
  if (a === 'f:vushop') api.openModal('vushop');
  if (a === 'f:launch' && F.launchDisaster(i)) api.focusDisaster();
  if (a === 'f:crate') F.fillCrate(+i);
  if (a === 'f:plane') F.sendPlane(+i);
  if (a === 'f:planeback') F.collectPlane(+i);
}

// ------------------------------------------------------------------ modals
const listing = { slot: 0, item: null, n: 1, price: 0 };
export function modalHtml(kind) {
  if (kind === 'market') {
    const m = S.market;
    let h = `<h2>🏪 Global Trade HQ</h2><h3 style="margin:6px 0">Your stall</h3><div class="igrid">`;
    h += m.stall.map((e, i) => {
      if (!e) return `<div class="icell" data-m="f:list" data-i="${i}"><span class="e">➕</span>Empty shelf<br/><small>tap to sell</small></div>`;
      return `<div class="icell ${e.sold ? 'ready' : ''}" data-m="f:take" data-i="${i}"><span class="e">${F.icon(e.item)}</span>${F.name(e.item)} ×${e.n}<br/><b>${fmt(e.price)} §</b><br/><small>${e.sold ? 'SOLD! tap to collect' : 'tap to take back'}</small></div>`;
    }).join('');
    h += `</div><div class="btns"><button class="btn" data-m="f:slot">Add shelf · ${2 + m.stall.length - 5} 💎</button></div>`;
    h += `<h3 style="margin:10px 0 4px">Market <small style="font-weight:400;color:#5a6b7c">new goods in ${tLeft(m.next)}</small></h3><div class="igrid">`;
    h += m.list.map((e, i) => `<div class="icell" data-m="f:buy" data-i="${i}"><span class="e">${F.icon(e.item)}</span>${F.name(e.item)} ×${e.n}<br/><b class="${S.sim >= e.price ? '' : 'bad'}">${fmt(e.price)} §</b><br/><small>${e.who}</small></div>`).join('') || '<p>Nothing for sale right now.</p>';
    h += `</div><div class="btns"><button class="btn gold" data-m="f:refresh">Refresh now · 1 💎</button></div>`;
    return h;
  }
  if (kind === 'list') {
    const ids = Object.keys(S.items).concat(Object.keys(SPECIAL).filter((k) => G.spec(k) > 0));
    let h = `<h2>Sell on shelf ${listing.slot + 1}</h2>`;
    if (!ids.length) return h + '<p>Nothing to sell yet.</p><div class="btns"><button class="btn" data-m="market">Back</button></div>';
    if (!listing.item || !ids.includes(listing.item)) setListItem(ids[0]);
    const max = SPECIAL[listing.item] ? G.spec(listing.item) : G.have(listing.item), fair = F.fairPrice(listing.item, listing.n);
    h += `<div class="igrid">${ids.map((k) => `<div class="icell ${k === listing.item ? 'ready' : ''}" data-m="f:pick" data-i="${k}"><span class="e">${F.icon(k)}</span>${F.name(k)}<br/><b>×${SPECIAL[k] ? G.spec(k) : G.have(k)}</b></div>`).join('')}</div>`;
    h += `<div class="set"><span>Quantity</span><span><button class="btn" data-m="f:n" data-i="-1">−</button> <b style="font-size:20px;margin:0 8px">${listing.n}</b> <button class="btn" data-m="f:n" data-i="1">＋</button> <small>(max ${Math.min(max, 10)})</small></span></div>`;
    h += `<div class="set"><span>Price</span><span><button class="btn" data-m="f:p" data-i="0.8">−</button> <b style="font-size:20px;margin:0 8px">${fmt(listing.price)} §</b> <button class="btn" data-m="f:p" data-i="1.25">＋</button></span></div>`;
    h += `<div class="sub">Fair price ${fmt(fair)} §. Cheaper items sell faster.</div><div class="btns"><button class="btn green" data-m="f:put">Put on shelf</button><button class="btn" data-m="market">Back</button></div>`;
    return h;
  }
  if (kind === 'depot') {
    return `<h2>🛺 Trade Depot</h2><p style="margin:0 0 6px;color:#5a6b7c">Swap what you have for what you need. New traders in ${tLeft(S.depot.next)}.</p>` + S.depot.offers.map((o, i) => o
      ? `<div class="order"><div class="items"><small>You give</small><div>${chips(o.give)}</div></div><div style="font-size:26px">➡️</div><div class="items"><small>You get</small><div>${Object.entries(o.get).map(([k, n]) => `<span class="it">${F.icon(k)} ${n} ${F.name(k)}</span>`).join('')}</div></div><button class="btn green ${G.hasItems(o.give) ? '' : 'off'}" data-m="f:deal" data-i="${i}">Trade</button></div>`
      : `<div class="order"><div class="items"><small>Deal done. The trader moved on.</small></div></div>`).join('');
  }
  if (kind === 'vushop') {
    return `<h2>🎫 Vu Shop</h2><p style="margin:0 0 6px">You have <b>${S.vu}</b> Vu Passes. Earn more by repairing disaster damage.</p><div class="igrid">${F.VU_SHOP.map((o) => `<div class="icell" data-m="f:vubuy" data-i="${o.id}"><span class="e">${o.i}</span>${o.n}<br/><b class="${S.vu >= o.cost ? '' : 'bad'}">🎫 ${o.cost}</b></div>`).join('')}</div>`;
  }
  if (kind === 'daily') {
    const day = F.dailyDay(), ready = F.dailyReady();
    return `<h2>🎁 Daily Reward</h2><p style="margin:0 0 8px;color:#5a6b7c">Come back every day. Miss a day and the streak starts over.</p><div class="igrid">${F.DAILY.map((r, i) => `<div class="icell ${ready && i === day ? 'ready' : ''}" style="${i < day || (!ready && i <= (S.daily.streak - 1) % 7) ? 'opacity:.55' : ''}"><span class="e">${r.cash ? '💎' : r.special ? '🚜' : r.vu ? '🎫' : '💰'}</span><b>Day ${i + 1}</b><br/><small>${F.rewardText(r)}</small></div>`).join('')}</div>
      <div class="btns" style="justify-content:center">${ready ? '<button class="btn green" data-m="f:daily">Claim</button>' : '<b>Come back tomorrow!</b>'}</div>`;
  }
  if (kind === 'pass') {
    const p = S.pass, tier = F.passTier(), inTier = tier >= F.PASS_TIERS ? F.TIER_PTS : p.pts % F.TIER_PTS;
    let h = `<h2>🎟️ Mayor's Pass · Season ${p.season}</h2><div class="row" style="display:flex;justify-content:space-between"><b>Tier ${tier} / ${F.PASS_TIERS}</b><span>${p.pts} points</span></div><div class="pbar" style="margin:6px 0"><i style="width:${inTier}%"></i></div>`;
    h += `<h3 style="margin:8px 0 4px">Tasks</h3>${p.tasks.map((t) => `<div class="order" style="padding:6px 10px"><div class="items"><b>${F.taskText(t)}</b><div class="pbar" style="margin-top:4px"><i style="width:${Math.min(100, t.got / t.n * 100)}%"></i></div></div><div class="rew">${t.got}/${t.n}<br/><small>+${t.p} pts</small></div></div>`).join('')}`;
    h += `<h3 style="margin:10px 0 4px">Rewards</h3><div class="igrid">${Array.from({ length: F.PASS_TIERS }, (_, i) => { const r = F.tierReward(i), got = i < p.claimed, can = i === p.claimed && i < tier; return `<div class="icell ${can ? 'ready' : ''}" ${can ? 'data-m="f:tier"' : ''} style="${got ? 'opacity:.5' : ''}"><span class="e">${got ? '✅' : r.cash ? '💎' : r.special ? '🚜' : r.vu ? '🎫' : '💰'}</span><b>Tier ${i + 1}</b><br/><small>${F.rewardText(r)}</small></div>`; }).join('')}</div>`;
    return h;
  }
  return null;
}
function setListItem(k) { listing.item = k; listing.n = 1; listing.price = F.fairPrice(k, 1); }
export function modalAction(m, el) {
  const i = el.dataset.i;
  if (m === 'f:list') { listing.slot = +i; listing.item = null; api.openModal('list'); return true; }
  if (m === 'f:take') { F.stallTake(+i); return false; }
  if (m === 'f:slot') { F.buySlot(); return false; }
  if (m === 'f:buy') { F.buyListing(+i); return false; }
  if (m === 'f:refresh') { F.refreshMarket(true); return false; }
  if (m === 'f:pick') { setListItem(i); return false; }
  if (m === 'f:n') {
    const max = Math.min(10, SPECIAL[listing.item] ? G.spec(listing.item) : G.have(listing.item));
    const per = listing.price / listing.n; listing.n = Math.max(1, Math.min(max, listing.n + +i)); listing.price = Math.round(per * listing.n); return false;
  }
  if (m === 'f:p') { const fair = F.fairPrice(listing.item, listing.n); listing.price = Math.round(Math.max(fair * 0.4, Math.min(fair * 2.5, listing.price * +i))); return false; }
  if (m === 'f:put') { if (F.stallList(listing.slot, listing.item, listing.n, listing.price)) api.openModal('market'); return true; }
  if (m === 'f:deal') { F.acceptOffer(+i); return false; }
  if (m === 'f:vubuy') { F.vuBuy(i); return false; }
  if (m === 'f:daily') { F.claimDaily(); return false; }
  if (m === 'f:tier') { F.claimTier(); return false; }
  return false;
}
