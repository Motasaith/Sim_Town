// UI for the Contest of Mayors and the City profile (stats + achievements).
import { S } from './game.js';
import * as X from './extras.js';
import { fmt, fmtTime } from './util.js';

const rewardTxt = (r) => [r.cash && `${r.cash} 💎`, r.special && `${r.special} expansion item${r.special > 1 ? 's' : ''}`, r.vu && `${r.vu} 🎫`].filter(Boolean).join(' + ');
const lg = (i) => X.LEAGUES[i];

function boardHtml(rows, league) {
  return `<div class="board">${rows.map((r, i) => {
    const rank = i + 1, zone = rank <= 3 && league < X.LEAGUES.length - 1 ? 'up' : rank >= 9 && league > 0 ? 'down' : '';
    return `<div class="brow ${r.me ? 'me' : ''} ${zone}"><b>#${rank}</b><span>${r.me ? '🏛️ ' : ''}${r.n}</span><i>${fmt(r.pts)}</i></div>`;
  }).join('')}</div><div class="sub" style="margin-top:4px">${league < X.LEAGUES.length - 1 ? '▲ Top 3 move up a league. ' : ''}${league > 0 ? '▼ Bottom 2 move down.' : ''}</div>`;
}

export function modalHtml(kind) {
  if (kind === 'contest') {
    const c = S.contest, L = lg(c.league);
    let h = `<h2>🏆 Contest of Mayors</h2><div class="row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><b style="color:${L.c}">${L.i} ${L.n} League</b><span>${c.result ? 'Finished' : `Ends in ${fmtTime(X.contestLeft() / 1000)}`}</span><span>⭐ ${fmt(c.pts)} points</span></div>`;
    if (!X.contestUnlocked()) return h + `<p>Reach <b>level ${X.CONTEST_LVL}</b> to compete against other mayors for SimCash, Vu Passes and expansion items.</p>`;
    if (c.result) {
      const r = c.result;
      h += `<div class="cres"><div style="font-size:44px">${r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : '🏅'}</div><b>You placed #${r.rank}</b>
        <div>${r.reward ? `Reward: ${rewardTxt(r.reward)}` : 'No points this time, so no reward.'}</div>
        <div>${r.move > 0 ? `▲ Promoted to the ${lg(c.league + 1).n} League` : r.move < 0 ? `▼ Down to the ${lg(c.league - 1).n} League` : `You stay in the ${L.n} League`}</div></div>
        <div class="btns" style="justify-content:center"><button class="btn green" data-m="x:claim">${r.reward ? 'Claim and start the next contest' : 'Start the next contest'}</button></div>`;
      return h + boardHtml(r.board, c.league);
    }
    h += `<div class="sub">Pick one task at a time and finish it before its timer runs out. Tasks left: <b>${X.tasksLeft()}</b> of ${X.CONTEST_TASKS}.</div>`;
    if (c.cur) {
      const t = c.cur, left = Math.max(0, (t.until - Date.now()) / 1000);
      h += `<h3 style="margin:8px 0 4px">Current task</h3><div class="order" style="padding:8px 10px"><div class="items"><b>${X.contestText(t)}</b><div class="pbar" style="margin-top:4px"><i style="width:${Math.min(100, t.got / t.n * 100)}%"></i></div><small>${fmt(t.got)} / ${fmt(t.n)} · ⏱ ${fmtTime(left)}</small></div><div class="rew">+${t.pts}<br/><small>points</small></div><button class="btn red" data-m="x:drop">Drop</button></div>`;
    } else if (X.tasksLeft() > 0) {
      h += `<h3 style="margin:8px 0 4px">Choose a task</h3>${c.offers.map((o, i) => `<div class="order" style="padding:6px 10px"><div class="items"><b>${X.contestText(o)}</b><br/><small>⏱ ${o.mins} min</small></div><div class="rew">+${o.pts}<br/><small>points</small></div><button class="btn green" data-m="x:take" data-i="${i}">Take</button></div>`).join('')}
        <div class="btns"><button class="btn gold" data-m="x:reroll">🔄 New tasks 💎 2</button></div>`;
    } else h += `<p><b>All tasks used.</b> Results arrive when the contest ends.</p>`;
    h += `<h3 style="margin:10px 0 4px">Leaderboard</h3>${boardHtml(X.board(), c.league)}`;
    h += `<div class="sub" style="margin-top:6px">Prizes: #1 ${rewardTxt(X.rankReward(1, c.league))} · #2 ${rewardTxt(X.rankReward(2, c.league))} · #3 ${rewardTxt(X.rankReward(3, c.league))}</div>`;
    return h;
  }
  if (kind === 'city') {
    let h = `<h2>🏛️ <input class="cityname" data-cityname maxlength="24" value="${S.city.name}" title="Rename your city"/></h2>`;
    h += `<div class="stats">${X.cityStats().map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
    h += `<h3 style="margin:12px 0 4px">Achievements</h3>`;
    h += X.ACH.map((a) => {
      const tier = X.achTier(a), max = tier >= a.t.length, goal = a.t[Math.min(tier, a.t.length - 1)], v = a.v(), ready = X.achReady(a), r = X.achReward(tier);
      return `<div class="order ach ${ready ? 'ready' : ''}" style="padding:6px 10px"><div style="font-size:28px">${a.i}</div><div class="items"><b>${a.n}</b> <span class="stars">${'★'.repeat(tier)}${'☆'.repeat(a.t.length - tier)}</span><br/><small>${max ? 'All tiers complete!' : a.d(goal)}</small>
        ${max ? '' : `<div class="pbar" style="margin-top:3px"><i style="width:${Math.min(100, v / goal * 100)}%"></i></div>`}</div>
        ${max ? '' : ready ? `<button class="btn gold" data-m="x:ach" data-i="${a.id}">Claim ${r.cash} 💎</button>` : `<div class="rew"><small>${fmt(Math.min(v, goal))} / ${fmt(goal)}</small></div>`}</div>`;
    }).join('');
    return h;
  }
  return null;
}

// returns true when it rendered the modal itself
export function modalAction(m, el) {
  const i = el.dataset.i;
  if (m === 'x:take') X.takeTask(+i);
  if (m === 'x:drop') X.dropTask();
  if (m === 'x:reroll') X.newOffers();
  if (m === 'x:claim') X.claimContest();
  if (m === 'x:ach') X.claimAch(i);
  return false;
}
