import * as THREE from 'three';
import { clamp, lerp, smoothstep, mulberry32, mergeGeoms, TAU } from './utils.js';

const WHITE = new THREE.Color(1, 1, 1);
const SWATCH_U = 0.04;
const SWATCH_V = 0.5;
const BODY_U0 = 0.086;

/* ------------------------------------------------------------ species data */

export const SPECIES = {
  sardine: {
    id: 'sardine', name: 'Silver Sardine', points: 10, hp: 10, length: 0.42, heightRatio: 0.23, widthRatio: 0.13,
    bodyP: 0.85, bodyShift: 1.25, peduncleScale: 0.68, rings: 14, radial: 8, roughness: 0.28, metalness: 0.45,
    swimSpeed: 15, swimAmp: 0.12, eye: { x: 0.37, y: 0.07, size: 0.026, iris: '#d8d2b0' },
    speed: 1.7, fleeSpeed: 5.0, fleeRadius: 4.0, turnRate: 4.0, roamRadius: 2, depth: [-9.8, -3.0], hitRadius: 0.125,
    clearance: 0.5, respawn: [4, 8], color: '#9fc8d2', school: true,
    homes: [[-4.2, -5.2, 0.8], [5.8, -5.8, -6.5], [-9.5, -6.2, -13.0], [11.5, -6.0, 2.2]],
    note: 'Fast-moving silver shoals. Lead your shot.'
  },
  clownfish: {
    id: 'clownfish', name: 'Clownfish', points: 20, hp: 14, length: 0.38, heightRatio: 0.4, widthRatio: 0.19,
    bodyP: 0.72, bodyShift: 1.2, peduncleScale: 0.68, rings: 16, radial: 9, roughness: 0.35, metalness: 0.12,
    swimSpeed: 11, swimAmp: 0.1, eye: { x: 0.37, y: 0.08, size: 0.032, iris: '#e8b04c' },
    speed: 0.85, fleeSpeed: 2.9, fleeRadius: 1.25, turnRate: 3.6, roamRadius: 1.5, depth: [-9.2, -4.2], hitRadius: 0.13,
    clearance: 0.45, respawn: [7, 12], color: '#ff7c2b', pool: 6,
    homes: [[-6.2, -6.4, -0.2], [7.2, -6.8, -4.6], [-9.4, -7.3, -11.0], [12.4, -6.6, -10.2], [2.6, -7.0, -16.2], [-16.5, -7.2, 4.2]],
    note: 'Tiny reef dweller. Easy to scare, hard to hit.'
  },
  parrotfish: {
    id: 'parrotfish', name: 'Parrotfish', points: 35, hp: 34, length: 1.0, heightRatio: 0.37, widthRatio: 0.18,
    bodyP: 0.72, bodyShift: 1.18, peduncleScale: 0.7, rings: 20, radial: 10, roughness: 0.36, metalness: 0.2,
    swimSpeed: 7, swimAmp: 0.1, eye: { x: 0.36, y: 0.07, size: 0.028, iris: '#f0c25a' },
    speed: 1.35, fleeSpeed: 3.7, fleeRadius: 2.0, turnRate: 3.0, roamRadius: 4.2, depth: [-9.6, -3.4], hitRadius: 0.255,
    clearance: 0.7, respawn: [10, 16], color: '#29c7ab', pool: 6,
    homes: [[-5.5, -5.6, 2.2], [7.0, -6.0, -1.6], [10.4, -6.2, -11.4], [-11.2, -6.8, -8.2], [-3.2, -6.0, 10.2], [16.5, -6.5, 1.4]],
    note: 'Bright reef grazer with a coral-crushing beak.'
  },
  snapper: {
    id: 'snapper', name: 'Red Snapper', points: 50, hp: 54, length: 1.15, heightRatio: 0.34, widthRatio: 0.155,
    bodyP: 0.84, bodyShift: 1.22, peduncleScale: 0.68, rings: 20, radial: 10, roughness: 0.3, metalness: 0.32,
    swimSpeed: 7.6, swimAmp: 0.095, eye: { x: 0.37, y: 0.07, size: 0.027, iris: '#f2c25c' },
    speed: 1.85, fleeSpeed: 4.4, fleeRadius: 2.5, turnRate: 3.2, roamRadius: 5.2, depth: [-10.2, -3.6], hitRadius: 0.265,
    clearance: 0.75, respawn: [11, 18], color: '#e2553c', pool: 5,
    homes: [[-4.0, -5.2, -8.2], [8.5, -5.6, -8.5], [13.2, -5.4, -2.2], [-10.0, -6.0, 4.2], [1.5, -5.0, 4.0]],
    note: 'A prized red predator of the outer reef.'
  },
  tuna: {
    id: 'tuna', name: 'Yellowfin Tuna', points: 110, hp: 84, length: 1.95, heightRatio: 0.29, widthRatio: 0.2,
    bodyP: 0.9, bodyShift: 1.34, peduncleScale: 0.52, rings: 24, radial: 11, roughness: 0.26, metalness: 0.48,
    swimSpeed: 8.4, swimAmp: 0.075, eye: { x: 0.38, y: 0.06, size: 0.024, iris: '#d8c06b' },
    speed: 3.0, fleeSpeed: 6.4, fleeRadius: 4.4, turnRate: 2.8, roamRadius: 9.5, depth: [-9.8, -3.0], hitRadius: 0.39,
    clearance: 0.9, respawn: [16, 24], color: '#2a5d85', pool: 3,
    homes: [[-9.0, -6.0, -18.0], [11.0, -6.4, -16.0], [17.5, -5.6, -4.0]],
    note: 'A torpedo of the open blue. Lead it or lose it.'
  },
  mahi: {
    id: 'mahi', name: 'Mahi-Mahi', points: 150, hp: 96, length: 2.1, heightRatio: 0.29, widthRatio: 0.155,
    bodyP: 0.84, bodyShift: 1.34, peduncleScale: 0.52, rings: 24, radial: 11, roughness: 0.28, metalness: 0.36,
    swimSpeed: 9, swimAmp: 0.085, eye: { x: 0.38, y: 0.06, size: 0.024, iris: '#f2cc54' },
    speed: 3.2, fleeSpeed: 6.8, fleeRadius: 4.8, turnRate: 2.8, roamRadius: 11, depth: [-8.0, -2.4], hitRadius: 0.4,
    clearance: 0.9, respawn: [20, 30], color: '#2fb98a', pool: 2,
    homes: [[-2.0, -4.9, -10.0], [14.0, -5.2, -12.5]],
    note: 'A dazzling acrobat with a towering dorsal sail.'
  },
  arapaima: {
    id: 'arapaima', name: 'Arapaima', points: 260, hp: 124, length: 2.4, heightRatio: 0.235, widthRatio: 0.145,
    bodyP: 0.8, bodyShift: 1.24, peduncleScale: 0.66, rings: 26, radial: 11, roughness: 0.34, metalness: 0.28,
    swimSpeed: 5.4, swimAmp: 0.075, eye: { x: 0.39, y: 0.06, size: 0.022, iris: '#d8ad4f' },
    speed: 2.15, fleeSpeed: 5.0, fleeRadius: 2.9, turnRate: 2.2, roamRadius: 7.5, depth: [-10.2, -3.5], hitRadius: 0.42,
    clearance: 0.85, respawn: [26, 36], color: '#8d7a45', pool: 2,
    homes: [[-10.0, -6.2, -15.0], [9.0, -6.0, -17.0]],
    note: 'An armoured river giant with a crimson tail. Bring power.'
  },
  goliath: {
    id: 'goliath', name: 'Goliath Grouper', points: 320, hp: 158, length: 2.3, heightRatio: 0.37, widthRatio: 0.225,
    bodyP: 0.64, bodyShift: 1.12, peduncleScale: 0.8, rings: 24, radial: 12, roughness: 0.46, metalness: 0.08,
    swimSpeed: 4.6, swimAmp: 0.075, eye: { x: 0.36, y: 0.06, size: 0.023, iris: '#b98f45' },
    speed: 1.05, fleeSpeed: 2.9, fleeRadius: 2.1, turnRate: 2.0, roamRadius: 4.6, depth: [-11.5, -5.4], hitRadius: 0.58,
    clearance: 1.0, respawn: [30, 42], color: '#8a7a50', pool: 2,
    homes: [[-13.5, -8.2, -10.0], [14.5, -8.0, -14.0]],
    note: 'A reef leviathan. Needs a heavy speargun to bring down.'
  },
};

export const SHARK_SPECIES = {
  id: 'shark', name: 'Reef Shark', points: 0, hp: Infinity, length: 4.2, heightRatio: 0.215, widthRatio: 0.19,
  bodyP: 0.68, bodyShift: 1.08, peduncleScale: 0.52, rings: 26, radial: 12, roughness: 0.42, metalness: 0.12,
  swimSpeed: 3.6, swimAmp: 0.062, eye: { x: 0.39, y: 0.06, size: 0.017, iris: '#9aa7a5' },
  speed: 2.25, fleeSpeed: 3.3, fleeRadius: 0, turnRate: 1.9, roamRadius: 16, depth: [-10.5, -3.2], hitRadius: 0.64,
  clearance: 1.0, respawn: [99, 99], color: '#708187', pool: 1, homes: [[0, -7.4, -8]],
  note: 'Attracted by blood in the water. Keep your distance or deter it.'
};

/* ------------------------------------------------------------ skin textures */

const TEX_W = 256, TEX_H = 128;

function gradient(ctx, stops) {
  const g = ctx.createLinearGradient(0, 0, 0, TEX_H);
  for (const [p, c] of stops) g.addColorStop(p, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, TEX_W, TEX_H);
}

function speckles(ctx, seed, n, colors, minR = 0.5, maxR = 1.7, x0 = 44, x1 = 253, y0 = 6, y1 = 122) {
  const rng = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = 0.08 + rng() * 0.16;
    ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
    const x = x0 + rng() * (x1 - x0);
    const y = y0 + rng() * (y1 - y0);
    const r = minR + rng() * (maxR - minR);
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.3, r, 0, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function horizontalBand(ctx, y, h, color, alpha, x0 = 40, x1 = 254) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, color);
  g.addColorStop(0.12, color);
  g.addColorStop(0.9, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(x0, y, x1 - x0, h);
  ctx.restore();
}

function verticalBar(ctx, x, w, color, alpha = 1, edge = null) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  const y0 = 0, y1 = TEX_H;
  ctx.moveTo(x, y0);
  ctx.bezierCurveTo(x + w * 0.22, 30, x - w * 0.12, 85, x + w * 0.1, y1);
  ctx.lineTo(x + w * 1.05, y1);
  ctx.bezierCurveTo(x + w * 0.9, 85, x + w * 1.25, 30, x + w * 1.1, y0);
  ctx.closePath();
  ctx.fill();
  if (edge) {
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
}

function scales(ctx, seed, n, x0, x1, y0, y1, color, alpha = 0.25, size = 3.4) {
  const rng = mulberry32(seed);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.8;
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = alpha * (0.45 + rng() * 0.6);
    const x = x0 + rng() * (x1 - x0);
    const y = y0 + rng() * (y1 - y0);
    const s = size * (0.65 + rng() * 0.7);
    ctx.beginPath();
    ctx.arc(x, y, s, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  ctx.restore();
}

const SKIN_DRAWERS = {
  sardine(ctx) {
    gradient(ctx, [[0, '#133e52'], [0.2, '#2f7385'], [0.42, '#83b9c5'], [0.62, '#d9eef2'], [0.8, '#f7fcfd'], [1, '#ffffff']]);
    horizontalBand(ctx, 52, 26, '#ffffff', 0.4, 54, 254);
    horizontalBand(ctx, 45, 5, '#0e3e58', 0.55, 60, 248);
    horizontalBand(ctx, 76, 4, '#2a8196', 0.3, 70, 250);
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#0a2f44';
    ctx.beginPath();
    ctx.ellipse(214, 38, 11, 7, -0.3, 0, TAU);
    ctx.fill();
    ctx.restore();
    speckles(ctx, 11, 260, ['#ffffff', '#c3e8ee', '#1c5068'], 0.5, 1.5, 46, 252, 12, 115);
  },
  clownfish(ctx) {
    gradient(ctx, [[0, '#e85412'], [0.28, '#ff7d24'], [0.62, '#ff9238'], [1, '#ffa64d']]);
    // subtle fin-edge dark borders at dorsal and ventral extremes
    ctx.fillStyle = '#1c1410';
    ctx.fillRect(22, 0, 234, 5);
    ctx.fillRect(22, 123, 234, 5);
    const bands = [[62, 24], [134, 26], [202, 25]];
    for (const [x, w] of bands) {
      verticalBar(ctx, x - 4, w + 8, '#17110d', 0.95);
      verticalBar(ctx, x, w, '#fff8ec', 1);
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#5b7f95';
      ctx.fillRect(x + w * 0.45, 0, w * 0.32, TEX_H);
      ctx.restore();
    }
    speckles(ctx, 21, 160, ['#ffbd6e', '#d74b0f', '#ffd38f'], 0.5, 1.4, 46, 252, 8, 118);
  },
  parrotfish(ctx) {
    gradient(ctx, [[0, '#0c566f'], [0.24, '#0e8795'], [0.5, '#22bfa6'], [0.75, '#93e0c2'], [1, '#f4d2bd']]);
    // turquoise / pink / gold scalloped scales
    const rng = mulberry32(31);
    ctx.save();
    for (let row = 0; row < 7; row++) {
      const y = 24 + row * 12;
      const offset = row % 2 ? 8 : 0;
      for (let x = 54 + offset; x < 250; x += 16) {
        ctx.globalAlpha = 0.32 + rng() * 0.25;
        ctx.strokeStyle = row < 3 ? ['#ffd66b', '#62e6cf', '#ff9d7a'][row % 3] : ['#ff8f8a', '#0e8795', '#fff0a8'][row % 3];
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.arc(x + (rng() - 0.5) * 3, y + (rng() - 0.5) * 2, 7.2, Math.PI * 0.1, Math.PI * 0.9);
        ctx.stroke();
      }
    }
    ctx.restore();
    // golden saddle near the tail
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = '#ffd15c';
    ctx.beginPath();
    ctx.ellipse(78, 30, 24, 12, -0.2, 0, TAU);
    ctx.fill();
    ctx.restore();
    horizontalBand(ctx, 60, 8, '#ff8b7f', 0.28, 70, 245);
    verticalBar(ctx, 112, 15, '#0d7a8b', 0.22);
    verticalBar(ctx, 172, 15, '#0d7a8b', 0.2);
    speckles(ctx, 33, 220, ['#d5fff2', '#0b6f80', '#ffd287'], 0.5, 1.5, 46, 252, 8, 118);
  },
  snapper(ctx) {
    gradient(ctx, [[0, '#8f2521'], [0.24, '#c33a2d'], [0.5, '#e8583d'], [0.74, '#f58a5f'], [1, '#ffd6b4']]);
    verticalBar(ctx, 96, 18, '#8e2723', 0.2);
    verticalBar(ctx, 150, 20, '#8e2723', 0.18);
    verticalBar(ctx, 204, 18, '#8e2723', 0.18);
    scales(ctx, 41, 160, 60, 250, 16, 110, '#7a1f1e', 0.34, 4.0);
    // electric-blue flank flecks
    const rng = mulberry32(44);
    ctx.save();
    for (let i = 0; i < 90; i++) {
      ctx.globalAlpha = 0.2 + rng() * 0.35;
      ctx.fillStyle = ['#7be6ff', '#b6f2ff', '#ffd48a'][i % 3];
      const x = 56 + rng() * 192;
      const y = 32 + rng() * 58;
      ctx.beginPath();
      ctx.ellipse(x, y, 2.2 + rng() * 2.2, 1.0 + rng(), (rng() - 0.5) * 1.2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    horizontalBand(ctx, 88, 16, '#ffb38e', 0.26, 90, 250);
    speckles(ctx, 43, 180, ['#ffd1ae', '#8a211f', '#ff9b72'], 0.5, 1.5, 46, 252, 8, 118);
  },
  tuna(ctx) {
    gradient(ctx, [[0, '#061c35'], [0.22, '#123e62'], [0.46, '#3c7392'], [0.68, '#c9dde2'], [0.84, '#f3f8f9'], [1, '#ffffff']]);
    // yellow lateral band
    ctx.save();
    const g = ctx.createLinearGradient(60, 0, 252, 0);
    g.addColorStop(0, 'rgba(246,196,58,0)');
    g.addColorStop(0.18, 'rgba(246,196,58,0.65)');
    g.addColorStop(0.8, 'rgba(250,210,74,0.85)');
    g.addColorStop(1, 'rgba(250,210,74,0)');
    ctx.fillStyle = g;
    ctx.fillRect(54, 62, 200, 13);
    ctx.fillRect(90, 56, 160, 4);
    ctx.restore();
    // faint finlet marks near tail
    ctx.save();
    ctx.fillStyle = '#f2c43c';
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(62 + i * 11, 17, 2.2, 5, 0.3, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    speckles(ctx, 51, 260, ['#eaf8ff', '#8ab4c8', '#0b2b49'], 0.5, 1.4, 46, 252, 8, 118);
  },
  mahi(ctx) {
    gradient(ctx, [[0, '#045264'], [0.2, '#078e86'], [0.42, '#3bc46b'], [0.64, '#cfe14b'], [0.84, '#ffe15a'], [1, '#fff0a0']]);
    const rng = mulberry32(61);
    // electric blue spots
    ctx.save();
    for (let i = 0; i < 95; i++) {
      const x = 46 + rng() * 206;
      const y = 6 + Math.pow(rng(), 1.35) * 86;
      ctx.globalAlpha = 0.3 + rng() * 0.35;
      ctx.fillStyle = ['#1554d2', '#1d75e8', '#0c3ea6'][i % 3];
      ctx.beginPath();
      ctx.ellipse(x, y, 2.2 + rng() * 3.6, 1.6 + rng() * 2.4, (rng() - 0.5) * 1.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    for (let i = 0; i < 5; i++) verticalBar(ctx, 86 + i * 35, 9, '#075c69', 0.15);
    horizontalBand(ctx, 96, 8, '#fff29a', 0.45, 110, 252);
    speckles(ctx, 62, 200, ['#f7ffab', '#0a8f84', '#1c5cd2'], 0.5, 1.5, 46, 252, 8, 120);
  },
  arapaima(ctx) {
    gradient(ctx, [[0, '#2b3a25'], [0.26, '#47572f'], [0.52, '#74784a'], [0.76, '#aa9a68'], [1, '#e3d2a9']]);
    // crimson posterior wash
    ctx.save();
    const g = ctx.createLinearGradient(40, 0, 175, 0);
    g.addColorStop(0, 'rgba(203,66,39,0.9)');
    g.addColorStop(0.45, 'rgba(196,74,45,0.42)');
    g.addColorStop(1, 'rgba(196,74,45,0)');
    ctx.fillStyle = g;
    ctx.fillRect(40, 0, 150, TEX_H);
    ctx.restore();
    // big armour scales with red rims
    const rng = mulberry32(71);
    ctx.save();
    for (let row = 0; row < 6; row++) {
      const y = 20 + row * 16;
      const off = row % 2 ? 11 : 0;
      for (let x = 58 + off; x < 250; x += 22) {
        ctx.globalAlpha = 0.5 + rng() * 0.2;
        ctx.strokeStyle = x < 134 ? '#ff8a4d' : row < 2 ? '#243522' : '#8a7c4f';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(x, y, 9.5, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      }
    }
    ctx.restore();
    horizontalBand(ctx, 82, 10, '#ff8b4c', 0.45, 50, 180);
    speckles(ctx, 72, 200, ['#ffe0ac', '#1f2f20', '#d35d3e'], 0.5, 1.6, 46, 252, 8, 120);
  },
  goliath(ctx) {
    gradient(ctx, [[0, '#2e3220'], [0.24, '#4b4d2e'], [0.52, '#776a43'], [0.78, '#a9966a'], [1, '#dccca3']]);
    const rng = mulberry32(81);
    // dark rosette blotches
    ctx.save();
    for (let i = 0; i < 34; i++) {
      const x = 52 + rng() * 198;
      const y = 12 + rng() * 94;
      const rx = 6 + rng() * 11;
      const ry = 4 + rng() * 8;
      ctx.globalAlpha = 0.28 + rng() * 0.28;
      ctx.fillStyle = '#25261a';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rng() * 1.5, 0, TAU);
      ctx.fill();
      if (i % 3 === 0) {
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = '#e2cf9f';
        ctx.beginPath();
        ctx.ellipse(x + rx * 0.25, y + ry * 0.2, rx * 0.35, ry * 0.35, 0, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
    scales(ctx, 82, 170, 56, 250, 14, 116, '#2e2c1c', 0.36, 5.2);
    horizontalBand(ctx, 30, 16, '#8c8f52', 0.22, 80, 250);
    speckles(ctx, 83, 220, ['#e3d19e', '#24251a', '#ad9c67'], 0.5, 1.7, 46, 252, 8, 120);
  },
  shark(ctx) {
    gradient(ctx, [[0, '#35474e'], [0.26, '#586c73'], [0.5, '#849598'], [0.72, '#c5d0cf'], [0.86, '#eef3ef'], [1, '#f8fbf7']]);
    // counter-shading boundary
    horizontalBand(ctx, 74, 12, '#e9f0ec', 0.3, 60, 252);
    // mottled skin
    speckles(ctx, 91, 180, ['#2e4047', '#72858a', '#aebdbd'], 1.0, 3.2, 50, 250, 8, 100);
    // gill slits
    ctx.save();
    ctx.strokeStyle = 'rgba(22,34,39,0.62)';
    ctx.lineWidth = 2.1;
    for (let i = 0; i < 5; i++) {
      const x = 205 + i * 7.4;
      ctx.beginPath();
      ctx.moveTo(x + 2, 26);
      ctx.quadraticCurveTo(x - 2.4, 54, x + 1.4, 86);
      ctx.stroke();
    }
    ctx.restore();
    // lighter snout
    horizontalBand(ctx, 100, 20, '#fbfdf9', 0.25, 60, 252);
  },
};

const textureCache = new Map();
export function getSkinTexture(id) {
  if (textureCache.has(id)) return textureCache.get(id);
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f1f1f1';
  ctx.fillRect(0, 0, TEX_W, TEX_H);
  (SKIN_DRAWERS[id] || SKIN_DRAWERS.snapper)(ctx);
  // fin swatch column on the far left of the texture
  ctx.fillStyle = '#f4f4f2';
  ctx.fillRect(0, 0, 22, TEX_H);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  textureCache.set(id, tex);
  return tex;
}

/* ------------------------------------------------------------ geometry */

export function bodyRadiusAt(cfg, t) {
  t = clamp(t, 0, 1);
  const tc = 0.08 + 0.905 * t;
  let r = Math.pow(Math.max(0.0001, Math.sin(Math.PI * Math.pow(tc, cfg.bodyShift))), cfg.bodyP);
  r *= lerp(cfg.peduncleScale ?? 0.68, 1, smoothstep(0, 0.27, t));
  return Math.max(r, 0.01);
}

const geoCache = new Map();
export function getFishGeometry(cfg) {
  if (geoCache.has(cfg.id)) return geoCache.get(cfg.id);
  const geo = buildFishGeometry(cfg);
  geoCache.set(cfg.id, geo);
  return geo;
}

export function buildFishGeometry(cfg) {
  const L = cfg.length;
  const H = L * cfg.heightRatio;
  const W = L * cfg.widthRatio;
  const N = cfg.rings ?? 20;
  const RAD = cfg.radial ?? 10;
  const id = cfg.id;

  const pos = [], uv = [], col = [], tail = [], idx = [];
  const tmpColor = new THREE.Color();

  const addVert = (x, y, z, u, v, tw, c) => {
    pos.push(x, y, z);
    uv.push(u, v);
    tail.push(tw);
    col.push(c.r, c.g, c.b);
    return pos.length / 3 - 1;
  };

  // ---- body tube
  const bodyStart = 0;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const tc = 0.08 + 0.905 * t;
    const x = (t - 0.5) * L;
    const r = bodyRadiusAt(cfg, t);
    const tw = clamp((-0.08 - x / L) / 0.42, 0, 1) * 0.22;
    for (let j = 0; j <= RAD; j++) {
      const th = (j / RAD) * TAU;
      const cy = Math.cos(th), sz = Math.sin(th);
      const y = cy * H * 0.5 * r * (cy < 0 ? 0.94 : 1);
      const z = sz * W * 0.5 * r;
      addVert(x, y, z, BODY_U0 + 0.914 * tc, 0.5 + 0.5 * cy, tw, WHITE);
    }
  }
  for (let i = 0; i < N - 1; i++) {
    for (let j = 0; j < RAD; j++) {
      const a = bodyStart + i * (RAD + 1) + j;
      const b = a + (RAD + 1);
      const c = a + 1;
      const d = b + 1;
      idx.push(a, c, b, c, d, b);
    }
  }
  // nose cap & tail cap
  const noseIdx = addVert(L * 0.498, 0, 0, 0.997, 0.5, 0, WHITE);
  for (let j = 0; j < RAD; j++) {
    const a = bodyStart + (N - 1) * (RAD + 1) + j;
    idx.push(a, noseIdx, a + 1);
  }
  const tailCap = addVert(-L * 0.5, 0, 0, 0.1, 0.5, 0.22, WHITE);
  for (let j = 0; j < RAD; j++) {
    idx.push(tailCap, bodyStart + j + 1, bodyStart + j);
  }

  // ---- fin helpers
  const top = (fx) => H * 0.5 * bodyRadiusAt(cfg, clamp(fx + 0.5, 0, 1));
  const bottom = (fx) => -top(fx) * 0.94;
  const sideZ = (fx) => W * 0.5 * bodyRadiusAt(cfg, clamp(fx + 0.5, 0, 1));

  // pts: [fx, fyInH, zInW?, tag?]
  const fan = (pts, baseColor, edgeColor = baseColor, tw = 0.22, zSign = 1) => {
    const cb = new THREE.Color(baseColor);
    const ce = new THREE.Color(edgeColor);
    const base = pos.length / 3;
    for (const p of pts) {
      const c = p[3] === 'e' ? ce : cb;
      addVert(p[0] * L, p[1] * H, (p[2] || 0) * W * zSign, SWATCH_U, SWATCH_V, typeof tw === 'function' ? tw(p) : tw, c);
    }
    for (let i = 1; i < pts.length - 1; i++) idx.push(base, base + i, base + i + 1);
  };

  const pectoral = (pts, baseColor, edgeColor, tw = 0.22) => {
    fan(pts, baseColor, edgeColor, tw, 1);
    fan(pts, baseColor, edgeColor, tw, -1);
  };

  // caudal fin with base at body tail
  const tailFin = (o) => {
    const x0 = -L * 0.5 + L * 0.012;
    const hb = H * 0.5 * bodyRadiusAt(cfg, 0) * 1.06;
    const baseC = new THREE.Color(o.base);
    const edgeC = new THREE.Color(o.edge);
    const midC = baseC.clone().lerp(edgeC, 0.45);
    const len = L * o.len;
    const topH = H * o.topH;
    const botH = H * (o.botH ?? o.topH);
    const xTop = x0 - len * (o.xTop ?? 1);
    const xBot = x0 - len * (o.xBot ?? 1);
    const fork = o.fork ?? 0.5;
    const xNotch = x0 - len * fork;
    const yNotch = (o.notchY ?? 0) * H;
    const twBase = 0.22;
    const twTip = 1.0;
    const twNotch = twBase + (twTip - twBase) * clamp(fork, 0, 1) * 0.85;
    const vBaseT = addVert(x0, hb, 0, SWATCH_U, SWATCH_V, twBase, baseC);
    const vBaseM = addVert(x0, 0, 0, SWATCH_U, SWATCH_V, twBase, baseC);
    const vBaseB = addVert(x0, -hb, 0, SWATCH_U, SWATCH_V, twBase, baseC);
    const vTipT = addVert(xTop, topH, 0, SWATCH_U, SWATCH_V, twTip, edgeC);
    const vTipB = addVert(xBot, -botH, 0, SWATCH_U, SWATCH_V, twTip, edgeC);
    const vNotch = addVert(xNotch, yNotch, 0, SWATCH_U, SWATCH_V, twNotch, midC);
    const vNotch2 = addVert(xNotch, yNotch, 0, SWATCH_U, SWATCH_V, twNotch, midC);
    idx.push(vBaseT, vTipT, vNotch, vBaseT, vNotch, vBaseM, vBaseM, vNotch2, vTipB, vBaseM, vTipB, vBaseB);
  };

  // ---- species-specific fins
  if (id === 'sardine') {
    tailFin({ len: 0.3, topH: 0.5, botH: 0.46, fork: 0.42, base: '#5f8f9d', edge: '#d4e6e9' });
    fan([[0.15, top(0.15) - 0.02], [0.02, 0.95, 0, 'e'], [-0.11, top(-0.11) - 0.02]], '#4a7d8d', '#86afb9');
    fan([[-0.11, top(-0.11) - 0.02], [-0.14, 0.74, 0, 'e'], [-0.21, top(-0.21) - 0.02]], '#4a7d8d', '#86afb9');
    fan([[-0.06, bottom(-0.06) + 0.02], [-0.2, bottom(-0.2) + 0.02], [-0.15, -0.8, 0, 'e']], '#4a7d8d', '#86afb9');
    pectoral([[0.15, -0.28, 0.42, 'b'], [0.04, -0.42, 0.95, 'e'], [-0.02, -0.78, 1.15, 'e'], [-0.08, -0.3, 0.48, 'b']], '#6f9ca8', '#b6d2d8');
  } else if (id === 'clownfish') {
    tailFin({ len: 0.23, topH: 0.52, botH: 0.5, fork: 1.1, base: '#f26a1f', edge: '#ffc06b' });
    fan([[0.2, top(0.2) - 0.02], [0.1, 0.88, 0, 'e'], [-0.01, top(-0.01) - 0.02]], '#ec5c16', '#ffb056');
    fan([[-0.01, top(-0.01) - 0.02], [-0.08, 0.88, 0, 'e'], [-0.29, top(-0.29) - 0.02]], '#e95814', '#ffb056');
    fan([[-0.06, bottom(-0.06) + 0.02], [-0.2, -0.9, 0, 'e'], [-0.32, bottom(-0.32) + 0.02]], '#e95814', '#ffb056');
    pectoral([[0.14, -0.18, 0.42, 'b'], [0.02, -0.3, 0.95, 'e'], [-0.06, -0.72, 1.05, 'e'], [-0.08, -0.22, 0.46, 'b']], '#ff7a28', '#ffc46f');
  } else if (id === 'parrotfish') {
    tailFin({ len: 0.25, topH: 0.5, botH: 0.5, fork: 1.05, base: '#f08667', edge: '#ffd0a2' });
    fan([[0.22, top(0.22) - 0.02], [0.12, 0.92, 0, 'e'], [0.0, top(0.0) - 0.02]], '#ef8f66', '#ffd09d');
    fan([[0.0, top(0.0) - 0.02], [-0.02, 0.9, 0, 'e'], [-0.14, top(-0.14) - 0.02]], '#e98564', '#ffc795');
    fan([[-0.14, top(-0.14) - 0.02], [-0.18, 0.84, 0, 'e'], [-0.28, top(-0.28) - 0.02]], '#e57f63', '#ffc795');
    fan([[-0.28, top(-0.28) - 0.02], [-0.34, 0.8, 0, 'e'], [-0.45, top(-0.45) - 0.02]], '#e57f63', '#ffc795');
    fan([[-0.08, bottom(-0.08) + 0.02], [-0.16, -0.88, 0, 'e'], [-0.26, bottom(-0.26) + 0.02]], '#e57f63', '#ffc795');
    fan([[-0.26, bottom(-0.26) + 0.02], [-0.32, -0.8, 0, 'e'], [-0.42, bottom(-0.42) + 0.02]], '#e57f63', '#ffc795');
    pectoral([[0.16, -0.16, 0.44, 'b'], [0.1, -0.3, 1.02, 'e'], [-0.04, -0.68, 1.22, 'e'], [-0.08, -0.2, 0.48, 'b']], '#ff8d6c', '#ffd0a6', 0.12);
  } else if (id === 'snapper') {
    tailFin({ len: 0.3, topH: 0.52, botH: 0.5, fork: 0.5, base: '#c64334', edge: '#ff9a74' });
    fan([[0.24, top(0.24) - 0.02], [0.14, 0.9, 0, 'e'], [0.04, top(0.04) - 0.02]], '#d24b38', '#ff9a78');
    fan([[0.04, top(0.04) - 0.02], [-0.03, 0.92, 0, 'e'], [-0.19, top(-0.19) - 0.02]], '#d24b38', '#ff9a78');
    fan([[-0.19, top(-0.19) - 0.02], [-0.25, 0.8, 0, 'e'], [-0.4, top(-0.4) - 0.02]], '#d24b38', '#ff9a78');
    fan([[-0.07, bottom(-0.07) + 0.02], [-0.13, -0.86, 0, 'e'], [-0.24, bottom(-0.24) + 0.02]], '#c64334', '#ff9a78');
    fan([[-0.24, bottom(-0.24) + 0.02], [-0.3, -0.8, 0, 'e'], [-0.41, bottom(-0.41) + 0.02]], '#c64334', '#ff9a78');
    pectoral([[0.18, -0.12, 0.43, 'b'], [0.08, -0.24, 1.02, 'e'], [-0.12, -0.62, 1.32, 'e'], [-0.07, -0.18, 0.47, 'b']], '#e4583f', '#ffb08e', 0.15);
  } else if (id === 'tuna') {
    tailFin({ len: 0.36, topH: 0.74, botH: 0.74, fork: 0.32, base: '#1b3a58', edge: '#f2bd35' });
    fan([[0.16, top(0.16) - 0.02], [0.05, 0.86, 0, 'e'], [-0.07, top(-0.07) - 0.02]], '#e9b32e', '#ffe089');
    fan([[-0.23, top(-0.23) - 0.02], [-0.27, 0.77, 0, 'e'], [-0.33, top(-0.33) - 0.02]], '#e9b32e', '#ffe089');
    fan([[-0.19, bottom(-0.19) + 0.02], [-0.24, -0.8, 0, 'e'], [-0.31, bottom(-0.31) + 0.02]], '#e9b32e', '#ffe089');
    fan([[-0.33, bottom(-0.33) + 0.02], [-0.38, -0.6, 0, 'e'], [-0.44, bottom(-0.44) + 0.02]], '#e9b32e', '#ffe089');
    pectoral([[0.19, -0.12, 0.42, 'b'], [0.06, -0.3, 1.0, 'e'], [-0.12, -0.68, 1.45, 'e'], [-0.04, -0.22, 0.47, 'b']], '#e9b32e', '#ffe28a', 0.13);
  } else if (id === 'mahi') {
    tailFin({ len: 0.36, topH: 0.64, botH: 0.64, fork: 0.3, base: '#175f8b', edge: '#f5c63c' });
    // towering dorsal sail
    fan([[0.27, top(0.27) - 0.02], [0.22, 1.06, 0, 'e'], [0.1, 1.3, 0, 'e'], [-0.04, 1.34, 0, 'e'], [-0.17, 1.12, 0, 'e'], [-0.29, 0.88, 0, 'e'], [-0.4, 0.7, 0, 'e'], [-0.44, top(-0.44) - 0.02]], '#177b9d', '#ffd345');
    // anal fin
    fan([[-0.08, bottom(-0.08) + 0.02], [-0.14, -0.9, 0, 'e'], [-0.27, bottom(-0.27) + 0.02]], '#228f9f', '#ffd345');
    fan([[-0.27, bottom(-0.27) + 0.02], [-0.32, -0.8, 0, 'e'], [-0.41, bottom(-0.41) + 0.02]], '#228f9f', '#ffd345');
    pectoral([[0.18, -0.14, 0.42, 'b'], [0.05, -0.34, 1.05, 'e'], [-0.14, -0.62, 1.38, 'e'], [-0.02, -0.22, 0.46, 'b']], '#f0b93a', '#ffe078', 0.12);
  } else if (id === 'arapaima') {
    tailFin({ len: 0.26, topH: 0.5, botH: 0.5, fork: 1.04, base: '#c64a2e', edge: '#ff9344' });
    fan([[-0.25, top(-0.25) - 0.02], [-0.31, 0.88, 0, 'e'], [-0.43, top(-0.43) - 0.02]], '#c64a2e', '#ff8d45');
    fan([[-0.25, bottom(-0.25) + 0.02], [-0.31, -0.88, 0, 'e'], [-0.43, bottom(-0.43) + 0.02]], '#c64a2e', '#ff8d45');
    fan([[-0.38, bottom(-0.38) + 0.02], [-0.42, -0.72, 0, 'e'], [-0.47, bottom(-0.47) + 0.02]], '#c64a2e', '#ff8d45');
    pectoral([[0.17, -0.2, 0.42, 'b'], [0.08, -0.32, 0.95, 'e'], [-0.04, -0.66, 1.05, 'e'], [-0.07, -0.24, 0.46, 'b']], '#c95735', '#ff9a5b', 0.12);
  } else if (id === 'goliath') {
    tailFin({ len: 0.25, topH: 0.48, botH: 0.47, fork: 1.12, base: '#6e5f39', edge: '#ad9760' });
    fan([[0.24, top(0.24) - 0.02], [0.17, 0.86, 0, 'e'], [0.07, top(0.07) - 0.02]], '#6f603a', '#ab945e');
    fan([[0.07, top(0.07) - 0.02], [-0.01, 0.92, 0, 'e'], [-0.12, top(-0.12) - 0.02]], '#6f603a', '#ab945e');
    fan([[-0.12, top(-0.12) - 0.02], [-0.19, 0.84, 0, 'e'], [-0.34, top(-0.34) - 0.02]], '#6f603a', '#ab945e');
    fan([[-0.34, top(-0.34) - 0.02], [-0.4, 0.76, 0, 'e'], [-0.45, top(-0.45) - 0.02]], '#6f603a', '#ab945e');
    fan([[-0.06, bottom(-0.06) + 0.02], [-0.13, -0.86, 0, 'e'], [-0.26, bottom(-0.26) + 0.02]], '#665835', '#a08a55');
    fan([[-0.26, bottom(-0.26) + 0.02], [-0.34, -0.76, 0, 'e'], [-0.43, bottom(-0.43) + 0.02]], '#665835', '#a08a55');
    pectoral([[0.17, -0.16, 0.43, 'b'], [0.1, -0.38, 1.02, 'e'], [-0.12, -0.66, 1.35, 'e'], [-0.06, -0.2, 0.47, 'b']], '#77683f', '#b49c66', 0.13);
  } else if (id === 'shark') {
    tailFin({ len: 0.3, topH: 1.1, botH: 0.72, fork: 0.42, xTop: 1.18, xBot: 0.84, notchY: 0.06, base: '#5a6c73', edge: '#46575d' });
    // primary dorsal
    fan([[0.1, top(0.1) - 0.03], [-0.02, 1.04, 0, 'e'], [-0.09, top(-0.09) - 0.02]], '#5b6d74', '#475960');
    // second dorsal
    fan([[-0.28, top(-0.28) - 0.02], [-0.33, 0.68, 0, 'e'], [-0.37, top(-0.37) - 0.02]], '#5b6d74', '#475960');
    // anal fin
    fan([[-0.28, bottom(-0.28) + 0.02], [-0.34, -0.68, 0, 'e'], [-0.38, bottom(-0.38) + 0.02]], '#5b6d74', '#475960');
    // pelvic fins
    fan([[0.03, bottom(0.03) + 0.02], [-0.02, -0.76, 0, 'e'], [-0.09, bottom(-0.09) + 0.02]], '#5b6d74', '#475960');
    // large swept pectorals
    pectoral([[0.19, -0.16, 0.42, 'b'], [0.08, -0.48, 1.02, 'e'], [-0.07, -0.74, 1.58, 'e'], [-0.13, -0.52, 1.7, 'e'], [-0.02, -0.2, 0.47, 'b']], '#5e7077', '#485a61', 0.06);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aTail', new THREE.Float32BufferAttribute(tail, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/* ------------------------------------------------------------ eyes */

const eyeCache = new Map();
export function getEyeGeometry(cfg) {
  if (eyeCache.has(cfg.id)) return eyeCache.get(cfg.id);
  const L = cfg.length;
  const H = L * cfg.heightRatio;
  const W = L * cfg.widthRatio;
  const e = cfg.eye;
  const eyeR = L * (e.size ?? 0.026);
  const fx = e.x ?? 0.37;
  const ex = (fx - 0.5) * L;
  const r = bodyRadiusAt(cfg, clamp(fx, 0, 0.99));
  const ey = H * (e.y ?? 0.07);
  const ez = W * 0.5 * r * 0.9 + eyeR * 0.12;
  const pieces = [];
  for (const side of [-1, 1]) {
    const irisGeo = new THREE.SphereGeometry(eyeR, 10, 8);
    const irisM = new THREE.Matrix4().compose(
      new THREE.Vector3(ex, ey, side * ez),
      new THREE.Quaternion(),
      new THREE.Vector3(1.0, 0.95, 0.72)
    );
    pieces.push({ geo: irisGeo, matrix: irisM, color: e.iris ?? '#e2b04f' });
    const pupilGeo = new THREE.SphereGeometry(eyeR * 0.58, 8, 6);
    const pupilM = new THREE.Matrix4().compose(
      new THREE.Vector3(ex + eyeR * 0.06, ey, side * (ez + eyeR * 0.26)),
      new THREE.Quaternion(),
      new THREE.Vector3(1, 1, 0.72)
    );
    pieces.push({ geo: pupilGeo, matrix: pupilM, color: '#04080a' });
  }
  const geo = mergeGeoms(pieces);
  eyeCache.set(cfg.id, geo);
  return geo;
}

/* ------------------------------------------------------------ materials */

let eyeMaterial = null;
export function getEyeMaterial() {
  if (!eyeMaterial) {
    eyeMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.35 });
  }
  return eyeMaterial;
}

const matCache = new Map();
export function getFishMaterial(cfg, uTime) {
  if (matCache.has(cfg.id)) return matCache.get(cfg.id);
  const mat = new THREE.MeshStandardMaterial({
    map: getSkinTexture(cfg.id),
    vertexColors: true,
    roughness: cfg.roughness ?? 0.38,
    metalness: cfg.metalness ?? 0.25,
    side: THREE.DoubleSide,
  });
  const amp = (cfg.swimAmp * cfg.length).toFixed(4);
  const speed = cfg.swimSpeed.toFixed(3);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader =
      'uniform float uTime;\nattribute float aTail;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 fishRootPos = modelMatrix[3].xyz;
        #ifdef USE_INSTANCING
          fishRootPos += instanceMatrix[3].xyz;
        #endif
        float fishPhase = fishRootPos.x * 1.73 + fishRootPos.z * 1.31 + fishRootPos.y * 0.77;
        transformed.z += sin(uTime * ${speed} + fishPhase) * aTail * ${amp};`
      );
  };
  mat.customProgramCacheKey = () => 'fish-swim-' + cfg.id;
  matCache.set(cfg.id, mat);
  return mat;
}
