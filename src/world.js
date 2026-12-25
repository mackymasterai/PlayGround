import * as THREE from 'three';
import { clamp, lerp, smoothstep, mulberry32, randRange, pick, TAU, mergeGeoms } from './utils.js';

export const WORLD_RADIUS = 42;
export const SUN_DIR = new THREE.Vector3(0.22, 0.92, 0.18).normalize();

export function terrainHeight(x, z) {
  const r = Math.hypot(x, z);
  let h = -14.6 + Math.sin(x * 0.11 + 0.4) * 0.95 + Math.cos(z * 0.13 - 0.6) * 0.85 + Math.sin((x + z) * 0.23 + 1.1) * 0.4;
  h += 2.6 * Math.exp(-(x * x + (z + 8) * (z + 8)) / 130);
  h += 3.4 * Math.exp(-((x + 15) * (x + 15) + (z + 11) * (z + 11)) / 42);
  h += 2.8 * Math.exp(-((x - 16) * (x - 16) + (z + 15) * (z + 15)) / 50);
  h += 1.8 * Math.exp(-((x - 11) * (x - 11) + (z - 4) * (z - 4)) / 24);
  h -= 2.0 * smoothstep(30, 48, r);
  return h;
}

const CAUSTIC_GLSL = /* glsl */ `
float causticPattern(vec2 uv, float time) {
  vec2 p = mod(uv * 6.2831853, 6.2831853) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for (int n = 0; n < 3; n++) {
    float t = time * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 3.0;
  c = 1.17 - pow(c, 1.4);
  return clamp(pow(abs(c), 8.0), 0.0, 2.5);
}
`;

export function addCaustics(material, uTime, strength = 0.35, tint = '#b9f5ff') {
  const color = new THREE.Color(tint);
  const strengthUniform = { value: strength };
  material.userData.causticStrength = strengthUniform;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTimeC = uTime;
    shader.uniforms.uCausticStrength = strengthUniform;
    shader.uniforms.uCausticTint = { value: color };
    shader.vertexShader =
      'varying vec3 vWPosC;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wpC = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wpC = instanceMatrix * wpC;
        #endif
        wpC = modelMatrix * wpC;
        vWPosC = wpC.xyz;`
      );
    shader.fragmentShader =
      `uniform float uTimeC; uniform float uCausticStrength; uniform vec3 uCausticTint; varying vec3 vWPosC;\n${CAUSTIC_GLSL}\n` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
        {
          float cst = causticPattern(vWPosC.xz * 0.55, uTimeC);
          float cfade = smoothstep(-18.0, -1.0, vWPosC.y) * 0.45 + 0.55;
          gl_FragColor.rgb += uCausticTint * cst * uCausticStrength * cfade;
        }`
      );
  };
  material.customProgramCacheKey = () => 'caustics-v1';
  material.needsUpdate = true;
  return material;
}

/* ---------------------------------------------------------------- bubbles */

const BUBBLE_VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
uniform float uHeight;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * projectionMatrix[1][1] * uHeight * 0.5 / max(0.25, -mv.z), 2.0, 140.0);
  vAlpha = aAlpha;
}`;

const BUBBLE_FRAG = /* glsl */ `
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = length(p) * 2.0;
  if (d > 1.0) discard;
  float ring = smoothstep(1.0, 0.82, d) * smoothstep(0.55, 0.78, d);
  float hi = smoothstep(0.26, 0.0, length(p - vec2(-0.15, -0.15)));
  float fill = smoothstep(0.85, 0.3, d) * 0.12;
  float a = (ring * 0.68 + hi * 0.85 + fill) * vAlpha;
  gl_FragColor = vec4(vec3(0.8, 0.97, 1.0), clamp(a, 0.0, 1.0));
}`;

export class BubbleSystem {
  constructor(scene, max = 180) {
    this.max = max;
    this.pool = [];
    this.cursor = 0;
    this.positions = new Float32Array(max * 3);
    this.sizes = new Float32Array(max);
    this.alphas = new Float32Array(max);
    for (let i = 0; i < max; i++) {
      this.pool.push({ life: 0, maxLife: 1, x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, size: 0.08, phase: 0, wob: 0 });
      this.positions[i * 3 + 1] = -100;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    this.material = new THREE.ShaderMaterial({
      uniforms: { uHeight: { value: 800 } },
      vertexShader: BUBBLE_VERT,
      fragmentShader: BUBBLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    scene.add(this.points);
  }

  setHeight(h) {
    this.material.uniforms.uHeight.value = h;
  }

  burst(pos, count = 8, opts = {}) {
    const spread = opts.spread ?? 0.18;
    const rise = opts.rise ?? 1.25;
    const size = opts.size ?? 0.09;
    const dir = opts.dir;
    for (let n = 0; n < count; n++) {
      const b = this.pool[this.cursor];
      this.cursor = (this.cursor + 1) % this.max;
      b.x = pos.x + (Math.random() - 0.5) * spread * 2;
      b.y = pos.y + (Math.random() - 0.5) * spread * 2;
      b.z = pos.z + (Math.random() - 0.5) * spread * 2;
      b.vx = (Math.random() - 0.5) * (opts.turbulence ?? 0.45) + (dir ? dir.x * (opts.impulse ?? 1.2) : 0);
      b.vy = rise * (0.55 + Math.random() * 0.8) + (dir ? dir.y * (opts.impulse ?? 1.2) : 0);
      b.vz = (Math.random() - 0.5) * (opts.turbulence ?? 0.45) + (dir ? dir.z * (opts.impulse ?? 1.2) : 0);
      b.size = size * (0.5 + Math.random() * 0.95);
      b.maxLife = 2.2 + Math.random() * 2.8;
      b.life = b.maxLife;
      b.phase = Math.random() * TAU;
      b.wob = 0.12 + Math.random() * 0.25;
    }
  }

  update(dt, time) {
    const pos = this.positions;
    const sizes = this.sizes;
    const alphas = this.alphas;
    for (let i = 0; i < this.max; i++) {
      const b = this.pool[i];
      if (b.life <= 0) {
        alphas[i] = 0;
        pos[i * 3 + 1] = -100;
        continue;
      }
      b.life -= dt;
      b.vy = lerp(b.vy, 1.15, 1 - Math.exp(-dt * 0.9));
      b.vx *= Math.exp(-dt * 1.6);
      b.vz *= Math.exp(-dt * 1.6);
      b.x += (b.vx + Math.sin(time * 3.1 + b.phase) * b.wob) * dt;
      b.y += b.vy * dt;
      b.z += (b.vz + Math.cos(time * 2.7 + b.phase) * b.wob) * dt;
      if (b.y > -0.08) b.life = Math.min(b.life, 0.15);
      const k = clamp(b.life / b.maxLife, 0, 1);
      pos[i * 3] = b.x;
      pos[i * 3 + 1] = b.y;
      pos[i * 3 + 2] = b.z;
      sizes[i] = b.size * (0.8 + (1 - k) * 0.45);
      alphas[i] = smoothstep(0, 0.08, k) * smoothstep(0, 0.2, 1 - k) * 0.95;
    }
    const geo = this.points.geometry;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
  }
}

/* ---------------------------------------------------------------- world */

export class World {
  constructor(scene, renderer, uTime, quality) {
    this.scene = scene;
    this.renderer = renderer;
    this.uTime = uTime;
    this.quality = quality;
    this.rng = mulberry32(7331);
    this.root = new THREE.Group();
    scene.add(this.root);
    this.colliders = [];
    this.grass = null;
    this.shafts = [];
    this.bubbles = new BubbleSystem(scene, 180);
    this.buildLights();
    this.buildDome();
    this.buildSurface();
    this.buildTerrain();
    this.buildRocks();
    this.buildCorals();
    this.buildGrass();
    this.buildShafts();
    this.buildMarineSnow();
    this.setQuality(quality, true);
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight(0x9eeeff, 0x082b3a, 1.35);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0c9, 2.1);
    this.sun.position.copy(SUN_DIR).multiplyScalar(30);
    this.scene.add(this.sun);
    const fill = new THREE.DirectionalLight(0x3ab7d6, 0.55);
    fill.position.set(-10, -2, -18);
    this.scene.add(fill);
  }

  buildDome() {
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(120, 28, 18),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
        uniforms: {
          uTime: this.uTime,
          uSunDir: { value: SUN_DIR.clone() },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uSunDir;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float h = d.y;
            vec3 deep = vec3(0.012, 0.075, 0.12);
            vec3 horizon = vec3(0.035, 0.24, 0.34);
            vec3 up = vec3(0.16, 0.58, 0.68);
            vec3 col = mix(horizon, deep, smoothstep(0.02, -0.75, h));
            col = mix(col, up, smoothstep(0.0, 0.9, h));
            float sd = max(dot(d, uSunDir), 0.0);
            col += vec3(1.0, 0.93, 0.76) * (pow(sd, 260.0) * 2.4 + pow(sd, 22.0) * 0.55 + pow(sd, 5.0) * 0.22);
            float ripple = sin(d.x * 34.0 + uTime * 0.55) * sin(d.z * 31.0 - uTime * 0.42);
            col += vec3(0.45, 0.91, 1.0) * smoothstep(0.1, 0.85, h) * (0.045 + 0.04 * ripple);
            gl_FragColor = vec4(col, 1.0);
          }`,
      })
    );
    this.dome.renderOrder = -100;
    this.dome.frustumCulled = false;
    this.scene.add(this.dome);
  }

  buildSurface() {
    this.surface = new THREE.Mesh(
      new THREE.PlaneGeometry(170, 170, 1, 1),
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: { uTime: this.uTime },
        vertexShader: /* glsl */ `
          varying vec3 vW;
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            vW = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec3 vW;
          void main() {
            vec2 p = vW.xz * 0.33;
            float w1 = sin(p.x * 1.7 + uTime * 0.9) * cos(p.y * 1.3 - uTime * 0.7);
            float w2 = sin((p.x + p.y) * 2.3 - uTime * 1.1) * sin((p.x - p.y) * 1.9 + uTime * 0.5);
            float w3 = sin(p.x * 4.1 + p.y * 3.2 + uTime * 1.4);
            float glint = smoothstep(0.35, 0.95, w1 * 0.5 + w2 * 0.5 + 0.15) + smoothstep(0.72, 1.0, w3) * 0.5;
            vec3 low = vec3(0.09, 0.42, 0.52);
            vec3 high = vec3(0.62, 0.94, 0.97);
            vec3 col = mix(low, high, clamp(0.48 + 0.32 * w1 + 0.2 * w2, 0.0, 1.0));
            col += vec3(0.95, 0.99, 0.95) * glint * 0.55;
            gl_FragColor = vec4(col, 0.82);
          }`,
      })
    );
    this.surface.rotation.x = Math.PI / 2;
    this.surface.position.y = 0;
    this.surface.renderOrder = 4;
    this.scene.add(this.surface);
  }

  buildTerrain() {
    const seg = this.quality.terrainSeg;
    const size = 140;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const sandA = new THREE.Color('#b8a57b');
    const sandB = new THREE.Color('#8c8f72');
    const sandC = new THREE.Color('#6d8579');
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = terrainHeight(x, z);
      pos.setY(i, y);
      const n1 = 0.5 + 0.5 * Math.sin(x * 0.33 + Math.sin(z * 0.21) * 1.7);
      const n2 = 0.5 + 0.5 * Math.sin(z * 0.27 - x * 0.19 + 1.4);
      tmp.copy(sandA).lerp(sandB, n1 * 0.7).lerp(sandC, smoothstep(11.5, 15.5, -y) * 0.55 + n2 * 0.18);
      const ripple = 0.94 + 0.06 * Math.sin(x * 1.8 + z * 0.9);
      colors[i * 3] = tmp.r * ripple;
      colors[i * 3 + 1] = tmp.g * ripple;
      colors[i * 3 + 2] = tmp.b * ripple;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    this.sandMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.0 });
    addCaustics(this.sandMat, this.uTime, 0.85, '#c5f4ff');
    this.terrain = new THREE.Mesh(geo, this.sandMat);
    this.root.add(this.terrain);

    // Decorative distant reef silhouettes beyond the playable radius
    const farMat = new THREE.MeshStandardMaterial({ color: 0x0c3440, roughness: 1 });
    const rng = mulberry32(99);
    const farGeo = new THREE.IcosahedronGeometry(1, 1);
    const farMesh = new THREE.InstancedMesh(farGeo, farMat, 18);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + rng() * 0.25;
      const r = 50 + rng() * 14;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const s = 5 + rng() * 10;
      dummy.position.set(x, terrainHeight(x, z) + s * 0.15, z);
      dummy.rotation.set(rng(), rng() * 3, rng());
      dummy.scale.set(s * (0.8 + rng() * 0.7), s * (0.9 + rng() * 1.4), s * (0.8 + rng() * 0.7));
      dummy.updateMatrix();
      farMesh.setMatrixAt(i, dummy.matrix);
    }
    this.root.add(farMesh);
  }

  buildRocks() {
    const rng = mulberry32(2024);
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const p = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = 1 + 0.16 * Math.sin(v.x * 5.3 + v.y * 3.1) * Math.cos(v.z * 4.7 + v.x * 1.9) + 0.08 * Math.sin(v.y * 8.2 + v.z * 6.1);
      v.multiplyScalar(n);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0.02, flatShading: true });
    addCaustics(mat, this.uTime, 0.42, '#c5f4ff');
    const items = [];
    const fixed = [
      [-15, -11, 4.6, 3.8, 4.2],
      [16, -15, 4.2, 3.3, 3.8],
      [-5.5, 2.2, 2.0, 1.5, 1.8],
      [7.5, -1.4, 2.4, 1.7, 2.0],
      [11, 4.5, 2.6, 2.0, 2.3],
      [-12, 7, 3.0, 2.2, 2.6],
      [2, -18, 3.5, 2.8, 3.2],
      [-22, 2, 3.6, 2.8, 3.2],
      [22, 0, 3.2, 2.6, 3.0],
    ];
    for (const [x, z, sx, sy, sz] of fixed) items.push({ x, z, sx, sy, sz, collide: true });
    for (let i = 0; i < 28; i++) {
      const a = rng() * TAU;
      const r = 5 + rng() * 28;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r - 4;
      const s = 0.7 + rng() * 1.7;
      items.push({ x, z, sx: s * (0.8 + rng() * 0.6), sy: s * (0.55 + rng() * 0.5), sz: s * (0.8 + rng() * 0.6), collide: s > 1.8 });
    }
    this.rockMesh = new THREE.InstancedMesh(geo, mat, items.length);
    const d = new THREE.Object3D();
    const pal = ['#3d5155', '#4a5a52', '#55584c', '#33484f', '#4d5f5d', '#5b5a4b'];
    const c = new THREE.Color();
    items.forEach((it, i) => {
      const h = terrainHeight(it.x, it.z);
      d.position.set(it.x, h + it.sy * 0.32, it.z);
      d.rotation.set(rng() * 0.5, rng() * TAU, rng() * 0.4);
      d.scale.set(it.sx, it.sy, it.sz);
      d.updateMatrix();
      this.rockMesh.setMatrixAt(i, d.matrix);
      c.set(pick(rng, pal));
      c.offsetHSL(0, 0, (rng() - 0.5) * 0.06);
      this.rockMesh.setColorAt(i, c);
      if (it.collide) this.colliders.push({ x: it.x, z: it.z, r: Math.max(it.sx, it.sz) * 0.74 });
    });
    this.rockMesh.instanceColor.needsUpdate = true;
    this.root.add(this.rockMesh);
  }

  buildCorals() {
    const rng = mulberry32(4477);
    const q = this.quality;
    const branchRatio = clamp(q.fishRatio, 0.55, 1);
    // --- staghorn branches
    const branchGeo = new THREE.CylinderGeometry(0.52, 1, 1, 5, 1);
    branchGeo.translate(0, 0.5, 0);
    const coralMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.02 });
    addCaustics(coralMat, this.uTime, 0.3, '#ffe9df');
    const tipGeo = new THREE.IcosahedronGeometry(1, 0);
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.0, emissive: 0x1a0d10, emissiveIntensity: 0.6 });
    const branchM = [], tipM = [], branchC = [], tipC = [];
    const palettes = [
      ['#ff7c5e', '#ffb26b', '#ffd5a1'],
      ['#c96a9b', '#ee8fb4', '#ffd2dd'],
      ['#f4a33b', '#ffc95c', '#ffe9a8'],
      ['#8f6ed6', '#b795ef', '#eadcff'],
      ['#ff6f61', '#ff9e7d', '#ffe0c9'],
      ['#35b7a6', '#73d7bd', '#d1f8e9'],
    ];
    const clusters = [
      [-6.4, 3.4, 1.0], [6.8, 0.4, 1.05], [1.2, -4.0, 1.2], [-11.2, -2.0, 1.3],
      [-8.5, -11.5, 1.4], [9.2, -11.0, 1.25], [13.6, -5.8, 1.1], [18.2, 4.2, 1.15],
      [-18.6, 8.6, 1.25], [-2.5, 13.8, 0.95], [10.4, 12.8, 1.0], [2.4, 6.6, 0.7],
      [22.0, -6.5, 1.1], [-22.0, -4.0, 1.2], [-14.5, 15.5, 1.0], [15.5, 17.5, 1.1],
      [-4.5, -15.5, 1.2], [7.5, -17.5, 0.95], [-24.5, 14.5, 1.0], [25.0, 10.5, 0.95],
      [3.2, -9.8, 0.85], [-9.0, 9.5, 0.75], [14.5, -20.0, 1.0], [-18.5, -16.0, 1.1],
    ];
    const dummy = new THREE.Object3D();
    const qLean = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const col = new THREE.Color();
    const addBranch = (start, quat, radius, length, color, isTip = false, tipScale = 1.9) => {
      dummy.position.copy(start);
      dummy.quaternion.copy(quat);
      dummy.scale.set(radius, isTip ? radius * tipScale : length, radius);
      dummy.updateMatrix();
      if (isTip) {
        tipM.push(dummy.matrix.clone());
        tipC.push(color.clone());
      } else {
        branchM.push(dummy.matrix.clone());
        branchC.push(color.clone());
      }
    };
    const maxClusters = q.fishRatio < 0.7 ? 15 : clusters.length;
    clusters.slice(0, maxClusters).forEach(([cx, cz, cs], ci) => {
      const baseY = terrainHeight(cx, cz);
      const palette = palettes[ci % palettes.length];
      const n = Math.round((9 + rng() * 6) * (0.65 + branchRatio * 0.55));
      for (let b = 0; b < n; b++) {
        const ang = rng() * TAU;
        const rad = rng() * 0.55 * cs;
        const tilt = 0.2 + rng() * 0.75;
        const yaw = rng() * TAU;
        dir.set(Math.sin(tilt) * Math.cos(yaw), Math.cos(tilt), Math.sin(tilt) * Math.sin(yaw)).normalize();
        qLean.setFromUnitVectors(up, dir);
        const len = (0.65 + rng() * 0.95) * cs;
        const r = (0.05 + rng() * 0.035) * cs;
        pos.set(cx + Math.cos(ang) * rad, baseY + 0.02, cz + Math.sin(ang) * rad);
        const baseCol = new THREE.Color(palette[0]).lerp(new THREE.Color(palette[1]), rng() * 0.55);
        addBranch(pos, qLean, r, len, baseCol);
        const tipPos = new THREE.Vector3(0, len, 0).applyQuaternion(qLean).add(pos);
        addBranch(tipPos, qLean, r, 0, new THREE.Color(palette[2]), true);
        // fork branches
        if (rng() < 0.55) {
          const fq = qLean.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (rng() - 0.5) * 1.25));
          const fStart = new THREE.Vector3(0, len * (0.45 + rng() * 0.2), 0).applyQuaternion(qLean).add(pos);
          const fLen = len * (0.38 + rng() * 0.25);
          addBranch(fStart, fq, r * 0.82, fLen, baseCol.clone().lerp(new THREE.Color(palette[1]), 0.4));
          const fTip = new THREE.Vector3(0, fLen, 0).applyQuaternion(fq).add(fStart);
          addBranch(fTip, fq, r * 0.82, 0, new THREE.Color(palette[2]), true, 1.8);
        }
      }
      // rubble foot
      addBranch(new THREE.Vector3(cx, baseY + 0.02, cz), new THREE.Quaternion(), 0.5 * cs, 0.18 * cs, new THREE.Color('#6f7566'));
    });
    this.branchMesh = new THREE.InstancedMesh(branchGeo, coralMat, branchM.length);
    branchM.forEach((m, i) => {
      this.branchMesh.setMatrixAt(i, m);
      this.branchMesh.setColorAt(i, branchC[i]);
    });
    this.branchMesh.instanceColor.needsUpdate = true;
    this.root.add(this.branchMesh);
    this.tipMesh = new THREE.InstancedMesh(tipGeo, tipMat, tipM.length);
    tipM.forEach((m, i) => {
      this.tipMesh.setMatrixAt(i, m);
      this.tipMesh.setColorAt(i, tipC[i]);
    });
    this.tipMesh.instanceColor.needsUpdate = true;
    this.root.add(this.tipMesh);

    // --- brain corals & boulders
    const brainGeo = new THREE.IcosahedronGeometry(1, 2);
    const bp = brainGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
      const w = 1 + 0.1 * Math.sin(x * 9 + y * 7) * Math.cos(z * 8 + x * 4);
      bp.setXYZ(i, x * w, y * w * 0.72, z * w);
    }
    brainGeo.computeVertexNormals();
    const brainMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.0 });
    addCaustics(brainMat, this.uTime, 0.3, '#fff0dc');
    const brainPal = ['#c7a04e', '#b7774e', '#a86b8f', '#8f9f57', '#c98a62', '#7f9d8e', '#d2b169'];
    const brainMesh = new THREE.InstancedMesh(brainGeo, brainMat, 34);
    const brainPositions = [];
    for (let i = 0; i < 34; i++) {
      const a = rng() * TAU;
      const r = 4 + rng() * 25;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r - 4;
      const s = 0.45 + rng() * 0.85;
      brainPositions.push({ x, z });
      dummy.position.set(x, terrainHeight(x, z) + s * 0.25, z);
      dummy.rotation.set((rng() - 0.5) * 0.2, rng() * TAU, (rng() - 0.5) * 0.2);
      dummy.scale.set(s * (0.9 + rng() * 0.3), s * (0.75 + rng() * 0.35), s * (0.9 + rng() * 0.3));
      dummy.updateMatrix();
      brainMesh.setMatrixAt(i, dummy.matrix);
      col.set(pick(rng, brainPal));
      col.offsetHSL((rng() - 0.5) * 0.03, 0, (rng() - 0.5) * 0.08);
      brainMesh.setColorAt(i, col);
    }
    brainMesh.instanceColor.needsUpdate = true;
    this.root.add(brainMesh);
    this.anemoneSpots = [];
    for (let i = 0; i < brainPositions.length; i += 3) this.anemoneSpots.push(brainPositions[i]);

    // --- table corals
    const tableGeo = new THREE.CylinderGeometry(1, 0.72, 0.2, 10, 1);
    const tp = tableGeo.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const x = tp.getX(i), z = tp.getZ(i);
      const w = 1 + 0.08 * Math.sin(Math.atan2(z, x) * 5 + 1.2);
      tp.setX(i, x * w);
      tp.setZ(i, z * w);
    }
    tableGeo.computeVertexNormals();
    const tableMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.74, metalness: 0.0 });
    addCaustics(tableMat, this.uTime, 0.28, '#ffeedd');
    const tableMesh = new THREE.InstancedMesh(tableGeo, tableMat, 9);
    const tableSpots = [[-7.4, 1.6], [8.4, -3.8], [-10.8, -7.4], [11.6, -12.0], [17.0, 0.8], [-17.5, 5.8], [-3.2, 11.0], [14.0, 10.0], [3.2, -13.5]];
    const tablePal = ['#a77c56', '#b78c62', '#8d7d68', '#b0705a', '#7c8f7a'];
    tableSpots.forEach(([x, z], i) => {
      const s = 0.9 + rng() * 0.9;
      dummy.position.set(x, terrainHeight(x, z) + 0.55 + rng() * 0.35, z);
      dummy.rotation.set((rng() - 0.5) * 0.18, rng() * TAU, (rng() - 0.5) * 0.18);
      dummy.scale.set(s, s * 0.8, s * (0.8 + rng() * 0.3));
      dummy.updateMatrix();
      tableMesh.setMatrixAt(i, dummy.matrix);
      col.set(pick(rng, tablePal));
      tableMesh.setColorAt(i, col);
      // stalk
      const stalkPos = dummy.position;
      addBranch(new THREE.Vector3(x, terrainHeight(x, z), z), new THREE.Quaternion(), 0.18 * s, 0.65, new THREE.Color('#6c6252'));
    });
    tableMesh.instanceColor.needsUpdate = true;
    this.root.add(tableMesh);

    // --- sea fans
    const fanGeo = new THREE.CylinderGeometry(0.55, 1, 1, 4, 1);
    fanGeo.translate(0, 0.5, 0);
    const fanMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const fanPal = ['#d65c8a', '#b066d6', '#f07a6a', '#e8a44a', '#8c6fe0', '#e269a8'];
    const fanM = [], fanC = [];
    const fanSpots = [[-5.6, 0.2], [5.2, 3.0], [-13.5, -4.6], [12.8, -8.8], [16.5, 7.2], [-19.0, 11.0], [0.6, -10.2], [8.8, 15.5], [-9.5, 12.8]];
    fanSpots.forEach(([x, z], fi) => {
      const baseY = terrainHeight(x, z);
      const yaw = rng() * TAU;
      const side = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
      const scale = 0.85 + rng() * 0.65;
      const fc = new THREE.Color(fanPal[fi % fanPal.length]);
      for (let a = -1.05; a <= 1.051; a += 0.15) {
        const len = (0.95 + rng() * 0.65) * scale * (1.0 - Math.abs(a) * 0.28);
        const dx = Math.sin(a) * 0.85, dy = Math.cos(a);
        const d1 = new THREE.Vector3().addScaledVector(side, dx).addScaledVector(up, dy).normalize();
        const d2 = new THREE.Vector3().addScaledVector(side, dx * 1.12).addScaledVector(up, Math.max(0.25, dy - 0.18)).normalize();
        const q1 = new THREE.Quaternion().setFromUnitVectors(up, d1);
        const q2 = new THREE.Quaternion().setFromUnitVectors(up, d2);
        const start = new THREE.Vector3(x, baseY, z).addScaledVector(up, 0.05);
        dummy.position.copy(start); dummy.quaternion.copy(q1); dummy.scale.set(0.045 * scale, len * 0.55, 0.045 * scale); dummy.updateMatrix();
        fanM.push(dummy.matrix.clone()); fanC.push(fc.clone().multiplyScalar(0.85 + rng() * 0.3));
        const mid = start.clone().addScaledVector(d1, len * 0.55);
        dummy.position.copy(mid); dummy.quaternion.copy(q2); dummy.scale.set(0.036 * scale, len * 0.5, 0.036 * scale); dummy.updateMatrix();
        fanM.push(dummy.matrix.clone()); fanC.push(fc.clone().multiplyScalar(0.95 + rng() * 0.3));
        const tip = mid.clone().addScaledVector(d2, len * 0.5);
        dummy.position.copy(tip); dummy.quaternion.copy(q2); dummy.scale.set(0.05 * scale, 0.07 * scale, 0.05 * scale); dummy.updateMatrix();
        fanM.push(dummy.matrix.clone()); fanC.push(fc.clone().lighten(0.15));
      }
    });
    const fanMesh = new THREE.InstancedMesh(fanGeo, fanMat, fanM.length);
    fanM.forEach((m, i) => { fanMesh.setMatrixAt(i, m); fanMesh.setColorAt(i, fanC[i]); });
    fanMesh.instanceColor.needsUpdate = true;
    this.root.add(fanMesh);

    // --- tube sponges
    const spongeGeo = new THREE.CylinderGeometry(0.16, 0.11, 1, 7, 1, true);
    spongeGeo.translate(0, 0.5, 0);
    const spongeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide });
    const spongeM = [], spongeC = [];
    const spongePal = ['#e6b04a', '#d9864a', '#a878c9', '#68b9a1', '#e0c16a'];
    const spongeSpots = [[-4.8, -1.2], [8.8, 2.2], [-12.2, -9.8], [13.2, -13.8], [-18.2, 0.8], [3.4, 12.2]];
    spongeSpots.forEach(([x, z]) => {
      const baseY = terrainHeight(x, z);
      const c0 = new THREE.Color(pick(rng, spongePal));
      for (let k = 0; k < 4; k++) {
        const len = 0.6 + rng() * 0.9;
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 0.45, rng() * TAU, (rng() - 0.5) * 0.45));
        dummy.position.set(x + (rng() - 0.5) * 0.7, baseY, z + (rng() - 0.5) * 0.7);
        dummy.quaternion.copy(q);
        const rad = 0.65 + rng() * 0.7;
        dummy.scale.set(rad, len, rad);
        dummy.updateMatrix();
        spongeM.push(dummy.matrix.clone());
        spongeC.push(c0.clone().offsetHSL(0, 0, (rng() - 0.5) * 0.08));
      }
    });
    this.spongeMesh = new THREE.InstancedMesh(spongeGeo, spongeMat, spongeM.length);
    spongeM.forEach((m, i) => { this.spongeMesh.setMatrixAt(i, m); this.spongeMesh.setColorAt(i, spongeC[i]); });
    this.spongeMesh.instanceColor.needsUpdate = true;
    this.root.add(this.spongeMesh);

    // rebuild branch mesh now that stalks/table stems were appended
    this.branchMesh.dispose();
    this.branchMesh = new THREE.InstancedMesh(branchGeo, coralMat, branchM.length);
    branchM.forEach((m, i) => { this.branchMesh.setMatrixAt(i, m); this.branchMesh.setColorAt(i, branchC[i]); });
    this.branchMesh.instanceColor.needsUpdate = true;
    this.root.add(this.branchMesh);
  }

  buildGrass() {
    const rng = mulberry32(808);
    const segs = 5;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const w = 0.085 * (1 - t * 0.86);
      const y = t;
      const bend = t * t * 0.16;
      pos.push(-w, y, bend, w, y, bend);
      uv.push(0, t, 1, t);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.uTime;
      shader.vertexShader =
        'uniform float uTime;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec3 grassBase = modelMatrix[3].xyz;
          #ifdef USE_INSTANCING
            grassBase += instanceMatrix[3].xyz;
          #endif
          float gy = clamp(transformed.y, 0.0, 2.5);
          float gph = grassBase.x * 0.62 + grassBase.z * 0.51;
          transformed.x += sin(uTime * 1.15 + gph + gy * 1.7) * gy * gy * 0.42;
          transformed.z += cos(uTime * 0.85 + gph * 1.27 + gy * 1.2) * gy * gy * 0.24;`
        );
    };
    mat.customProgramCacheKey = () => 'seagrass-v1';
    const MAX = 240;
    this.grassMat = mat;
    this.grass = new THREE.InstancedMesh(geo, mat, MAX);
    const dummy = new THREE.Object3D();
    const pal = ['#2f7c56', '#3f915a', '#5aa653', '#25715e', '#6da84c', '#3a805f'];
    const centers = [];
    for (let c = 0; c < 22; c++) {
      const a = rng() * TAU, r = 3 + rng() * 26;
      centers.push([Math.cos(a) * r, Math.sin(a) * r - 3]);
    }
    centers.push([-3.5, 9.5], [4.5, 8.2], [-8, 6], [9, 6.5], [-12, -1.5], [13, 1.2]);
    const col = new THREE.Color();
    for (let i = 0; i < MAX; i++) {
      const [cx, cz] = centers[i % centers.length];
      const x = cx + (rng() - 0.5) * 4.6;
      const z = cz + (rng() - 0.5) * 4.6;
      const h = 0.55 + rng() * 1.45;
      dummy.position.set(x, terrainHeight(x, z) - 0.04, z);
      dummy.rotation.set((rng() - 0.5) * 0.25, rng() * TAU, (rng() - 0.5) * 0.28);
      dummy.scale.set(0.85 + rng() * 0.6, h, 0.85 + rng() * 0.6);
      dummy.updateMatrix();
      this.grass.setMatrixAt(i, dummy.matrix);
      col.set(pick(rng, pal)).offsetHSL(0, 0, (rng() - 0.5) * 0.07);
      this.grass.setColorAt(i, col);
    }
    this.grass.instanceColor.needsUpdate = true;
    this.root.add(this.grass);
  }

  buildShafts() {
    const rng = mulberry32(311);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: { uTime: this.uTime, uSeed: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uSeed;
        varying vec2 vUv;
        void main() {
          float x = vUv.x - 0.5 + sin(vUv.y * 4.0 + uTime * 0.25 + uSeed) * 0.06;
          float beam = smoothstep(0.5, 0.02, abs(x));
          beam *= beam;
          float top = smoothstep(1.0, 0.86, vUv.y);
          float fade = smoothstep(0.0, 0.55, vUv.y);
          float flicker = 0.62 + 0.38 * sin(uTime * 0.45 + uSeed * 7.0 + vUv.y * 6.0);
          float a = beam * fade * top * flicker * 0.2;
          gl_FragColor = vec4(vec3(0.66, 0.94, 1.0) * a, a);
        }`,
    });
    const geo = new THREE.PlaneGeometry(1, 1);
    const spots = [
      [-11, 1, 18, 8], [-3, -4, 23, 11], [6, -9, 20, 7], [13, 2, 21, 9],
      [-16, -11, 24, 10], [16, -16, 22, 8], [0, 10, 18, 7], [-8, 14, 21, 8],
      [22, 7, 22, 9], [-23, 2, 20, 8],
    ];
    for (let i = 0; i < 10; i++) {
      const [x, z, h, w] = spots[i];
      const group = new THREE.Group();
      group.position.set(x, 0, z);
      for (let k = 0; k < 2; k++) {
        const m = mat.clone();
        m.uniforms.uTime = this.uTime;
        m.uniforms.uSeed = { value: rng() * 10 + i };
        const mesh = new THREE.Mesh(geo, m);
        mesh.scale.set(w, h, 1);
        mesh.position.y = -h / 2 + 0.3;
        mesh.rotation.y = k * Math.PI / 2;
        group.add(mesh);
      }
      group.rotation.y = rng() * 0.9 - 0.45;
      group.rotation.z = 0.16 + rng() * 0.08;
      group.userData.baseX = x;
      group.userData.phase = rng() * TAU;
      this.root.add(group);
      this.shafts.push(group);
    }
  }

  buildMarineSnow() {
    const MAX = 900;
    this.snowMax = MAX;
    this.snowHalf = 14;
    this.snowPositions = new Float32Array(MAX * 3);
    this.snowVel = new Float32Array(MAX * 3);
    this.snowPhase = new Float32Array(MAX);
    for (let i = 0; i < MAX; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * this.snowHalf * 2;
      this.snowPositions[i * 3 + 1] = -9 + Math.random() * 8;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * this.snowHalf * 2;
      this.snowVel[i * 3] = (Math.random() - 0.5) * 0.12;
      this.snowVel[i * 3 + 1] = (Math.random() - 0.5) * 0.08;
      this.snowVel[i * 3 + 2] = (Math.random() - 0.5) * 0.12;
      this.snowPhase[i] = Math.random() * TAU;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const tex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(230,250,255,1)');
      g.addColorStop(0.35, 'rgba(190,240,250,0.55)');
      g.addColorStop(1, 'rgba(160,230,245,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
      const t = new THREE.CanvasTexture(c);
      return t;
    })();
    this.snowMat = new THREE.PointsMaterial({
      map: tex,
      color: 0xcdf3ff,
      size: 0.085,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.snow = new THREE.Points(geo, this.snowMat);
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }

  setQuality(q, initial = false) {
    this.quality = q;
    if (this.grass) this.grass.count = Math.min(240, q.grass);
    if (this.snow) this.snow.geometry.setDrawRange(0, Math.min(this.snowMax, q.particles));
    this.shafts.forEach((s, i) => (s.visible = i < q.shafts));
    if (this.sandMat?.userData.causticStrength) this.sandMat.userData.causticStrength.value = 0.85 * q.caustic;
    if (!initial) {
      if (this.rockMesh) { /* static */ }
    }
  }

  update(dt, time, camera, focus) {
    this.dome.position.copy(camera.position);
    const fx = focus?.x ?? camera.position.x;
    const fy = focus?.y ?? camera.position.y;
    const fz = focus?.z ?? camera.position.z;

    // marine snow wraps around the player
    const arr = this.snowPositions;
    const half = this.snowHalf;
    const count = Math.min(this.snowMax, this.quality.particles);
    for (let i = 0; i < count; i++) {
      const j = i * 3;
      arr[j] += (this.snowVel[j] + Math.sin(time * 0.35 + this.snowPhase[i]) * 0.035) * dt;
      arr[j + 1] += (this.snowVel[j + 1] + Math.cos(time * 0.28 + this.snowPhase[i] * 1.3) * 0.025) * dt;
      arr[j + 2] += (this.snowVel[j + 2] + Math.cos(time * 0.31 + this.snowPhase[i] * 0.7) * 0.035) * dt;
      let dx = arr[j] - fx, dy = arr[j + 1] - (-5.5), dz = arr[j + 2] - fz;
      if (dx > half) arr[j] -= half * 2; else if (dx < -half) arr[j] += half * 2;
      if (dz > half) arr[j + 2] -= half * 2; else if (dz < -half) arr[j + 2] += half * 2;
      if (dy > 7.5) arr[j + 1] -= 15; else if (dy < -7.5) arr[j + 1] += 15;
    }
    this.snow.geometry.attributes.position.needsUpdate = true;

    // gentle shaft drift
    for (const s of this.shafts) {
      if (!s.visible) continue;
      s.position.x = s.userData.baseX + Math.sin(time * 0.12 + s.userData.phase) * 0.7;
    }
    this.bubbles.update(dt, time);
  }
}
