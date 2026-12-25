import * as THREE from 'three';
import { clamp, lerp, smoothstep, damp, dampAngle, segmentSphere, wrapAngle, TAU } from './utils.js';
import { SPECIES, SHARK_SPECIES, getFishGeometry, getEyeGeometry, getFishMaterial, getEyeMaterial, bodyRadiusAt } from './fish_models.js';
import { terrainHeight, WORLD_RADIUS } from './world.js';

const INDIVIDUAL_IDS = ['clownfish', 'parrotfish', 'snapper', 'tuna', 'mahi', 'arapaima', 'goliath'];
const MAX_SCHOOLS = 4;
const MAX_PER_SCHOOL = 12;
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
const _zeroPos = new THREE.Matrix4().makeTranslation(0, -200, 0).multiply(new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001));

function rand(a, b) { return a + Math.random() * (b - a); }
function clampDepth(y, min, max, x, z, clearance) {
  const floor = terrainHeight(x, z) + clearance;
  return clamp(y, Math.max(min, floor), max);
}

/* ================================================================ individual fish */

class Fish {
  constructor(manager, cfg, index, home) {
    this.mgr = manager;
    this.cfg = cfg;
    this.index = index;
    this.home = home.clone();
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.body = new THREE.Mesh(manager.geos[cfg.id], manager.mats[cfg.id]);
    this.eyes = new THREE.Mesh(manager.eyes[cfg.id], manager.eyeMat);
    this.eyes.matrixAutoUpdate = false;
    this.group.add(this.body, this.eyes);
    manager.root.add(this.group);
    this.group.visible = false;
    this.pos = this.group.position;
    this.vel = new THREE.Vector3();
    this.forward = new THREE.Vector3(1, 0, 0);
    this.target = new THREE.Vector3();
    this.active = false;
    this.alive = false;
    this.dying = false;
    this.dyingT = 0;
    this.respawnT = 0;
    this.hp = cfg.hp;
    this.state = 'swim';
    this.fleeT = 0;
    this.wanderT = 0;
    this.wounded = false;
    this.phase = Math.random() * TAU;
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.baseRoll = 0;
    this.deadDir = new THREE.Vector3();
  }

  activateAt(pos, home = this.home) {
    this.home.copy(home);
    this.pos.copy(pos);
    this.clampToWorld();
    this.active = true;
    this.alive = true;
    this.dying = false;
    this.dyingT = 0;
    this.hp = this.cfg.hp;
    this.wounded = false;
    this.state = 'swim';
    this.fleeT = 0;
    this.wanderT = rand(0, 2);
    this.phase = Math.random() * TAU;
    this.group.visible = true;
    this.group.scale.setScalar(1);
    this.vel.set(rand(-1, 1), rand(-0.2, 0.2), rand(-1, 1)).normalize().multiplyScalar(this.cfg.speed * 0.6);
    this.yaw = Math.atan2(-this.vel.z, this.vel.x);
    this.pitch = 0;
    this.roll = 0;
    this.baseRoll = 0;
    this.group.rotation.set(0, this.yaw, 0, 'YXZ');
    this.pickWanderTarget();
  }

  respawnAtHome() {
    const r = 1.8 + (this.cfg.roamRadius || 3) * 0.3;
    const a = Math.random() * TAU;
    const x = this.home.x + Math.cos(a) * r * Math.random();
    const z = this.home.z + Math.sin(a) * r * Math.random();
    const y = clampDepth(this.home.y + rand(-1.2, 1.2), this.cfg.depth[0], this.cfg.depth[1], x, z, this.cfg.clearance + 0.5);
    this.activateAt(_v1.set(x, y, z), this.home);
  }

  clampToWorld() {
    const cfg = this.cfg;
    const floor = terrainHeight(this.pos.x, this.pos.z) + cfg.clearance;
    const minY = Math.max(cfg.depth[0], floor);
    if (this.pos.y < minY) { this.pos.y = minY; if (this.vel.y < 0) this.vel.y *= -0.3; }
    const maxY = Math.min(cfg.depth[1], -1.9);
    if (this.pos.y > maxY) { this.pos.y = maxY; if (this.vel.y > 0) this.vel.y *= -0.2; }
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > 38) {
      this.pos.x *= 38 / r;
      this.pos.z *= 38 / r;
      this.target.set(rand(-4, 4), this.home.y, rand(-8, 2));
    }
  }

  pickWanderTarget(center = this.home) {
    const cfg = this.cfg;
    const a = Math.random() * TAU;
    const rr = Math.sqrt(Math.random()) * cfg.roamRadius;
    const x = center.x + Math.cos(a) * rr;
    const z = center.z + Math.sin(a) * rr;
    const y = clampDepth(center.y + rand(-1, 1) * Math.min(2.2, cfg.roamRadius * 0.45), cfg.depth[0], cfg.depth[1], x, z, cfg.clearance + 0.6);
    this.target.set(x, y, z);
    this.wanderT = rand(3.5, 7.5);
  }

  scare(fromPos, duration = 2.6) {
    if (!this.alive) return;
    const cfg = this.cfg;
    this.state = 'flee';
    this.fleeT = duration * (this.wounded ? 1.35 : 1);
    let ax = this.pos.x - fromPos.x;
    let az = this.pos.z - fromPos.z;
    const len = Math.hypot(ax, az);
    if (len < 0.01) { ax = Math.cos(this.phase + 1); az = Math.sin(this.phase + 1); }
    else { ax /= len; az /= len; }
    const reach = this.wounded ? 3.5 : clamp(5 + cfg.roamRadius, 5, 14);
    const x = clamp(this.pos.x + ax * reach + rand(-2, 2), -35, 35);
    const z = clamp(this.pos.z + az * reach + rand(-2, 2), -35, 35);
    const y = clampDepth(this.pos.y + rand(-1.5, 1.2), cfg.depth[0], cfg.depth[1], x, z, cfg.clearance + 0.5);
    this.target.set(x, y, z);
  }

  /** returns {killed, hpLeft} */
  damage(amount) {
    if (!this.alive) return { killed: false };
    this.hp -= amount;
    if (this.hp <= 0) return { killed: true };
    this.wounded = true;
    return { killed: false, hpLeft: Math.max(0, Math.round(this.hp)) };
  }

  kill(pushDir) {
    this.alive = false;
    this.dying = true;
    this.dyingT = 0;
    this.deadDir.copy(pushDir).multiplyScalar(0.6);
    this.vel.copy(pushDir).multiplyScalar(0.8);
    this.vel.y = 0.3;
    this.group.visible = true;
  }

  update(dt, time, playerPos, playerActive) {
    if (!this.active) return;
    const cfg = this.cfg;
    const g = this.group;

    if (this.dying) {
      this.dyingT += dt;
      const k = clamp(this.dyingT / 0.62, 0, 1);
      this.pos.addScaledVector(this.vel, dt);
      this.vel.multiplyScalar(Math.exp(-dt * 1.6));
      this.vel.y += 0.22 * dt;
      g.rotation.x = this.baseRoll + smoothstep(0, 0.55, k) * Math.PI * 0.96;
      g.rotation.z = this.pitch + Math.sin(k * Math.PI) * 0.25;
      const sc = 1 - smoothstep(0.7, 1, k) * 0.94;
      g.scale.setScalar(sc);
      if (k >= 1) {
        this.active = false;
        this.dying = false;
        g.visible = false;
        const rr = cfg.respawn;
        this.respawnT = rand(rr[0], rr[1]);
      }
      return;
    }

    if (!this.alive) return;

    const dx = playerPos.x - this.pos.x;
    const dy = playerPos.y - this.pos.y;
    const dz = playerPos.z - this.pos.z;
    const distToPlayer = Math.sqrt(dx * dx + dy * dy + dz * dz);

    if (playerActive && distToPlayer < cfg.fleeRadius && this.state !== 'flee') {
      this.scare(playerPos, 2.8);
    }

    let desired = _v1;
    if (this.state === 'flee') {
      this.fleeT -= dt;
      desired.copy(this.target).sub(this.pos);
      const d = desired.length();
      if (d < 1.0) {
        if (this.fleeT > 0.8 && playerActive) this.scare(playerPos, this.fleeT);
        else { this.state = 'swim'; this.wanderT = 0; }
      }
      desired.normalize();
      const fs = cfg.fleeSpeed * (this.wounded ? 0.42 : 1);
      desired.multiplyScalar(fs);
      if (this.fleeT <= 0) { this.state = 'swim'; this.wanderT = 0; }
    } else {
      this.wanderT -= dt;
      const tx = this.target.x - this.pos.x;
      const ty = this.target.y - this.pos.y;
      const tz = this.target.z - this.pos.z;
      const td = Math.sqrt(tx * tx + ty * ty + tz * tz);
      const farFromHome = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > cfg.roamRadius * 1.9;
      if (td < 1.1 || this.wanderT <= 0 || farFromHome) this.pickWanderTarget(farFromHome ? this.home : this.home);
      desired.copy(this.target).sub(this.pos).normalize();
      const sp = cfg.speed * (this.wounded ? 0.55 : 1) * (0.82 + 0.18 * Math.sin(time * 1.25 + this.phase));
      desired.multiplyScalar(sp);
      desired.y += Math.sin(time * 0.9 + this.phase) * 0.12;
    }

    const k = 1 - Math.exp(-dt * cfg.turnRate);
    this.vel.lerp(desired, k);
    this.pos.addScaledVector(this.vel, dt);
    this.clampToWorld();

    const hsp = Math.hypot(this.vel.x, this.vel.z);
    const speed = this.vel.length();
    if (speed > 0.05) {
      const targetYaw = Math.atan2(-this.vel.z, this.vel.x);
      const targetPitch = Math.atan2(this.vel.y, hsp);
      const dyaw = wrapAngle(targetYaw - this.yaw);
      this.yaw = dampAngle(this.yaw, targetYaw, 5.0, dt);
      this.pitch = damp(this.pitch, clamp(targetPitch, -0.6, 0.6), 4.0, dt);
      this.baseRoll = clamp(-dyaw * 0.8, -0.35, 0.35) + Math.sin(time * 1.1 + this.phase) * 0.05;
    } else {
      this.baseRoll = Math.sin(time * 1.1 + this.phase) * 0.05;
    }
    this.roll = this.baseRoll;
    g.rotation.x = this.roll;
    g.rotation.y = this.yaw;
    g.rotation.z = this.pitch;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    this.forward.set(cp * Math.cos(this.yaw), sp, -cp * Math.sin(this.yaw));
  }
}

/* ================================================================ shark */

export class Shark {
  constructor(manager) {
    this.mgr = manager;
    const cfg = SHARK_SPECIES;
    this.cfg = cfg;
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.body = new THREE.Mesh(manager.geos.shark, manager.mats.shark);
    this.eyes = new THREE.Mesh(manager.eyes.shark, manager.eyeMat);
    this.eyes.matrixAutoUpdate = false;
    this.group.add(this.body, this.eyes);
    manager.root.add(this.group);
    this.pos = this.group.position;
    this.vel = new THREE.Vector3();
    this.forward = new THREE.Vector3(1, 0, 0);
    this.home = new THREE.Vector3(0, -7.5, -8);
    this.target = new THREE.Vector3();
    this.state = 'patrol';
    this.stateT = 0;
    this.orbitAngle = Math.random() * TAU;
    this.orbitDir = 1;
    this.lungeCd = 8;
    this.biteCd = 0;
    this.scent = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.phase = Math.random() * TAU;
    this.wasLunging = false;
    this.resetForDive();
  }

  resetForDive() {
    this.pos.set(-23, -8.4, -20);
    this.orbitAngle = 0.55;
    this.orbitDir = 1;
    this.state = 'patrol';
    this.stateT = 0;
    this.lungeCd = 9;
    this.biteCd = 0;
    this.scent = 0;
    this.vel.set(2, 0, 0.5);
    this.target.set(0, -7.5, -8);
    const vy = Math.hypot(this.vel.x, this.vel.z);
    this.yaw = Math.atan2(-this.vel.z, this.vel.x);
    this.pitch = 0;
    this.group.rotation.set(0, this.yaw, 0, 'YXZ');
  }

  resetToPatrol() {
    if (this.state === 'lunge' || this.state === 'curious') {
      this.state = 'patrol';
      this.lungeCd = Math.max(this.lungeCd, 5);
    }
    this.scent *= 0.4;
  }

  addScent(amount) {
    this.scent = clamp(this.scent + amount, 0, 1.25);
  }

  _awayTarget(fromPos, dist = 22) {
    let ax = this.pos.x - fromPos.x, az = this.pos.z - fromPos.z;
    const l = Math.hypot(ax, az);
    if (l < 0.01) { ax = Math.cos(this.orbitAngle); az = Math.sin(this.orbitAngle); }
    else { ax /= l; az /= l; }
    const x = clamp(this.pos.x + ax * dist, -35, 35);
    const z = clamp(this.pos.z + az * dist, -35, 35);
    const y = clampDepth(this.pos.y - 1.5, -11, -4.2, x, z, 1.8);
    this.target.set(x, y, z);
  }

  /** returns true if this call caused the shark to retreat */
  deter(fromPos) {
    if (this.state === 'retreat') return false;
    this.state = 'retreat';
    this.stateT = 4.6;
    this.lungeCd = Math.max(this.lungeCd, 8.5);
    this.scent *= 0.25;
    this._awayTarget(fromPos, 24);
    return true;
  }

  update(dt, time, playerPos, playerActive, hooks) {
    const cfg = this.cfg;
    this.scent = Math.max(0, this.scent - dt * 0.022);
    this.lungeCd = Math.max(0, this.lungeCd - dt);
    this.biteCd = Math.max(0, this.biteCd - dt);
    const dist = playerPos ? playerPos.distanceTo(this.pos) : 99;
    let speed = cfg.speed;
    let turn = 1.9;
    let desired = _v2;
    const targetPos = _v3;

    if (this.state === 'retreat') {
      this.stateT -= dt;
      desired.copy(this.target).sub(this.pos).normalize();
      speed = 3.8;
      turn = 2.0;
      if (this.stateT <= 0 || this.pos.distanceTo(this.target) < 2) {
        this.state = 'patrol';
        this.lungeCd = Math.max(this.lungeCd, 4);
      }
    } else if (this.state === 'lunge') {
      if (!playerActive || !playerPos) {
        this.state = 'curious';
        this.stateT = 0;
      } else {
        this.stateT -= dt;
        desired.copy(playerPos).sub(this.pos).normalize();
        speed = 5.55;
        turn = 2.7;
        if (dist < 1.62 && this.biteCd <= 0) {
          this.biteCd = 8.5;
          hooks?.onBite?.(this);
          this.state = 'retreat';
          this.stateT = 4.8;
          this.lungeCd = 9.5;
          this.scent *= 0.3;
          this._awayTarget(playerPos, 25);
          this.wasLunging = false;
        } else if (this.stateT <= 0 || dist > 13) {
          this.state = 'curious';
          this.lungeCd = 6.0;
          this.wasLunging = false;
        }
      }
    } else if (this.state === 'curious') {
      if (!playerActive || !playerPos) {
        this.state = 'patrol';
      } else {
        const s = clamp(this.scent, 0, 1);
        this.orbitAngle += this.orbitDir * dt * (0.46 + 0.28 * s);
        const radius = lerp(6.2, 3.2, s);
        targetPos.set(
          playerPos.x + Math.cos(this.orbitAngle) * radius,
          clamp(playerPos.y - 0.9 + Math.sin(time * 0.35 + this.phase) * 0.9, -10.5, -3.5),
          playerPos.z + Math.sin(this.orbitAngle) * radius
        );
        targetPos.y = clampDepth(targetPos.y, -10.8, -3.4, targetPos.x, targetPos.z, 1.8);
        desired.copy(targetPos).sub(this.pos).normalize();
        speed = 2.9 + 1.05 * s;
        turn = 2.2;
        if (this.lungeCd <= 0 && dist < 5.6 && playerPos.y < -1.9) {
          this.state = 'lunge';
          this.stateT = 2.5;
          this.wasLunging = true;
          hooks?.onLunge?.(this);
        } else if (this.scent < 0.025 && dist > 15) {
          this.state = 'patrol';
        }
      }
    } else {
      // patrol an oval around the reef
      this.orbitAngle += this.orbitDir * dt * 0.15 * (0.8 + 0.2 * Math.sin(time * 0.1));
      const rad = 14 + 3.5 * Math.sin(time * 0.05 + 1);
      targetPos.set(
        this.home.x + Math.cos(this.orbitAngle) * rad,
        this.home.y + Math.sin(time * 0.22 + this.phase) * 0.9,
        this.home.z + Math.sin(this.orbitAngle) * rad * 0.82
      );
      targetPos.y = clampDepth(targetPos.y, -10.6, -3.6, targetPos.x, targetPos.z, 1.8);
      desired.copy(targetPos).sub(this.pos).normalize();
      speed = cfg.speed;
      turn = 1.7;
      if (playerActive && playerPos && (this.scent > 0.17 || dist < 12.5 || (dist < 18 && this.scent > 0.06))) {
        this.state = 'curious';
        this.stateT = 0;
        this.orbitDir = Math.random() < 0.5 ? -1 : 1;
        this.orbitAngle = Math.atan2(this.pos.z - playerPos.z, this.pos.x - playerPos.x);
      }
    }

    if (!playerActive) this.wasLunging = false;

    const k = 1 - Math.exp(-dt * (this.state === 'retreat' ? 4.0 : turn));
    this.vel.lerp(desired.multiplyScalar(speed), k);
    this.pos.addScaledVector(this.vel, dt);

    // keep the shark inside the water column and world
    const floor = terrainHeight(this.pos.x, this.pos.z) + 1.55;
    if (this.pos.y < floor) { this.pos.y = floor; this.vel.y = Math.max(0, this.vel.y); }
    if (this.pos.y > -2.8) { this.pos.y = -2.8; this.vel.y = Math.min(0, this.vel.y); }
    const rr = Math.hypot(this.pos.x, this.pos.z);
    if (rr > 39) {
      this.pos.x *= 39 / rr;
      this.pos.z *= 39 / rr;
    }

    const hsp = Math.hypot(this.vel.x, this.vel.z);
    if (this.vel.lengthSq() > 0.01) {
      const ty = Math.atan2(-this.vel.z, this.vel.x);
      const tp = Math.atan2(this.vel.y, hsp);
      const dyaw = wrapAngle(ty - this.yaw);
      this.yaw = dampAngle(this.yaw, ty, 2.6, dt);
      this.pitch = damp(this.pitch, clamp(tp, -0.55, 0.55), 2.4, dt);
      this.roll = damp(this.roll, clamp(-dyaw * 1.2, -0.45, 0.45) + Math.sin(time * 0.9 + this.phase) * 0.035, 2, dt);
    }
    this.group.rotation.x = this.roll;
    this.group.rotation.y = this.yaw;
    this.group.rotation.z = this.pitch;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    this.forward.set(cp * Math.cos(this.yaw), sp, -cp * Math.sin(this.yaw));
  }

  castSegment(p0, p1) {
    let bestT = -1;
    const half = this.cfg.length * 0.5;
    const offsets = [[-0.55, 0.62], [0, 0.8], [0.5, 0.58]];
    for (const [off, rr] of offsets) {
      _v1.copy(this.pos).addScaledVector(this.forward, off * half);
      const t = segmentSphere(p0, p1, _v1, this.cfg.hitRadius * rr);
      if (t >= 0 && (bestT < 0 || t < bestT)) bestT = t;
    }
    if (bestT < 0) return null;
    const point = new THREE.Vector3().lerpVectors(p0, p1, bestT);
    return { t: bestT, point };
  }
}

/* ================================================================ manager */

export class FishManager {
  constructor(scene, uTime, quality) {
    this.scene = scene;
    this.uTime = uTime;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.ratio = quality.fishRatio;
    this.geos = {};
    this.eyes = {};
    this.mats = {};
    this.eyeMat = getEyeMaterial();
    const allCfg = { ...SPECIES, shark: SHARK_SPECIES };
    for (const id of Object.keys(allCfg)) {
      const cfg = allCfg[id];
      this.geos[id] = getFishGeometry(cfg);
      this.eyes[id] = getEyeGeometry(cfg);
      this.mats[id] = getFishMaterial(cfg, uTime);
    }

    // individual fish pools
    this.species = INDIVIDUAL_IDS.map((id) => SPECIES[id]);
    this.fishBySpecies = {};
    this.activeCounts = {};
    for (const cfg of this.species) {
      const pool = [];
      for (let i = 0; i < cfg.pool; i++) {
        const h = cfg.homes[i % cfg.homes.length];
        const dup = Math.floor(i / cfg.homes.length);
        const home = new THREE.Vector3(
          h[0] + (dup ? Math.cos(i * 2.4) * 5 : 0),
          clamp(h[1], cfg.depth[0], cfg.depth[1]),
          h[2] + (dup ? Math.sin(i * 2.4) * 5 : 0)
        );
        pool.push(new Fish(this, cfg, i, home));
      }
      this.fishBySpecies[cfg.id] = pool;
      this.activeCounts[cfg.id] = 0;
    }

    // sardine schools
    const scfg = SPECIES.sardine;
    this.sardineCfg = scfg;
    this.sardineMesh = new THREE.InstancedMesh(this.geos.sardine, this.mats.sardine, MAX_SCHOOLS * MAX_PER_SCHOOL);
    this.sardineEyes = new THREE.InstancedMesh(this.eyes.sardine, this.eyeMat, MAX_SCHOOLS * MAX_PER_SCHOOL);
    this.sardineMesh.frustumCulled = false;
    this.sardineEyes.frustumCulled = false;
    for (let i = 0; i < MAX_SCHOOLS * MAX_PER_SCHOOL; i++) {
      this.sardineMesh.setMatrixAt(i, _zero);
      this.sardineEyes.setMatrixAt(i, _zero);
    }
    this.root.add(this.sardineMesh, this.sardineEyes);
    this.schools = [];
    this.sardineEntities = [];
    for (let s = 0; s < MAX_SCHOOLS; s++) {
      const h = scfg.homes[s % scfg.homes.length];
      const home = new THREE.Vector3(h[0], h[1], h[2]);
      const school = {
        home, pos: home.clone(), target: home.clone(), vel: new THREE.Vector3(), fleeT: 0, wanderT: 0, phase: Math.random() * TAU,
        members: [],
      };
      for (let m = 0; m < MAX_PER_SCHOOL; m++) {
        const ent = {
          schoolIndex: s, slot: m, school, idx: s * MAX_PER_SCHOOL + m,
          pos: new THREE.Vector3(0, -100, 0), prev: new THREE.Vector3(0, -100, 0), vel: new THREE.Vector3(1, 0, 0), forward: new THREE.Vector3(1, 0, 0),
          alive: false, visible: false, respawnT: 0, phase: Math.random() * TAU, rx: 1, ry: 0.3, rz: 1, speedMul: 1, dir: 1,
          yaw: 0, pitch: 0, roll: 0, radius: scfg.hitRadius, cfg: scfg,
        };
        school.members.push(ent);
        this.sardineEntities.push(ent);
      }
      this.schools.push(school);
    }
    this.schoolCount = 0;
    this.perSchool = 0;

    this.shark = new Shark(this);
    this.setQuality(quality, true);
  }

  _randomizeSardine(ent) {
    ent.phase = Math.random() * TAU;
    ent.rx = rand(0.55, 2.1);
    ent.rz = rand(0.55, 2.1);
    ent.ry = rand(0.18, 0.7);
    ent.speedMul = rand(0.75, 1.3);
    ent.dir = Math.random() < 0.5 ? -1 : 1;
    ent.respawnT = 0;
  }

  _rebuildSardineSlots() {
    for (let s = 0; s < MAX_SCHOOLS; s++) {
      const activeSchool = s < this.schoolCount;
      for (let m = 0; m < MAX_PER_SCHOOL; m++) {
        const ent = this.schools[s].members[m];
        const active = activeSchool && m < this.perSchool;
        ent.alive = active;
        ent.visible = active;
        if (active) this._randomizeSardine(ent);
        else ent.respawnT = 0;
        this.sardineMesh.setMatrixAt(ent.idx, _zero);
        this.sardineEyes.setMatrixAt(ent.idx, _zero);
      }
    }
    this.sardineMesh.instanceMatrix.needsUpdate = true;
    this.sardineEyes.instanceMatrix.needsUpdate = true;
  }

  _resetSchools() {
    for (let s = 0; s < this.schoolCount; s++) {
      const school = this.schools[s];
      school.pos.copy(school.home);
      school.target.copy(school.home);
      school.vel.set(rand(-0.4, 0.4), 0, rand(-0.4, 0.4));
      school.fleeT = 0;
      school.wanderT = rand(0.5, 3);
      for (let m = 0; m < this.perSchool; m++) {
        const ent = school.members[m];
        ent.alive = true;
        ent.visible = true;
        ent.respawnT = 0;
        this._randomizeSardine(ent);
        ent.prev.set(school.pos.x + 50, 0, 0);
      }
    }
  }

  setQuality(q, initial = false) {
    this.ratio = clamp(q.fishRatio, 0.4, 1.0);
    for (const cfg of this.species) {
      const pool = this.fishBySpecies[cfg.id];
      const count = clamp(Math.round(cfg.pool * this.ratio), 1, cfg.pool);
      const prev = this.activeCounts[cfg.id];
      this.activeCounts[cfg.id] = count;
      for (let i = 0; i < pool.length; i++) {
        if (i < count && i >= prev) {
          pool[i].respawnT = 0;
          pool[i].respawnAtHome();
        } else if (i >= count && i < prev) {
          pool[i].active = false;
          pool[i].alive = false;
          pool[i].dying = false;
          pool[i].respawnT = 0;
          pool[i].group.visible = false;
        }
      }
    }
    this.schoolCount = this.ratio >= 0.75 ? MAX_SCHOOLS : 3;
    this.perSchool = clamp(Math.round(MAX_PER_SCHOOL * this.ratio), 5, MAX_PER_SCHOOL);
    this._rebuildSardineSlots();
    this._resetSchools();
    if (!initial) this.shark.resetToPatrol();
  }

  resetForDive() {
    for (const cfg of this.species) {
      const pool = this.fishBySpecies[cfg.id];
      const count = this.activeCounts[cfg.id];
      for (let i = 0; i < pool.length; i++) {
        const fish = pool[i];
        fish.respawnT = 0;
        if (i < count) {
          fish.respawnAtHome();
        } else {
          fish.active = false;
          fish.alive = false;
          fish.dying = false;
          fish.group.visible = false;
        }
      }
    }
    this._rebuildSardineSlots();
    this._resetSchools();
    this.shark.resetForDive();
  }

  update(dt, time, playerPos, playerActive, hooks) {
    // sentinel individual fish first (needed by school flee logic)
    for (const cfg of this.species) {
      const pool = this.fishBySpecies[cfg.id];
      const count = this.activeCounts[cfg.id];
      for (let i = 0; i < pool.length; i++) {
        const fish = pool[i];
        if (i < count) {
          if (fish.active) {
            fish.update(dt, time, playerPos, playerActive);
          } else if (fish.respawnT > 0) {
            fish.respawnT -= dt;
            if (fish.respawnT <= 0) {
              if (playerActive && Math.hypot(playerPos.x - fish.home.x, playerPos.z - fish.home.z) < 5) {
                fish.respawnT = 1.5;
              } else {
                fish.respawnAtHome();
              }
            }
          }
        }
      }
    }
    this._updateSchools(dt, time, playerPos, playerActive);
    this.shark.update(dt, time, playerPos, playerActive, hooks);
  }

  _updateSchools(dt, time, playerPos, playerActive) {
    const cfg = this.sardineCfg;
    _dummy.rotation.order = 'YXZ';
    for (let s = 0; s < this.schoolCount; s++) {
      const sc = this.schools[s];
      const dpx = playerPos.x - sc.pos.x, dpy = playerPos.y - sc.pos.y, dpz = playerPos.z - sc.pos.z;
      const pd = Math.sqrt(dpx * dpx + dpy * dpy + dpz * dpz);
      if (playerActive && pd < 4.8 && sc.fleeT <= 0) {
        sc.fleeT = 2.1;
        this._pickSchoolFleeTarget(sc, playerPos);
      }
      let speed;
      if (sc.fleeT > 0) {
        sc.fleeT -= dt;
        speed = 3.7;
        _v1.copy(sc.target).sub(sc.pos);
        if (_v1.length() < 1.4) this._pickSchoolFleeTarget(sc, playerPos);
      } else {
        speed = 1.1;
        sc.wanderT -= dt;
        _v1.copy(sc.target).sub(sc.pos);
        if (_v1.length() < 1.2 || sc.wanderT <= 0) {
          const a = Math.random() * TAU, rr = rand(1, 5.5);
          const x = sc.home.x + Math.cos(a) * rr;
          const z = sc.home.z + Math.sin(a) * rr;
          const y = clampDepth(sc.home.y + rand(-1.3, 1.3), cfg.depth[0], cfg.depth[1], x, z, 1.0);
          sc.target.set(x, y, z);
          sc.wanderT = rand(3, 6.5);
        }
      }
      _v1.copy(sc.target).sub(sc.pos);
      const l = _v1.length();
      if (l > 0.001) _v1.multiplyScalar(speed / l);
      sc.vel.lerp(_v1, 1 - Math.exp(-dt * (sc.fleeT > 0 ? 2.8 : 1.5)));
      sc.pos.addScaledVector(sc.vel, dt);
      sc.pos.y = clampDepth(sc.pos.y, cfg.depth[0], cfg.depth[1], sc.pos.x, sc.pos.z, 1.0);
      const rr = Math.hypot(sc.pos.x, sc.pos.z);
      if (rr > 36) { sc.pos.x *= 36 / rr; sc.pos.z *= 36 / rr; }

      const fleeing = sc.fleeT > 0;
      for (let m = 0; m < MAX_PER_SCHOOL; m++) {
        const ent = sc.members[m];
        if (m >= this.perSchool) continue;
        if (!ent.alive) {
          if (ent.respawnT > 0) {
            ent.respawnT -= dt;
            if (ent.respawnT <= 0) {
              ent.alive = true;
              ent.visible = true;
              this._randomizeSardine(ent);
            }
          }
          if (!ent.alive) {
            this.sardineMesh.setMatrixAt(ent.idx, _zeroPos);
            this.sardineEyes.setMatrixAt(ent.idx, _zeroPos);
            ent.pos.set(0, -100, 0);
            continue;
          }
        }
        const a = time * 0.62 * ent.speedMul * ent.dir * (fleeing ? 1.9 : 1) + ent.phase;
        const px = sc.pos.x + Math.cos(a) * ent.rx + Math.sin(a * 0.63 + ent.phase) * 0.28;
        const pz = sc.pos.z + Math.sin(a) * ent.rz + Math.cos(a * 0.71 + ent.phase * 1.7) * 0.28;
        const py = sc.pos.y + Math.sin(a * 1.27 + ent.phase * 1.9) * ent.ry;
        const fl = terrainHeight(px, pz) + 1.1;
        ent.pos.set(px, Math.max(py, fl), pz);
        const dx = ent.pos.x - ent.prev.x, dy = ent.pos.y - ent.prev.y, dz = ent.pos.z - ent.prev.z;
        const speedNow = Math.sqrt(dx * dx + dy * dy + dz * dz) / Math.max(dt, 0.001);
        if (speedNow < 30 && speedNow > 0.05) {
          ent.vel.set(dx / dt, dy / dt, dz / dt);
          const hsp = Math.hypot(ent.vel.x, ent.vel.z);
          ent.yaw = Math.atan2(-ent.vel.z, ent.vel.x);
          ent.pitch = Math.atan2(ent.vel.y, hsp);
          const cp = Math.cos(ent.pitch), sp = Math.sin(ent.pitch);
          ent.forward.set(cp * Math.cos(ent.yaw), sp, -cp * Math.sin(ent.yaw));
        }
        ent.prev.copy(ent.pos);
        ent.roll = Math.sin(time * 2.4 + ent.phase) * 0.14;
        _dummy.position.copy(ent.pos);
        _dummy.rotation.set(ent.roll, ent.yaw, ent.pitch);
        _dummy.scale.setScalar(1.05 + (ent.slot % 3) * 0.08);
        _dummy.updateMatrix();
        this.sardineMesh.setMatrixAt(ent.idx, _dummy.matrix);
        this.sardineEyes.setMatrixAt(ent.idx, _dummy.matrix);
      }
    }
    this.sardineMesh.instanceMatrix.needsUpdate = true;
    this.sardineEyes.instanceMatrix.needsUpdate = true;
  }

  _pickSchoolFleeTarget(sc, fromPos) {
    let ax = sc.pos.x - fromPos.x, az = sc.pos.z - fromPos.z;
    const l = Math.hypot(ax, az);
    if (l < 0.01) { ax = Math.cos(sc.phase); az = Math.sin(sc.phase); }
    else { ax /= l; az /= l; }
    const reach = 11;
    const x = clamp(sc.pos.x + ax * reach + rand(-2.5, 2.5), -34, 34);
    const z = clamp(sc.pos.z + az * reach + rand(-2.5, 2.5), -34, 34);
    const y = clampDepth(sc.pos.y + rand(-1.3, 1.3), this.sardineCfg.depth[0], this.sardineCfg.depth[1], x, z, 1.2);
    sc.target.set(x, y, z);
  }

  /** Scares nearby fish when the spear passes close. */
  scareNear(point, radius = 2.0) {
    for (const cfg of this.species) {
      const pool = this.fishBySpecies[cfg.id];
      for (let i = 0; i < this.activeCounts[cfg.id]; i++) {
        const fish = pool[i];
        if (!fish.alive) continue;
        const d = fish.pos.distanceTo(point);
        if (d < radius + cfg.hitRadius + 0.4) fish.scare(point, 2.4);
      }
    }
    for (let s = 0; s < this.schoolCount; s++) {
      const sc = this.schools[s];
      const d = Math.hypot(sc.pos.x - point.x, sc.pos.y - point.y, sc.pos.z - point.z);
      if (d < radius + 3.0 && sc.fleeT < 1.2) {
        sc.fleeT = 2.3;
        this._pickSchoolFleeTarget(sc, point);
      }
    }
  }

  /** Check a spear segment. Returns the closest hit: fish, sardine or shark. */
  castSegment(p0, p1, includeShark = true) {
    let best = null;
    for (const cfg of this.species) {
      const pool = this.fishBySpecies[cfg.id];
      const count = this.activeCounts[cfg.id];
      for (let i = 0; i < count; i++) {
        const fish = pool[i];
        if (!fish.alive) continue;
        const half = cfg.length * 0.5;
        let fishBest = -1;
        for (const [off, rr] of [[-0.55, 0.76], [0, 1.0], [0.52, 0.74]]) {
          _v1.copy(fish.pos).addScaledVector(fish.forward, off * half);
          const t = segmentSphere(p0, p1, _v1, cfg.hitRadius * rr);
          if (t >= 0 && (fishBest < 0 || t < fishBest)) fishBest = t;
        }
        if (fishBest >= 0 && (!best || fishBest < best.t)) {
          const point = new THREE.Vector3().lerpVectors(p0, p1, fishBest);
          const fx = _v2.copy(point).sub(fish.pos).dot(fish.forward) / cfg.length;
          best = { type: 'fish', fish, cfg, t: fishBest, point, localX: fx, headshot: cfg.length >= 0.9 && fx > 0.115 };
        }
      }
    }
    const scfg = this.sardineCfg;
    for (let s = 0; s < this.schoolCount; s++) {
      const sc = this.schools[s];
      for (let m = 0; m < this.perSchool; m++) {
        const ent = sc.members[m];
        if (!ent.alive) continue;
        const t = segmentSphere(p0, p1, ent.pos, scfg.hitRadius);
        if (t >= 0 && (!best || t < best.t)) {
          const point = new THREE.Vector3().lerpVectors(p0, p1, t);
          const fx = _v2.copy(point).sub(ent.pos).dot(ent.forward) / scfg.length;
          best = { type: 'sardine', school: sc, member: ent, cfg: scfg, t, point, localX: fx, headshot: false };
        }
      }
    }
    if (includeShark) {
      const hit = this.shark.castSegment(p0, p1);
      if (hit && (!best || hit.t < best.t)) {
        best = { type: 'shark', shark: this.shark, cfg: SHARK_SPECIES, t: hit.t, point: hit.point, localX: 0, headshot: false };
      }
    }
    return best;
  }

  killSardine(ent) {
    ent.alive = false;
    ent.visible = false;
    ent.respawnT = rand(4.5, 8.5);
  }

  addSharkScentForCatch(hit) {
    const pts = hit.cfg.points || 10;
    this.shark.addScent(clamp(0.2 + pts / 850, 0.22, 0.62));
  }
}
