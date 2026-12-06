// Procedural building models for every catalog entry.
import * as THREE from 'three';
import { Parts, FLOOR, mat4, signMaterial, clockMaterial, addTree, addBush, addLamp, addBench, addFence, makeCar } from './models.js';
import { T, CATALOG, RAW } from './data.js';
import { mulberry32, pick } from './util.js';
import { heroFor } from './hero.js';

const WALLS_RES = [0xf4e9d4, 0xeed2a4, 0xe9c1a6, 0xd3e0ec, 0xe7d8ec, 0xd8ebd3, 0xf7e2ae];
const WALLS_BRICK = [0xd9917a, 0xcb7c60, 0xc2725a, 0xdca483];
const ROOFS = [0xb5483a, 0x7a4a3a, 0x41607e, 0x5c6b5a, 0x8a3f4a];
const LAWN = 0x86cf5a, PAVE = 0xc2bfb6, CONC = 0xa9a8a2;
const TRIM = 0xfbfaf5;

const lot = (P, W, D, color = LAWN) => P.box('plain', [W - 0.5, 0.2, D - 0.5], [0, 0, 0], color);
const uo = (rng) => Math.floor(rng() * 4) / 4;

function door(P, x, z, color, y = 0.2) {
  P.box('plain', [2.2, 2.9, 0.12], [x, y, z + 0.03], TRIM);
  P.box('plain', [1.5, 2.45, 0.16], [x, y, z + 0.06], color);
  P.sph('metal', 0.07, [x + 0.45, y + 1.2, z + 0.16], 0xd8c070, [1, 1, 1], 0);
  P.box('plain', [2.7, 0.12, 1.2], [x, y + 3.0, z + 0.6], TRIM);
  P.box('plain', [0.1, 3.0, 0.1], [x - 1.2, y, z + 1.1], TRIM); P.box('plain', [0.1, 3.0, 0.1], [x + 1.2, y, z + 1.1], TRIM);
  P.box('plain', [2.4, 0.12, 1.4], [x, 0.2, z + 0.9], 0xd9d3c4);
}
function roofDetails(P, w, d, y, rng, color = 0x8e8e88, tank = false) {
  P.box('roof', [w + 0.3, 0.35, d + 0.3], [0, y, 0], color);
  const pw = 0.25, ph = 0.7;
  P.box('roof', [w + 0.3, ph, pw], [0, y + 0.35, d / 2 + 0.05], 0xdad7cf); P.box('roof', [w + 0.3, ph, pw], [0, y + 0.35, -d / 2 - 0.05], 0xdad7cf);
  P.box('roof', [pw, ph, d + 0.3], [w / 2 + 0.05, y + 0.35, 0], 0xdad7cf); P.box('roof', [pw, ph, d + 0.3], [-w / 2 - 0.05, y + 0.35, 0], 0xdad7cf);
  const n = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const x = (rng() - 0.5) * (w - 2), z = (rng() - 0.5) * (d - 2);
    P.box('metal', [1.1, 0.7, 1.1], [x, y + 0.35, z], 0xc6cbd1); P.cyl('metal', [0.35, 0.35, 0.12], [x, y + 1.05, z], 0x6b7178, 10);
  }
  if (tank) {
    const x = w / 2 - 1.6, z = -d / 2 + 1.6;
    for (const sx of [-0.6, 0.6]) for (const sz of [-0.6, 0.6]) P.box('plain', [0.12, 1.2, 0.12], [x + sx, y + 0.35, z + sz], 0x5a4632);
    P.cyl('plain', [1.0, 1.0, 1.6], [x, y + 1.55, z], 0x9b6a45, 12); P.cone('roof', [1.1, 0.7], [x, y + 3.15, z], 0x5a4632, 12);
  }
}
function balcony(P, x, y, z, w = 2.4) {
  P.box('plain', [w, 0.18, 1.1], [x, y, z], 0xe6e2da);
  P.box('glass', [w, 0.85, 0.06], [x, y + 0.18, z + 0.52], 0x9fc3da);
  P.box('plain', [0.06, 0.85, 1.0], [x - w / 2, y + 0.18, z], 0xe6e2da); P.box('plain', [0.06, 0.85, 1.0], [x + w / 2, y + 0.18, z], 0xe6e2da);
}
function chimney(P, x, y, z, color = 0xa5553f) {
  P.box('plain', [0.9, 2.6, 0.9], [x, y, z], color); P.box('plain', [1.15, 0.2, 1.15], [x, y + 2.6, z], 0x6e6a64);
}

// -------------------------------------------------------------------- houses
function house(P, rng, lv) {
  const W = 12, D = 12;
  const wallC = pick(rng, lv >= 4 && lv <= 5 ? WALLS_BRICK : WALLS_RES), roofC = pick(rng, ROOFS);
  const doorC = pick(rng, [0x8a3b2b, 0x2f5d7a, 0x3c7a4a, 0x5a3a2a, 0xd9a027]);
  const y0 = 0.2;
  const out = { bubbleY: 8 };
  if (lv <= 3) lot(P, W, D, LAWN); else lot(P, W, D, lv >= 6 ? CONC : 0x93c46e);
  const frontWalk = (x, from, to) => P.box('plain', [1.6, 0.22, Math.abs(to - from)], [x, 0, (from + to) / 2], 0xd9d3c4);

  if (lv === 1) {
    const w = 9, d = 6, h = FLOOR, z0 = -1.5;
    P.facade('res', [w, h, d], [0, y0, z0], wallC, uo(rng));
    P.gable('roof', w, d, 2.7, 0.7, [0, y0 + h, z0], roofC, true);
    door(P, 0, z0 + d / 2, doorC);
    chimney(P, 2.8, y0 + h - 0.3, z0 - 1.2);
    frontWalk(0, z0 + d / 2 + 1.5, 6);
    addFence(P, -5.6, 5.4, -1.2, 5.4); addFence(P, 1.2, 5.4, 5.6, 5.4);
    addBush(P, -2.4, z0 + d / 2 + 0.7, 1, 0x4f9d3d); addBush(P, 2.4, z0 + d / 2 + 0.7, 1, 0xe36c9a);
    addTree(P, -4.2, -4.6, 1.0, rng); addTree(P, 4.6, 3.2, 0.8, rng);
    out.bubbleY = 7;
  } else if (lv === 2) {
    const w = 9, d = 9, h = FLOOR * 2, z0 = -1;
    P.facade('res', [w, h, d], [0, y0, z0], wallC, uo(rng));
    P.gable('roof', w, d, 3.4, 0.8, [0, y0 + h, z0], roofC, true);
    door(P, 0, z0 + d / 2, doorC);
    chimney(P, -2.6, y0 + h - 0.5, z0 - 1.5);
    P.box('plain', [3.2, FLOOR, 3], [-6.6 + 0.2, y0, z0 - 0.5 + 1], 0xd7d3cb); // garage block
    P.box('roof', [3.5, 0.3, 3.3], [-4.9, y0 + FLOOR, z0 + 0.5], roofC);
    frontWalk(0, z0 + d / 2 + 1.5, 6);
    addFence(P, -5.8, 5.6, -1.4, 5.6); addFence(P, 1.4, 5.6, 5.8, 5.6);
    addTree(P, 4.8, 4.4, 1.0, rng); addTree(P, -5.2, -5.2, 1.1, rng); addBush(P, -2.6, z0 + d / 2 + 0.7, 1.1); addBush(P, 2.6, z0 + d / 2 + 0.7, 1.1, 0xe36c9a);
    out.bubbleY = 9;
  } else if (lv === 3) {
    // villa: tall main block + low wing
    P.facade('res', [6, FLOOR * 2, 9], [-3, y0, -1.5], wallC, uo(rng));
    P.hip('roof', 6, 9, 3.4, 0.8, [-3, y0 + FLOOR * 2, -1.5], roofC);
    P.facade('res', [6, FLOOR, 6], [3, y0, -3], wallC, uo(rng));
    P.gable('roof', 6, 6, 2.4, 0.6, [3, y0 + FLOOR, -3], roofC, false);
    door(P, 3, 0, doorC);
    P.box('plain', [4.4, 0.2, 1.4], [-3, y0 + FLOOR, 3.2], TRIM); P.box('glass', [4.2, 0.8, 0.06], [-3, y0 + FLOOR + 0.2, 3.85], 0xa9cde3);
    chimney(P, -5.2, y0 + FLOOR * 2 - 0.4, -4.6);
    frontWalk(3, 1.5, 6);
    addFence(P, -5.8, 5.7, 1.2, 5.7); addFence(P, 4.8, 5.7, 5.8, 5.7);
    addTree(P, -5, 4.3, 1.1, rng); addTree(P, 5, -5, 1.0, rng); addBush(P, 0.6, 1.8, 1); addBush(P, 5.2, 0.4, 0.9, 0xe36c9a);
    out.bubbleY = 10;
  } else if (lv === 4) {
    const w = 9, d = 9, h = FLOOR * 3;
    P.facade('brick', [w, h, d], [0, y0, -1], wallC, uo(rng));
    roofDetails(P, w, d - 0, y0 + h, rng, 0x8e8e88);
    P.box('roof', [w + 0.7, 0.3, d + 0.7], [0, y0 + h - 0.05, -1 + 0], 0xe9e4d8); // cornice
    door(P, 0, 3.5, doorC);
    P.box('plain', [w, 0.4, 1.2], [0, y0, 4.1], 0xd9d3c4); // stoop
    balcony(P, 0, y0 + FLOOR + 0.2, 3.6, 3.0);
    addTree(P, -5, 5, 0.9, rng); addTree(P, 5, 5, 0.9, rng); addTree(P, 5.2, -5, 1.0, rng); addBush(P, -3, 5, 1);
    addLamp(P, -5.2, 5.4, 4); out.bubbleY = 14;
  } else if (lv === 5) {
    const w = 12, d = 9, h = FLOOR * 4;
    P.facade('brick', [w, h, d], [0, y0, -1.5], wallC, uo(rng));
    roofDetails(P, w, d, y0 + h, rng, 0x8e8e88, true);
    P.box('roof', [w + 0.7, 0.3, d + 0.7], [0, y0 + h - 0.05, -1.5], 0xe9e4d8);
    door(P, 1.5, 3, doorC);
    for (let f = 1; f < 4; f++) for (const bx of [-4.5, 4.5]) balcony(P, bx, y0 + f * FLOOR + 0.3, 3.1, 2.4);
    P.box('plain', [3.0, 0.14, 1.4], [-4.5, y0 + 3.3, 3.8], 0xd24a3a); // shop awning
    addTree(P, -5.4, 5.2, 1.0, rng); addTree(P, 5.4, 5.2, 1.0, rng); addLamp(P, 0, 5.4, 4.6);
    out.bubbleY = 18;
  } else if (lv === 6) {
    const w = 9, d = 9, h = FLOOR * 6;
    P.box('plain', [12, FLOOR, 11], [0, y0, 0], 0xd9d4c8);
    P.box('glass', [11, 2.3, 0.1], [0, y0 + 0.5, 5.52], 0x7fa6c4);
    P.facade('res', [w, h, d], [0, y0 + FLOOR, -0.5], 0xdfe3e6, uo(rng));
    roofDetails(P, w, d, y0 + FLOOR + h, rng, 0x8e8e88, true);
    P.box('roof', [12.4, 0.3, 11.4], [0, y0 + FLOOR - 0.05, 0], 0xf0eee8);
    door(P, 0, 5.5, doorC);
    addTree(P, -5.4, 5.5, 1.0, rng); addTree(P, 5.4, 5.5, 1.0, rng); addLamp(P, 3.5, 5.6, 4.6);
    out.bubbleY = 28;
  } else if (lv === 7) {
    P.box('plain', [12, FLOOR, 12], [0, y0, 0], 0xcfd3d8);
    P.box('glass', [11, 2.3, 0.1], [0, y0 + 0.5, 6.02], 0x6f9fc6);
    P.facade('office', [9, FLOOR * 9, 9], [0, y0 + FLOOR, 0], 0xe4ebf2, uo(rng));
    P.box('roof', [9.4, 0.4, 9.4], [0, y0 + FLOOR * 10, 0], 0x7c8691);
    P.facade('office', [6, FLOOR * 2, 6], [0, y0 + FLOOR * 10 + 0.4, 0], 0xe4ebf2, uo(rng));
    P.box('roof', [6.4, 0.4, 6.4], [0, y0 + FLOOR * 12 + 0.4, 0], 0x7c8691);
    P.cyl('metal', [0.1, 0.18, 7], [0, y0 + FLOOR * 12 + 0.8, 0], 0xcfd5dc, 6);
    P.sph('glow', 0.25, [0, y0 + FLOOR * 12 + 7.8, 0], 0xff3b3b, [1, 1, 1], 0);
    door(P, 0, 6, 0x333b45); addTree(P, -5.5, 5.6, 0.9, rng); addTree(P, 5.5, 5.6, 0.9, rng);
    out.bubbleY = 46;
  } else {
    P.box('plain', [12, FLOOR * 1.5, 12], [0, y0, 0], 0xcfd3d8);
    P.box('glass', [11, 3.0, 0.1], [0, y0 + 0.7, 6.02], 0x6f9fc6);
    P.facade('office', [9, FLOOR * 13, 9], [0, y0 + FLOOR * 1.5, 0], 0xcfe0ef, uo(rng));
    P.box('roof', [9.4, 0.4, 9.4], [0, y0 + FLOOR * 14.5, 0], 0x6c7782);
    P.facade('office', [6.6, FLOOR * 3, 6.6], [0, y0 + FLOOR * 14.5 + 0.4, 0], 0xcfe0ef, uo(rng));
    P.cone('metal', [3.6, 6], [0, y0 + FLOOR * 17.5 + 0.4, 0], 0xb7c4d2, 4);
    P.cyl('metal', [0.06, 0.12, 9], [0, y0 + FLOOR * 17.5 + 6, 0], 0xcfd5dc, 6);
    P.sph('glow', 0.3, [0, y0 + FLOOR * 17.5 + 15, 0], 0xff3b3b, [1, 1, 1], 0);
    door(P, 0, 6, 0x333b45); addTree(P, -5.5, 5.7, 0.9, rng); addTree(P, 5.5, 5.7, 0.9, rng);
    out.bubbleY = 66;
  }
  return out;
}

// -------------------------------------------------------------------- factories
function factory(P, rng, def) {
  const raw = def.makes, rc = new THREE.Color(RAW[raw].c).getHex();
  const W = 18, D = 18, out = { bubbleY: 12, smoke: [] };
  lot(P, W, D, 0x9c9b95);
  // main shed (back)
  P.box('plain', [13, 5.2, 8], [-1.8, 0.2, -4.5], 0xdcdfe2);
  P.box('plain', [13.04, 0.9, 8.04], [-1.8, 3.8, -4.5], rc);
  for (let i = 0; i < 3; i++) {
    P.gable('roof', 13, 8 / 3, 1.6, 0.0, [-1.8, 5.4, -4.5 - 8 / 2 + (i + 0.5) * (8 / 3)], 0x707880, true);
  }
  for (let i = 0; i < 3; i++) P.box('plain', [2.8, 3.2, 0.12], [-5.3 + i * 3.7, 0.2, -0.45], 0x6c7480);
  for (let i = 0; i < 5; i++) P.box('glass', [1.8, 0.7, 0.1], [-6.6 + i * 2.8, 3.1, -0.46], 0x8fb8d8);
  // yard stuff
  for (let i = 0; i < 4; i++) P.box('plain', [1.4, 1.1, 1.4], [5.5 + (i % 2) * 1.6, 0.2 + Math.floor(i / 2) * 1.1, 5.5 - (i % 2) * 0.4], rc);
  P.box('plain', [1.5, 0.3, 4], [-6, 0.2, 5], 0xeadfca); // pallet
  P.box('plain', [3, 0.18, 6], [-6.5, 0.2, 5], 0xb7b4ac);
  // chimney
  const chim = (x, z, h = 12) => {
    P.cyl('plain', [0.9, 1.3, h], [x, 0.2, z], 0xb2552f, 10);
    P.cyl('plain', [1.0, 1.0, 0.8], [x, h - 2, z], 0xf0f0f0, 10);
    P.cyl('plain', [1.0, 1.0, 0.7], [x, h - 5, z], 0xf0f0f0, 10);
    out.smoke.push([x, h + 0.4, z, 1]);
  };
  const ex = {
    metal() { chim(6, -6.5, 13); P.box('plain', [0.5, 8, 0.5], [-7.5, 0.2, 3], 0xf2b23a); P.box('plain', [0.5, 8, 0.5], [-1.5, 0.2, 3], 0xf2b23a); P.box('plain', [6.5, 0.6, 0.6], [-4.5, 8, 3], 0xf2b23a); P.cyl('metal', [0.05, 0.05, 3.5], [-4.5, 4.5, 3], 0x333, 6); P.box('metal', [0.7, 0.5, 0.7], [-4.5, 4, 3], 0xaaaaaa); for (let i = 0; i < 4; i++) P.cyl('metal', [0.35, 0.35, 5], [3 + i * 0.8, 0.5, 6.5], 0x9aa8b8, 8); P.box('glow', [1.4, 0.8, 0.1], [4, 1.2, -0.46], 0xff7a2a); },
    wood() { chim(6.5, -7); for (let i = 0; i < 12; i++) P.tube('plain', [0.55, 6], [-7.5 + (i % 4) * 1.15, 0.8 + Math.floor(i / 4) * 0.95, 5.5], 0x9a6a3a - (i % 3) * 0x050505, 0, Math.PI / 2, 8); for (let i = 0; i < 6; i++) P.box('plain', [3.6, 0.25, 1.4], [4.5, 0.2 + i * 0.27, 6], 0xd8b078); P.cyl('metal', [1.2, 1.2, 0.2], [-0.5, 5.2, 0.4], 0xcdd3d9, 14); },
    minerals() { for (let i = 0; i < 7; i++) P.cone('plain', [1.1 + rng() * 0.8, 2 + rng() * 3], [-6 + rng() * 6, 0.2, 3.5 + rng() * 4], 0x9a8f80, 6); for (let i = 0; i < 7; i++) P.cone('plain', [0.35, 1.6 + rng() * 1.2], [3 + rng() * 4, 0.2, 3 + rng() * 4], 0xb28be8, 5); P._add('plain', new THREE.BoxGeometry(1.6, 0.4, 9), 0x3a3a3a, mat4([5.8, 3.3, -1], 0, [1, 1, 1], 0.5)); chim(7, -7, 10); },
    plastic() { chim(6.5, -7, 12); for (let i = 0; i < 3; i++) P.cyl('plain', [1.9, 1.9, 5], [-6 + i * 4.2, 0.2, 5.5], i === 1 ? 0xe8584b : 0xf2f2f2, 16); for (let i = 0; i < 3; i++) P.cone('plain', [1.9, 0.9], [-6 + i * 4.2, 5.2, 5.5], 0xcfd3d8, 16); P.box('metal', [14, 0.35, 0.35], [-2, 3, 2.8], 0x777f88); },
    seeds() { P.box('plain', [8, 4.4, 7], [-4.2, 0.2, -4.5], 0xb84a38); P.gable('roof', 8, 7, 3, 0.5, [-4.2, 4.6, -4.5], 0x5a4a44, true); P.cyl('plain', [1.5, 1.5, 9], [5.5, 0.2, -5], 0xe9e4d4, 14); P.sph('plain', 1.5, [5.5, 9.2, -5], 0x9aa3ad, [1, 0.7, 1], 1); for (let r = 0; r < 5; r++) P.box('plain', [9, 0.35, 0.7], [-3.5, 0.2, 2.4 + r * 1.15], 0x58b24a); out.smoke.length = 0; },
    textiles() { chim(7, -7.5, 11); const cols = [0xe58bc4, 0x6aa8e5, 0xf2c230, 0x8bd16a]; for (let i = 0; i < 8; i++) P.tube('plain', [0.65, 2.4], [-7 + (i % 4) * 1.5, 0.9 + Math.floor(i / 4) * 1.3, 5.5], cols[i % 4], Math.PI / 2, 0, 12); P.box('plain', [3, 0.2, 7], [5.5, 0.2, 4.5], 0xd8d0c0); },
    sugar() { chim(7, -7.5, 10); for (let i = 0; i < 2; i++) { P.cyl('plain', [1.6, 1.6, 10], [-6 + i * 4, 0.2, 5], 0xffffff, 16); P.cyl('plain', [1.62, 1.62, 1.4], [-6 + i * 4, 6.2, 5], 0xf4a3c7, 16); P.sph('plain', 1.6, [-6 + i * 4, 10.2, 5], 0xf4a3c7, [1, 0.7, 1], 1); } P.box('plain', [3, 2.4, 3], [4.5, 0.2, 5], 0xfff4f8); },
    glass() { P.facade('office', [7, 5.2, 4], [5.3, 0.2, -2], 0xbfeaff, 0.25); P.cyl('plain', [1.2, 1.2, 6], [-6, 0.2, 5], 0xd8d3c8, 14); P.sph('glow', 0.9, [-6, 4, 5.9], 0xff9a3a, [1, 1, 0.2], 0); chim(-7.5, -7.5, 12); for (let i = 0; i < 4; i++) P.box('glass', [2, 2.6, 0.2], [2 + i * 1.5, 0.2, 5 + i * 0.1], 0xbfeaff); },
    chemicals() { chim(7, -7.5, 13); for (let i = 0; i < 3; i++) { P.sph('metal', 1.8, [-5.5 + i * 3.6, 3.2, 5.5], 0xcfd5dc, [1, 1, 1], 2); for (const s of [-1, 1]) P.box('metal', [0.25, 2, 0.25], [-5.5 + i * 3.6 + s * 1.1, 0.2, 5.5], 0x777f88); } P.box('glow', [1.2, 0.6, 0.1], [4, 1.2, -0.46], 0x4cff8a); P.box('metal', [14, 0.3, 0.3], [-2, 5.5, 3], 0x777f88); },
    feed() { for (let i = 0; i < 3; i++) { P.cyl('plain', [1.3, 1.3, 8], [-6 + i * 3.4, 0.2, 5.5], 0xd8c58a, 14); P.cone('roof', [1.4, 1.1], [-6 + i * 3.4, 8.2, 5.5], 0x8d8272, 14); } for (let i = 0; i < 5; i++) P.tube('plain', [0.8, 1.2], [4 + (i % 3) * 1.8, 0.8 + Math.floor(i / 3) * 1.4, 5.5], 0xe5c14a, Math.PI / 2, 0, 12); },
  };
  (ex[raw] || ex.metal)();
  // sign
  P.extra(signBoard(def.n, '#2b3340', '#fff', [8, 2, 0.2], [-1.8, 7.0, -0.3]));
  return out;
}

function signBoard(text, bg, fg, [w, h, d], [x, y, z]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [
    new THREE.MeshStandardMaterial({ color: 0x333 }), new THREE.MeshStandardMaterial({ color: 0x333 }),
    new THREE.MeshStandardMaterial({ color: 0x333 }), new THREE.MeshStandardMaterial({ color: 0x333 }),
    signMaterial(text, bg, fg), new THREE.MeshStandardMaterial({ color: 0x333 })]);
  m.position.set(x, y, z); m.castShadow = true; return m;
}

// -------------------------------------------------------------------- stores
const STORE_STYLE = {
  bsup: { c: 0xe8a23c, s: '#d97a1a', a: 0xe8782a }, hard: { c: 0xc9503f, s: '#b53a2a', a: 0xd44a3a },
  farm: { c: 0x7cc267, s: '#3e8f2c', a: 0x4aa83a }, fash: { c: 0xf0a6c8, s: '#d6528e', a: 0xe0609e },
  furn: { c: 0xc89870, s: '#8a5a33', a: 0x9a6a3d }, appl: { c: 0x8fbfe8, s: '#2f6fb5', a: 0x3a82cf },
  donu: { c: 0xf6c9d8, s: '#e0489a', a: 0xe85aa8 },
};
function store(P, rng, def) {
  const st = STORE_STYLE[def.id] || { c: 0xe8e0cc, a: 0x3a8fd8, s: '#3a8fd8' }, W = 18, D = 12, out = { bubbleY: 10 };
  lot(P, W, D, PAVE);
  P.facade('res', [14, FLOOR * 2, 7], [0, 0.2, -2], st.c, uo(rng));
  P.box('plain', [14.2, 0.8, 7.2], [0, 0.2 + FLOOR * 2 - 0.8, -2], st.c); // top band covers windows
  roofDetails(P, 14, 7, 0.2 + FLOOR * 2, rng, 0x8e8e88);
  // shopfront glass + door
  P.box('glass', [11.5, 2.6, 0.15], [0, 0.4, 1.58], 0x8cc0e0);
  P.box('plain', [12, 0.3, 0.3], [0, 3.0, 1.62], TRIM);
  P.box('plain', [2, 2.8, 0.2], [0, 0.2, 1.62], 0x2f343c);
  // striped awning
  for (let i = 0; i < 8; i++) {
    const sx = -6.2 + i * 1.55;
    P._add('plain', new THREE.BoxGeometry(1.55, 0.12, 2.0), i % 2 ? 0xffffff : st.a, mat4([sx + 0.78, 3.4, 2.6], 0, [1, 1, 1], 0.28));
  }
  P.extra(signBoard(def.n.toUpperCase(), st.s, '#fff', [10, 1.6, 0.3], [0, 5.6, 1.75]));
  // street furniture
  addBench(P, -6.5, 4.8, 0); addLamp(P, 7.8, 4.8, 4.8); addTree(P, -8, 4.6, 0.8, rng); addTree(P, 8, -4.8, 0.9, rng);
  P.box('plain', [2.2, 0.2, 1.2], [5.2, 0.2, 4.7], 0xd9d3c4); P.cyl('plain', [0.5, 0.5, 0.5], [5.2, 0.4, 4.7], st.a, 10);
  return out;
}

// -------------------------------------------------------------------- services
function service(P, rng, def) {
  const W = def.w * T, D = def.d * T, out = { bubbleY: 12, extras: [] };
  lot(P, W, D, PAVE);
  if (def.svc === 'fire') {
    P.facade('brick', [10, FLOOR * 2, 7], [-0.5, 0.2, -2], 0xd05a4a, 0);
    roofDetails(P, 10, 7, 0.2 + FLOOR * 2, rng, 0xa8a49c);
    for (let i = 0; i < 3; i++) { P.box('plain', [2.6, 3.2, 0.2], [-3.5 + i * 3.1, 0.2, 1.55], 0xf4f4f4); for (let k = 0; k < 5; k++) P.box('plain', [2.6, 0.06, 0.05], [-3.5 + i * 3.1, 0.6 + k * 0.6, 1.68], 0xc9c9c9); }
    P.box('plain', [2.6, FLOOR * 3.5, 2.6], [5.2, 0.2, -3], 0xc84a3b); P.box('roof', [3, 0.4, 3], [5.2, 0.2 + FLOOR * 3.5, -3], 0x555); P.box('glass', [1.4, 1.2, 0.1], [5.2, 8.5, -1.65], 0x9fd0ee);
    P.extra(signBoard('FIRE DEPT', '#b1281c', '#fff', [6, 1.2, 0.25], [-0.5, 7.4, 1.6]));
    const tr = makeCar('truck', 0xd32f2f); tr.position.set(-2.5, 0, 4.2); tr.rotation.y = 0.0; tr.scale.setScalar(0.55); P.extra(tr);
  } else if (def.svc === 'police') {
    P.facade('res', [10, FLOOR * 2, 7], [0, 0.2, -2], 0xe3ebf6, 0.5);
    P.box('plain', [10.04, 0.8, 7.04], [0, 0.2 + FLOOR - 0.4, -2], 0x2a4f9e);
    roofDetails(P, 10, 7, 0.2 + FLOOR * 2, rng, 0x9aa3b0);
    door(P, 0, 1.5, 0x2a4f9e);
    P.box('glow', [0.6, 0.35, 0.5], [-0.5, 0.2 + FLOOR * 2 + 0.9, 0], 0xff3030); P.box('glow', [0.6, 0.35, 0.5], [0.5, 0.2 + FLOOR * 2 + 0.9, 0], 0x3060ff);
    P.extra(signBoard('POLICE', '#1f3f86', '#fff', [5, 1.1, 0.25], [0, 8.3, 1.6]));
    const car = makeCar('police', 0x2a4f9e); car.position.set(3.5, 0, 4.4); car.rotation.y = 0.2; P.extra(car);
  } else if (def.svc === 'health') {
    P.facade('res', [10, FLOOR * 3, 7], [0, 0.2, -2], 0xf4f7f8, 0.25);
    roofDetails(P, 10, 7, 0.2 + FLOOR * 3, rng, 0xb8bec4);
    door(P, 0, 1.5, 0x3a8fd0);
    P.box('plain', [2.6, 0.7, 0.2], [0, 7.8, 1.6], 0xd8332a); P.box('plain', [0.7, 2.6, 0.2], [0, 6.85, 1.6], 0xd8332a);
    P.cyl('plain', [2.2, 2.2, 0.15], [0, 0.2 + FLOOR * 3 + 0.4, -2], 0x555d66, 20); P.box('plain', [0.3, 0.05, 1.6], [0, 0.2 + FLOOR * 3 + 0.6, -2], 0xffffff); P.box('plain', [1.6, 0.05, 0.3], [0, 0.2 + FLOOR * 3 + 0.6, -2], 0xffffff);
    const amb = makeCar('van', 0xffffff); amb.position.set(-3.5, 0, 4.4); P.extra(amb);
    amb.traverse((o) => { if (o.isMesh) o.material = o.material; });
    out.bubbleY = 14;
  } else { // school
    P.facade('brick', [14, FLOOR * 2, 6], [0, 0.2, -2], 0xf0c75a, 0.25);
    roofDetails(P, 14, 6, 0.2 + FLOOR * 2, rng, 0xb8b0a0);
    P.box('plain', [3.6, FLOOR * 3, 3.2], [0, 0.2, 1.5], 0xe8bd48);
    P.gable('roof', 3.6, 3.2, 2, 0.4, [0, 0.2 + FLOOR * 3, 1.5], 0x8a3f4a, false);
    door(P, 0, 3.1, 0x2f5d7a);
    P.cyl('plain', [1.0, 1.0, 0.6], [0, 0.2 + FLOOR * 3 + 1.6, 1.5], 0xf7f1dc, 14).cyl('metal', [0.05, 0.05, 4.5], [7.5, 0.2, 5], 0xcfd5dc, 6);
    P.box('plain', [1.8, 1.1, 0.04], [8.4, 4.2, 5], 0xe0483a);
    P.extra(signBoard('SCHOOL', '#2f6fb5', '#fff', [5, 1.1, 0.25], [0, 0.2 + FLOOR * 3 - 0.3, 3.3]));
    // playground
    P.box('plain', [0.2, 2.2, 0.2], [-7, 0.2, 5], 0xd8332a); P.box('plain', [0.2, 2.2, 0.2], [-5, 0.2, 5], 0xd8332a); P.box('plain', [2.4, 0.15, 0.15], [-6, 2.3, 5], 0xd8332a);
    const bus = makeCar('van', 0xf5c518); bus.position.set(5.5, 0, 4.2); P.extra(bus);
    out.bubbleY = 16;
  }
  addTree(P, -W / 2 + 1.2, D / 2 - 1.2, 0.9, rng); addTree(P, W / 2 - 1.2, D / 2 - 1.2, 0.9, rng);
  return out;
}

// -------------------------------------------------------------------- utilities
function util(P, rng, def, id) {
  const W = def.w * T, D = def.d * T, out = { bubbleY: 10, spin: [], smoke: [] };
  const grass = id === 'wind' ? LAWN : CONC;
  lot(P, W, D, grass);
  if (id === 'wind') {
    P.cyl('metal', [0.35, 0.6, 20], [0, 0.2, 0], 0xf0f2f4, 12);
    P.box('metal', [1.1, 1.1, 2.2], [0, 20, 0.2], 0xe8ebee);
    const rotor = new THREE.Group(); rotor.position.set(0, 20.4, 1.4);
    const bl = new THREE.BoxGeometry(0.5, 8.5, 0.12).translate(0, 4.4, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xf8f8f8, roughness: 0.4 });
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(bl, mat); m.rotation.z = i * Math.PI * 2 / 3; m.castShadow = true; rotor.add(m); }
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), mat); rotor.add(hub);
    P.extra(rotor); out.spin.push({ obj: rotor, axis: 'z', speed: 1.4 });
    addBush(P, 2, 2, 1);
    out.bubbleY = 24;
  } else if (id === 'coal') {
    P.box('plain', [8, 6, 7], [-3, 0.2, -4], 0xb6b0a4); P.box('roof', [8.2, 0.4, 7.2], [-3, 6.2, -4], 0x6c6a64);
    for (const x of [4, 7.5]) { const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(3.0 + 0.9 * Math.pow(t - 0.45, 2) * 6 - 0.2, t * 12)); } P.geo('plain', new THREE.LatheGeometry(pts, 20), [x, 0.2, -5.5], 0xd9d6cf); }
    P.cyl('plain', [0.9, 1.2, 15], [-6.5, 0.2, -6], 0x8a4a38, 10); P.cyl('plain', [0.95, 0.95, 0.8], [-6.5, 12, -6], 0xeeeeee, 10); out.smoke.push([-6.5, 15.4, -6, 1.4], [5.5, 12.4, -5.5, 1.8]);
    for (let i = 0; i < 4; i++) P.sph('plain', 1.6 + rng(), [-5 + i * 2.6, 0.2, 5.5], 0x2b2b2e, [1.3, 0.8, 1.1], 1);
    P.box('metal', [10, 0.3, 0.3], [-1, 3.5, 2.5], 0x777f88); out.bubbleY = 16;
  } else if (id === 'solar') {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
      P._add('glass', new THREE.BoxGeometry(2.6, 0.12, 3.2), 0x23406b, mat4([-7 + c * 3.5, 1.6, -3.5 + r * 4.4], 0, [1, 1, 1], -0.5));
      P.box('metal', [0.15, 1.4, 0.15], [-7 + c * 3.5, 0.2, -3.5 + r * 4.4], 0x9aa3ad);
    }
    P.box('plain', [3, 2.4, 2.4], [7.5, 0.2, -5], 0xdfe3e6); out.bubbleY = 8;
  } else if (id === 'wtower') {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.box('metal', [0.3, 11, 0.3], [sx * 1.7, 0.2, sz * 1.7], 0x7f8a96);
    P.box('metal', [3.6, 0.2, 0.2], [0, 5, 1.7], 0x7f8a96); P.box('metal', [3.6, 0.2, 0.2], [0, 5, -1.7], 0x7f8a96);
    P.cyl('plain', [3.4, 3.4, 4], [0, 11, 0], 0x5aa9e6, 18); P.cone('roof', [3.6, 1.8], [0, 15, 0], 0x3a6f9e, 18);
    P.box('plain', [3, 2.4, 2.4], [-4, 0.2, 3], 0xdfe3e6); out.bubbleY = 20;
  } else if (id === 'wplant') {
    for (let i = 0; i < 2; i++) { P.cyl('plain', [4, 4, 2.6], [-4.5 + i * 8.5, 0.2, -4.5], 0xd8dde2, 24); P.cyl('plain', [3.7, 3.7, 0.1], [-4.5 + i * 8.5, 2.75, -4.5], 0x3aa6e0, 24); }
    P.box('plain', [8, 4.2, 5], [-2, 0.2, 5], 0xe6e9ec); P.box('roof', [8.3, 0.3, 5.3], [-2, 4.4, 5], 0x607a92); P.cyl('plain', [1.3, 1.3, 9], [6, 0.2, 5.5], 0x5aa9e6, 14); P.sph('plain', 1.3, [6, 9.2, 5.5], 0x5aa9e6, [1, 0.6, 1], 1);
    P.tube('metal', [0.35, 9], [-2, 1.3, -0.8], 0x8a96a3, Math.PI / 2, 0, 8); out.bubbleY = 12;
  } else if (id === 'sewage' || id === 'sewplant') {
    const R = id === 'sewage' ? 3.4 : 4.4, n = id === 'sewage' ? 1 : 2;
    for (let i = 0; i < n; i++) { const x = id === 'sewage' ? -2 : -4.6 + i * 9.2; P.cyl('plain', [R, R, 1.5], [x, 0.2, -3], 0xb9c0b2, 24); P.cyl('plain', [R - 0.3, R - 0.3, 0.1], [x, 1.55, -3], 0x6b8b4a, 24); P.box('metal', [R * 2, 0.15, 0.3], [x, 1.9, -3], 0x777f88); const sp = spinner(x, 2.0, -3, R); P.extra(sp); out.spin.push({ obj: sp, axis: 'y', speed: 0.6 }); }
    P.box('plain', [5, 3, 3.5], [id === 'sewage' ? 1 : -3, 0.2, id === 'sewage' ? 3 : 5.5], 0xdbd5c8); P.box('roof', [5.3, 0.3, 3.8], [id === 'sewage' ? 1 : -3, 3.2, id === 'sewage' ? 3 : 5.5], 0x6b7c5a);
    out.bubbleY = 8;
  } else if (id === 'dump') {
    for (let i = 0; i < 5; i++) P.sph('plain', 2.2 + rng() * 1.2, [-3 + rng() * 6, 0.2, -3 + rng() * 5], [0x6a5a48, 0x5a5a50, 0x74664f][i % 3], [1.2, 0.7, 1.2], 1);
    for (let i = 0; i < 6; i++) P.box('plain', [0.6, 0.5, 0.6], [-4 + rng() * 8, 1 + rng() * 2, -3 + rng() * 6], pick(rng, [0xd33, 0x39d, 0xdd3, 0x3a3]));
    addFence(P, -5.5, 5.5, 5.5, 5.5, 1.4, 0x8a8f94); P.box('plain', [3, 2, 2], [3, 0.2, 4.3], 0x3a8f4a); out.bubbleY = 8;
  } else {
    P.box('plain', [10, 4.5, 6], [-2, 0.2, -4], 0xcfe6c8); P.box('roof', [10.4, 0.5, 6.4], [-2, 4.7, -4], 0x3a8f4a);
    for (let i = 0; i < 4; i++) P.box('plain', [2.4, 1.8, 2.2], [-6.5 + i * 3, 0.2, 5], [0x3a8f4a, 0x2f6fb5, 0xe8a23c, 0xcfd3d8][i]);
    P.cyl('plain', [1.2, 1.2, 7], [6.5, 0.2, -3], 0x3a8f4a, 14); P.extra(signBoard('RECYCLE', '#2e7d32', '#fff', [5, 1.2, 0.25], [-2, 5.6, -0.7])); out.bubbleY = 11;
  }
  return out;
}
function spinner(x, y, z, R) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const m = new THREE.Mesh(new THREE.BoxGeometry(R * 1.9, 0.12, 0.3), new THREE.MeshStandardMaterial({ color: 0x59606a }));
  g.add(m); g.userData.spin = true; return g;
}

// -------------------------------------------------------------------- parks
function park(P, rng, def, id) {
  const W = def.w * T, D = def.d * T, out = { bubbleY: 7 };
  lot(P, W, D, 0x7fd05a);
  if (id === 'park1') {
    P.box('plain', [1.2, 0.1, W - 1], [0, 0.2, 0], 0xe0d6bd); addTree(P, -1.4, -1.2, 0.9, rng); addTree(P, 1.5, 1.4, 0.8, rng); addBench(P, 1.2, -1.2, 0); addBush(P, -1.4, 1.5, 0.9, 0xe36c9a);
    out.bubbleY = 6;
  } else if (id === 'park2') {
    P.cyl('plain', [3, 3, 0.15], [0, 0.2, 0], 0x4aa6d9, 22); P.cyl('plain', [3.4, 3.4, 0.35], [0, 0, 0], 0xcfc9b8, 22);
    P.box('plain', [1.4, 0.1, D - 1], [0, 0.2, 0], 0xe0d6bd); P.box('plain', [W - 1, 0.1, 1.4], [0, 0.2, 0], 0xe0d6bd);
    for (const [x, z] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.8, 4.2]]) addTree(P, x, z, 1.1, rng);
    addBench(P, 0, 4.4, 0); addBench(P, 0, -4.4, Math.PI); addLamp(P, 4.5, 0, 4);
  } else if (id === 'play') {
    P.box('plain', [W - 2, 0.12, D - 2], [0, 0.2, 0], 0xe8c27a);
    P.box('plain', [2.6, 3, 0.15], [-3, 0.2, -2], 0xf2c230); P.box('plain', [0.2, 3.6, 0.2], [-4.2, 0.2, -2], 0xd8332a); P.box('plain', [0.2, 3.6, 0.2], [-1.8, 0.2, -2], 0xd8332a);
    P._add('plain', new THREE.BoxGeometry(1.2, 0.12, 3.8), 0x2f6fb5, mat4([-3, 1.7, -0.2], 0, [1, 1, 1], -0.75));
    P.box('plain', [0.15, 3.4, 0.15], [3, 0.2, -2.5], 0x2f6fb5); P.box('plain', [0.15, 3.4, 0.15], [5, 0.2, -2.5], 0x2f6fb5); P.box('plain', [2.4, 0.12, 0.12], [4, 3.5, -2.5], 0x2f6fb5);
    P.box('plain', [0.6, 0.1, 0.6], [3.5, 1, -2.5], 0xd8332a);
    P.cyl('plain', [1.6, 1.6, 0.5], [3.2, 0.2, 2.8], 0x6aa84f, 12); addTree(P, -4.8, 4.5, 1.0, rng); addTree(P, 5.2, 5, 1.0, rng); addBench(P, -1, 5, 0);
    out.bubbleY = 8;
  } else {
    P.box('plain', [W - 2, 0.12, D - 2], [0, 0.2, 0], 0xe8dfc9);
    P.cyl('plain', [5, 5, 0.9], [0, 0.2, 0], 0xd8d2c0, 28); P.cyl('plain', [4.6, 4.6, 0.8], [0, 0.3, 0], 0x4ab4e6, 28);
    P.cyl('plain', [1.2, 1.4, 2.4], [0, 0.2, 0], 0xe6e1d2, 14); P.cyl('plain', [2.2, 1.2, 0.5], [0, 2.4, 0], 0xe6e1d2, 18); P.cone('plain', [0.9, 2.4], [0, 2.9, 0], 0x9fd8f2, 10);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; addTree(P, Math.cos(a) * 7.4, Math.sin(a) * 7.4, 1.1, rng); addBench(P, Math.cos(a + 0.78) * 6.6, Math.sin(a + 0.78) * 6.6, a); }
    out.bubbleY = 8;
  }
  return out;
}

// -------------------------------------------------------------------- landmarks
function landmark(P, rng, def, id) {
  const W = def.w * T, D = def.d * T, out = { bubbleY: 20, spin: [] };
  lot(P, W, D, PAVE);
  if (id === 'clock') {
    P.box('plain', [8, 1, 8], [0, 0.2, 0], 0xcfc8b8); P.box('plain', [5, 14, 5], [0, 1.2, 0], 0xd9c9a0);
    P.box('plain', [5.6, 0.8, 5.6], [0, 15.2, 0], 0xb89f6a); P.box('plain', [5.6, 0.8, 5.6], [0, 7, 0], 0xb89f6a);
    P.box('plain', [5.4, 5.4, 5.4], [0, 16, 0], 0xd9c9a0); P.cone('roof', [4.2, 6.5], [0, 21.4, 0], 0x3f7a6a, 4); P.cyl('metal', [0.08, 0.08, 3], [0, 27.5, 0], 0xe0c050, 6); P.sph('metal', 0.3, [0, 30.4, 0], 0xe0c050, [1, 1, 1], 1);
    const cm = clockMaterial();
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(2.1, 32), cm); const a = i * Math.PI / 2; m.position.set(Math.sin(a) * 2.75, 16.5, Math.cos(a) * 2.75); m.rotation.y = a; P.extra(m); }
    for (const [x, z] of [[-3, 3], [3, 3], [-3, -3], [3, -3]]) addTree(P, x * 1.2, z * 1.2, 0.8, rng);
    out.bubbleY = 33;
  } else if (id === 'wheel') {
    const R = 14, hubY = 17;
    P.box('plain', [20, 0.6, 20], [0, 0.2, 0], 0xcfc8b8);
    for (const s of [-1, 1]) { P._add('metal', new THREE.BoxGeometry(0.6, 19, 0.6), 0xd8332a, mat4([s * 2.2, hubY / 2 + 0.5, -2.6], 0, [1, 1, 1], 0, -s * 0.0)); P._add('metal', new THREE.BoxGeometry(0.6, 19, 0.6), 0xd8332a, mat4([s * 2.2, hubY / 2 + 0.5, 2.6], 0, [1, 1, 1], 0, 0)); }
    P.box('metal', [5, 0.6, 0.6], [0, hubY, -2.6], 0xd8332a);
    const wheel = new THREE.Group(); wheel.position.set(0, hubY, 0);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4, metalness: 0.4 });
    for (const z of [-1.4, 1.4]) { const r = new THREE.Mesh(new THREE.TorusGeometry(R, 0.3, 8, 48), rimMat); r.position.z = z; r.castShadow = true; wheel.add(r); }
    const n = 14, gondolas = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.18, R * 2, 0.18), rimMat); sp.rotation.z = a; sp.position.z = 0; if (i < n / 2) wheel.add(sp);
      const gp = new THREE.Group(); gp.position.set(Math.sin(a) * R, -Math.cos(a) * R, 0);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 2.6), new THREE.MeshStandardMaterial({ color: [0xe84a5f, 0xf2c230, 0x2f9edc, 0x6aa84f][i % 4], roughness: 0.5 }));
      cab.position.y = -1.1; cab.castShadow = true; gp.add(cab); wheel.add(gp); gondolas.push(gp);
    }
    P.extra(wheel);
    out.spin.push({ obj: wheel, axis: 'z', speed: 0.12, counter: gondolas });
    out.bubbleY = 36;
  } else {
    P.cyl('plain', [4.5, 5.5, 1.2], [0, 0.2, 0], 0xcfc8b8, 12);
    const pts = []; for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector2(3.6 - i * 0.28, i * 1.5));
    P.geo('plain', new THREE.LatheGeometry(pts, 8), [0, 1.2, 0], 0xe9e0c8, 0);
    P.cone('roof', [2.6, 3], [0, 13.2, 0], 0x8a3f4a, 8); P.box('plain', [1, 1.4, 0.1], [0, 1.4, 3.3], 0x6a4a2a);
    const hub = new THREE.Group(); hub.position.set(0, 12, 3.2);
    const bm = new THREE.MeshStandardMaterial({ color: 0xf1ead6, roughness: 0.7 });
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.4, 11, 0.15), bm); b.position.y = 5.5; const g = new THREE.Group(); g.rotation.z = i * Math.PI / 2; g.add(b); b.castShadow = true; hub.add(g); }
    P.extra(hub); out.spin.push({ obj: hub, axis: 'z', speed: 0.7 });
    addTree(P, -6, 6, 1, rng); addTree(P, 6.5, 5.5, 1, rng); out.bubbleY = 20;
  }
  return out;
}

// Simple block used for trade / Vu / specialization buildings until their Blender model loads.
const GENERIC_COL = { thq: 0xf1ece0, depot: 0xd88a3a, vu: 0x2b2438, port: 0x8a8f94, airport: 0xd8dde2, spec: 0xe0d6f0 };
function generic(P, rng, def) {
  const W = (def.w || 2) * T, D = (def.d || 2) * T, c = GENERIC_COL[def.kind] || 0xdcd4c4;
  lot(P, W, D, PAVE);
  const h = def.kind === 'vu' ? 24 : 6 + Math.min(def.w, def.d) * 2;
  P.facade('res', [W - 4, h, D - 4], [0, 0.2, 0], c, uo(rng));
  P.box('plain', [W - 3.6, 0.6, D - 3.6], [0, 0.2 + h, 0], 0x8e8e88);
  P.extra(signBoard(def.n.toUpperCase(), '#2f6fb5', '#fff', [Math.min(W - 4, def.n.length * 0.7 + 2), 1.4, 0.3], [0, h * 0.6, D / 2 - 1.8]));
  return { bubbleY: h + 4 };
}

// -------------------------------------------------------------------- public API
export function buildModel(typeId, opts = {}) {
  const def = CATALOG[typeId];
  const hero = heroFor(typeId, opts.lvl || 1, opts.seed || 1);
  if (hero) return hero;
  const lvl = opts.lvl || 1, rng = mulberry32((opts.seed || 1) * 7919 + lvl * 31);
  const P = new Parts();
  let info;
  switch (def.kind) {
    case 'house': info = house(P, rng, lvl); break;
    case 'factory': info = factory(P, rng, def); break;
    case 'store': info = store(P, rng, def); break;
    case 'svc': info = service(P, rng, def); break;
    case 'util': info = util(P, rng, def, typeId); break;
    case 'park': info = park(P, rng, def, typeId); break;
    case 'land': info = landmark(P, rng, def, typeId); break;
    default: info = generic(P, rng, def);
  }
  const group = P.build();
  return { group, bubbleY: info.bubbleY || 10, spin: info.spin || [], smoke: info.smoke || [] };
}
