import * as THREE from 'three';
import { clamp, damp, lerp, TAU } from './utils.js';

/* ------------------------------------------------------------ speargun shop data */

export const GUN_ORDER = ['reef', 'carbon', 'titan', 'abyss'];

export const GUNS = {
  reef: {
    id: 'reef', name: 'Reef Runner', tier: 'Entry Glass', price: 0,
    damage: 66, projectileSpeed: 33, reloadTime: 1.25, range: 25,
    blurb: 'Hand-laminated mahogany railgun. Honest, forgiving, and ready for reef fish.',
    accentText: 'BALANCED',
    colors: { stock: '#74492a', stockRough: 0.62, stockMetal: 0.05, metal: '#2b3238', metalRough: 0.36, metalMetal: 0.8, accent: '#ff8b46', band: '#d96b2f', grip: '#17191c', reel: '#ff8b46' },
  },
  carbon: {
    id: 'carbon', name: 'Carbon Ghost', tier: 'Precision Carbon', price: 240,
    damage: 94, projectileSpeed: 42, reloadTime: 0.94, range: 30,
    blurb: 'Feather-light carbon barrel and a slick trigger. Fast spears for fast fish.',
    accentText: 'HIGH VELOCITY',
    colors: { stock: '#0e232a', stockRough: 0.32, stockMetal: 0.45, metal: '#4f6068', metalRough: 0.26, metalMetal: 0.88, accent: '#4fe3d0', band: '#22b8b0', grip: '#0c1418', reel: '#4fe3d0' },
  },
  titan: {
    id: 'titan', name: 'Titan Roller', tier: 'Roller Heavy', price: 560,
    damage: 128, projectileSpeed: 36, reloadTime: 1.2, range: 31,
    blurb: 'Twin-band roller muzzle built to stop armoured giants in their tracks.',
    accentText: 'HEAVY HITTER',
    colors: { stock: '#3e2a1a', stockRough: 0.55, stockMetal: 0.1, metal: '#927d56', metalRough: 0.34, metalMetal: 0.85, accent: '#ffb347', band: '#d7592d', grip: '#181411', reel: '#ffb347' },
  },
  abyss: {
    id: 'abyss', name: 'Abyss Railgun', tier: 'Prototype', price: 1150,
    damage: 175, projectileSpeed: 50, reloadTime: 0.8, range: 36,
    blurb: 'A titanium railgun with a magnetic trigger. Nothing on the reef survives a clean hit.',
    accentText: 'APEX PREDATOR',
    colors: { stock: '#0a2b4a', stockRough: 0.24, stockMetal: 0.6, metal: '#bdd3e3', metalRough: 0.18, metalMetal: 0.95, accent: '#ffd66b', band: '#3f8cff', grip: '#07131f', reel: '#ffd66b' },
  },
};

export function gunStatBars(spec) {
  const power = clamp(Math.round(((spec.damage - 50) / 130) * 100), 8, 100);
  const speedRaw = clamp(((spec.projectileSpeed - 28) / 24) * 0.55 + ((1.45 - spec.reloadTime) / 0.7) * 0.45, 0, 1);
  const speed = clamp(Math.round(speedRaw * 100), 8, 100);
  return { power, speed, range: spec.range };
}

/* ------------------------------------------------------------ model helpers */

function std(color, o = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: o.roughness ?? 0.5, metalness: o.metalness ?? 0.2, emissive: o.emissive ?? 0x000000, emissiveIntensity: o.emissiveIntensity ?? 0, side: o.side ?? THREE.FrontSide });
}

function addMesh(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.scale.set(scale[0], scale[1], scale[2]);
  parent.add(m);
  return m;
}

const _UP = new THREE.Vector3(0, 1, 0);
function rodBetween(parent, a, b, radius, mat, radial = 8) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, radial, 1);
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(va).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(_UP, dir.normalize());
  parent.add(m);
  return m;
}

function capsuleBetween(parent, a, b, radius, mat, radial = 12, cap = 5) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const dist = dir.length();
  const geo = new THREE.CapsuleGeometry(radius, Math.max(0.004, dist - radius * 1.6), cap, radial);
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(va).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(_UP, dir.normalize());
  parent.add(m);
  return m;
}

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function extrudedFront(shape, depth, curveSegments = 5) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments });
  geo.translate(0, 0, -depth);
  geo.computeVertexNormals();
  return geo;
}

/* ------------------------------------------------------------ speargun model */

export const MUZZLE_LOCAL = new THREE.Vector3(0, 0.062, -1.36);

export function buildGunModel(spec) {
  const c = spec.colors;
  const group = new THREE.Group();
  const stockMat = std(c.stock, { roughness: c.stockRough, metalness: c.stockMetal });
  const metalMat = std(c.metal, { roughness: c.metalRough, metalness: c.metalMetal });
  const accentMat = std(c.accent, { roughness: 0.35, metalness: 0.55 });
  const bandMat = std(c.band, { roughness: 0.62, metalness: 0.05 });
  const gripMat = std(c.grip, { roughness: 0.82, metalness: 0.02 });
  const steelMat = std('#d7e2e6', { roughness: 0.16, metalness: 0.96 });
  const darkMat = std('#0c1114', { roughness: 0.5, metalness: 0.4 });

  // stock / barrel
  addMesh(group, new THREE.BoxGeometry(0.052, 0.07, 0.64), stockMat, [0, 0.002, -0.155]);
  addMesh(group, new THREE.BoxGeometry(0.03, 0.026, 0.40), stockMat, [0, 0.036, -0.34]);
  const barrel = new THREE.CylinderGeometry(0.021, 0.024, 1.02, 10, 1);
  barrel.rotateX(Math.PI / 2);
  addMesh(group, barrel, metalMat, [0, 0.036, -0.46]);
  // muzzle housing
  addMesh(group, new THREE.BoxGeometry(0.07, 0.07, 0.085), metalMat, [0, 0.038, -0.955]);
  addMesh(group, new THREE.BoxGeometry(0.082, 0.012, 0.11), accentMat, [0, 0.036, -0.955]);
  // side accent inlays
  addMesh(group, new THREE.BoxGeometry(0.004, 0.018, 0.34), accentMat, [0.0275, 0.008, -0.16]);
  addMesh(group, new THREE.BoxGeometry(0.004, 0.018, 0.34), accentMat, [-0.0275, 0.008, -0.16]);
  // grip
  addMesh(group, new THREE.BoxGeometry(0.044, 0.155, 0.062), gripMat, [0, -0.085, 0.03], [-0.28, 0, 0]);
  addMesh(group, new THREE.BoxGeometry(0.05, 0.028, 0.075), gripMat, [0, -0.158, 0.047], [-0.28, 0, 0]);
  // trigger guard + trigger
  const guardGeo = new THREE.TorusGeometry(0.032, 0.0055, 6, 12, Math.PI);
  addMesh(group, guardGeo, metalMat, [0, -0.046, -0.03], [0, Math.PI / 2, 0.25]);
  addMesh(group, new THREE.BoxGeometry(0.008, 0.034, 0.012), accentMat, [0, -0.036, -0.014], [0.35, 0, 0]);
  // reel under the stock
  const reel = new THREE.CylinderGeometry(0.048, 0.048, 0.062, 16, 1);
  reel.rotateZ(Math.PI / 2);
  addMesh(group, reel, accentMat, [0.012, -0.056, -0.2]);
  const reelCore = new THREE.CylinderGeometry(0.022, 0.022, 0.07, 12, 1);
  reelCore.rotateZ(Math.PI / 2);
  addMesh(group, reelCore, darkMat, [0.012, -0.056, -0.2]);
  addMesh(group, new THREE.BoxGeometry(0.012, 0.055, 0.016), metalMat, [0.05, -0.085, -0.17], [0.5, 0, 0]);
  // line guide
  const guide = new THREE.TorusGeometry(0.02, 0.005, 5, 10);
  addMesh(group, guide, metalMat, [0, 0.038, 0.125]);
  // twin rubber bands
  rodBetween(group, [0.028, 0.04, -0.92], [0.022, 0.06, -0.12], 0.0075, bandMat, 6);
  rodBetween(group, [-0.028, 0.04, -0.92], [-0.022, 0.06, -0.12], 0.0075, bandMat, 6);
  // roller wheel at the muzzle for Titan / Abyss
  if (spec.id === 'titan' || spec.id === 'abyss') {
    const wheel = new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14, 1);
    wheel.rotateZ(Math.PI / 2);
    addMesh(group, wheel, accentMat, [0, 0.02, -1.0]);
    addMesh(group, wheel, accentMat, [0, -0.002, -0.905], [0, 0, 0], [0.7, 0.9, 0.7]);
  }
  // spear shaft + flopper tip
  const shaft = new THREE.CylinderGeometry(0.0085, 0.0085, 1.33, 7, 1);
  shaft.rotateX(Math.PI / 2);
  const spearMat = std('#e4edf0', { roughness: 0.15, metalness: 0.97 });
  const spear = addMesh(group, shaft, spearMat, [0, 0.062, -0.585]);
  const tip = new THREE.ConeGeometry(0.024, 0.125, 7, 1);
  tip.rotateX(-Math.PI / 2);
  addMesh(group, tip, steelMat, [0, 0.062, -1.3]);
  addMesh(group, new THREE.BoxGeometry(0.016, 0.036, 0.07), steelMat, [0.022, 0.05, -1.255], [0, 0, -0.5]);

  group.userData = { spear, muzzle: MUZZLE_LOCAL.clone(), spec: spec.id };
  return group;
}

/* ------------------------------------------------------------ diver */

export function createDiver() {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';

  const suitMat = std('#0b1a24', { roughness: 0.5, metalness: 0.14 });
  const suitDeep = std('#07131b', { roughness: 0.58, metalness: 0.1 });
  const panelMat = std('#0e7f91', { roughness: 0.44, metalness: 0.22 });
  const accentMat = std('#ff7a3d', { roughness: 0.5, metalness: 0.12 });
  const rubberMat = std('#0a0d10', { roughness: 0.7, metalness: 0.06 });
  const rubberSoft = std('#11161a', { roughness: 0.86, metalness: 0.02 });
  const skinMat = std('#b98263', { roughness: 0.62, metalness: 0.0 });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x020507, roughness: 0.04, metalness: 1.0, emissive: 0x0a2230, emissiveIntensity: 0.55 });
  const chromeMat = std('#c2d1d6', { roughness: 0.2, metalness: 0.92 });
  const leadMat = std('#343b41', { roughness: 0.52, metalness: 0.68 });
  const finMat = std('#0c2b39', { roughness: 0.32, metalness: 0.36, side: THREE.DoubleSide });
  const railMat = std('#1fb4c8', { roughness: 0.32, metalness: 0.5 });
  const watchGlass = new THREE.MeshStandardMaterial({ color: 0x0a1a22, roughness: 0.12, metalness: 0.6, emissive: 0x35d8ff, emissiveIntensity: 0.85 });

  /* ---------- torso, prone along Z (head toward -Z, fins toward +Z) ---------- */
  const body = new THREE.Group();
  root.add(body);

  const chestGeo = new THREE.CapsuleGeometry(0.205, 0.3, 7, 16);
  chestGeo.rotateX(Math.PI / 2);
  addMesh(body, chestGeo, suitMat, [0, 0, -0.17], [0, 0, 0], [1.08, 0.68, 1]);

  const hipGeo = new THREE.CapsuleGeometry(0.168, 0.1, 6, 14);
  hipGeo.rotateX(Math.PI / 2);
  addMesh(body, hipGeo, suitMat, [0, -0.004, 0.13], [0, 0, 0], [1.02, 0.7, 1]);

  // chest loading pad (front/underside), back protection panel and zip
  const padGeo = new THREE.CapsuleGeometry(0.095, 0.2, 5, 12);
  padGeo.rotateX(Math.PI / 2);
  addMesh(body, padGeo, rubberSoft, [0, -0.112, -0.22], [0, 0, 0], [1.1, 0.36, 0.9]);
  addMesh(body, new THREE.BoxGeometry(0.006, 0.012, 0.46), chromeMat, [0, 0.137, -0.11]);
  const backPanelGeo = new THREE.CapsuleGeometry(0.08, 0.24, 5, 12);
  backPanelGeo.rotateX(Math.PI / 2);
  addMesh(body, backPanelGeo, panelMat, [0, 0.107, -0.19], [0, 0, 0], [1.38, 0.36, 1.02]);
  addMesh(body, new THREE.BoxGeometry(0.13, 0.012, 0.028), accentMat, [-0.035, 0.139, -0.34]);
  addMesh(body, new THREE.BoxGeometry(0.058, 0.012, 0.026), accentMat, [0, 0.128, 0.02]);
  // side torso panels
  for (const s of [-1, 1]) {
    const sideGeo = new THREE.CapsuleGeometry(0.052, 0.24, 4, 10);
    sideGeo.rotateX(Math.PI / 2);
    addMesh(body, sideGeo, panelMat, [s * 0.208, 0.0, -0.17], [0, 0, 0], [0.42, 0.95, 1.0]);
    addMesh(body, new THREE.BoxGeometry(0.016, 0.03, 0.24), accentMat, [s * 0.196, 0.074, -0.18]);
  }
  // collar
  addMesh(body, new THREE.TorusGeometry(0.086, 0.02, 7, 18), rubberSoft, [0, 0.012, -0.43], [0, 0, 0], [1.05, 1.0, 0.85]);

  // weight belt with lead blocks and buckle
  const beltGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.074, 24, 1, true);
  beltGeo.rotateX(Math.PI / 2);
  addMesh(body, beltGeo, rubberMat, [0, -0.002, 0.125], [0, 0, 0], [1.03, 0.76, 1]);
  for (const a of [0.55, 2.0, 3.7, 5.2]) {
    addMesh(body, new THREE.BoxGeometry(0.064, 0.036, 0.062), leadMat, [Math.cos(a) * 0.19, Math.sin(a) * 0.143, 0.125], [0, 0, a + Math.PI / 2]);
  }
  addMesh(body, new THREE.BoxGeometry(0.07, 0.032, 0.028), chromeMat, [0, 0.148, 0.125]);
  addMesh(body, new THREE.BoxGeometry(0.046, 0.018, 0.032), accentMat, [0, 0.151, 0.125]);

  /* ---------- head, hood, low-volume black mask, snorkel ---------- */
  const head = new THREE.Group();
  head.position.set(0, 0.03, -0.45);
  body.add(head);

  const hoodGeo = new THREE.SphereGeometry(0.128, 24, 18);
  addMesh(head, hoodGeo, suitMat, [0, 0.02, -0.07], [0, 0, 0], [0.95, 1.03, 1.1]);
  // hood seams & panel
  addMesh(head, new THREE.TorusGeometry(0.118, 0.006, 5, 22), panelMat, [0, 0.022, -0.07], [Math.PI / 2, 0, 0], [0.98, 1.08, 1.0]);
  // lower face (visible beneath the mask)
  const faceGeo = new THREE.SphereGeometry(0.09, 20, 16);
  addMesh(head, faceGeo, skinMat, [0, -0.058, -0.112], [0, 0, 0], [0.82, 0.79, 0.96]);
  // jaw / chin shading & mouth
  addMesh(head, new THREE.BoxGeometry(0.04, 0.007, 0.006), std('#6a4035', { roughness: 0.6 }), [0, -0.086, -0.193]);
  addMesh(head, new THREE.BoxGeometry(0.028, 0.004, 0.006), std('#9c6853', { roughness: 0.58 }), [0, -0.097, -0.188]);
  // hood chin strap
  addMesh(head, new THREE.BoxGeometry(0.018, 0.085, 0.018), rubberMat, [0.086, -0.058, -0.1], [0.2, 0, 0.12]);
  addMesh(head, new THREE.BoxGeometry(0.018, 0.085, 0.018), rubberMat, [-0.086, -0.058, -0.1], [0.2, 0, -0.12]);

  const mask = new THREE.Group();
  mask.position.set(0, -0.006, -0.236);
  head.add(mask);
  // silicone skirt / frame
  const skirtMat = std('#0a0c0f', { roughness: 0.62, metalness: 0.05 });
  for (const s of [-1, 1]) {
    const frame = addMesh(mask, extrudedFront(roundedRectShape(0.102, 0.073, 0.024), 0.034), skirtMat, [s * 0.046, 0.004, -0.004], [0, -s * 0.17, 0]);
    frame.renderOrder = 1;
    addMesh(mask, extrudedFront(roundedRectShape(0.079, 0.051, 0.016), 0.008), lensMat, [s * 0.047, 0.004, -0.009], [0, -s * 0.17, 0]);
    // tiny rim highlight
    addMesh(mask, new THREE.BoxGeometry(0.012, 0.006, 0.01), rubberMat, [s * 0.128, 0.0, 0.022], [0, 0, 0]);
  }
  // bridge and nose pocket
  addMesh(mask, new THREE.BoxGeometry(0.034, 0.024, 0.03), skirtMat, [0, 0.008, 0.002]);
  const noseGeo = new THREE.SphereGeometry(0.04, 14, 10);
  addMesh(mask, noseGeo, skirtMat, [0, -0.032, 0.014], [0, 0, 0], [1.05, 0.82, 0.95]);
  // wide silicone strap around the hood
  const strapGeo = new THREE.TorusGeometry(0.136, 0.0115, 6, 30);
  strapGeo.rotateX(Math.PI / 2);
  addMesh(head, strapGeo, skirtMat, [0, 0.012, -0.07], [0, 0, 0], [0.93, 1.0, 1.07]);
  addMesh(head, new THREE.BoxGeometry(0.018, 0.03, 0.034), rubberMat, [0.124, 0.008, -0.045]);
  addMesh(head, new THREE.BoxGeometry(0.018, 0.03, 0.034), rubberMat, [-0.124, 0.008, -0.045]);

  // snorkel on the diver's left side, rising above the hood
  const snorkelPts = [
    new THREE.Vector3(0.108, -0.074, -0.176),
    new THREE.Vector3(0.14, -0.042, -0.122),
    new THREE.Vector3(0.158, 0.035, -0.088),
    new THREE.Vector3(0.154, 0.13, -0.078),
    new THREE.Vector3(0.146, 0.26, -0.07),
    new THREE.Vector3(0.15, 0.32, -0.068),
  ];
  const snorkelCurve = new THREE.CatmullRomCurve3(snorkelPts);
  addMesh(head, new THREE.TubeGeometry(snorkelCurve, 26, 0.0115, 8, false), rubberMat);
  // snorkel accent band & mouthpiece
  addMesh(head, new THREE.CylinderGeometry(0.0135, 0.0135, 0.035, 10), accentMat, [0.151, 0.225, -0.074], [0.04, 0, 0.03]);
  addMesh(head, new THREE.CylinderGeometry(0.0138, 0.0142, 0.018, 10), skirtMat, [0.15, 0.322, -0.068], [0.02, 0, 0.04]);
  addMesh(head, new THREE.BoxGeometry(0.026, 0.022, 0.062), rubberMat, [0.108, -0.076, -0.168], [0.25, 0.3, 0]);
  // mask clip holding the snorkel
  addMesh(head, new THREE.BoxGeometry(0.022, 0.036, 0.026), rubberSoft, [0.132, -0.012, -0.162], [0, 0, 0.2]);

  /* ---------- arms & gun mount (aim rig pivots at shoulders) ---------- */
  const aimRig = new THREE.Group();
  aimRig.position.set(0, 0.0, -0.24);
  body.add(aimRig);

  // shoulder caps
  for (const s of [-1, 1]) {
    addMesh(aimRig, new THREE.SphereGeometry(0.093, 16, 12), suitMat, [s * 0.232, -0.004, 0.008], [0, 0, 0], [1.0, 0.86, 1.0]);
    addMesh(aimRig, new THREE.BoxGeometry(0.028, 0.034, 0.1), panelMat, [s * 0.292, 0.02, 0.0], [0, 0, s * -0.25]);
  }
  // right arm holding the gun
  const shR = [0.232, -0.004, 0.008], elR = [0.3, -0.118, -0.15], haR = [0.152, -0.088, -0.3];
  capsuleBetween(aimRig, shR, elR, 0.063, suitMat, 12, 5);
  capsuleBetween(aimRig, elR, haR, 0.052, suitMat, 12, 5);
  addMesh(aimRig, new THREE.SphereGeometry(0.067, 12, 10), suitDeep, elR);
  // right glove
  addMesh(aimRig, new THREE.SphereGeometry(0.054, 14, 10), rubberSoft, [haR[0], haR[1] - 0.012, haR[2] - 0.012], [0.35, 0, 0], [0.92, 0.82, 1.22]);
  addMesh(aimRig, new THREE.TorusGeometry(0.049, 0.012, 6, 14), panelMat, [0.196, -0.072, -0.253], [1.08, 0.45, 0.2]);

  // left arm streamlined forward
  const shL = [-0.232, -0.004, 0.008], elL = [-0.3, -0.078, -0.155], haL = [-0.265, -0.115, -0.4];
  capsuleBetween(aimRig, shL, elL, 0.063, suitMat, 12, 5);
  capsuleBetween(aimRig, elL, haL, 0.052, suitMat, 12, 5);
  addMesh(aimRig, new THREE.SphereGeometry(0.067, 12, 10), suitDeep, elL);
  addMesh(aimRig, new THREE.SphereGeometry(0.055, 14, 10), rubberSoft, [haL[0], haL[1] - 0.01, haL[2] - 0.028], [0, 0, 0], [0.86, 0.78, 1.38]);
  addMesh(aimRig, new THREE.TorusGeometry(0.049, 0.012, 6, 14), panelMat, [-0.277, -0.1, -0.337], [1.18, -0.28, 0.1]);
  // dive computer on left wrist
  const watchPos = [-0.279, -0.09, -0.305];
  addMesh(aimRig, new THREE.CylinderGeometry(0.057, 0.057, 0.034, 16), rubberMat, watchPos, [1.16, -0.27, 0.12]);
  addMesh(aimRig, new THREE.CylinderGeometry(0.042, 0.042, 0.014, 18), standardSafe(watchGlass), [-0.262, -0.058, -0.31], [1.16, -0.27, 0.12]);
  // fingertips on left glove
  for (let f = -1; f <= 1; f++) {
    capsuleBetween(aimRig, [haL[0] + f * 0.026, haL[1] - 0.012, haL[2] - 0.07], [haL[0] + f * 0.03, haL[1] - 0.016, haL[2] - 0.125], 0.015, rubberSoft, 7, 3);
  }

  // gun mount
  const gunMount = new THREE.Group();
  gunMount.position.set(haR[0] + 0.006, haR[1] + 0.004, haR[2] - 0.012);
  aimRig.add(gunMount);
  // right-hand fingers wrapping the grip
  for (let f = -1; f <= 1; f++) {
    capsuleBetween(aimRig, [haR[0] + 0.04, haR[1] - 0.035, haR[2] - 0.04 + f * 0.018], [haR[0] - 0.02, haR[1] - 0.065, haR[2] - 0.06 + f * 0.018], 0.014, rubberSoft, 7, 3);
  }

  /* ---------- legs & long freediving fins ---------- */
  function buildFinBlade() {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.085, 0.1, 0.108, 0.34);
    shape.quadraticCurveTo(0.118, 0.62, 0.064, 0.85);
    shape.quadraticCurveTo(0, 0.94, -0.064, 0.85);
    shape.quadraticCurveTo(-0.118, 0.62, -0.108, 0.34);
    shape.quadraticCurveTo(-0.085, 0.1, 0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: false, curveSegments: 8 });
    geo.rotateX(Math.PI / 2);
    geo.translate(0, 0.008, 0);
    const g = new THREE.Group();
    addMesh(g, geo, finMat);
    // rails along the blade edges
    const railCurveR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.078, 0.006, 0.1), new THREE.Vector3(0.104, 0.006, 0.34), new THREE.Vector3(0.103, 0.006, 0.6), new THREE.Vector3(0.055, 0.006, 0.855),
    ]);
    const railCurveL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.078, 0.006, 0.1), new THREE.Vector3(-0.104, 0.006, 0.34), new THREE.Vector3(-0.103, 0.006, 0.6), new THREE.Vector3(-0.055, 0.006, 0.855),
    ]);
    addMesh(g, new THREE.TubeGeometry(railCurveR, 14, 0.011, 6, false), railMat);
    addMesh(g, new THREE.TubeGeometry(railCurveL, 14, 0.011, 6, false), railMat);
    // centre water channel spine
    addMesh(g, new THREE.CapsuleGeometry(0.012, 0.42, 3, 6), panelMat, [0, 0.014, 0.44], [Math.PI / 2, 0, 0]);
    return g;
  }

  const legs = [];
  for (const s of [-1, 1]) {
    const upper = new THREE.Group();
    upper.position.set(s * 0.098, -0.008, 0.25);
    body.add(upper);
    capsuleBetween(upper, [0, 0, 0], [0, -0.004, 0.36], 0.087, suitMat, 12, 5);
    addMesh(upper, new THREE.SphereGeometry(0.09, 12, 10), suitMat, [0, -0.004, 0.0], [0, 0, 0], [1.05, 0.86, 1.0]);
    addMesh(upper, new THREE.BoxGeometry(0.016, 0.05, 0.26), panelMat, [s * 0.08, 0.032, 0.18]);
    addMesh(upper, new THREE.SphereGeometry(0.084, 12, 10), suitDeep, [0, 0.0, 0.36], [0, 0, 0], [0.98, 0.9, 0.85]);

    const lower = new THREE.Group();
    lower.position.set(0, 0.0, 0.36);
    upper.add(lower);
    capsuleBetween(lower, [0, 0, 0.0], [0, 0, 0.33], 0.068, suitMat, 12, 5);
    addMesh(lower, new THREE.SphereGeometry(0.077, 12, 10), suitMat, [0, -0.014, 0.11], [0, 0, 0], [0.92, 1.0, 1.15]);
    addMesh(lower, new THREE.TorusGeometry(0.049, 0.011, 6, 14), panelMat, [0, 0, 0.3], [Math.PI / 2, 0, 0], [1.02, 1.0, 0.95]);
    // bootie / foot pocket
    addMesh(lower, new THREE.CapsuleGeometry(0.056, 0.085, 4, 10), rubberMat, [0, -0.006, 0.38], [Math.PI / 2, 0, 0], [0.98, 0.82, 1.0]);

    const fin = new THREE.Group();
    fin.position.set(0, -0.012, 0.4);
    lower.add(fin);
    fin.add(buildFinBlade());
    // foot pocket over blade root
    addMesh(fin, new THREE.CapsuleGeometry(0.06, 0.09, 4, 10), rubberSoft, [0, 0.004, 0.03], [Math.PI / 2, 0, 0], [1.02, 0.82, 1.05]);
    addMesh(fin, new THREE.BoxGeometry(0.022, 0.022, 0.11), railMat, [s * 0.07, 0.016, 0.05], [0, s * 0.1, 0]);
    legs.push({ side: s, upper, lower, fin });
  }

  const snorkelTipLocal = new THREE.Vector3(0.15, 0.33, -0.068);
  const state = { swimPhase: Math.random() * TAU };

  const diver = {
    root,
    body,
    head,
    mask,
    aimRig,
    gunMount,
    legs,
    state,
    headPos: new THREE.Vector3(0, 0.03, -0.45),
    getSnorkelWorld(target) {
      root.updateMatrixWorld(true);
      return target.copy(snorkelTipLocal).applyMatrix4(head.matrixWorld);
    },
    getMuzzleWorld(target) {
      root.updateMatrixWorld(true);
      return target.copy(MUZZLE_LOCAL).applyMatrix4(gunMount.matrixWorld);
    },
    /**
     * Animate the diver. opts: { hero, pitch, speed, aiming, reloadDip, recoil, kickBoost }
     */
    update(dt, time, opts = {}) {
      const hero = !!opts.hero;
      const pitch = opts.pitch ?? 0;
      const speed = opts.speed ?? 0;
      const aiming = !!opts.aiming;
      const dip = opts.reloadDip ?? 0;
      const recoil = opts.recoil ?? 0;
      const kickRate = hero ? 2.35 : 2.2 + clamp(speed, 0, 7) * 0.62 + (opts.kickBoost ? 3.2 : 0);
      state.swimPhase += dt * kickRate;
      const amp = hero ? 0.3 : clamp(0.2 + speed * 0.055, 0.2, 0.5) * (aiming ? 0.72 : 1) * (opts.kickBoost ? 1.3 : 1);
      for (const leg of legs) {
        const ph = state.swimPhase - (leg.side < 0 ? 0 : Math.PI);
        const swing = Math.sin(ph) * amp * 0.62;
        leg.upper.rotation.x = swing + 0.06;
        leg.upper.rotation.y = leg.side * 0.035;
        leg.lower.rotation.x = Math.max(0, Math.sin(ph - 0.75)) * amp * 1.15 + 0.12;
        leg.fin.rotation.x = Math.sin(ph - 1.65) * amp * 1.35 - 0.06;
      }
      if (hero) {
        aimRig.rotation.x = -0.12 + Math.sin(time * 0.55) * 0.035;
        aimRig.rotation.y = 0.07 + Math.sin(time * 0.4) * 0.025;
        head.rotation.x = 0.06 + Math.sin(time * 0.5) * 0.025;
        head.rotation.y = Math.sin(time * 0.42) * 0.08;
        body.rotation.x = Math.sin(time * 0.5) * 0.02;
        body.rotation.z = Math.sin(time * 0.37) * 0.025;
      } else {
        aimRig.rotation.x = pitch * 0.65 - dip * 0.5 - recoil * 0.06;
        aimRig.rotation.y = 0;
        head.rotation.x = pitch * 0.3 + 0.06 + Math.sin(time * 0.7) * 0.015;
        head.rotation.y = Math.sin(time * 0.45) * 0.05;
        body.rotation.x = 0;
        body.rotation.z = 0;
      }
      gunMount.position.x = 0.158;
      gunMount.position.y = -0.084;
      gunMount.position.z = -0.312 + recoil * 0.1;
      gunMount.rotation.x = -recoil * 0.16;
    },
  };
  return diver;
}

function standardSafe(mat) {
  return mat;
}
