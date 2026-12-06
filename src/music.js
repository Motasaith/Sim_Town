// Generated background music (soft chords, bass and a few plucked notes; minor and slower at night),
// a rain loop and thunder. WebAudio only, no asset files. Starts after the first click or key press.
import { on } from './game.js';

let ctx = null, master = null, musicBus = null, rainGain = null, started = false;
let nextBar = 0, bar = 0, get = null;
const BAR = 2.6;
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const DAY = [
  { pad: [60, 64, 67, 71], bass: 36 }, { pad: [57, 60, 64, 67], bass: 45 },
  { pad: [53, 57, 60, 64], bass: 41 }, { pad: [55, 59, 62, 64], bass: 43 },
];
const NIGHT = [
  { pad: [57, 60, 64, 67], bass: 45 }, { pad: [53, 57, 60, 64], bass: 41 },
  { pad: [55, 60, 64, 71], bass: 48 }, { pad: [52, 55, 59, 62], bass: 40 },
];
const SCALE = [72, 74, 76, 79, 81, 84];

function noiseBuffer(sec) {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function start() {
  if (started) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  started = true;
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  musicBus = ctx.createGain(); musicBus.gain.value = 0;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
  musicBus.connect(lp).connect(master);
  // rain: looped filtered noise
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(2); src.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.4;
  rainGain = ctx.createGain(); rainGain.gain.value = 0;
  src.connect(bp).connect(rainGain).connect(master); src.start();
  nextBar = ctx.currentTime + 0.3;
  setInterval(schedule, 200);
}

function tone(freq, t, dur, type, vol, attack, out) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
function playBar(t) {
  const st = get(), night = st.night > 0.5, prog = night ? NIGHT : DAY, ch = prog[bar % 4], len = night ? BAR * 1.25 : BAR;
  for (const m of ch.pad) { tone(hz(m), t, len + 0.9, 'triangle', 0.014, 0.7, musicBus); tone(hz(m) * 1.003, t, len + 0.9, 'sine', 0.01, 0.9, musicBus); }
  tone(hz(ch.bass), t, len * 0.5, 'sine', 0.05, 0.05, musicBus);
  if (!night) tone(hz(ch.bass), t + len / 2, len * 0.45, 'sine', 0.04, 0.05, musicBus);
  const notes = night ? (bar % 2 ? 1 : 0) : 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < notes; i++) {
    const at = t + (Math.floor(Math.random() * 8) / 8) * len, m = SCALE[Math.floor(Math.random() * SCALE.length)] - (night ? 12 : 0);
    tone(hz(m), at, 0.9, 'triangle', 0.035, 0.01, musicBus);
  }
  bar++;
  return len;
}
function schedule() {
  const st = get();
  const now = ctx.currentTime;
  musicBus.gain.setTargetAtTime(st.music ? 1 : 0, now, 0.8);
  rainGain.gain.setTargetAtTime(st.sound ? st.rain * 0.09 : 0, now, 1.2);
  if (!st.music) { nextBar = Math.max(nextBar, now + 0.3); return; }
  while (nextBar < now + 0.6) nextBar += playBar(nextBar);
}
function thunder() {
  if (!started || !get().sound) return;
  const t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = noiseBuffer(3);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(380, t); lp.frequency.exponentialRampToValueAtTime(90, t + 2.5);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
  src.connect(lp).connect(g).connect(master); src.start(t); src.stop(t + 3);
}

// state(): { music, sound, night, rain }
export function initMusic(state) {
  get = state;
  const kick = () => start();
  window.addEventListener('pointerdown', kick); window.addEventListener('keydown', kick);
  on('sfx', (k) => { if (k === 'thunder') thunder(); });
}
