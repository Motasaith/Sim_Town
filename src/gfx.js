// Renderer, scene, lighting, sky, water, terrain and shared materials/textures.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { T, MAP, HALF, PARCEL } from './data.js';
import { mulberry32 } from './util.js';

export const gfx = {
  renderer: null, scene: null, camera: null, composer: null, bloom: null,
  sun: null, hemi: null, moon: null, sky: null, water: null,
  night: 0, timeOfDay: 0.38, quality: 'high', mats: {}, tex: {},
};

const COL = (h) => new THREE.Color(h);

// ------------------------------------------------------------------ textures
function noiseCanvas(size, fn) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d'); fn(g, size); return cv;
}

function facadeTexture(style, aniso) {
  const S = 256, N = 4, C = S / N;
  const rnd = mulberry32(style === 'office' ? 7 : style === 'brick' ? 11 : 3);
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ev = document.createElement('canvas'); ev.width = ev.height = S;
  const g = cv.getContext('2d'), e = ev.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, S, S);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x0 = i * C, y0 = j * C;
    // wall
    if (style === 'brick') {
      g.fillStyle = '#d9d2c9'; g.fillRect(x0, y0, C, C);
      for (let r = 0; r < 8; r++) {
        const off = (r % 2) * 8;
        for (let b = -1; b < 5; b++) {
          const v = 200 + Math.floor(rnd() * 40);
          g.fillStyle = `rgb(${v},${v - 6},${v - 12})`;
          g.fillRect(x0 + b * 16 + off + 1, y0 + r * 8 + 1, 14, 6);
        }
      }
    } else if (style === 'office') {
      g.fillStyle = '#c9ced4'; g.fillRect(x0, y0, C, C);
    } else {
      const v = 238 + Math.floor(rnd() * 12);
      g.fillStyle = `rgb(${v},${v - 3},${v - 8})`; g.fillRect(x0, y0, C, C);
      g.fillStyle = 'rgba(0,0,0,0.035)';
      for (let k = 0; k < 14; k++) g.fillRect(x0 + rnd() * C, y0 + rnd() * C, 2 + rnd() * 6, 1);
    }
    const lit = rnd() < 0.42;
    if (style === 'office') {
      const gr = g.createLinearGradient(0, y0, 0, y0 + C);
      gr.addColorStop(0, '#6f93b3'); gr.addColorStop(1, '#2d4a66');
      g.fillStyle = gr; g.fillRect(x0 + 1, y0 + 6, C - 2, C - 14);
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x0 + 6, y0 + 6, 5, C - 14);
      g.fillStyle = '#e4e7ea'; g.fillRect(x0, y0 + C - 8, C, 8);
      g.fillStyle = '#b9bfc6'; g.fillRect(x0, y0, 2, C);
      if (lit) { e.fillStyle = '#ffe3a1'; e.fillRect(x0 + 1, y0 + 6, C - 2, C - 14); }
    } else {
      const wx = x0 + 14, wy = y0 + 11, ww = 36, wh = 40;
      g.fillStyle = '#f7f5f0'; g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      const gr = g.createLinearGradient(0, wy, 0, wy + wh);
      gr.addColorStop(0, '#7da2c4'); gr.addColorStop(1, '#2f4d6c');
      g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath();
      g.moveTo(wx + 2, wy + 2); g.lineTo(wx + 14, wy + 2); g.lineTo(wx + 2, wy + 20); g.fill();
      g.fillStyle = '#f7f5f0'; g.fillRect(wx + ww / 2 - 1.5, wy, 3, wh); g.fillRect(wx, wy + wh / 2 - 1.5, ww, 3);
      g.fillStyle = '#c9c1b4'; g.fillRect(wx - 5, wy + wh + 3, ww + 10, 4);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(wx - 5, wy + wh + 7, ww + 10, 2);
      if (lit) {
        const eg = e.createLinearGradient(0, wy, 0, wy + wh);
        eg.addColorStop(0, '#ffd98a'); eg.addColorStop(1, '#ff9f4a');
        e.fillStyle = eg; e.fillRect(wx, wy, ww, wh);
        e.fillStyle = '#000'; e.fillRect(wx + ww / 2 - 1.5, wy, 3, wh); e.fillRect(wx, wy + wh / 2 - 1.5, ww, 3);
      }
    }
  }
  const mk = (cvs) => {
    const t = new THREE.CanvasTexture(cvs);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso; return t;
  };
  return { map: mk(cv), emi: mk(ev) };
}

// bit mask: N=1 (-z) E=2 (+x) S=4 (+z) W=8 (-x)
export function roadTexture(mask, aniso = 4) {
  const S = 128, sw = 24;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#464a52'; g.fillRect(0, 0, S, S);
  const rnd = mulberry32(mask + 5);
  for (let k = 0; k < 260; k++) {
    const v = 60 + Math.floor(rnd() * 30);
    g.fillStyle = `rgba(${v},${v},${v + 4},0.35)`; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  const N = mask & 1, E = mask & 2, So = mask & 4, W = mask & 8;
  const walk = (x, y, w, h) => {
    g.fillStyle = '#c9c5bb'; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1;
    if (w > h) for (let k = 0; k < w; k += 16) { g.beginPath(); g.moveTo(x + k, y); g.lineTo(x + k, y + h); g.stroke(); }
    else for (let k = 0; k < h; k += 16) { g.beginPath(); g.moveTo(x, y + k); g.lineTo(x + w, y + k); g.stroke(); }
  };
  const curb = (x, y, w, h) => { g.fillStyle = '#9a978f'; g.fillRect(x, y, w, h); };
  if (!N) { walk(0, 0, S, sw); curb(0, sw, S, 3); }
  if (!So) { walk(0, S - sw, S, sw); curb(0, S - sw - 3, S, 3); }
  if (!W) { walk(0, 0, sw, S); curb(sw, 0, 3, S); }
  if (!E) { walk(S - sw, 0, sw, S); curb(S - sw - 3, 0, 3, S); }
  // outer corners where both neighbours are open (cover the overlap)
  const corner = (cond, x, y) => { if (cond) { walk(x, y, sw, sw); } };
  corner(!N && !W, 0, 0); corner(!N && !E, S - sw, 0); corner(!So && !W, 0, S - sw); corner(!So && !E, S - sw, S - sw);
  // inner corners (turns/junctions)
  const inner = (cond, x, y) => { if (cond) { walk(x, y, sw, sw); } };
  inner(N && W && false, 0, 0);
  // markings
  const cnt = (N ? 1 : 0) + (E ? 1 : 0) + (So ? 1 : 0) + (W ? 1 : 0);
  g.strokeStyle = '#f2c230'; g.lineWidth = 3; g.setLineDash([14, 12]);
  const line = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  const c = S / 2, gap = cnt >= 3 ? 30 : 0;
  if (N) line(c, gap ? c - gap : 0, c, 0);
  if (So) line(c, gap ? c + gap : S, c, S);
  if (W) line(gap ? c - gap : 0, c, 0, c);
  if (E) line(gap ? c + gap : S, c, S, c);
  if (cnt === 2 && !((N && So) || (E && W))) { g.setLineDash([]); line(c, c, c, c); }
  g.setLineDash([]);
  // crosswalks on junction arms
  if (cnt >= 3) {
    g.fillStyle = 'rgba(255,255,255,0.85)';
    const zebra = (vx, vy, vw, vh, horiz) => {
      for (let k = 0; k < 6; k++) {
        if (horiz) g.fillRect(vx + k * 14 + 6, vy, 7, vh); else g.fillRect(vx, vy + k * 14 + 6, vw, 7);
      }
    };
    if (N) zebra(sw, 12, 0, 12, true);
    if (So) zebra(sw, S - 24, 0, 12, true);
    if (W) zebra(12, sw, 12, 0, false);
    if (E) zebra(S - 24, sw, 12, 0, false);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  return t;
}

function waterNormal() {
  const S = 256;
  const h = new Float32Array(S * S);
  const rnd = mulberry32(99);
  const waves = [];
  // integer frequencies so the texture tiles without seams
  for (let k = 0; k < 14; k++) waves.push([Math.floor(rnd() * 6) + 2, Math.floor(rnd() * 6) + 2, rnd() * 6.28, 0.4 + rnd() * 0.6]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0;
    for (const [fx, fy, ph, a] of waves) v += Math.sin(((x / S) * fx + (y / S) * fy) * Math.PI * 2 + ph) * a;
    h[y * S + x] = v;
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); const id = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x - 1 + S) % S)];
    const dy = h[((y + 1) % S) * S + x] - h[((y - 1 + S) % S) * S + x];
    const nx = -dx * 0.5, ny = -dy * 0.5, nz = 1; const l = Math.hypot(nx, ny, nz);
    const i = (y * S + x) * 4;
    id.data[i] = (nx / l * 0.5 + 0.5) * 255; id.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; id.data[i + 2] = (nz / l * 0.5 + 0.5) * 255; id.data[i + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 60);
  return t;
}

function foamTexture() {
  const S = 512; const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, S * 0.28, S / 2, S / 2, S * 0.5);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(0.55, 'rgba(255,255,255,0.0)');
  gr.addColorStop(1, 'rgba(255,255,255,0.0)');
  // square foam: draw concentric rounded rects
  g.clearRect(0, 0, S, S);
  for (let k = 0; k < 60; k++) {
    const a = k / 60; g.strokeStyle = `rgba(255,255,255,${(1 - a) * 0.32})`; g.lineWidth = 4;
    const m = S * 0.25 - a * S * 0.2 + 2;
    g.strokeRect(m, m, S - m * 2, S - m * 2);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ------------------------------------------------------------------ init
export function initGfx(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  gfx.renderer = renderer;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xbfd9ee, 380, 1100);
  gfx.scene = scene;

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 4000);
  camera.position.set(120, 140, 160);
  gfx.camera = camera;

  // environment for reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  gfx.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = gfx.envMap;

  // lights
  gfx.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x7a8a5a, 0.9);
  scene.add(gfx.hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera; sc.left = -130; sc.right = 130; sc.top = 130; sc.bottom = -130; sc.near = 1; sc.far = 700;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.35;
  scene.add(sun); scene.add(sun.target);
  gfx.sun = sun;
  const moon = new THREE.DirectionalLight(0x7f9bff, 0.0);
  scene.add(moon); gfx.moon = moon;

  // sky dome
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: COL(0x2f78d0) }, horizon: { value: COL(0xbfd9ee) }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunCol: { value: COL(0xfff1d6) }, night: { value: 0 },
    },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `varying vec3 vD; uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform float night;
      void main(){ float h = clamp(vD.y,0.0,1.0); vec3 c = mix(horizon, top, pow(h,0.55));
        float s = max(dot(normalize(vD), normalize(sunDir)),0.0);
        c += sunCol * (pow(s,900.0)*2.0 + pow(s,12.0)*0.22) * (1.0-night);
        if (vD.y < 0.0) c = mix(horizon, horizon*0.85, clamp(-vD.y*4.0,0.0,1.0));
        gl_FragColor = vec4(c,1.0); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 16), skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  scene.add(sky); gfx.sky = sky;

  // stars
  const sp = []; const r = mulberry32(5);
  for (let i = 0; i < 700; i++) {
    const a = r() * Math.PI * 2, b = Math.acos(r() * 0.95 + 0.04);
    sp.push(Math.sin(b) * Math.cos(a) * 2300, Math.cos(b) * 2300, Math.sin(b) * Math.sin(a) * 2300);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  gfx.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 5, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  scene.add(gfx.stars);

  // clouds
  gfx.clouds = new THREE.Group();
  const cm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, fog: false, depthWrite: false });
  gfx.cloudMat = cm;
  const cr = mulberry32(21);
  for (let i = 0; i < 16; i++) {
    const cl = new THREE.Group();
    const n = 5 + Math.floor(cr() * 4);
    for (let k = 0; k < n; k++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), cm);
      const sz = 26 + cr() * 26; s.scale.set(sz * 1.5, sz * 0.55, sz);
      s.position.set((k - n / 2) * 34 + cr() * 16, cr() * 10, cr() * 22);
      cl.add(s);
    }
    const ang = cr() * Math.PI * 2, dist = 500 + cr() * 900;
    cl.position.set(Math.cos(ang) * dist, 260 + cr() * 120, Math.sin(ang) * dist);
    gfx.clouds.add(cl);
  }
  scene.add(gfx.clouds);

  // ---- materials
  const f = { res: facadeTexture('res', aniso), office: facadeTexture('office', aniso), brick: facadeTexture('brick', aniso) };
  const wall = (t, rough, metal) => new THREE.MeshStandardMaterial({
    map: t.map, emissiveMap: t.emi, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true,
    roughness: rough, metalness: metal, envMapIntensity: 0.35,
  });
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.4, ...o });
  gfx.mats = {
    res: wall(f.res, 0.88, 0.0),
    office: wall(f.office, 0.35, 0.25),
    brick: wall(f.brick, 0.92, 0.0),
    roof: std({ roughness: 0.82, side: THREE.DoubleSide }),
    plain: std({ roughness: 0.78 }),
    metal: std({ roughness: 0.35, metalness: 0.7, envMapIntensity: 0.9 }),
    glass: std({ roughness: 0.08, metalness: 0.3, envMapIntensity: 1.2 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }),
    leaf: std({ roughness: 0.9, flatShading: true }),
    water: std({ roughness: 0.1, metalness: 0.0, transparent: true, opacity: 0.85, envMapIntensity: 1.0 }),
  };
  gfx.mats.glow.userData.base = 1;
  gfx.tex.facade = f;

  // water
  const wn = waterNormal();
  gfx.waterNormal = wn;
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x2aa6c9, roughness: 0.12, metalness: 0.15, normalMap: wn, normalScale: new THREE.Vector2(0.35, 0.35),
      transparent: true, opacity: 0.93, envMapIntensity: 1.4,
    }));
  water.position.y = -1.4; water.receiveShadow = true;
  scene.add(water); gfx.water = water;

  const foam = new THREE.Mesh(
    new THREE.PlaneGeometry(MAP * T + 120, MAP * T + 120).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: foamTexture(), transparent: true, depthWrite: false, fog: true }));
  foam.position.y = -1.3; scene.add(foam); gfx.foam = foam;

  buildTerrain();
  setQuality(gfx.quality);

  window.addEventListener('resize', onResize);
  return gfx;
}

// ------------------------------------------------------------------ terrain
const TER_SEG = 2; // vertices per tile
const TER_EXTRA = 16; // tiles of beach beyond the map on each side
let terrainMesh, terrainGeo;
function hash2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (hash2(xi, yi) * (1 - u) + hash2(xi + 1, yi) * u) * (1 - v) + (hash2(xi, yi + 1) * (1 - u) + hash2(xi + 1, yi + 1) * u) * v;
}
export function terrainHeight(x, z) {
  // x,z world coords. flat inside map, beach falls off outside.
  const dx = Math.max(Math.abs(x) - HALF, 0), dz = Math.max(Math.abs(z) - HALF, 0);
  const d = Math.hypot(dx, dz) / T; // tiles beyond edge
  if (d <= 0) return 0;
  const n = vnoise(x * 0.05, z * 0.05);
  return -Math.pow(Math.min(d / 5, 1.6), 1.6) * 3.4 - d * 0.1 + n * 0.8 * Math.min(d, 1);
}
const lockedTint = new THREE.Color(0x4f7a3a), grassA = new THREE.Color(0x7ec850), grassB = new THREE.Color(0x6bb544), sand = new THREE.Color(0xe8d8a2), wet = new THREE.Color(0xb8a878);
export function buildTerrain() {
  const size = (MAP + TER_EXTRA * 2) * T;
  const segs = (MAP + TER_EXTRA * 2) * TER_SEG;
  terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs).rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, terrainHeight(pos.getX(i), pos.getZ(i)));
  terrainGeo.computeVertexNormals();
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
  terrainMesh = new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.2 }));
  terrainMesh.receiveShadow = true;
  gfx.scene.add(terrainMesh);
  gfx.terrain = terrainMesh;
  paintTerrain(() => true);
}
// isUnlocked(px,pz) -> bool for parcels
export function paintTerrain(isUnlocked) {
  const pos = terrainGeo.attributes.position, col = terrainGeo.attributes.color;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i);
    const n = vnoise(x * 0.09, z * 0.09) * 0.6 + vnoise(x * 0.4, z * 0.4) * 0.4;
    c.copy(grassA).lerp(grassB, n);
    const inside = Math.abs(x) <= HALF && Math.abs(z) <= HALF;
    if (inside) {
      const tx = Math.min(MAP - 1, Math.max(0, Math.floor((x + HALF) / T))), tz = Math.min(MAP - 1, Math.max(0, Math.floor((z + HALF) / T)));
      if (!isUnlocked(Math.floor(tx / PARCEL), Math.floor(tz / PARCEL))) c.lerp(lockedTint, 0.55);
    } else {
      const dx = Math.max(Math.abs(x) - HALF, 0), dz = Math.max(Math.abs(z) - HALF, 0);
      const d = Math.hypot(dx, dz) / T;
      c.lerp(sand, Math.min(1, d / 1.5));
      if (y < -0.9) c.lerp(wet, Math.min(1, (-0.9 - y) / 1.2));
    }
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}

// ------------------------------------------------------------------ time of day
const KEYS = [
  // t, skyTop, horizon, sunColor, sunInt, hemiInt, fog
  { t: 0.00, top: 0x07102a, hor: 0x16213f, sun: 0x6b86ff, si: 0.0, hi: 0.35, fog: 0x16213f },
  { t: 0.20, top: 0x1b2a55, hor: 0x5a4a6a, sun: 0xff8a4a, si: 0.2, hi: 0.45, fog: 0x4a3f5f },
  { t: 0.27, top: 0x4a74c0, hor: 0xf4b185, sun: 0xffa75a, si: 1.6, hi: 0.7, fog: 0xe8bfa0 },
  { t: 0.38, top: 0x2f78d0, hor: 0xbfd9ee, sun: 0xfff1d6, si: 2.5, hi: 0.95, fog: 0xbfd9ee },
  { t: 0.62, top: 0x2f78d0, hor: 0xbfd9ee, sun: 0xfff1d6, si: 2.5, hi: 0.95, fog: 0xbfd9ee },
  { t: 0.73, top: 0x4a5fa8, hor: 0xf29a62, sun: 0xff8f4a, si: 1.6, hi: 0.7, fog: 0xe8a77c },
  { t: 0.80, top: 0x1b2a55, hor: 0x5a4a6a, sun: 0xff6a3a, si: 0.2, hi: 0.45, fog: 0x4a3f5f },
  { t: 1.00, top: 0x07102a, hor: 0x16213f, sun: 0x6b86ff, si: 0.0, hi: 0.35, fog: 0x16213f },
];
const tmpA = new THREE.Color(), tmpB = new THREE.Color();
function lerpCol(out, a, b, k) { tmpA.set(a); tmpB.set(b); return out.copy(tmpA).lerp(tmpB, k); }
export function applyTime(t, center) {
  t = ((t % 1) + 1) % 1; gfx.timeOfDay = t;
  let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  const a = KEYS[i], b = KEYS[i + 1], k = (t - a.t) / (b.t - a.t);
  const u = gfx.sky.material.uniforms;
  lerpCol(u.top.value, a.top, b.top, k); lerpCol(u.horizon.value, a.hor, b.hor, k);
  lerpCol(u.sunCol.value, a.sun, b.sun, k);
  gfx.scene.fog.color.copy(u.horizon.value);
  const sunI = a.si + (b.si - a.si) * k;
  const ang = (t - 0.25) * Math.PI * 2; // 0.25 sunrise, .5 noon
  const el = Math.sin(ang), az = Math.cos(ang);
  const dir = new THREE.Vector3(az * 0.8, Math.max(el, -0.2) * 1.0 + 0.0, 0.55).normalize();
  if (el < 0.05) dir.y = Math.max(0.12, el + 0.12);
  dir.normalize();
  u.sunDir.value.set(az * 0.8, el, 0.55).normalize();
  const c = center || new THREE.Vector3();
  gfx.sun.position.copy(c).addScaledVector(dir, 320);
  gfx.sun.target.position.copy(c);
  gfx.sun.color.copy(u.sunCol.value); gfx.sun.intensity = sunI;
  const night = THREE.MathUtils.clamp(0.55 - el * 3.2, 0, 1);
  gfx.night = night; u.night.value = night;
  gfx.hemi.intensity = a.hi + (b.hi - a.hi) * k;
  gfx.hemi.color.setHex(night > 0.5 ? 0x4a5f9a : 0xcfe6ff);
  gfx.moon.position.copy(c).add(new THREE.Vector3(-120, 220, -80)); gfx.moon.target.position.copy(c);
  gfx.moon.intensity = night * 0.55;
  gfx.stars.material.opacity = Math.max(0, night * 1.2 - 0.2);
  gfx.cloudMat.color.setHex(night > 0.5 ? 0x3a456b : 0xffffff);
  gfx.cloudMat.opacity = 0.9 - night * 0.4;
  gfx.mats.res.emissiveIntensity = night * 1.15;
  gfx.mats.brick.emissiveIntensity = night * 1.15;
  gfx.mats.office.emissiveIntensity = night * 0.9;
  gfx.mats.glow.color.setScalar(0.25 + night * 1.2);
  gfx.renderer.toneMappingExposure = 1.05 - night * 0.15;
  if (gfx.bloom) gfx.bloom.strength = 0.18 + night * 0.5;
  gfx.water.material.color.setHex(night > 0.5 ? 0x153a55 : 0x2aa6c9);
}

// ------------------------------------------------------------------ quality / resize
export function setQuality(q) {
  gfx.quality = q;
  const r = gfx.renderer;
  const hi = q === 'high', mid = q === 'medium';
  r.shadowMap.enabled = q !== 'low';
  gfx.sun.castShadow = q !== 'low';
  gfx.sun.shadow.mapSize.set(hi ? 4096 : 2048, hi ? 4096 : 2048);
  if (gfx.sun.shadow.map) { gfx.sun.shadow.map.dispose(); gfx.sun.shadow.map = null; }
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, hi ? 2 : mid ? 1.5 : 1));
  if (hi) {
    if (!gfx.composer) {
      const size = r.getSize(new THREE.Vector2());
      const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
      const comp = new EffectComposer(r, rt);
      comp.addPass(new RenderPass(gfx.scene, gfx.camera));
      gfx.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.2, 0.7, 0.92);
      comp.addPass(gfx.bloom);
      comp.addPass(new OutputPass());
      gfx.composer = comp;
    }
    gfx.useComposer = true;
  } else gfx.useComposer = false;
  onResize();
  gfx.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
}
function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  gfx.camera.aspect = w / h; gfx.camera.updateProjectionMatrix();
  gfx.renderer.setSize(w, h);
  if (gfx.composer) { gfx.composer.setPixelRatio(gfx.renderer.getPixelRatio()); gfx.composer.setSize(w, h); }
}
export function render() {
  if (gfx.useComposer) gfx.composer.render(); else gfx.renderer.render(gfx.scene, gfx.camera);
}
export function animateWorld(dt, camPos) {
  gfx.waterNormal.offset.x += dt * 0.004; gfx.waterNormal.offset.y += dt * 0.0025;
  for (const c of gfx.clouds.children) { c.position.x += dt * 2.2; if (c.position.x > 1500) c.position.x = -1500; }
  if (camPos) gfx.sky.position.copy(camPos);
}
