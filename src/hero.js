// Loads the Blender-made models (public/models/*.glb) and swaps them in for the procedural ones.
// Buildings: heroFor(typeId, lvl, seed). Cars: heroCar(kind, color).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// key: 'type' or 'type:level'. `file` may be an array (variants picked by seed).
// spin.axis is the three.js axis: Blender Y rotation = 'z', Blender Z rotation = 'y'.
const FILES = {
  clock: { file: 'clock.glb', bubbleY: 36 },
  wheel: { file: 'wheel.glb', bubbleY: 38, spin: { name: 'spin_wheel', speed: 0.12, counter: 'gond_' } },
  mill: { file: 'mill.glb', bubbleY: 22, spin: { name: 'spin_blades', speed: 0.7 } },
  fire: { file: 'fire.glb', bubbleY: 16 },
  police: { file: 'svc_police.glb', bubbleY: 15 },
  clinic: { file: 'svc_clinic.glb', bubbleY: 18 },
  school: { file: 'svc_school.glb', bubbleY: 17 },
  wind: { file: 'util_wind.glb', bubbleY: 28, spin: { name: 'spin_rotor', speed: 1.4, axis: 'z' } },
  coal: { file: 'util_coal.glb', bubbleY: 20 },
  solar: { file: 'util_solar.glb', bubbleY: 8 },
  wtower: { file: 'util_wtower.glb', bubbleY: 22 },
  wplant: { file: 'util_wplant.glb', bubbleY: 12 },
  sewage: { file: 'util_sewage.glb', bubbleY: 9, spin: { name: 'spin_arm_', speed: 0.5, axis: 'y', all: true } },
  sewplant: { file: 'util_sewplant.glb', bubbleY: 10, spin: { name: 'spin_arm_', speed: 0.5, axis: 'y', all: true } },
  dump: { file: 'util_dump.glb', bubbleY: 9 },
  recycle: { file: 'util_recycle.glb', bubbleY: 12 },
  park1: { file: 'park_pocket.glb', bubbleY: 8 },
  park2: { file: 'park_city.glb', bubbleY: 9 },
  play: { file: 'park_play.glb', bubbleY: 9 },
  plaza: { file: 'park_plaza.glb', bubbleY: 12 },
  'house:8': { file: 'skyscraper.glb', bubbleY: 70 },
  thq: { file: 'thq.glb', bubbleY: 22 },
  depot: { file: 'depot.glb', bubbleY: 11 },
  vu: { file: 'vu.glb', bubbleY: 32 },
  port: { file: 'port.glb', bubbleY: 18 },
  airport: { file: 'airport.glb', bubbleY: 17 },
};
const SPEC_BUBBLE = { cinema: 13, bowling: 14, concert: 12, stadium: 17, library: 12, college: 19, univ: 18, planet: 15,
  busterm: 10, helipad: 15, trainst: 12, lifeguard: 12, boardwalk: 9, resort: 23 };
for (const [k, y] of Object.entries(SPEC_BUBBLE)) FILES[k] = { file: `spec_${k}.glb`, bubbleY: y };
const HOUSE_BUBBLE = [0, 9, 13, 15, 14, 19, 27, 52];
for (let lv = 1; lv <= 7; lv++) FILES['house:' + lv] = { file: [`house${lv}a.glb`, `house${lv}b.glb`], bubbleY: HOUSE_BUBBLE[lv] };
for (const k of ['bsup', 'hard', 'farm', 'fash', 'furn', 'appl', 'donu', 'gard', 'fast']) FILES[k] = { file: `store_${k}.glb`, bubbleY: 13 };
for (const k of ['metal', 'wood', 'minerals', 'plastic', 'seeds', 'textiles', 'sugar', 'glass', 'chemicals', 'feed']) FILES['f_' + k] = { file: `fac_${k}.glb`, bubbleY: 15 };

const CAR_FILES = ['sedan', 'hatch', 'taxi', 'police', 'van', 'truck', 'bus'];
const loaded = {};
const cars = {};
const chars = {};
const CHAR_IDS = ['mayor', 'chef', 'builder', 'pilot', 'cop', 'rock', 'farmer', 'astro'];
const nightMats = new Set();
const carLightMats = new Set();
const paintCache = {};

function prep(scene, isCar) {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = !isCar;
    const m = o.material;
    m.envMapIntensity = isCar ? 0.9 : 0.5;
    const n = m.name;
    if (n === 'glass_lit' || n === 'lights') {
      nightMats.add(m); m.userData.kind = n;
      m.emissive = new THREE.Color(n === 'lights' ? 0xfff3c2 : 0xffd98a); m.emissiveIntensity = 0;
      if (n === 'glass_lit') { m.roughness = 0.12; m.metalness = 0.35; m.envMapIntensity = 1.2; }
    }
    if (n === 'headlight' || n === 'taillight') { carLightMats.add(m); m.userData.kind = n; m.emissiveIntensity = n === 'taillight' ? 0.4 : 0.15; }
  });
}

export async function loadHeroes() {
  const loader = new GLTFLoader();
  const base = import.meta.env.BASE_URL + 'models/';
  const get = async (f) => (await loader.loadAsync(base + f)).scene;
  const jobs = [];
  for (const [key, d] of Object.entries(FILES)) {
    jobs.push((async () => {
      try {
        const files = Array.isArray(d.file) ? d.file : [d.file];
        const scenes = await Promise.all(files.map(get));
        scenes.forEach((s) => prep(s, false));
        loaded[key] = { scenes, ...d };
      } catch (e) { console.warn('hero model failed', key, e); }
    })());
  }
  for (const k of CAR_FILES) {
    jobs.push((async () => {
      try { const s = await get(`car_${k}.glb`); prep(s, true); cars[k] = s; }
      catch (e) { console.warn('hero car failed', k, e); }
    })());
  }
  for (const id of [...CHAR_IDS, 'ped_a', 'ped_b', 'ped_c', 'ped_d']) {
    jobs.push((async () => {
      try { const s = await get(`char_${id}.glb`); prep(s, true); chars[id] = s; }
      catch (e) { console.warn('hero character failed', id, e); }
    })());
  }
  await Promise.all(jobs);
}

// A pedestrian: one of the neutral bodies with skin, hair, top and bottom materials tinted from `look`.
const tintCache = {};
export function heroPed(look, hat) {
  const keys = Object.keys(chars).filter((k) => k.startsWith('ped_'));
  if (!keys.length) return null;
  const k = keys[Math.floor(Math.random() * keys.length)];
  const g = heroHuman(k);
  if (!g) return null;
  g.traverse((o) => {
    if (!o.isMesh) return;
    const n = o.material.name;
    if (n === 'skin' || n === 'hair' || n === 'top' || n === 'bottom') {
      const c = look[n], key = n + c;
      let m = tintCache[key];
      if (!m) { m = o.material.clone(); m.color.setHex(c); tintCache[key] = m; }
      o.material = m;
    }
  });
  return g;
}

// A Blender character with the same rig contract as the procedural human (body, legs, arms, head).
export function heroHuman(id) {
  const src = chars[id];
  if (!src) return null;
  const g = src.clone(true);
  const n = (k) => g.getObjectByName(k);
  const body = n('body'), legs = [n('leg_0'), n('leg_1')], arms = [n('arm_0'), n('arm_1')], head = n('head');
  if (!body || legs.includes(undefined) || arms.includes(undefined) || !head) return null;
  g.userData = { body, legs, arms, head };
  return g;
}

export function heroFor(typeId, lvl, seed = 1) {
  const h = loaded[typeId + ':' + lvl] || loaded[typeId];
  if (!h) return null;
  const src = h.scenes[Math.abs(Math.floor(seed)) % h.scenes.length];
  const group = src.clone(true);
  const spin = [], smoke = [], drop = [];
  group.traverse((o) => { if (o.name.startsWith('smoke_')) { smoke.push([o.position.x, o.position.y, o.position.z, 1.5]); drop.push(o); } });
  drop.forEach((o) => o.parent && o.parent.remove(o));
  if (h.spin) {
    const objs = [];
    group.traverse((o) => { if (h.spin.all ? o.name.startsWith(h.spin.name) : o.name === h.spin.name) objs.push(o); });
    const counter = [];
    if (h.spin.counter) group.traverse((o) => { if (o.name.startsWith(h.spin.counter)) counter.push(o); });
    for (const obj of objs) spin.push({ obj, axis: h.spin.axis || 'z', speed: h.spin.speed, counter: counter.length ? counter : null });
  }
  return { group, bubbleY: h.bubbleY, spin, smoke };
}

// A Blender car tinted with `color`; null until loaded (caller falls back to the procedural car).
export function heroCar(kind, color) {
  const src = cars[kind];
  if (!src) return null;
  const g = src.clone(true);
  const pm = (paintCache[color] ||= null);
  g.traverse((o) => {
    if (!o.isMesh || o.material.name !== 'paint') return;
    let m = paintCache[color];
    if (!m) { m = o.material.clone(); m.color.setHex(color); paintCache[color] = m; }
    o.material = m;
  });
  void pm;
  return g;
}

export function updateHeroNight(night) {
  for (const m of nightMats) m.emissiveIntensity = m.userData.kind === 'lights' ? night * 2.5 : night * 0.85;
  for (const m of carLightMats) m.emissiveIntensity = m.userData.kind === 'headlight' ? 0.15 + night * 3.0 : 0.4 + night * 1.6;
}
