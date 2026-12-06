// Roam missions: glowing start markers appear around the city; drive or walk into one to take the job.
// Types: courier (package A to B), taxi (pick up a passenger, drop off), race (checkpoints, needs a car),
// rounds (visit homes and collect a tax tip). Each character has a specialty that pays 1.5x.
import * as THREE from 'three';
import { gfx } from './gfx.js';
import { T, HALF, CATALOG } from './data.js';
import * as G from './game.js';
import { S, emit, on } from './game.js';
import { makeHuman } from './models.js';

const TYPES = {
  courier: { name: 'COURIER', color: 0xff9a2e, css: '#ff9a2e', car: false },
  taxi: { name: 'TAXI FARE', color: 0xffe14a, css: '#ffd21f', car: true },
  race: { name: 'STREET RACE', color: 0xff4a5a, css: '#ff4a5a', car: true },
  rounds: { name: 'TAX ROUNDS', color: 0x4aff9a, css: '#35e07a', car: false },
};
const SPECIALTY = { mayor: 'rounds', chef: 'courier', builder: 'courier', pilot: 'taxi', cop: 'race', rock: 'race', farmer: 'courier', astro: 'taxi' };
const OFFERS = 3;

export const missions = { offers: [], active: null, done: 0 };
let R = null, group = null, t = 0, respawn = 0, bannerT = 0;
const els = {};
const tileC = (x, z) => [x * T - HALF + T / 2, z * T - HALF + T / 2];
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rnd = (a, b) => a + Math.random() * (b - a);

// ------------------------------------------------------------------ world markers
const beamGeo = new THREE.CylinderGeometry(1.4, 1.4, 70, 20, 1, true).translate(0, 35, 0);
const ringGeo = new THREE.TorusGeometry(2.4, 0.2, 8, 36).rotateX(Math.PI / 2);
const labelCache = {};
function label(text, css) {
  const k = text + css; if (labelCache[k]) return labelCache[k];
  const c = document.createElement('canvas'); c.width = 320; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = 'rgba(20,24,36,0.82)'; g.beginPath(); g.roundRect(6, 10, 308, 76, 38); g.fill();
  g.lineWidth = 6; g.strokeStyle = css; g.stroke();
  g.fillStyle = '#fff'; g.font = '700 38px Fredoka, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 160, 49);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return (labelCache[k] = tex);
}
function marker(color, opts = {}) {
  const g = new THREE.Group();
  const bm = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opts.opacity ?? 0.3, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
  g.add(new THREE.Mesh(beamGeo, bm));
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, toneMapped: false }));
  ring.position.y = 0.5; g.add(ring); g.userData.ring = ring;
  if (opts.label) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(opts.label, opts.css), depthTest: false, transparent: true, toneMapped: false }));
    sp.scale.set(8, 2.4, 1); sp.position.y = 9; sp.renderOrder = 10; g.add(sp);
  }
  group.add(g);
  return g;
}
function dropMarker(g) { if (!g) return; group.remove(g); g.traverse((o) => { if (o.material) o.material.dispose(); }); }

// ------------------------------------------------------------------ helpers over the city
function roadSpots() { return S.roads.filter(([x, z]) => G.tileOpen(x, z)).map(([x, z]) => { const [wx, wz] = tileC(x, z); return { x: wx, z: wz }; }); }
function nearestRoad(wx, wz, spots) {
  let best = null, bd = 1e9;
  for (const s of spots) { const d = Math.hypot(s.x - wx, s.z - wz); if (d < bd) { bd = d; best = s; } }
  return best;
}
function bCenter(b) { const [w, d] = G.dims(b); return { x: (b.x + w / 2) * T - HALF, z: (b.z + d / 2) * T - HALF }; }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function pathLen(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; }
function chain(start, pts) { // nearest-neighbour order
  const out = [], left = pts.slice(); let cur = start;
  while (left.length) { left.sort((a, b) => dist(cur, a) - dist(cur, b)); cur = left.shift(); out.push(cur); }
  return out;
}

// ------------------------------------------------------------------ offers
function newOffer(taken) {
  const spots = roadSpots(); if (!spots.length) return;
  const p = R.p;
  const far = spots.filter((s) => { const d = Math.hypot(s.x - p.x, s.z - p.z); return d > 28 && d < 120 && taken.every((o) => dist(o, s) > 30); });
  const s = pick(far.length ? far : spots);
  const have = taken.map((o) => o.type);
  const want = SPECIALTY[R.char.id];
  let type = !have.includes(want) && Math.random() < 0.7 ? want : pick(Object.keys(TYPES).filter((k) => !have.includes(k)).concat(Object.keys(TYPES)));
  const ty = TYPES[type];
  const o = { type, x: s.x, z: s.z, mk: marker(ty.color, { label: ty.name + (type === want ? ' *' : ''), css: ty.css }) };
  o.mk.position.set(o.x, 0, o.z);
  missions.offers.push(o);
}
function clearOffers() { for (const o of missions.offers) dropMarker(o.mk); missions.offers.length = 0; }

// ------------------------------------------------------------------ starting a mission
function buildMission(o) {
  const spots = roadSpots(), bs = S.buildings.filter((b) => b.st !== 'build' && CATALOG[b.type].kind !== 'park');
  const start = { x: o.x, z: o.z };
  const m = { type: o.type, stops: [], idx: 0, tTotal: 60, tLeft: 60, base: 150, xp: 20, spec: SPECIALTY[R.char.id] === o.type, props: [], needCar: TYPES[o.type].car, bonus: 0 };
  const stopFor = (b) => { const c = bCenter(b), r = nearestRoad(c.x, c.z, spots) || c; return { x: r.x, z: r.z, b }; };
  if (o.type === 'courier') {
    const a = pick(bs.filter((b) => CATALOG[b.type].cat !== 'res').concat(bs));
    const sa = stopFor(a);
    let bb = pick(bs.filter((b) => b !== a && dist(bCenter(b), bCenter(a)) > 50)); if (!bb) bb = pick(bs);
    const sb = stopFor(bb);
    sa.text = `Pick up the package at the ${CATALOG[a.type].n}`; sb.text = `Deliver it to the ${CATALOG[bb.type].n}`; sa.prop = 'box';
    m.stops = [sa, sb]; m.title = 'Courier run';
    const L = pathLen([start, sa, sb]); m.tTotal = L / 5.5 + 35; m.base = 140 + L * 1.6;
  } else if (o.type === 'taxi') {
    const bb = pick(bs.filter((b) => dist(bCenter(b), start) > 60)) || pick(bs);
    const sb = stopFor(bb);
    m.stops = [{ x: start.x, z: start.z, text: 'Pick up your passenger', prop: 'ped', pick: true }, { ...sb, text: `Drop them at the ${CATALOG[bb.type].n}` }];
    m.title = 'Taxi fare';
    const L = pathLen([start, sb]); m.tTotal = L / 9 + 30; m.base = 160 + L * 2.1;
  } else if (o.type === 'race') {
    const pts = chain(start, Array.from({ length: 5 }, () => pick(spots)).filter((s, i, a) => a.findIndex((q) => dist(q, s) < 40) === i));
    m.stops = pts.map((s, i) => ({ x: s.x, z: s.z, text: `Checkpoint ${i + 1} of ${pts.length}` }));
    m.title = 'Street race';
    const L = pathLen([start, ...pts]); m.tTotal = L / 12 + 22; m.base = 200 + L * 1.4;
  } else {
    const hs = bs.filter((b) => CATALOG[b.type].kind === 'house');
    const pts = chain(start, (hs.length >= 4 ? hs : bs).sort(() => Math.random() - 0.5).slice(0, 4).map(stopFor));
    m.stops = pts.map((s, i) => ({ x: s.x, z: s.z, text: `Collect taxes at stop ${i + 1} of ${pts.length}`, tip: Math.round(30 + Math.random() * 30) }));
    m.title = 'Tax rounds';
    const L = pathLen([start, ...pts]); m.tTotal = L / 5.2 + 40; m.base = 120 + L * 1.2;
  }
  m.xp = Math.round(16 + m.base / 12); m.tLeft = m.tTotal;
  return m;
}
function setupStop(m) {
  const s = m.stops[m.idx];
  for (const p of m.props) { group.remove(p); }
  m.props.length = 0;
  if (m.mk) dropMarker(m.mk); if (m.mk2) dropMarker(m.mk2);
  m.mk = marker(0x35d0ff, { opacity: 0.38 }); m.mk.position.set(s.x, 0, s.z);
  const nx = m.stops[m.idx + 1];
  m.mk2 = nx && m.type === 'race' ? marker(0x9ad8ff, { opacity: 0.12 }) : null; if (m.mk2) m.mk2.position.set(nx.x, 0, nx.z);
  if (s.prop === 'box') {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 0.6), new THREE.MeshStandardMaterial({ color: 0xc89a5a, roughness: 0.8 }));
    const tape = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.62, 0.14), new THREE.MeshStandardMaterial({ color: 0xe8d8a0 }));
    g.add(b, tape); g.position.set(s.x, 0.4, s.z); b.castShadow = true; group.add(g); m.props.push(g); g.userData.bob = true;
  }
  if (s.prop === 'ped') {
    const h = makeHuman({ skin: 0xd9a073, hair: 0x3a2418, top: 0xe84a5f, bottom: 0x2b2f3a, hat: 'none', ped: true });
    h.position.set(s.x + 1.2, 0, s.z + 1.2); group.add(h); m.props.push(h);
  }
}
function startMission(o) {
  const m = buildMission(o);
  clearOffers();
  missions.active = m; setupStop(m);
  banner(m.title, TYPES[o.type].css, m.spec ? 'Your specialty: 1.5x pay' : TYPES[o.type].car ? 'Stay in the car' : '');
  emit('sfx', 'coin');
}

// ------------------------------------------------------------------ finishing
function banner(text, css = '#fff', sub = '') {
  els.banner.innerHTML = `<b style="color:${css}">${text}</b>${sub ? `<small>${sub}</small>` : ''}`;
  els.banner.classList.add('show'); bannerT = 3.2;
}
function endMission(ok, reason) {
  const m = missions.active; if (!m) return;
  if (ok) {
    const frac = Math.max(0, m.tLeft / m.tTotal);
    let sim = m.base * (0.75 + 0.75 * frac) * (1 + S.level * 0.04) * (m.spec ? 1.5 : 1) + m.bonus;
    sim = Math.round(sim / 5) * 5;
    const xp = Math.round(m.xp * (m.spec ? 1.5 : 1));
    S.sim += sim; G.addXp(xp);
    const cash = Math.random() < 0.15 ? 1 : 0; if (cash) S.cash += 1;
    S.stats.missions = (S.stats.missions || 0) + 1; missions.done++; emit('missionDone');
    banner('MISSION COMPLETE', '#7dff9a', `+${sim} §   +${xp} XP${cash ? '   +1 💎' : ''}${frac > 0.5 ? '   Speed bonus!' : ''}`);
    emit('sfx', 'levelup');
  } else banner(reason === 'cancel' ? 'Mission cancelled' : 'Mission failed', '#ff6a6a', reason === 'time' ? 'Out of time' : '');
  for (const p of m.props) group.remove(p);
  dropMarker(m.mk); dropMarker(m.mk2);
  missions.active = null; respawn = 3;
}
export function abort() { if (missions.active) endMission(false, 'cancel'); }

// ------------------------------------------------------------------ init / update
export function initMissions(roam) {
  R = roam;
  group = new THREE.Group(); group.visible = false; gfx.scene.add(group);
  els.hud = document.getElementById('mHud'); els.title = document.getElementById('mTitle'); els.obj = document.getElementById('mObj');
  els.bar = document.querySelector('#mTime i'); els.arrow = document.getElementById('mArrow'); els.dist = document.getElementById('mDist'); els.banner = document.getElementById('mBanner');
  window.addEventListener('keydown', (e) => { if (R.active && e.code === 'KeyM') abort(); });
  const cancel = document.getElementById('mCancel'); if (cancel) cancel.onclick = abort;
  on('roam', (a) => {
    clearOffers(); abort(); group.visible = !!a; respawn = 1.2;
    if (!a) { els.hud.style.display = 'none'; els.banner.classList.remove('show'); }
  });
}

export function updateMissions(dt) {
  if (!R || !R.active) return;
  t += dt; const p = R.p, car = !!R.car;
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) els.banner.classList.remove('show'); }
  // animate markers and props
  group.traverse((o) => { if (o.userData.ring) { o.userData.ring.rotation.y += dt * 1.5; o.userData.ring.position.y = 0.5 + Math.sin(t * 3) * 0.15; } if (o.userData.bob) o.position.y = 0.55 + Math.sin(t * 3) * 0.12; });
  const m = missions.active;
  let prompt = '';
  if (!m) {
    respawn -= dt;
    if (missions.offers.length < OFFERS && respawn <= 0) { newOffer(missions.offers); respawn = 0.6; }
    for (let i = missions.offers.length - 1; i >= 0; i--) {
      const o = missions.offers[i], d = dist(o, p);
      if (d > 200) { dropMarker(o.mk); missions.offers.splice(i, 1); continue; }
      if (d < (car ? 7 : 4.5)) {
        if (TYPES[o.type].car && !car) prompt = `${TYPES[o.type].name}: you need a car (E to enter one)`;
        else { startMission(o); break; }
      }
    }
    els.hud.style.display = 'none';
  } else {
    m.tLeft -= dt;
    const s = m.stops[m.idx], d = dist(s, p);
    const reach = car ? 7.5 : 4.5;
    if (m.needCar && !car) prompt = 'Get back in the car! (E)';
    else if (d < reach) {
      m.bonus += s.tip || 0;
      if (s.tip) { emit('sfx', 'coin'); banner(`+${s.tip} § tip`, '#ffd24a'); } else emit('sfx', 'coin');
      m.idx++;
      if (m.idx >= m.stops.length) { endMission(true); return roamPrompt(prompt); }
      setupStop(m);
    }
    if (m.tLeft <= 0) { endMission(false, 'time'); return roamPrompt(prompt); }
    // HUD
    const cur = missions.active.stops[missions.active.idx];
    els.hud.style.display = 'block';
    els.title.textContent = `${m.title}${m.spec ? ' *' : ''}`;
    els.obj.textContent = cur.text;
    els.bar.style.width = (100 * m.tLeft / m.tTotal).toFixed(1) + '%';
    els.bar.parentElement.classList.toggle('low', m.tLeft < 15);
    els.dist.textContent = `${Math.max(0, Math.round(dist(cur, p)))} m  ·  ${Math.max(0, Math.ceil(m.tLeft))} s`;
    // arrow relative to the camera
    const sy = Math.sin(R.yaw), cy = Math.cos(R.yaw), dx = cur.x - p.x, dz = cur.z - p.z;
    const fwd = -sy * dx + -cy * dz, right = cy * dx + -sy * dz;
    els.arrow.style.transform = `rotate(${Math.atan2(right, fwd)}rad)`;
    if (m.mk) m.mk.position.set(cur.x, 0, cur.z);
  }
  roamPrompt(prompt);
}
function roamPrompt(p) { R.mPrompt = p; }

// minimap overlay (called in minimap world space, px = pixels per tile)
export function drawMissionMarkers(g, px) {
  const w = (x, z) => [(x + HALF) / T * px, (z + HALF) / T * px];
  const pulse = 3.2 + Math.sin(t * 5) * 0.8;
  for (const o of missions.offers) {
    const [x, y] = w(o.x, o.z);
    g.fillStyle = TYPES[o.type].css; g.strokeStyle = '#fff'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 4.5, y); g.lineTo(x, y + 5); g.lineTo(x - 4.5, y); g.closePath(); g.fill(); g.stroke();
  }
  const m = missions.active; if (!m) return;
  const cur = m.stops[m.idx], [x, y] = w(cur.x, cur.z), [px0, py0] = w(R.p.x, R.p.z);
  g.strokeStyle = 'rgba(53,208,255,0.85)'; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(px0, py0); g.lineTo(x, y); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#35d0ff'; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, pulse, 0, 7); g.fill(); g.stroke();
}
