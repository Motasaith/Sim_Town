import * as THREE from 'three';
import { gfx, initGfx, render, applyTime, animateWorld, setQuality } from './gfx.js';
import * as G from './game.js';
import { S, on } from './game.js';
import { initCity, updateCity, fullRefresh, city, cityTarget } from './city.js';
import { initRoam, updateRoam, roam, drawMinimap } from './roam.js';
import * as Missions from './missions.js';
import { updateTraffic, clearTraffic, traffic } from './traffic.js';
import { initUI, updateUI, drawRoamHud } from './ui.js';
import { updateSigns } from './models.js';
import { loadHeroes, updateHeroNight } from './hero.js';
import * as F from './features.js';
import { initFx, updateFx } from './fx.js';
import * as X from './extras.js';
import { initWeather, updateWeather, wx, snapWeather } from './weather.js';
import { initMusic } from './music.js';

const canvas = document.getElementById('c');
initGfx(canvas);
await loadHeroes();

if (!G.load()) G.newGame();
F.ensure();
F.initFeatures();
X.ensureExtras();
X.initExtras();
setQuality(S.settings.quality || 'high');

initCity(canvas, document.getElementById('bubbles'), document.getElementById('labels'));
initRoam(canvas);
initUI();
initFx();
initWeather();
initMusic(() => ({ music: S.settings.music !== false, sound: S.settings.sound !== false, night: gfx.night || 0, rain: wx.wet }));

on('reset', () => {
  G.resetSave(); clearTraffic(); G.newGame(); F.ensure(); X.ensureExtras(); fullRefresh();
  const c = city.cam; c.gTarget.set(0, 0, 0); c.gDist = 150;
});

// ---- tiny WebAudio sound effects (no asset files)
let actx = null;
function beep(freq, dur, type = 'sine', vol = 0.06, slide = 0, delay = 0) {
  if (!S.settings.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  } catch (e) { /* audio blocked */ }
}
on('sfx', (k) => {
  if (k === 'coin') { beep(988, 0.09, 'triangle', 0.07); beep(1319, 0.14, 'triangle', 0.07, 0, 0.07); }
  if (k === 'place') { beep(160, 0.12, 'square', 0.05, 0.5); beep(240, 0.1, 'triangle', 0.05, 0, 0.05); }
  if (k === 'done') { beep(523, 0.1, 'triangle', 0.05); beep(784, 0.18, 'triangle', 0.05, 0, 0.09); }
  if (k === 'levelup') { [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.22, 'triangle', 0.07, 0, i * 0.11)); }
  if (k === 'horn') { beep(330, 0.35, 'sawtooth', 0.05); beep(415, 0.35, 'sawtooth', 0.04); }
  if (k === 'thud') beep(90, 0.15, 'sine', 0.1, 0.5);
});

// ---- main loop
const clock = new THREE.Clock();
let saveT = 0, mmT = 0;
function frame() {
  requestAnimationFrame(frame);
  step(Math.min(clock.getDelta(), 0.1));
}
function step(dt) {
  G.tick(dt);
  F.tickFeatures(dt);
  X.tickExtras(dt);
  const focus = roam.active ? new THREE.Vector3(roam.p.x, 0, roam.p.z) : cityTarget();
  applyTime(S.tod, focus);
  updateWeather(dt, roam.active ? new THREE.Vector3(roam.p.x, roam.p.y || 0, roam.p.z) : focus, roam.active ? 90 : Math.min(420, Math.max(110, city.cam.dist * 1.5)));
  animateWorld(dt, gfx.camera.position);
  updateRoam(dt);
  updateCity(dt);
  updateFx(dt);
  updateTraffic(dt, focus, gfx.night);
  updateSigns(gfx.night);
  updateHeroNight(gfx.night);
  updateUI(dt);
  if (roam.active) { drawRoamHud(); mmT += dt; if (mmT > 0.05) { mmT = 0; drawMinimap(document.getElementById('minimap')); } }
  else if (Math.abs(gfx.camera.fov - 42) > 0.05) { gfx.camera.fov += (42 - gfx.camera.fov) * Math.min(1, dt * 6); gfx.camera.updateProjectionMatrix(); }
  render();
  saveT += dt; if (saveT > 15) { saveT = 0; G.save(); }
}
window.addEventListener('beforeunload', () => G.save());
document.addEventListener('visibilitychange', () => { if (document.hidden) G.save(); });

requestAnimationFrame(() => {
  fullRefresh();
  frame();
  setTimeout(() => document.getElementById('loading').classList.add('done'), 300);
  if (F.dailyReady() && !location.search.includes('weather=')) setTimeout(() => { if (!document.getElementById('modal').classList.contains('show')) document.getElementById('btnDaily').click(); }, 1200);
});

// handy for debugging in the console
// ?weather=rain|storm|snow|cloudy forces the weather (handy for testing)
const qw = new URLSearchParams(location.search).get('weather'); if (qw && X.WEATHER[qw]) { X.setWeather(qw); snapWeather(); }
window.__sim = { G, gfx, city, roam, traffic, step, missions: Missions, F, X };
