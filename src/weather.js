// Weather visuals: rain streaks, snowflakes, grey skies, fog and lightning. Runs after applyTime each frame
// and adjusts the sky and lights it set. State comes from extras.js (S.weather).
import * as THREE from 'three';
import { gfx } from './gfx.js';
import { emit } from './game.js';
import { weatherNow } from './extras.js';

const N = 7000;
let rain, snow, rainPos, snowPos, drops, flakes;
export const wx = { wet: 0, snow: 0, cloud: 0, flash: 0 };
let nextBolt = 6;
const FOG_NEAR = 380, FOG_FAR = 1100;
const cTop = new THREE.Color(0x6f7c8c), cHor = new THREE.Color(0x9aa5b1), cCloud = new THREE.Color(0x8a939e), tmp = new THREE.Color();

function flakeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export function initWeather() {
  drops = new Float32Array(N * 3); flakes = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    drops[i * 3] = Math.random(); drops[i * 3 + 1] = Math.random(); drops[i * 3 + 2] = Math.random();
    flakes[i * 4] = Math.random(); flakes[i * 4 + 1] = Math.random(); flakes[i * 4 + 2] = Math.random(); flakes[i * 4 + 3] = Math.random() * 6.28;
  }
  const rg = new THREE.BufferGeometry(); rainPos = new Float32Array(N * 6);
  rg.setAttribute('position', new THREE.BufferAttribute(rainPos, 3).setUsage(THREE.DynamicDrawUsage));
  rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xc3d2e2, transparent: true, opacity: 0, depthWrite: false }));
  rain.frustumCulled = false; rain.visible = false; rain.renderOrder = 5; gfx.scene.add(rain);
  const sg = new THREE.BufferGeometry(); snowPos = new Float32Array(N * 3);
  sg.setAttribute('position', new THREE.BufferAttribute(snowPos, 3).setUsage(THREE.DynamicDrawUsage));
  snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.5, map: flakeTexture(), transparent: true, opacity: 0, depthWrite: false }));
  snow.frustumCulled = false; snow.visible = false; snow.renderOrder = 5; gfx.scene.add(snow);
}

// jump straight to the target look (used by the ?weather= test link)
export function snapWeather() {
  const k = weatherNow();
  wx.wet = k === 'storm' ? 1 : k === 'rain' ? 0.7 : 0; wx.snow = k === 'snow' ? 1 : 0;
  wx.cloud = k === 'storm' ? 1 : k === 'rain' || k === 'snow' ? 0.8 : k === 'cloudy' ? 0.45 : 0;
}
const approach = (v, t, rate, dt) => v + (t - v) * Math.min(1, dt * rate);

// center: where the camera looks; size: width of the particle box in metres
export function updateWeather(dt, center, size) {
  if (!rain) return;
  const k = weatherNow();
  wx.wet = approach(wx.wet, k === 'storm' ? 1 : k === 'rain' ? 0.7 : 0, 0.35, dt);
  wx.snow = approach(wx.snow, k === 'snow' ? 1 : 0, 0.3, dt);
  wx.cloud = approach(wx.cloud, k === 'storm' ? 1 : k === 'rain' || k === 'snow' ? 0.8 : k === 'cloudy' ? 0.45 : 0, 0.3, dt);
  const cl = wx.cloud, night = gfx.night || 0;

  // grey the sky and soften the light (applyTime has already set the clear-weather values this frame)
  const u = gfx.sky.material.uniforms;
  if (cl > 0.005) {
    const dim = 1 - night * 0.85;
    u.top.value.lerp(tmp.copy(cTop).multiplyScalar(dim), cl * 0.75);
    u.horizon.value.lerp(tmp.copy(cHor).multiplyScalar(dim), cl * 0.7);
    gfx.scene.fog.color.copy(u.horizon.value);
    gfx.sun.intensity *= 1 - cl * 0.7;
    gfx.hemi.intensity *= 1 - cl * 0.3;
    gfx.renderer.toneMappingExposure *= 1 - cl * 0.16;
    gfx.cloudMat.color.lerp(tmp.copy(cCloud).multiplyScalar(dim), cl * 0.8);
    gfx.cloudMat.opacity = Math.min(1, gfx.cloudMat.opacity + cl * 0.08);
  }
  gfx.scene.fog.near = FOG_NEAR * (1 - cl * 0.55);
  gfx.scene.fog.far = FOG_FAR * (1 - cl * 0.4);

  // lightning
  if (k === 'storm' && wx.wet > 0.6) {
    nextBolt -= dt;
    if (nextBolt <= 0) { wx.flash = 1; nextBolt = 5 + Math.random() * 11; setTimeout(() => emit('sfx', 'thunder'), 400 + Math.random() * 1400); }
  }
  if (wx.flash > 0) {
    const f = wx.flash * (0.6 + 0.4 * Math.sin(wx.flash * 40));
    gfx.hemi.intensity += f * 2.2; u.top.value.lerp(tmp.setHex(0xdfe6ff), f * 0.5); u.horizon.value.lerp(tmp.setHex(0xdfe6ff), f * 0.4);
    wx.flash = Math.max(0, wx.flash - dt * 3.5);
  }

  const camY = gfx.camera.position.y - (center.y - 4);
  // keep particles below a high builder camera (close flakes turn into blobs); in roam they fall past the view
  const H = camY > 60 ? Math.min(size * 0.55, camY * 0.6) : Math.max(40, size * 0.55), cx = center.x - size / 2, cz = center.z - size / 2, y0 = center.y - 4;
  // rain
  const nr = Math.floor(N * wx.wet);
  rain.visible = nr > 10;
  if (rain.visible) {
    const len = Math.max(1.2, size * 0.022), fall = (38 + size * 0.06) * dt / H, slant = len * 0.18;
    for (let i = 0; i < nr; i++) {
      let y = drops[i * 3 + 1] - fall * (0.8 + (i % 7) * 0.05); if (y < 0) y += 1; drops[i * 3 + 1] = y;
      const x = cx + drops[i * 3] * size, z = cz + drops[i * 3 + 2] * size, py = y0 + y * H, o = i * 6;
      rainPos[o] = x; rainPos[o + 1] = py; rainPos[o + 2] = z;
      rainPos[o + 3] = x - slant; rainPos[o + 4] = py + len; rainPos[o + 5] = z - slant * 0.4;
    }
    rain.geometry.setDrawRange(0, nr * 2); rain.geometry.attributes.position.needsUpdate = true;
    rain.material.opacity = 0.45 + wx.wet * 0.35;
    rain.material.color.setHex(night > 0.5 ? 0x6f7f95 : 0xc3d2e2);
  }
  // snow
  const ns = Math.floor(N * wx.snow);
  snow.visible = ns > 10;
  if (snow.visible) {
    const fall = (2.2 + size * 0.008) * dt / H, t = performance.now() / 1000, sway = size * 0.004;
    for (let i = 0; i < ns; i++) {
      const q = i * 4;
      let y = flakes[q + 1] - fall * (0.7 + (i % 5) * 0.12); if (y < 0) y += 1; flakes[q + 1] = y;
      const ph = flakes[q + 3];
      snowPos[i * 3] = cx + flakes[q] * size + Math.sin(t * 0.9 + ph) * sway;
      snowPos[i * 3 + 1] = y0 + y * H;
      snowPos[i * 3 + 2] = cz + flakes[q + 2] * size + Math.cos(t * 0.7 + ph) * sway;
    }
    snow.geometry.setDrawRange(0, ns); snow.geometry.attributes.position.needsUpdate = true;
    snow.material.size = Math.max(0.22, size * 0.01);
    snow.material.opacity = wx.snow;
  }
}
