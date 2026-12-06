// Offscreen renderer that makes little preview pictures of buildings and characters.
import * as THREE from 'three';
import { gfx } from './gfx.js';
import { buildModel } from './buildings.js';
import { makeHuman } from './models.js';

let r, scene, cam, key;
const cache = {};
function init() {
  if (r) return;
  r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(160, 160, false); r.setPixelRatio(1);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; r.toneMappingExposure = 1.1;
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdcecff, 0x8a9a6a, 1.6));
  key = new THREE.DirectionalLight(0xfff0d8, 2.6); key.position.set(60, 90, 50); scene.add(key);
  cam = new THREE.PerspectiveCamera(30, 1, 0.1, 1000);
}
function shoot(obj, dir, fit = 1) {
  init();
  scene.add(obj);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const rad = Math.max(sz.x, sz.z * 0.9, sz.y * 1.05) * 0.62 * fit;
  const dist = rad / Math.tan((cam.fov * Math.PI) / 360);
  cam.position.copy(c).addScaledVector(dir.clone().normalize(), dist);
  cam.lookAt(c);
  r.setClearColor(0x000000, 0); r.render(scene, cam);
  scene.remove(obj);
  return r.domElement.toDataURL('image/png');
}
export function thumb(typeId, lvl = 1) {
  const k = typeId + ':' + lvl;
  if (cache[k]) return cache[k];
  const saveNight = gfx.mats.res.emissiveIntensity;
  const m = buildModel(typeId, { lvl, seed: 11 });
  const url = shoot(m.group, new THREE.Vector3(1, 0.95, 1.25), 1.0);
  m.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  cache[k] = url; return url;
}
export function portrait(ch) {
  const k = 'ch:' + ch.id;
  if (cache[k]) return cache[k];
  const h = makeHuman(ch);
  const url = shootChar(h);
  cache[k] = url; return url;
}
function shootChar(h) {
  init();
  scene.add(h);
  const prevFov = cam.fov; cam.fov = 28; cam.updateProjectionMatrix();
  cam.position.set(1.3, 1.5, 4.1); cam.lookAt(0, 1.0, 0);
  r.setClearColor(0x000000, 0); r.render(scene, cam);
  scene.remove(h); cam.fov = prevFov; cam.updateProjectionMatrix();
  return r.domElement.toDataURL('image/png');
}
