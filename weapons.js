import * as THREE from 'three';

// ============================================================================
// 12 MYSTERY TREASURE WEAPONS CATALOG & RARITY WEIGHTS
// ============================================================================
export const WEAPON_CATALOG = {
  // Common (~55%)
  freeze_ray: {
    id: 'freeze_ray',
    name: 'FREEZE RAY',
    shortName: 'FREEZE',
    icon: '❄️',
    rarity: 'common',
    color: '#38bdf8',
    targeted: false,
  },
  ricochet_cannon: {
    id: 'ricochet_cannon',
    name: 'RICOCHET CANNON',
    shortName: 'RICOCHET',
    icon: '🔮',
    rarity: 'common',
    color: '#a855f7',
    targeted: false,
  },
  cross_bomb: {
    id: 'cross_bomb',
    name: 'CROSS-BOMB',
    shortName: 'BOMB',
    icon: '💣',
    rarity: 'common',
    color: '#f97316',
    targeted: false,
  },
  slime_puddle: {
    id: 'slime_puddle',
    name: 'SLIME PUDDLE',
    shortName: 'SLIME',
    icon: '🧪',
    rarity: 'common',
    color: '#4ade80',
    targeted: true,
  },
  bubble_shield: {
    id: 'bubble_shield',
    name: 'BUBBLE SHIELD',
    shortName: 'SHIELD',
    icon: '🫧',
    rarity: 'common',
    color: '#22d3ee',
    targeted: false,
  },

  // Rare (~30%)
  coin_vacuum: {
    id: 'coin_vacuum',
    name: 'COIN VACUUM',
    shortName: 'VACUUM',
    icon: '🌀',
    rarity: 'rare',
    color: '#facc15',
    targeted: false,
  },
  mini_turret: {
    id: 'mini_turret',
    name: 'MINI-TURRET',
    shortName: 'TURRET',
    icon: '🤖',
    rarity: 'rare',
    color: '#fb7185',
    targeted: false,
  },
  ghost_cloak: {
    id: 'ghost_cloak',
    name: 'GHOST CLOAK',
    shortName: 'GHOST',
    icon: '👻',
    rarity: 'rare',
    color: '#c084fc',
    targeted: false,
  },
  wall_laser: {
    id: 'wall_laser',
    name: 'WALL-PIERCING LASER',
    shortName: 'LASER',
    icon: '⚡',
    rarity: 'rare',
    color: '#ef4444',
    targeted: false,
  },

  // Epic (~15%)
  homing_missile: {
    id: 'homing_missile',
    name: 'HOMING MISSILE',
    shortName: 'MISSILE',
    icon: '🚀',
    rarity: 'epic',
    color: '#f43f5e',
    targeted: true,
  },
  thunderstorm: {
    id: 'thunderstorm',
    name: 'THUNDERSTORM',
    shortName: 'STORM',
    icon: '⛈️',
    rarity: 'epic',
    color: '#60a5fa',
    targeted: false,
  },
  position_swap: {
    id: 'position_swap',
    name: 'POSITION SWAP',
    shortName: 'SWAP',
    icon: '🔀',
    rarity: 'epic',
    color: '#e879f9',
    targeted: true,
  },
};

const COMMON_POOL = ['freeze_ray', 'ricochet_cannon', 'cross_bomb', 'slime_puddle', 'bubble_shield'];
const RARE_POOL = ['coin_vacuum', 'mini_turret', 'ghost_cloak', 'wall_laser'];
const EPIC_POOL = ['homing_missile', 'thunderstorm', 'position_swap'];

export function rollMysteryWeapon() {
  const r = Math.random();
  if (r < 0.55) return COMMON_POOL[Math.floor(Math.random() * COMMON_POOL.length)];
  if (r < 0.85) return RARE_POOL[Math.floor(Math.random() * RARE_POOL.length)];
  return EPIC_POOL[Math.floor(Math.random() * EPIC_POOL.length)];
}

// Shared reusable geometries to keep memory & GPU draw calls silky-smooth
const GEO_RING = new THREE.RingGeometry(0.7, 1.0, 28);
const GEO_SPHERE_LO = new THREE.SphereGeometry(0.5, 10, 8);
const GEO_SPHERE_HI = new THREE.SphereGeometry(0.5, 14, 12);
const GEO_DEBRIS = new THREE.BoxGeometry(0.16, 0.16, 0.16);
const GEO_SPARK = new THREE.BoxGeometry(0.12, 0.12, 0.24);
const GEO_SHARD = new THREE.ConeGeometry(0.12, 0.36, 5);
const GEO_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1.0, 14, 1, true);
const GEO_STAR = new THREE.OctahedronGeometry(0.14, 0);

function disposeObjectMaterials(obj) {
  obj.traverse((child) => {
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
      else child.material.dispose();
    }
    if (child.userData?.disposeGeo && child.geometry) {
      child.geometry.dispose();
    }
  });
}

// ============================================================================
// HIGH-IMPACT SCRIPTED THREE.JS VFX MANAGER (Pooled Dynamic Lights -> 0 Stutter!)
// ============================================================================
export class VfxManager {
  constructor(game) {
    this.game = game;
    this.group = game.vfxGroup;
    this.flashEl = document.getElementById('screen-flash');
    this.flashTimer = 0;
    this.flashDuration = 0.2;

    // 4 permanent pooled PointLights so explosions, missiles, lightning & lasers
    // brightly illuminate surrounding brick walls WITHOUT forcing WebGL shader recompiles!
    this.lightPool = [];
    for (let i = 0; i < 4; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 14, 1.4);
      light.position.set(0, -20, 0);
      game.scene.add(light);
      this.lightPool.push({ light, owner: null, life: 0, maxLife: 0, baseIntensity: 0 });
    }

    this.effects = []; // Generic timed 3D effects (rings, fireballs, beams, bolts, clouds, debris)
  }

  reset() {
    for (const fx of this.effects) {
      this.group.remove(fx.obj);
      disposeObjectMaterials(fx.obj);
    }
    this.effects = [];
    for (const slot of this.lightPool) {
      slot.owner = null;
      slot.life = 0;
      slot.light.intensity = 0;
      slot.light.position.set(0, -20, 0);
    }
    if (this.flashEl) this.flashEl.style.opacity = '0';
    this.flashTimer = 0;
  }

  acquireLight(colorHex, intensity, distance = 13, duration = 0.4, owner = null) {
    // Pick an idle light slot, or hijack the one with least remaining life
    let slot = this.lightPool.find((s) => s.life <= 0 && !s.owner);
    if (!slot) {
      slot = this.lightPool.reduce((a, b) => (a.life < b.life ? a : b));
    }
    slot.owner = owner;
    slot.life = duration;
    slot.maxLife = duration;
    slot.baseIntensity = intensity;
    slot.light.color.setHex(colorHex);
    slot.light.intensity = intensity;
    slot.light.distance = distance;
    return slot;
  }

  releaseLight(slot) {
    if (!slot) return;
    slot.owner = null;
    slot.life = 0;
    slot.light.intensity = 0;
    slot.light.position.set(0, -20, 0);
  }

  flashLightAt(x, y, z, colorHex, intensity, distance = 14, duration = 0.42) {
    const slot = this.acquireLight(colorHex, intensity, distance, duration, null);
    slot.light.position.set(x, y, z);
    return slot;
  }

  triggerScreenFlash(rgba = 'rgba(255, 220, 140, 0.45)', duration = 0.24) {
    if (!this.flashEl) return;
    this.flashEl.style.background = rgba;
    this.flashEl.style.opacity = '1';
    this.flashTimer = duration;
    this.flashDuration = duration;
  }

  spawnShockwave(x, z, colorHex = 0xff7b00, maxRadius = 4.2, duration = 0.48, doubleRing = true) {
    const count = doubleRing ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? colorHex : 0xfff3b0,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(GEO_RING, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.08 + i * 0.03, z);
      ring.scale.setScalar(0.3);
      this.group.add(ring);

      this.effects.push({
        obj: ring,
        age: -i * 0.07,
        life: duration,
        update(dt, u) {
          const s = 0.35 + u * (maxRadius - i * 0.8);
          ring.scale.setScalar(s);
          mat.opacity = Math.max(0, (1 - u) * 0.9);
        },
      });
    }
  }

  spawnExplosion(x, z, scale = 1.0, coreColor = 0xff6b00, sparkCount = 46) {
    // 1. Dynamic bright orange PointLight lighting up surrounding brick walls
    this.flashLightAt(x, 1.8, z, coreColor, 6.5 * scale, 16 * scale, 0.55);

    // 2. Double expanding ground shockwave rings
    this.spawnShockwave(x, z, coreColor, 4.6 * scale, 0.52, true);

    // 3. Multi-sphere expanding glowing fireball (white-hot core + orange mid + crimson outer)
    const layers = [
      { color: 0xfff7cc, r: 0.9 * scale, life: 0.32, delay: 0 },
      { color: coreColor, r: 1.55 * scale, life: 0.45, delay: 0.02 },
      { color: 0xdc2626, r: 2.15 * scale, life: 0.56, delay: 0.05 },
    ];
    layers.forEach((ly) => {
      const mat = new THREE.MeshBasicMaterial({
        color: ly.color,
        transparent: true,
        opacity: 0.95,
      });
      const m = new THREE.Mesh(GEO_SPHERE_HI, mat);
      m.position.set(x, 0.85, z);
      m.scale.setScalar(0.2);
      this.group.add(m);
      this.effects.push({
        obj: m,
        age: -ly.delay,
        life: ly.life,
        update(dt, u) {
          const ease = 1 - Math.pow(1 - u, 3);
          m.scale.setScalar(0.25 + ease * ly.r * 2);
          m.position.y = 0.85 + u * 0.7 * scale;
          mat.opacity = Math.max(0, (1 - u * u) * 0.95);
        },
      });
    });

    // 4. 45+ directional sparks & debris chunks
    const actualSparks = Math.min(sparkCount, Math.max(18, 95 - this.effects.length));
    for (let i = 0; i < actualSparks; i++) {
      const isDebris = i % 3 === 0;
      const col = isDebris ? 0x3b241d : i % 2 === 0 ? 0xfef08a : coreColor;
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 });
      const m = new THREE.Mesh(isDebris ? GEO_DEBRIS : GEO_SPARK, mat);
      m.position.set(x, 0.75 + Math.random() * 0.4, z);
      const ang = Math.random() * Math.PI * 2;
      const spd = (4.2 + Math.random() * 9.5) * scale;
      const vx = Math.cos(ang) * spd;
      const vz = Math.sin(ang) * spd;
      let vy = (3.5 + Math.random() * 6.5) * scale;
      m.rotation.set(Math.random() * 3, ang, Math.random() * 3);
      this.group.add(m);
      this.effects.push({
        obj: m,
        age: 0,
        life: 0.42 + Math.random() * 0.38,
        update(dt, u) {
          vy -= 17 * dt;
          m.position.x += vx * dt;
          m.position.y = Math.max(0.08, m.position.y + vy * dt);
          m.position.z += vz * dt;
          m.rotation.x += dt * 9;
          m.rotation.z += dt * 7;
          mat.opacity = Math.max(0, 1 - u);
        },
      });
    }

    // 5. Rising dark smoke plume
    for (let i = 0; i < 9; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x262933 : 0x475569,
        transparent: true,
        opacity: 0.72,
      });
      const m = new THREE.Mesh(GEO_SPHERE_LO, mat);
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.85 * scale;
      m.position.set(x + Math.cos(a) * r, 0.7, z + Math.sin(a) * r);
      m.scale.setScalar(0.55 * scale);
      const driftX = Math.cos(a) * 1.4;
      const driftZ = Math.sin(a) * 1.4;
      const rise = 2.4 + Math.random() * 2.2;
      this.group.add(m);
      this.effects.push({
        obj: m,
        age: -0.08 - i * 0.025,
        life: 0.95 + Math.random() * 0.35,
        update(dt, u) {
          m.position.x += driftX * dt;
          m.position.y += rise * dt;
          m.position.z += driftZ * dt;
          m.scale.setScalar((0.55 + u * 2.1) * scale);
          mat.opacity = Math.max(0, (1 - u) * 0.72);
        },
      });
    }
  }

  spawnLightningBolt(x, z) {
    // Intense electric blue-white PointLight lighting up surrounding walls
    this.flashLightAt(x, 2.4, z, 0x93c5fd, 8.0, 18, 0.36);
    this.spawnShockwave(x, z, 0x60a5fa, 3.4, 0.42, true);

    // Multi-branched jagged glowing lightning bolts (THREE.Line + core glow cylinder)
    const group = new THREE.Group();
    const buildBranch = (pts, colorHex) => {
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
      const line = new THREE.Line(geo, mat);
      line.userData.disposeGeo = true;
      group.add(line);
      return mat;
    };

    const mats = [];
    // Main trunk + 2 offset parallel jagged strands for thick dramatic electric feel
    for (let s = 0; s < 3; s++) {
      const pts = [];
      const segs = 9;
      for (let i = 0; i <= segs; i++) {
        const frac = i / segs;
        const jitter = i === 0 || i === segs ? 0 : 0.72;
        pts.push(
          new THREE.Vector3(
            x + (Math.random() - 0.5) * jitter,
            9.5 * (1 - frac) + 0.2,
            z + (Math.random() - 0.5) * jitter
          )
        );
      }
      mats.push(buildBranch(pts, s === 0 ? 0xffffff : 0x60a5fa));

      // Fork branches
      if (s < 2) {
        const forkStart = pts[3 + s];
        const forkPts = [
          forkStart.clone(),
          forkStart.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.8, -1.5, (Math.random() - 0.5) * 1.8)),
          forkStart.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.8, -3.2, (Math.random() - 0.5) * 2.8)),
        ];
        mats.push(buildBranch(forkPts, 0x93c5fd));
      }
    }

    // Bright vertical plasma core flash
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.9 });
    const core = new THREE.Mesh(GEO_CYL, coreMat);
    core.position.set(x, 4.8, z);
    core.scale.set(0.32, 9.6, 0.32);
    group.add(core);
    mats.push(coreMat);

    this.group.add(group);
    this.effects.push({
      obj: group,
      age: 0,
      life: 0.36,
      update(dt, u) {
        const flicker = Math.sin(u * 38) > -0.3 ? 1 : 0.35;
        mats.forEach((m) => (m.opacity = Math.max(0, (1 - u) * flicker)));
      },
    });
  }

  spawnFrostNova360(x, z, range = 7.6) {
    this.flashLightAt(x, 1.5, z, 0x38bdf8, 5.5, 14, 0.55);
    this.spawnShockwave(x, z, 0x38bdf8, range, 0.52, true);
    // Full 360-degree swirling cyan frost mist & jagged ice shards radiating all around caster!
    for (let i = 0; i < 40; i++) {
      const isShard = i % 2 === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isShard ? 0xe0f2fe : 0x38bdf8,
        transparent: true,
        opacity: isShard ? 0.95 : 0.68,
      });
      const m = new THREE.Mesh(isShard ? GEO_SHARD : GEO_SPHERE_LO, mat);
      const ang = (i / 40) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      const spd = 7.5 + Math.random() * 8.5;
      const vx = Math.sin(ang) * spd;
      const vz = Math.cos(ang) * spd;
      m.position.set(x + Math.sin(ang) * 0.45, 0.65 + (Math.random() - 0.5) * 0.35, z + Math.cos(ang) * 0.45);
      m.rotation.set(Math.PI / 2, ang, 0);
      m.scale.setScalar(isShard ? 1.0 + Math.random() * 0.6 : 0.55 + Math.random() * 0.55);
      this.group.add(m);
      this.effects.push({
        obj: m,
        age: 0,
        life: range / spd + 0.15,
        update(dt, u) {
          m.position.x += vx * dt;
          m.position.z += vz * dt;
          if (!isShard) m.scale.addScalar(dt * 2.0);
          mat.opacity = Math.max(0, (1 - u) * (isShard ? 0.95 : 0.65));
        },
      });
    }
  }

  spawnTeleportBeam(x, z, primaryHex = 0x22d3ee, secondaryHex = 0xe879f9) {
    this.flashLightAt(x, 2.2, z, primaryHex, 5.5, 12, 0.45);
    this.spawnShockwave(x, z, primaryHex, 3.0, 0.45, true);

    const group = new THREE.Group();
    const outerMat = new THREE.MeshBasicMaterial({
      color: primaryHex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerBeam = new THREE.Mesh(GEO_CYL, outerMat);
    outerBeam.position.set(x, 3.5, z);
    outerBeam.scale.set(1.5, 7.0, 1.5);

    const innerBeam = new THREE.Mesh(GEO_CYL, innerMat);
    innerBeam.position.set(x, 3.5, z);
    innerBeam.scale.set(0.65, 7.0, 0.65);

    // Spinning portal rings rising up the beam
    const ringMat = new THREE.MeshBasicMaterial({
      color: secondaryHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringA = new THREE.Mesh(GEO_RING, ringMat);
    ringA.rotation.x = -Math.PI / 2;
    ringA.position.set(x, 0.3, z);
    ringA.scale.setScalar(1.1);

    group.add(outerBeam, innerBeam, ringA);
    this.group.add(group);
    this.effects.push({
      obj: group,
      age: 0,
      life: 0.65,
      update(dt, u) {
        const shrink = 1 - u * 0.75;
        outerBeam.scale.set(1.5 * shrink, 7.0, 1.5 * shrink);
        innerBeam.scale.set(0.65 * shrink, 7.0, 0.65 * shrink);
        outerBeam.rotation.y += dt * 8;
        ringA.position.y = 0.25 + u * 4.2;
        ringA.scale.setScalar(1.15 + Math.sin(u * Math.PI) * 0.65);
        outerMat.opacity = Math.max(0, (1 - u) * 0.72);
        innerMat.opacity = Math.max(0, (1 - u) * 0.9);
        ringMat.opacity = Math.max(0, 1 - u);
      },
    });
  }

  spawnSmokeTrail(x, y, z, colorHex = 0xd1d5db, scale = 0.55) {
    if (this.effects.length > 110) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.62 });
    const m = new THREE.Mesh(GEO_SPHERE_LO, mat);
    m.position.set(x, y, z);
    m.scale.setScalar(scale);
    this.group.add(m);
    this.effects.push({
      obj: m,
      age: 0,
      life: 0.36,
      update(dt, u) {
        m.position.y += dt * 1.1;
        m.scale.setScalar(scale + u * 0.85);
        mat.opacity = Math.max(0, (1 - u) * 0.6);
      },
    });
  }

  spawnPhantomAfterimage(x, z, aim, colorHex = 0xc084fc) {
    if (this.effects.length > 100) return;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    const m = new THREE.Mesh(GEO_CYL, mat);
    m.position.set(x, 0.75, z);
    m.scale.set(0.62, 1.35, 0.62);
    m.rotation.y = aim;
    this.group.add(m);
    this.effects.push({
      obj: m,
      age: 0,
      life: 0.35,
      update(dt, u) {
        m.position.y += dt * 0.4;
        mat.opacity = Math.max(0, (1 - u) * 0.35);
      },
    });
  }

  update(dt) {
    // Update screen flash
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      if (this.flashEl) {
        this.flashEl.style.opacity = String(this.flashTimer / Math.max(0.01, this.flashDuration));
      }
    }

    // Decay pooled PointLights
    for (const slot of this.lightPool) {
      if (slot.owner) continue; // Managed directly by live projectile/effect
      if (slot.life > 0) {
        slot.life -= dt;
        if (slot.life <= 0) {
          slot.light.intensity = 0;
          slot.light.position.set(0, -20, 0);
        } else {
          slot.light.intensity = slot.baseIntensity * (slot.life / slot.maxLife);
        }
      }
    }

    // Update generic timed effects
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      if (fx.age < 0) continue;
      if (fx.age >= fx.life) {
        this.group.remove(fx.obj);
        disposeObjectMaterials(fx.obj);
        this.effects.splice(i, 1);
        continue;
      }
      fx.update(dt, Math.min(1, fx.age / fx.life));
    }
  }
}

// ============================================================================
// PROCEDURAL 3D MESH BUILDERS FOR MYSTERY CHESTS & ALL 12 WEAPON PROPS
// ============================================================================
function createMysteryChestMesh() {
  const root = new THREE.Group();

  // Pulsing golden floor landing target ring (stays at y = 0.05!)
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const targetRing = new THREE.Mesh(GEO_RING, ringMat);
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.05;
  targetRing.scale.setScalar(0.95);
  root.add(targetRing);

  // Chest body group (descends from sky on parachute!)
  const chestPivot = new THREE.Group();
  root.add(chestPivot);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.5 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.22,
    metalness: 0.75,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.5, 0.66), woodMat);
  base.position.y = 0.25;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.92, 10, 1, false, 0, Math.PI), woodMat);
  lid.rotation.z = Math.PI / 2;
  lid.position.y = 0.5;
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.14), goldMat);
  lock.position.set(0, 0.42, 0.35);
  [-0.32, 0.32].forEach((ox) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.58, 0.7), goldMat);
    strap.position.set(ox, 0.32, 0);
    chestPivot.add(strap);
  });
  chestPivot.add(base, lid, lock);

  // Parachute canopy & shroud lines (removed cleanly once chest lands!)
  const chuteGroup = new THREE.Group();
  chuteGroup.position.y = 0.75;
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0x9a3412,
    emissiveIntensity: 0.25,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    canopyMat
  );
  canopy.position.y = 1.65;
  chuteGroup.add(canopy);

  const ropeMat = new THREE.LineBasicMaterial({ color: 0xfef3c7 });
  [
    [-0.85, 1.55, -0.45],
    [0.85, 1.55, -0.45],
    [-0.85, 1.55, 0.45],
    [0.85, 1.55, 0.45],
  ].forEach(([rx, ry, rz]) => {
    const g = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(rx * 0.35, 0, rz * 0.35),
      new THREE.Vector3(rx, ry, rz),
    ]);
    const line = new THREE.Line(g, ropeMat);
    line.userData.disposeGeo = true;
    chuteGroup.add(line);
  });
  chestPivot.add(chuteGroup);

  return { root, chestPivot, chuteGroup, targetRing, ringMat };
}

function createHomingMissileMesh() {
  const g = new THREE.Group();

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.35 });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0x991b1b,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.92 });

  // Oversized bold striped 3D rocket body (+Z forward)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 1.15, 12), whiteMat);
  body.rotation.x = Math.PI / 2;
  g.add(body);

  // Bold red stripe band
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.28, 12), redMat);
  stripe.rotation.x = Math.PI / 2;
  stripe.position.z = 0.08;
  g.add(stripe);

  // Nose cone + glowing warhead tip
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.5, 12), redMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 0.82;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), glowMat);
  tip.position.z = 1.04;
  g.add(nose, tip);

  // 4 Oversized tail fins
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.42), redMat);
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    fin.position.set(Math.cos(a) * 0.26, Math.sin(a) * 0.26, -0.44);
    fin.rotation.z = a;
    g.add(fin);
  }

  // Roaring thruster flame cone
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.72, 8), flameMat);
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = -0.92;
  g.add(flame);

  g.userData.flame = flame;
  return g;
}

function createTargetReticleMesh() {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xff2244,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(GEO_RING, mat);
  ring.rotation.x = -Math.PI / 2;
  ring.scale.setScalar(0.9);
  g.add(ring);

  // 4 crosshair ticks
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.42), mat);
    tick.position.set(Math.sin(a) * 0.95, 0.02, Math.cos(a) * 0.95);
    tick.rotation.y = a;
    g.add(tick);
  }
  return g;
}

function createStormCloudMesh() {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.35 });
  const puffs = [
    [0, 0.15, 0, 0.72],
    [-0.52, 0.05, 0.15, 0.55],
    [0.52, 0.08, -0.1, 0.58],
    [0.1, 0.05, 0.42, 0.48],
    [-0.22, 0.02, -0.4, 0.5],
  ];
  puffs.forEach(([px, py, pz, s]) => {
    const m = new THREE.Mesh(GEO_SPHERE_LO, darkMat);
    m.position.set(px, py, pz);
    m.scale.setScalar(s * 1.6);
    g.add(m);
  });
  const innerFlash = new THREE.Mesh(GEO_SPHERE_LO, glowMat);
  innerFlash.position.y = -0.1;
  innerFlash.scale.setScalar(1.0);
  g.add(innerFlash);
  g.userData.innerFlash = innerFlash;
  g.userData.glowMat = glowMat;
  return g;
}

function createIceBlockMesh() {
  const g = new THREE.Group();
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.15,
    transparent: true,
    opacity: 0.56,
  });
  const block = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.85, 1.18), iceMat);
  block.position.y = 0.92;
  g.add(block);
  // Jagged ice crystal spikes on top/corners
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    const spike = new THREE.Mesh(GEO_SHARD, iceMat);
    spike.position.set(Math.cos(a) * 0.42, 1.86, Math.sin(a) * 0.42);
    spike.rotation.z = Math.cos(a) * 0.25;
    spike.scale.setScalar(1.35);
    g.add(spike);
  }
  return g;
}

function createRicochetOrbMesh() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    GEO_SPHERE_HI,
    new THREE.MeshBasicMaterial({ color: 0xf5d0fe })
  );
  core.scale.setScalar(0.68);
  const aura = new THREE.Mesh(
    GEO_SPHERE_HI,
    new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.55 })
  );
  aura.scale.setScalar(1.02);
  const halo = new THREE.Mesh(
    GEO_RING,
    new THREE.MeshBasicMaterial({ color: 0xe879f9, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
  );
  halo.scale.setScalar(0.62);
  g.add(core, aura, halo);
  g.userData.halo = halo;
  return g;
}

function createCrossBombMesh() {
  const g = new THREE.Group();
  const bombMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.65 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.7 });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 12), bombMat);
  sphere.position.y = 0.52;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.16, 10), capMat);
  cap.position.y = 1.02;
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 6), new THREE.MeshBasicMaterial({ color: 0xd97706 }));
  fuse.position.set(0.08, 1.2, 0);
  fuse.rotation.z = -0.35;
  const spark = new THREE.Mesh(GEO_STAR, new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  spark.position.set(0.16, 1.38, 0);

  const dangerRing = new THREE.Mesh(
    GEO_RING,
    new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
  );
  dangerRing.rotation.x = -Math.PI / 2;
  dangerRing.position.y = 0.05;
  dangerRing.scale.setScalar(1.1);

  g.add(sphere, cap, fuse, spark, dangerRing);
  g.userData.spark = spark;
  g.userData.dangerRing = dangerRing;
  g.userData.bombMat = bombMat;
  return g;
}

function createSlimePuddleMesh() {
  const g = new THREE.Group();
  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x16a34a,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    transparent: true,
    opacity: 0.88,
  });
  const purpleMat = new THREE.MeshStandardMaterial({
    color: 0xc084fc,
    emissive: 0x9333ea,
    emissiveIntensity: 0.4,
    roughness: 0.15,
    transparent: true,
    opacity: 0.82,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.92, 0.08, 16), greenMat);
  base.position.y = 0.04;
  g.add(base);

  const blobs = [
    [-0.55, 0.05, 0.35, 0.38, purpleMat],
    [0.52, 0.05, -0.32, 0.42, purpleMat],
    [0.25, 0.05, 0.56, 0.32, greenMat],
    [-0.38, 0.05, -0.52, 0.34, greenMat],
  ];
  blobs.forEach(([bx, by, bz, r, m]) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, 0.07, 10), m);
    b.position.set(bx, by, bz);
    g.add(b);
  });

  // Bubbling spheres
  const bubbles = [];
  for (let i = 0; i < 4; i++) {
    const bub = new THREE.Mesh(GEO_SPHERE_LO, i % 2 === 0 ? greenMat : purpleMat);
    bub.position.set((Math.random() - 0.5) * 1.0, 0.12, (Math.random() - 0.5) * 1.0);
    bub.scale.setScalar(0.24);
    g.add(bub);
    bubbles.push({ mesh: bub, phase: i * 1.6 });
  }
  g.userData.bubbles = bubbles;
  return g;
}

function createDizzyStarsMesh() {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const star = new THREE.Mesh(GEO_STAR, mat);
    star.position.set(Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48);
    g.add(star);
  }
  return g;
}

function createMiniTurretMesh(colorHex) {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.65 });
  const accentMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.4, metalness: 0.3 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3355 });

  // Tripod pedestal
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 0.42, 8), baseMat);
  ped.position.y = 0.21;
  g.add(ped);

  // Rotating turret head
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.62;
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.4, 0.52), accentMat);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.55, 8), baseMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, 0.45);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
  eye.position.set(0, 0.08, 0.27);
  // Cute wind-up key on top
  const keyStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 6), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8 }));
  keyStem.position.y = 0.28;
  headPivot.add(box, barrel, eye, keyStem);
  g.add(headPivot);

  g.userData.headPivot = headPivot;
  g.userData.keyStem = keyStem;
  return g;
}

function createBubbleShieldMesh() {
  const g = new THREE.Group();
  const sphereMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.45,
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(1.02, 20, 14), sphereMat);
  sphere.position.y = 0.86;

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring1 = new THREE.Mesh(GEO_RING, ringMat);
  ring1.position.y = 0.86;
  ring1.scale.setScalar(1.04);
  const ring2 = new THREE.Mesh(GEO_RING, ringMat);
  ring2.position.y = 0.86;
  ring2.rotation.x = Math.PI / 2;
  ring2.scale.setScalar(1.04);

  g.add(sphere, ring1, ring2);
  g.userData.ring1 = ring1;
  g.userData.ring2 = ring2;
  g.userData.sphereMat = sphereMat;
  return g;
}

function createVacuumVortexMesh() {
  const g = new THREE.Group();
  const r1Mat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const r2Mat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring1 = new THREE.Mesh(GEO_RING, r1Mat);
  ring1.rotation.x = -Math.PI / 2;
  ring1.position.y = 0.15;
  ring1.scale.setScalar(1.65);

  const ring2 = new THREE.Mesh(GEO_RING, r2Mat);
  ring2.rotation.x = -Math.PI / 2;
  ring2.position.y = 0.45;
  ring2.scale.setScalar(1.15);

  g.add(ring1, ring2);
  g.userData.ring1 = ring1;
  g.userData.ring2 = ring2;
  return g;
}

// ============================================================================
// WEAPON SYSTEM CONTROLLER (Chests, 12 Weapons, Statuses & Supabase Sync)
// ============================================================================
export class WeaponSystem {
  constructor(game) {
    this.game = game;
    this.vfx = new VfxManager(game);

    // UI Elements
    this.ui = {
      btnSpecial: document.getElementById('btn-special'),
      specialRarity: document.getElementById('special-rarity'),
      specialIcon: document.getElementById('special-icon'),
      specialName: document.getElementById('special-name'),
      targetPicker: document.getElementById('target-picker'),
      weaponToast: document.getElementById('weapon-toast'),
    };

    // Active gameplay entities
    this.chests = [];         // Parachute Mystery Chests
    this.nextChestId = 1;
    this.chestDropTimer = 14; // First drop at 14s, then every 20s

    this.missiles = [];
    this.storms = [];
    this.ricochets = [];
    this.laserCharges = [];
    this.bombs = [];
    this.slimes = [];
    this.turrets = [];
    this.turretBolts = [];
    this.siphonLines = [];

    this.toastTimer = 0;
    this.lastTargetHash = '';

    this.bindUI();
  }

  bindUI() {
    // Dedicated Special Weapon button (touch + click -> auto-targets #1 leader if targeted)
    this.ui.btnSpecial.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.game.sfx.unlock();
      this.triggerLocalWeapon(null);
    });

    // Keyboard shortcut E & Right-Click on canvas
    window.addEventListener('keydown', (e) => {
      if (this.game.mode !== 'playing' || this.game.isSpectator) return;
      if (e.code === 'KeyE') {
        e.preventDefault();
        this.game.sfx.unlock();
        this.triggerLocalWeapon(null);
      }
    });

    this.game.canvas.addEventListener('contextmenu', (e) => {
      if (this.game.mode === 'playing' && !this.game.isSpectator) {
        e.preventDefault();
        this.game.sfx.unlock();
        this.triggerLocalWeapon(null);
      }
    });
  }

  reset(fastChestTest = false) {
    this.vfx.reset();

    const clearArr = (arr, prop = 'mesh') => {
      arr.forEach((it) => {
        if (it[prop]) {
          this.game.entityGroup.remove(it[prop]);
          this.game.vfxGroup.remove(it[prop]);
          disposeObjectMaterials(it[prop]);
        }
        if (it.reticle) {
          this.game.vfxGroup.remove(it.reticle);
          disposeObjectMaterials(it.reticle);
        }
        if (it.lightSlot) this.vfx.releaseLight(it.lightSlot);
      });
      arr.length = 0;
    };

    clearArr(this.chests, 'root');
    clearArr(this.missiles);
    clearArr(this.ricochets);
    clearArr(this.laserCharges);
    clearArr(this.bombs);
    clearArr(this.slimes);
    clearArr(this.turrets);
    clearArr(this.turretBolts);
    clearArr(this.siphonLines);

    this.storms.forEach((st) => {
      st.clouds.forEach((c) => {
        this.game.vfxGroup.remove(c.mesh);
        disposeObjectMaterials(c.mesh);
      });
    });
    this.storms = [];

    this.nextChestId = 1;
    this.chestDropTimer = fastChestTest ? 2.0 : 14.0;
    this.toastTimer = 0;
    this.lastTargetHash = '';
    this.ui.weaponToast.classList.add('hidden');
    this.ui.targetPicker.classList.add('hidden');
    this.updateLocalWeaponHUD(true);
  }

  // Called when a player spawns in game.js -> attaches clean status slots
  initPlayerState(player) {
    player.heldWeapon = null;
    player.frozenUntil = 0;
    player.stunnedUntil = 0;
    player.slimedUntil = 0;
    player.dizzyUntil = 0;
    player.reversedUntil = 0;
    player.shieldUntil = 0;
    player.ghostUntil = 0;
    player.vacuumUntil = 0;
    player.vacuumDrainAccum = 0;
    player.ghostTrailTimer = 0;
    player.wasGhost = false;
    player.botWeaponDelay = 1.2;
    player.statusMeshes = {
      ice: null,
      shield: null,
      dizzy: null,
      vacuum: null,
    };
  }

  isPlayerShielded(player, nowSec = performance.now() / 1000) {
    return nowSec < (player.shieldUntil || 0);
  }

  isPlayerImmobilized(player, nowSec = performance.now() / 1000) {
    return (
      nowSec < (player.frozenUntil || 0) ||
      nowSec < (player.stunnedUntil || 0) ||
      nowSec < (player.slimedUntil || 0)
    );
  }

  isPlayerDizzy(player, nowSec = performance.now() / 1000) {
    return nowSec < (player.dizzyUntil || 0);
  }

  triggerZeroCoinDizzy(victim, nowSec = performance.now() / 1000) {
    if (!victim || victim.coins > 0) return;
    if (nowSec >= (victim.dizzyUntil || 0)) {
      victim.dizzyUntil = nowSec + 3.0;
      this.game.spawnFloatingText(victim.x, 1.95, victim.z, '💫 DIZZY!', 'loss');
    }
  }

  isPlayerGhost(player, nowSec = performance.now() / 1000) {
    return nowSec < (player.ghostUntil || 0);
  }

  isPlayerReversed(player, nowSec = performance.now() / 1000) {
    return nowSec < (player.reversedUntil || 0);
  }

  flashShieldRipple(player) {
    const sh = player.statusMeshes?.shield;
    if (sh?.userData?.sphereMat) {
      sh.userData.sphereMat.opacity = 0.82;
      sh.userData.sphereMat.emissiveIntensity = 1.4;
    }
    this.vfx.spawnShockwave(player.x, player.z, 0x22d3ee, 2.2, 0.28, false);
    this.game.sfx.playArmorClang();
  }

  showWeaponToast(text, styleClass = '') {
    this.ui.weaponToast.className = `weapon-toast ${styleClass}`;
    this.ui.weaponToast.textContent = text;
    this.ui.weaponToast.classList.remove('hidden');
    this.toastTimer = 3.4;
  }

  updateLocalWeaponHUD(force = false) {
    if (this.game.isSpectator) return;
    const me = this.game.players.get(this.game.localId);
    const wId = me ? me.heldWeapon : null;
    const spec = wId ? WEAPON_CATALOG[wId] : null;

    this.ui.btnSpecial.className = spec ? `special-btn rarity-${spec.rarity}` : 'special-btn empty';
    this.ui.specialRarity.textContent = spec ? spec.rarity.toUpperCase() : 'SLOT';
    this.ui.specialIcon.textContent = spec ? spec.icon : '🎁';
    this.ui.specialName.textContent = spec ? spec.shortName : 'EMPTY';

    // Show quick-tap opponent target buttons for Homing Missile, Slime Puddle & Position Swap
    if (spec && spec.targeted) {
      const opps = this.game.getSortedPlayers().filter((p) => p.id !== this.game.localId);
      const hash = `${wId}:` + opps.map((p) => `${p.id}=${p.coins}`).join('|');
      if (force || hash !== this.lastTargetHash) {
        this.lastTargetHash = hash;
        const promptLabel =
          wId === 'position_swap'
            ? 'CHOOSE PLAYER TO SWAP:'
            : wId === 'slime_puddle'
            ? 'CHOOSE PLAYER TO SLIME:'
            : 'CHOOSE MISSILE TARGET:';
        this.ui.targetPicker.innerHTML = `<div class="target-picker-title">${promptLabel}</div>`;
        opps.forEach((opp, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'target-chip';
          btn.innerHTML = `
            <span class="target-chip-dot" style="background:${opp.color.hex}"></span>
            <span>${idx === 0 ? '👑 ' : ''}${this.game.escapeHtml(opp.name)} (${opp.coins})</span>
          `;
          btn.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.game.sfx.unlock();
            this.triggerLocalWeapon(opp.id);
          });
          this.ui.targetPicker.appendChild(btn);
        });
      }
      this.ui.targetPicker.classList.remove('hidden');
    } else {
      this.ui.targetPicker.classList.add('hidden');
      this.lastTargetHash = '';
    }
  }

  // --------------------------------------------------------------------------
  // MYSTERY TREASURE CHEST DROPS (Every 20s, 1 per 2 players, 3s Parachute)
  // --------------------------------------------------------------------------
  spawnMysteryChestDrop(syncedList = null) {
    let list = syncedList;
    if (!list) {
      const count = Math.max(1, Math.floor(this.game.players.size / 2));
      const candidates = this.game.getEmptyCoinTiles(2.2);
      // Shuffle
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }
      list = [];
      for (let i = 0; i < count; i++) {
        const pick = candidates[i] || { x: 0, z: 0 };
        list.push({
          id: this.nextChestId++,
          x: Number(pick.x.toFixed(2)),
          z: Number(pick.z.toFixed(2)),
        });
      }
    }

    list.forEach((c) => {
      if (this.chests.some((ex) => ex.id === c.id)) return;
      const rig = createMysteryChestMesh();
      rig.root.position.set(c.x, 0, c.z);
      rig.chestPivot.position.y = 13.5;
      this.game.entityGroup.add(rig.root);

      this.chests.push({
        id: c.id,
        x: c.x,
        z: c.z,
        root: rig.root,
        chestPivot: rig.chestPivot,
        chuteGroup: rig.chuteGroup,
        targetRing: rig.targetRing,
        ringMat: rig.ringMat,
        descent: 0,        // 0 -> 3.0s parachute drop
        landed: false,
        phase: Math.random() * Math.PI * 2,
      });
    });

    const n = list.length;
    this.game.showEventBanner(
      n === 1 ? '🪂 MYSTERY CHEST DROPPING! CHECK MINIMAP!' : `🪂 ${n} MYSTERY CHESTS DROPPING! CHECK MINIMAP!`
    );
    this.game.sfx.playChest();

    if (this.game.isOnline && this.game.isHost && !syncedList) {
      this.game.channel?.send({
        type: 'broadcast',
        event: 'CHEST_SPAWN',
        payload: { chests: list },
      });
    }
  }

  collectMysteryChest(chest, player, forcedWeaponId = null) {
    const idx = this.chests.indexOf(chest);
    if (idx !== -1) this.chests.splice(idx, 1);

    this.game.entityGroup.remove(chest.root);
    disposeObjectMaterials(chest.root);

    const prevWeaponId = player.heldWeapon;
    const newWeaponId = forcedWeaponId || rollMysteryWeapon();
    player.heldWeapon = newWeaponId;
    player.botWeaponDelay = 0.9 + Math.random() * 1.4;

    const newSpec = WEAPON_CATALOG[newWeaponId];
    this.vfx.spawnShockwave(chest.x, chest.z, 0xfacc15, 2.5, 0.38, false);
    this.game.spawnSparks(chest.x, 0.7, chest.z, 0xfde047, 14);

    if (player.id === this.game.localId) {
      this.game.sfx.playChest();
      if (prevWeaponId) {
        const oldSpec = WEAPON_CATALOG[prevWeaponId];
        this.showWeaponToast(
          `OVERWRITTEN: ${oldSpec.name} → ${newSpec.icon} ${newSpec.name}`,
          'overwrite'
        );
      } else {
        this.showWeaponToast(
          `${newSpec.icon} ${newSpec.name} (${newSpec.rarity.toUpperCase()})`,
          `rarity-${newSpec.rarity}`
        );
      }
      this.updateLocalWeaponHUD(true);
    }

    if (this.game.isOnline && this.game.isHost && !forcedWeaponId) {
      this.game.channel?.send({
        type: 'broadcast',
        event: 'CHEST_PICKUP',
        payload: { chestId: chest.id, playerId: player.id, weaponId: newWeaponId, prevWeaponId },
      });
    }
  }

  // --------------------------------------------------------------------------
  // WEAPON ACTIVATION & TARGET SELECTION
  // --------------------------------------------------------------------------
  pickDefaultTarget(casterId) {
    // Auto-locks the #1 coin leader (excluding caster)
    const sorted = this.game.getSortedPlayers().filter((p) => p.id !== casterId);
    return sorted.length > 0 ? sorted[0].id : null;
  }

  triggerLocalWeapon(explicitTargetId = null) {
    if (this.game.mode !== 'playing' || this.game.isSpectator || this.game.startCountdown > 0) return;
    const me = this.game.players.get(this.game.localId);
    if (!me || !me.heldWeapon) return;
    if (this.isPlayerImmobilized(me)) return;

    const weaponId = me.heldWeapon;
    const spec = WEAPON_CATALOG[weaponId];
    const targetId = spec.targeted ? explicitTargetId || this.pickDefaultTarget(me.id) : null;
    if (spec.targeted && !targetId) return;

    if (this.game.isOnline && !this.game.isHost) {
      // Send weapon intent to Host Referee
      this.game.channel?.send({
        type: 'broadcast',
        event: 'weapon_use',
        payload: { id: me.id, weaponId, targetId, aim: Number(me.aim.toFixed(2)) },
      });
      me.heldWeapon = null;
      this.updateLocalWeaponHUD(true);
      return;
    }

    this.executeWeapon(me, weaponId, targetId, me.aim);
  }

  executeWeapon(caster, weaponId, targetId = null, aimOverride = null, syncedData = null) {
    const spec = WEAPON_CATALOG[weaponId];
    if (!spec) return;
    const aim = aimOverride !== null ? aimOverride : caster.aim;
    caster.heldWeapon = null;
    if (caster.id === this.game.localId) {
      this.updateLocalWeaponHUD(true);
    }

    const extraData = syncedData || {};
    if (!syncedData && weaponId === 'position_swap') {
      const target = this.game.players.get(targetId || this.pickDefaultTarget(caster.id));
      if (!target) return;
      targetId = target.id;
      extraData.cOldX = Number(caster.x.toFixed(2));
      extraData.cOldZ = Number(caster.z.toFixed(2));
      extraData.tOldX = Number(target.x.toFixed(2));
      extraData.tOldZ = Number(target.z.toFixed(2));
    }
    if (!syncedData && (weaponId === 'homing_missile' || weaponId === 'slime_puddle')) {
      targetId = targetId || this.pickDefaultTarget(caster.id);
      if (!targetId) return;
    }

    // Broadcast lightweight WEAPON_TRIGGER event so all connected devices play full local 3D VFX!
    if (this.game.isOnline && this.game.isHost && !syncedData) {
      this.game.channel?.send({
        type: 'broadcast',
        event: 'WEAPON_TRIGGER',
        payload: {
          casterId: caster.id,
          weaponId,
          targetId,
          aim: Number(aim.toFixed(2)),
          x: Number(caster.x.toFixed(2)),
          z: Number(caster.z.toFixed(2)),
          data: extraData,
        },
      });
    }

    switch (weaponId) {
      case 'homing_missile':
        this.castHomingMissile(caster, targetId);
        break;
      case 'thunderstorm':
        this.castThunderstorm(caster);
        break;
      case 'freeze_ray':
        this.castFreezeRay(caster, aim);
        break;
      case 'ricochet_cannon':
        this.castRicochetCannon(caster, aim);
        break;
      case 'wall_laser':
        this.castWallLaser(caster, aim);
        break;
      case 'cross_bomb':
        this.castCrossBomb(caster);
        break;
      case 'slime_puddle':
        this.castSlimePuddle(caster, targetId);
        break;
      case 'mini_turret':
        this.castMiniTurret(caster, aim);
        break;
      case 'coin_vacuum':
        this.castCoinVacuum(caster);
        break;
      case 'bubble_shield':
        this.castBubbleShield(caster);
        break;
      case 'ghost_cloak':
        this.castGhostCloak(caster);
        break;
      case 'position_swap':
        this.castPositionSwap(caster, targetId, extraData);
        break;
    }
  }

  // Shared helper: authoritative coin steal respecting Bubble Shield!
  stealCoins(caster, victim, amount, checkShield = true) {
    if (!victim || victim.id === caster.id) return 0;
    if (checkShield && this.isPlayerShielded(victim)) {
      this.flashShieldRipple(victim);
      return 0;
    }
    const stolen = Math.min(victim.coins, amount);
    if (this.game.isHost && stolen > 0) {
      victim.coins -= stolen;
      caster.coins += stolen;
    }
    victim.flashTimer = 0.35;
    if (stolen > 0) {
      this.game.spawnFlyingCoins(victim, caster, stolen);
      this.game.spawnFloatingText(victim.x, 1.7, victim.z, `-${stolen}`, 'loss');
      this.game.spawnFloatingText(caster.x, 1.8, caster.z, `+${stolen}`, 'gain');
    }
    // If victim's coins drop to 0 when hit by another player -> dizzy for 3 seconds!
    if (victim.coins <= 0) {
      this.triggerZeroCoinDizzy(victim);
    }
    return stolen;
  }

  // --------------------------------------------------------------------------
  // 1. HOMING MISSILE (Target Lock + BFS Pathing + Massive Fireball)
  // --------------------------------------------------------------------------
  castHomingMissile(caster, targetId) {
    const target = this.game.players.get(targetId);
    if (!target) return;

    const mesh = createHomingMissileMesh();
    const sx = caster.x + Math.sin(caster.aim) * 0.9;
    const sz = caster.z + Math.cos(caster.aim) * 0.9;
    mesh.position.set(sx, 1.05, sz);
    mesh.rotation.y = caster.aim;
    this.game.vfxGroup.add(mesh);

    const reticle = createTargetReticleMesh();
    reticle.position.set(target.x, 0.08, target.z);
    this.game.vfxGroup.add(reticle);

    const lightSlot = this.vfx.acquireLight(0xff7b00, 4.5, 13, 12, 'missile');
    lightSlot.light.position.set(sx, 1.2, sz);

    this.game.sfx.playShotgun(0.5);
    this.game.showEventBanner(`🚀 ${caster.name} LAUNCHED HOMING MISSILE AT ${target.name}!`);

    this.missiles.push({
      casterId: caster.id,
      targetId: target.id,
      x: sx,
      z: sz,
      aim: caster.aim,
      speed: 9.4,
      life: 11.0,
      path: [],
      repathTimer: 0,
      smokeTimer: 0,
      mesh,
      reticle,
      lightSlot,
    });
  }

  // --------------------------------------------------------------------------
  // 2. THUNDERSTORM (Map-Wide Clouds 1.5s -> Simultaneous Lightning + 1s Stun)
  // --------------------------------------------------------------------------
  castThunderstorm(caster) {
    const clouds = [];
    for (const opp of this.game.players.values()) {
      if (opp.id === caster.id) continue;
      const cm = createStormCloudMesh();
      cm.position.set(opp.x, 4.2, opp.z);
      this.game.vfxGroup.add(cm);
      clouds.push({ victimId: opp.id, mesh: cm });
    }
    if (clouds.length === 0) return;

    this.game.sfx.playMonsterRoar();
    this.game.showEventBanner(`⛈️ ${caster.name} SUMMONED A MAP-WIDE THUNDERSTORM!`);
    this.storms.push({
      casterId: caster.id,
      timer: 1.5,
      clouds,
    });
  }

  // --------------------------------------------------------------------------
  // 3. FREEZE RAY (Wide 360-Degree Frost Nova -> 3s Crystal Ice, Ignores Bubble Shield!)
  // --------------------------------------------------------------------------
  castFreezeRay(caster, aim) {
    const range = 7.6;
    this.vfx.spawnFrostNova360(caster.x, caster.z, range);
    this.game.sfx.playArmorClang();

    const nowSec = performance.now() / 1000;
    for (const opp of this.game.players.values()) {
      if (opp.id === caster.id) continue;
      const dist = Math.hypot(opp.x - caster.x, opp.z - caster.z);
      if (dist <= range) {
        // Bypasses Bubble Shield — freezes every opponent in the 360-degree radius!
        opp.frozenUntil = nowSec + 3.0;
        this.vfx.spawnShockwave(opp.x, opp.z, 0x38bdf8, 2.2, 0.35, false);
        this.game.spawnSparks(opp.x, 1.0, opp.z, 0xe0f2fe, 12);
      }
    }
  }

  // --------------------------------------------------------------------------
  // 4. RICOCHET CANNON (Fires 5 Orbs that bounce 8 times; 1st hit clears other 4!)
  // --------------------------------------------------------------------------
  castRicochetCannon(caster, aim) {
    const volleyId = `${caster.id}_ric_${performance.now().toFixed(0)}_${Math.random().toString(36).slice(2, 5)}`;
    const orbCount = 5;
    const totalFan = 1.05; // ~60-degree 5-orb fan spread
    const spd = 13.8;
    this.game.sfx.playShotgun(0.42);

    for (let i = 0; i < orbCount; i++) {
      const frac = i / (orbCount - 1) - 0.5;
      const ang = aim + frac * totalFan;
      const sx = caster.x + Math.sin(ang) * 0.8;
      const sz = caster.z + Math.cos(ang) * 0.8;
      const mesh = createRicochetOrbMesh();
      mesh.position.set(sx, 0.72, sz);
      this.game.vfxGroup.add(mesh);

      // Attach dynamic purple PointLight to center orb so we don't starve light pool
      let lightSlot = null;
      if (i === 2) {
        lightSlot = this.vfx.acquireLight(0xa855f7, 4.4, 12, 9, 'ricochet');
        lightSlot.light.position.set(sx, 0.9, sz);
      }

      this.ricochets.push({
        volleyId,
        casterId: caster.id,
        x: sx,
        z: sz,
        vx: Math.sin(ang) * spd,
        vz: Math.cos(ang) * spd,
        bouncesLeft: 8,
        life: 9.0,
        mesh,
        lightSlot,
      });
    }
  }

  // --------------------------------------------------------------------------
  // 5. WALL-PIERCING LASER (1s Charge + Aiming Sightline -> Map-Wide Hyper-Beam)
  // --------------------------------------------------------------------------
  castWallLaser(caster, aim) {
    const g = new THREE.Group();
    const orb = new THREE.Mesh(
      GEO_SPHERE_HI,
      new THREE.MeshBasicMaterial({ color: 0xff2244 })
    );
    orb.scale.setScalar(0.35);

    // Thin red aiming sightline penetrating walls across the full arena
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 42),
    ]);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xff2244, transparent: true, opacity: 0.85 });
    const sightline = new THREE.Line(lineGeo, lineMat);
    sightline.userData.disposeGeo = true;
    g.add(orb, sightline);
    this.game.vfxGroup.add(g);

    const lightSlot = this.vfx.acquireLight(0xef4444, 3.2, 9, 1.5, 'laser');
    this.game.sfx.playTick();

    this.laserCharges.push({
      casterId: caster.id,
      aim,
      timer: 1.0,
      mesh: g,
      orb,
      lightSlot,
    });
  }

  fireWallLaserBeam(caster, aim) {
    const sx = caster.x + Math.sin(aim) * 0.7;
    const sz = caster.z + Math.cos(aim) * 0.7;
    const maxLen = 46;
    const dx = Math.sin(aim);
    const dz = Math.cos(aim);

    // Build thick white-core + crimson-outer hyper-beam spanning entire map
    const beamGroup = new THREE.Group();
    beamGroup.position.set(sx, 0.78, sz);
    beamGroup.rotation.y = aim;

    const outerMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85 });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.98 });
    const outerCyl = new THREE.Mesh(GEO_CYL, outerMat);
    outerCyl.rotation.x = Math.PI / 2;
    outerCyl.position.z = maxLen * 0.5;
    outerCyl.scale.set(0.68, maxLen, 0.68);

    const innerCyl = new THREE.Mesh(GEO_CYL, innerMat);
    innerCyl.rotation.x = Math.PI / 2;
    innerCyl.position.z = maxLen * 0.5;
    innerCyl.scale.set(0.26, maxLen, 0.26);

    beamGroup.add(outerCyl, innerCyl);
    this.game.vfxGroup.add(beamGroup);

    this.vfx.effects.push({
      obj: beamGroup,
      age: 0,
      life: 0.48,
      update(dt, u) {
        const shrink = 1 - u * 0.7;
        outerCyl.scale.set(0.68 * shrink, maxLen, 0.68 * shrink);
        innerCyl.scale.set(0.26 * shrink, maxLen, 0.26 * shrink);
        outerMat.opacity = Math.max(0, (1 - u) * 0.85);
        innerMat.opacity = Math.max(0, 1 - u);
      },
    });

    // Sparks erupting at EVERY wall boundary intersection along the laser!
    let prevWall = false;
    let sparkBursts = 0;
    for (let dist = 1.0; dist < maxLen && sparkBursts < 14; dist += 0.6) {
      const px = sx + dx * dist;
      const pz = sz + dz * dist;
      if (Math.abs(px) > 18.5 || Math.abs(pz) > 18.5) break;
      const tile = this.game.worldToTileFn(px, pz);
      const isWall = this.game.isSolidTile(tile.tx, tile.tz);
      if (isWall !== prevWall) {
        this.game.spawnSparks(px, 0.9, pz, 0xff4444, 5);
        sparkBursts++;
      }
      prevWall = isWall;
    }

    this.vfx.flashLightAt(sx + dx * 4, 1.5, sz + dz * 4, 0xef4444, 6.5, 16, 0.42);
    this.vfx.triggerScreenFlash('rgba(239, 68, 68, 0.32)', 0.22);
    this.game.triggerScreenShake(0.55, 0.38);
    this.game.sfx.playMonsterRoar();

    // Hit EVERY opponent along the beam line (ignoring all walls!) -> steals 4 coins!
    for (const opp of this.game.players.values()) {
      if (opp.id === caster.id) continue;
      const rx = opp.x - sx;
      const rz = opp.z - sz;
      const proj = rx * dx + rz * dz;
      if (proj < 0 || proj > maxLen) continue;
      const perp = Math.abs(rx * dz - rz * dx);
      if (perp <= 0.95) {
        this.stealCoins(caster, opp, 4, true);
        this.vfx.spawnShockwave(opp.x, opp.z, 0xef4444, 2.5, 0.35, false);
        this.game.spawnSparks(opp.x, 0.9, opp.z, 0xff4444, 14);
      }
    }
  }

  // --------------------------------------------------------------------------
  // 6. CROSS-BOMB (2s Fuse -> 4 Roaring Hallway Flame Columns, steals 4 coins)
  // --------------------------------------------------------------------------
  castCrossBomb(caster) {
    const t = this.game.worldToTileFn(caster.x, caster.z);
    const pos = this.game.tileToWorldFn(t.tx, t.tz);
    const mesh = createCrossBombMesh();
    mesh.position.set(pos.x, 0, pos.z);
    this.game.entityGroup.add(mesh);

    this.game.sfx.playTick();
    this.bombs.push({
      casterId: caster.id,
      tx: t.tx,
      tz: t.tz,
      x: pos.x,
      z: pos.z,
      timer: 2.0,
      sparkTimer: 0,
      mesh,
    });
  }

  detonateCrossBomb(bomb) {
    const caster = this.game.players.get(bomb.casterId);
    this.vfx.spawnExplosion(bomb.x, bomb.z, 0.95, 0xff5500, 32);
    this.vfx.triggerScreenFlash('rgba(255, 140, 40, 0.3)', 0.2);
    this.game.triggerScreenShake(0.5, 0.36);
    this.game.sfx.playMonsterSlam();

    const dirs = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];
    const hitSet = new Set();

    // Check center + 4 hallway arms (up to 5 tiles each, stopping at brick walls)
    const blastedTiles = [{ tx: bomb.tx, tz: bomb.tz, x: bomb.x, z: bomb.z }];
    dirs.forEach(([dx, dz]) => {
      for (let step = 1; step <= 5; step++) {
        const nx = bomb.tx + dx * step;
        const nz = bomb.tz + dz * step;
        if (this.game.isSolidTile(nx, nz)) break;
        const w = this.game.tileToWorldFn(nx, nz);
        blastedTiles.push({ tx: nx, tz: nz, x: w.x, z: w.z });

        // Roaring flame column on each blasted tile
        const flameMat = new THREE.MeshBasicMaterial({ color: 0xff6b00, transparent: true, opacity: 0.92 });
        const col = new THREE.Mesh(GEO_CYL, flameMat);
        col.position.set(w.x, 0.95, w.z);
        col.scale.set(1.25, 1.9, 1.25);
        this.game.vfxGroup.add(col);
        this.vfx.effects.push({
          obj: col,
          age: -step * 0.03,
          life: 0.45,
          update(dt, u) {
            col.scale.set(1.25 * (1 - u * 0.45), 1.9 + u * 1.1, 1.25 * (1 - u * 0.45));
            flameMat.opacity = Math.max(0, (1 - u) * 0.92);
          },
        });
        this.vfx.spawnSmokeTrail(w.x, 1.2, w.z, 0x334155, 0.75);
      }
    });

    if (caster) {
      for (const opp of this.game.players.values()) {
        if (opp.id === caster.id || hitSet.has(opp.id)) continue;
        for (const bt of blastedTiles) {
          if (Math.hypot(opp.x - bt.x, opp.z - bt.z) < 1.25) {
            hitSet.add(opp.id);
            this.stealCoins(caster, opp, 4, true);
            break;
          }
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 7. SLIME PUDDLE (Targeted! Sticks chosen opponent on slime 3s, steals 2 coins, ignores Bubble Shield!)
  // --------------------------------------------------------------------------
  castSlimePuddle(caster, targetId) {
    const target = this.game.players.get(targetId || this.pickDefaultTarget(caster.id));
    if (!target) return;

    const nowSec = performance.now() / 1000;
    const mesh = createSlimePuddleMesh();
    mesh.position.set(target.x, 0, target.z);
    this.game.entityGroup.add(mesh);

    // Opponent is stuck in the slime for 3 seconds (bypasses Bubble Shield!)
    target.slimedUntil = nowSec + 3.0;
    this.stealCoins(caster, target, 2, false);
    this.vfx.spawnShockwave(target.x, target.z, 0x4ade80, 2.4, 0.36, false);
    this.game.spawnSparks(target.x, 0.65, target.z, 0x4ade80, 16);
    this.game.sfx.playHitSteal();
    this.game.showEventBanner(`🧪 ${caster.name} TRAPPED ${target.name} IN SLIME (-2 COINS)!`);

    this.slimes.push({
      casterId: caster.id,
      targetId: target.id,
      x: target.x,
      z: target.z,
      life: 3.0,
      mesh,
    });
  }

  // --------------------------------------------------------------------------
  // 8. MINI-TURRET (10s Stationary Sentry Bot -> steals 1 coin per hit)
  // --------------------------------------------------------------------------
  castMiniTurret(caster, aim) {
    const mesh = createMiniTurretMesh(caster.color.num);
    mesh.position.set(caster.x, 0, caster.z);
    mesh.userData.headPivot.rotation.y = aim;
    this.game.entityGroup.add(mesh);
    this.vfx.spawnShockwave(caster.x, caster.z, caster.color.num, 1.8, 0.3, false);
    this.game.sfx.playArmorClang();

    this.turrets.push({
      casterId: caster.id,
      x: caster.x,
      z: caster.z,
      aim,
      life: 10.0,
      fireCd: 0.4,
      mesh,
    });
  }

  // --------------------------------------------------------------------------
  // 9. COIN VACUUM (6s Floor Coin Magnet + 1 coin/sec Enemy Drain)
  // --------------------------------------------------------------------------
  castCoinVacuum(caster) {
    const nowSec = performance.now() / 1000;
    caster.vacuumUntil = nowSec + 6.0;
    caster.vacuumDrainAccum = 0;
    this.vfx.spawnShockwave(caster.x, caster.z, 0xfacc15, 3.2, 0.4, true);
    this.game.sfx.playChest();
  }

  // --------------------------------------------------------------------------
  // 10. BUBBLE SHIELD (6s Blocks Coin Loss & Reflects Pellets/Missiles/Orbs)
  // --------------------------------------------------------------------------
  castBubbleShield(caster) {
    const nowSec = performance.now() / 1000;
    caster.shieldUntil = nowSec + 6.0;
    this.vfx.spawnShockwave(caster.x, caster.z, 0x22d3ee, 2.8, 0.38, true);
    this.game.sfx.playChest();
  }

  // --------------------------------------------------------------------------
  // 11. GHOST CLOAK (5s Semi-Invisible 0.35 + Walk Through Brick Walls!)
  // --------------------------------------------------------------------------
  castGhostCloak(caster) {
    const nowSec = performance.now() / 1000;
    caster.ghostUntil = nowSec + 5.0;
    this.vfx.spawnShockwave(caster.x, caster.z, 0xc084fc, 2.5, 0.4, false);
    this.game.sfx.playCoin(3);
  }

  // --------------------------------------------------------------------------
  // 12. POSITION SWAP (Instant Teleport + 1s Immunity + Twin Portal Beams)
  // --------------------------------------------------------------------------
  castPositionSwap(caster, targetId, data = {}) {
    const target = this.game.players.get(targetId);
    if (!target) return;

    const cOldX = data.cOldX !== undefined ? data.cOldX : caster.x;
    const cOldZ = data.cOldZ !== undefined ? data.cOldZ : caster.z;
    const tOldX = data.tOldX !== undefined ? data.tOldX : target.x;
    const tOldZ = data.tOldZ !== undefined ? data.tOldZ : target.z;

    caster.x = tOldX;
    caster.z = tOldZ;
    caster.targetX = tOldX;
    caster.targetZ = tOldZ;
    target.x = cOldX;
    target.z = cOldZ;
    target.targetX = cOldX;
    target.targetZ = cOldZ;

    const nowSec = performance.now() / 1000;
    caster.invulnUntil = Math.max(caster.invulnUntil, nowSec + 1.0);
    caster.bossImmunityUntil = Math.max(caster.bossImmunityUntil, nowSec + 1.0);

    this.vfx.spawnTeleportBeam(cOldX, cOldZ, 0x22d3ee, 0xe879f9);
    this.vfx.spawnTeleportBeam(tOldX, tOldZ, 0xe879f9, 0x22d3ee);
    this.vfx.triggerScreenFlash('rgba(192, 132, 252, 0.35)', 0.22);
    this.game.sfx.playChest();
    this.game.showEventBanner(`🔀 ${caster.name} SWAPPED POSITIONS WITH ${target.name}!`);
  }

  // --------------------------------------------------------------------------
  // SUPABASE REALTIME EVENT HANDLERS
  // --------------------------------------------------------------------------
  handleChestSpawnEvent(payload) {
    if (this.game.isHost) return;
    this.spawnMysteryChestDrop(payload.chests || []);
  }

  handleChestPickupEvent(payload) {
    if (this.game.isHost) return;
    const chest = this.chests.find((c) => c.id === payload.chestId);
    const player = this.game.players.get(payload.playerId);
    if (chest && player) {
      this.collectMysteryChest(chest, player, payload.weaponId);
    }
  }

  handleWeaponTriggerEvent(payload) {
    if (this.game.isHost) return;
    const caster = this.game.players.get(payload.casterId);
    if (!caster) return;
    caster.x = payload.x;
    caster.z = payload.z;
    this.executeWeapon(caster, payload.weaponId, payload.targetId, payload.aim, payload.data || {});
  }

  handleClientWeaponUse(payload) {
    if (!this.game.isHost || this.game.mode !== 'playing') return;
    const caster = this.game.players.get(payload.id);
    if (!caster || !caster.heldWeapon || this.isPlayerImmobilized(caster)) return;
    this.executeWeapon(caster, caster.heldWeapon, payload.targetId, payload.aim);
  }

  // --------------------------------------------------------------------------
  // PER-FRAME SIMULATION & VFX UPDATE
  // --------------------------------------------------------------------------
  update(dt, nowSec) {
    this.vfx.update(dt);

    // Toast auto-hide
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.ui.weaponToast.classList.add('hidden');
    }

    // 1. Host 20-second Mystery Chest drop schedule
    if (this.game.isHost) {
      this.chestDropTimer -= dt;
      if (this.chestDropTimer <= 0) {
        this.chestDropTimer = 20.0;
        this.spawnMysteryChestDrop();
      }
    }

    // 2. Update Parachute Mystery Chests
    for (let i = this.chests.length - 1; i >= 0; i--) {
      const ch = this.chests[i];
      const pulse = 0.85 + Math.sin(nowSec * 7 + ch.phase) * 0.22;
      ch.targetRing.scale.setScalar(pulse);
      ch.ringMat.opacity = ch.landed ? 0.55 : 0.9;

      if (!ch.landed) {
        ch.descent += dt;
        const u = Math.min(1, ch.descent / 3.0);
        // Smooth ease-out parachute descent with gentle pendulum sway
        ch.chestPivot.position.y = (1 - u) * 13.5 + 0.1;
        ch.chestPivot.rotation.z = Math.sin(nowSec * 3.4 + ch.phase) * 0.22 * (1 - u);
        ch.chestPivot.rotation.y += dt * 0.9;
        if (u >= 1) {
          ch.landed = true;
          ch.chestPivot.position.y = 0.1;
          ch.chestPivot.rotation.z = 0;
          ch.chestPivot.remove(ch.chuteGroup);
          disposeObjectMaterials(ch.chuteGroup);
          this.vfx.spawnShockwave(ch.x, ch.z, 0xfacc15, 2.0, 0.35, false);
        }
      } else {
        // Gentle idle bob once landed
        ch.chestPivot.position.y = 0.12 + Math.sin(nowSec * 4 + ch.phase) * 0.06;
        ch.chestPivot.rotation.y = Math.sin(nowSec * 1.8 + ch.phase) * 0.25;

        // Host checks chest pickup
        if (this.game.isHost) {
          for (const p of this.game.players.values()) {
            if (Math.hypot(p.x - ch.x, p.z - ch.z) < 1.1) {
              this.collectMysteryChest(ch, p);
              break;
            }
          }
        }
      }
    }

    // 3. Update Active Status Effects & Visual Auras on all Players (+ Bot Weapon Usage)
    for (const p of this.game.players.values()) {
      // Bot auto-fires its held special weapon after a short natural delay!
      if (this.game.isHost && p.isBot && p.heldWeapon && !this.isPlayerImmobilized(p, nowSec)) {
        p.botWeaponDelay -= dt;
        if (p.botWeaponDelay <= 0) {
          this.executeWeapon(p, p.heldWeapon, null, p.aim);
        }
      }

      // Ice Block (Freeze Ray)
      const isFrozen = nowSec < p.frozenUntil;
      if (isFrozen && !p.statusMeshes.ice) {
        p.statusMeshes.ice = createIceBlockMesh();
        this.game.vfxGroup.add(p.statusMeshes.ice);
      } else if (!isFrozen && p.statusMeshes.ice) {
        this.game.vfxGroup.remove(p.statusMeshes.ice);
        disposeObjectMaterials(p.statusMeshes.ice);
        p.statusMeshes.ice = null;
      }
      if (p.statusMeshes.ice) {
        p.statusMeshes.ice.position.set(p.x, 0, p.z);
        if (Math.random() < dt * 8) {
          this.game.spawnSparks(p.x + (Math.random() - 0.5) * 0.8, 1.3, p.z + (Math.random() - 0.5) * 0.8, 0xe0f2fe, 1);
        }
      }

      // Dizzy Stars (Zero-Coin 3s Dizzy OR Slime/Reversed status!)
      const showDizzy = nowSec < p.dizzyUntil || nowSec < p.reversedUntil;
      if (showDizzy && !p.statusMeshes.dizzy) {
        p.statusMeshes.dizzy = createDizzyStarsMesh();
        this.game.vfxGroup.add(p.statusMeshes.dizzy);
      } else if (!showDizzy && p.statusMeshes.dizzy) {
        this.game.vfxGroup.remove(p.statusMeshes.dizzy);
        disposeObjectMaterials(p.statusMeshes.dizzy);
        p.statusMeshes.dizzy = null;
      }
      if (p.statusMeshes.dizzy) {
        p.statusMeshes.dizzy.position.set(p.x, 1.92, p.z);
        p.statusMeshes.dizzy.rotation.y = nowSec * 5.8;
      }
      // Subtle woozy body sway while 0-coin dizzy!
      if (nowSec < p.dizzyUntil) {
        p.rig.body.rotation.z = Math.sin(nowSec * 14) * 0.16;
      } else if (p.rig.body.rotation.z !== 0) {
        p.rig.body.rotation.z = 0;
      }

      // Bubble Shield Sphere
      const isShield = nowSec < p.shieldUntil;
      if (isShield && !p.statusMeshes.shield) {
        p.statusMeshes.shield = createBubbleShieldMesh();
        this.game.vfxGroup.add(p.statusMeshes.shield);
      } else if (!isShield && p.statusMeshes.shield) {
        this.game.vfxGroup.remove(p.statusMeshes.shield);
        disposeObjectMaterials(p.statusMeshes.shield);
        p.statusMeshes.shield = null;
      }
      if (p.statusMeshes.shield) {
        const sh = p.statusMeshes.shield;
        sh.position.set(p.x, 0, p.z);
        sh.userData.ring1.rotation.y = nowSec * 2.4;
        sh.userData.ring1.rotation.x = nowSec * 1.4;
        sh.userData.ring2.rotation.z = -nowSec * 2.1;
        sh.userData.sphereMat.opacity = Math.max(0.30, sh.userData.sphereMat.opacity - dt * 2.2);
        sh.userData.sphereMat.emissiveIntensity = Math.max(0.45, sh.userData.sphereMat.emissiveIntensity - dt * 3.0);
      }

      // Ghost Cloak (0.35 opacity + phantom afterimages + safe wall exit!)
      const isGhost = nowSec < p.ghostUntil;
      if (isGhost !== p.wasGhost) {
        p.wasGhost = isGhost;
        p.rig.root.traverse((obj) => {
          if (obj.isMesh && obj.material && obj !== p.rig.baseRing) {
            const setOp = (m) => {
              m.transparent = isGhost;
              m.opacity = isGhost ? 0.35 : 1.0;
            };
            if (Array.isArray(obj.material)) obj.material.forEach(setOp);
            else setOp(obj.material);
          }
        });
        // If Ghost Cloak expires while inside a solid brick wall, safely nudge to nearest walkable tile!
        if (!isGhost) {
          const t = this.game.worldToTileFn(p.x, p.z);
          if (this.game.isSolidTile(t.tx, t.tz)) {
            const safe = this.game.findNearestWalkableTile(t.tx, t.tz);
            const w = this.game.tileToWorldFn(safe.tx, safe.tz);
            p.x = w.x;
            p.z = w.z;
          }
        }
      }
      if (isGhost) {
        p.ghostTrailTimer -= dt;
        if (p.ghostTrailTimer <= 0) {
          p.ghostTrailTimer = 0.14;
          this.vfx.spawnPhantomAfterimage(p.x, p.z, p.aim, 0xc084fc);
        }
      }

      // Coin Vacuum (6s Vortex + Floor Coin Pull + 1 coin/sec Enemy Drain)
      const isVac = nowSec < p.vacuumUntil;
      if (isVac && !p.statusMeshes.vacuum) {
        p.statusMeshes.vacuum = createVacuumVortexMesh();
        this.game.vfxGroup.add(p.statusMeshes.vacuum);
      } else if (!isVac && p.statusMeshes.vacuum) {
        this.game.vfxGroup.remove(p.statusMeshes.vacuum);
        disposeObjectMaterials(p.statusMeshes.vacuum);
        p.statusMeshes.vacuum = null;
      }
      if (isVac) {
        const vm = p.statusMeshes.vacuum;
        vm.position.set(p.x, 0, p.z);
        vm.userData.ring1.rotation.z = nowSec * 6.5;
        vm.userData.ring2.rotation.z = -nowSec * 9.0;

        // Pull floor coins within 7.5 units right toward the player (even through walls!)
        this.game.coins.forEach((c) => {
          const dx = p.x - c.x;
          const dz = p.z - c.z;
          const d = Math.hypot(dx, dz);
          if (d < 7.5 && d > 0.1) {
            const pull = 10.5 * dt;
            c.x += (dx / d) * pull;
            c.z += (dz / d) * pull;
            c.mesh.position.x = c.x;
            c.mesh.position.z = c.z;
          }
        });

        // Drain 1 coin/sec from nearby opponents within 6.5 units
        p.vacuumDrainAccum += dt;
        if (p.vacuumDrainAccum >= 1.0) {
          p.vacuumDrainAccum -= 1.0;
          for (const opp of this.game.players.values()) {
            if (opp.id === p.id || opp.coins <= 0) continue;
            if (Math.hypot(opp.x - p.x, opp.z - p.z) <= 6.5) {
              this.stealCoins(p, opp, 1, true);
              // Brief glowing energy siphon tether
              const tGeo = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(opp.x, 0.85, opp.z),
                new THREE.Vector3(p.x, 0.85, p.z),
              ]);
              const tMat = new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.95 });
              const tether = new THREE.Line(tGeo, tMat);
              tether.userData.disposeGeo = true;
              this.game.vfxGroup.add(tether);
              this.vfx.effects.push({
                obj: tether,
                age: 0,
                life: 0.25,
                update(dt2, u) {
                  tMat.opacity = Math.max(0, 1 - u);
                },
              });
            }
          }
        }
      }
    }

    // 4. Update Homing Missiles (BFS corridor tracking + reflection + mega fireball!)
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;
      m.repathTimer -= dt;
      m.smokeTimer -= dt;
      const target = this.game.players.get(m.targetId);
      const caster = this.game.players.get(m.casterId);

      if (!target || m.life <= 0) {
        this.vfx.spawnExplosion(m.x, m.z, 1.15, 0xff6b00, 46);
        this.vfx.releaseLight(m.lightSlot);
        this.game.vfxGroup.remove(m.mesh);
        this.game.vfxGroup.remove(m.reticle);
        disposeObjectMaterials(m.mesh);
        disposeObjectMaterials(m.reticle);
        this.missiles.splice(i, 1);
        continue;
      }

      // Pulse red target-lock reticle beneath victim
      m.reticle.position.set(target.x, 0.08, target.z);
      m.reticle.rotation.y = nowSec * 4.5;
      m.reticle.scale.setScalar(0.92 + Math.sin(nowSec * 12) * 0.16);

      if (m.repathTimer <= 0 || m.path.length === 0) {
        m.repathTimer = 0.22;
        const myT = this.game.worldToTileFn(m.x, m.z);
        const tt = this.game.worldToTileFn(target.x, target.z);
        m.path = this.game.bfsPath(myT.tx, myT.tz, tt.tx, tt.tz);
      }

      while (m.path.length > 0) {
        const w = this.game.tileToWorldFn(m.path[0].tx, m.path[0].tz);
        if (Math.hypot(w.x - m.x, w.z - m.z) < 0.52) m.path.shift();
        else break;
      }

      let gx = target.x;
      let gz = target.z;
      const distToTarget = Math.hypot(target.x - m.x, target.z - m.z);
      if (m.path.length > 0 && distToTarget > 2.6) {
        const w = this.game.tileToWorldFn(m.path[0].tx, m.path[0].tz);
        gx = w.x;
        gz = w.z;
      }

      const desiredAim = Math.atan2(gx - m.x, gz - m.z);
      let diff = ((desiredAim - m.aim + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      m.aim += diff * Math.min(1, dt * 10);

      m.x += Math.sin(m.aim) * m.speed * dt;
      m.z += Math.cos(m.aim) * m.speed * dt;
      m.mesh.position.set(m.x, 1.05, m.z);
      m.mesh.rotation.y = m.aim;
      m.mesh.userData.flame.scale.setScalar(0.85 + Math.sin(nowSec * 42) * 0.28);
      if (m.lightSlot) {
        m.lightSlot.light.position.set(m.x, 1.25, m.z);
        m.lightSlot.light.intensity = 4.2 + Math.sin(nowSec * 36) * 1.1;
      }

      if (m.smokeTimer <= 0) {
        m.smokeTimer = 0.035;
        this.vfx.spawnSmokeTrail(m.x - Math.sin(m.aim) * 0.9, 1.0, m.z - Math.cos(m.aim) * 0.9, 0x94a3b8, 0.42);
        this.game.spawnSparks(m.x - Math.sin(m.aim) * 0.9, 1.0, m.z - Math.cos(m.aim) * 0.9, 0xff7b00, 1);
      }

      // Check Impact!
      if (distToTarget < 0.95) {
        if (this.isPlayerShielded(target, nowSec) && caster && caster.id !== target.id) {
          // BUBBLE SHIELD REFLECTS HOMING MISSILE RIGHT BACK AT ATTACKER!!
          this.flashShieldRipple(target);
          m.casterId = target.id;
          m.targetId = caster.id;
          m.path = [];
          m.repathTimer = 0;
          this.game.showEventBanner(`🫧 ${target.name} REFLECTED THE MISSILE BACK AT ${caster.name}!`);
          continue;
        }

        // MASSIVE EXPLOSION + STEAL 5–6 COINS!
        const stealAmt = 5 + Math.floor(Math.random() * 2);
        if (caster) this.stealCoins(caster, target, stealAmt, false);
        this.vfx.spawnExplosion(target.x, target.z, 1.35, 0xff5500, 48);
        this.vfx.triggerScreenFlash('rgba(255, 175, 60, 0.45)', 0.28);
        this.game.triggerScreenShake(0.75, 0.5);
        this.game.sfx.playMonsterSlam();

        this.vfx.releaseLight(m.lightSlot);
        this.game.vfxGroup.remove(m.mesh);
        this.game.vfxGroup.remove(m.reticle);
        disposeObjectMaterials(m.mesh);
        disposeObjectMaterials(m.reticle);
        this.missiles.splice(i, 1);
      }
    }

    // 5. Update Thunderstorms (1.5s Storm Cloud Warning -> Simultaneous Strikes)
    for (let i = this.storms.length - 1; i >= 0; i--) {
      const st = this.storms[i];
      st.timer -= dt;
      st.clouds.forEach((c, idx) => {
        const v = this.game.players.get(c.victimId);
        if (v) c.mesh.position.set(v.x, 4.1 + Math.sin(nowSec * 9 + idx) * 0.14, v.z);
        const flash = Math.sin(nowSec * 28 + idx * 2) > 0.65 ? 0.9 : 0.18;
        c.mesh.userData.glowMat.opacity = flash;
      });

      if (st.timer <= 0) {
        const caster = this.game.players.get(st.casterId);
        st.clouds.forEach((c) => {
          const v = this.game.players.get(c.victimId);
          this.game.vfxGroup.remove(c.mesh);
          disposeObjectMaterials(c.mesh);
          if (v && caster) {
            this.vfx.spawnLightningBolt(v.x, v.z);
            if (this.isPlayerShielded(v, nowSec)) {
              this.flashShieldRipple(v);
            } else {
              const stealAmt = 2 + Math.floor(Math.random() * 2);
              this.stealCoins(caster, v, stealAmt, false);
              v.stunnedUntil = nowSec + 1.0;
              this.game.spawnSparks(v.x, 0.9, v.z, 0x93c5fd, 14);
            }
          }
        });
        this.vfx.triggerScreenFlash('rgba(191, 219, 254, 0.52)', 0.25);
        this.game.triggerScreenShake(0.65, 0.42);
        this.game.sfx.playMonsterSlam();
        this.storms.splice(i, 1);
      }
    }

    // 6. Update Ricochet Cannon Orbs (5 Orbs, 8 Wall Bounces; 1st hit clears all other orbs in same volley!)
    const clearedVolleys = new Set();
    for (let i = this.ricochets.length - 1; i >= 0; i--) {
      const orb = this.ricochets[i];
      if (clearedVolleys.has(orb.volleyId)) {
        this.game.spawnSparks(orb.x, 0.72, orb.z, 0xc084fc, 4);
        this.vfx.releaseLight(orb.lightSlot);
        this.game.vfxGroup.remove(orb.mesh);
        disposeObjectMaterials(orb.mesh);
        this.ricochets.splice(i, 1);
        continue;
      }

      orb.life -= dt;
      const nx = orb.x + orb.vx * dt;
      const nz = orb.z + orb.vz * dt;
      let hitWall = false;

      if (this.game.pointHitsObstacle(nx, orb.z, 0.28)) {
        orb.vx = -orb.vx;
        hitWall = true;
      } else {
        orb.x = nx;
      }
      if (this.game.pointHitsObstacle(orb.x, nz, 0.28)) {
        orb.vz = -orb.vz;
        hitWall = true;
      } else {
        orb.z = nz;
      }

      if (hitWall) {
        orb.bouncesLeft--;
        this.vfx.spawnShockwave(orb.x, orb.z, 0xa855f7, 1.8, 0.26, false);
        this.game.spawnSparks(orb.x, 0.72, orb.z, 0xe879f9, 6);
        this.game.sfx.playArmorClang();
      }

      orb.mesh.position.set(orb.x, 0.72, orb.z);
      orb.mesh.userData.halo.rotation.x += dt * 7;
      orb.mesh.userData.halo.rotation.y += dt * 9;
      if (orb.lightSlot) orb.lightSlot.light.position.set(orb.x, 0.9, orb.z);

      let remove = orb.life <= 0 || orb.bouncesLeft < 0;
      if (!remove) {
        const caster = this.game.players.get(orb.casterId);
        for (const opp of this.game.players.values()) {
          if (opp.id === orb.casterId) continue;
          if (Math.hypot(opp.x - orb.x, opp.z - orb.z) < 0.85) {
            if (this.isPlayerShielded(opp, nowSec)) {
              this.flashShieldRipple(opp);
              orb.casterId = opp.id;
              orb.vx = -orb.vx;
              orb.vz = -orb.vz;
            } else {
              if (caster) this.stealCoins(caster, opp, 3, false);
              this.vfx.spawnShockwave(opp.x, opp.z, 0xa855f7, 2.4, 0.32, true);
              this.game.spawnSparks(opp.x, 0.8, opp.z, 0xf5d0fe, 14);
              this.game.sfx.playHitSteal();
              clearedVolleys.add(orb.volleyId); // Immediately dismiss the other 4 orbs!
              remove = true;
            }
            break;
          }
        }
      }

      if (remove) {
        this.vfx.releaseLight(orb.lightSlot);
        this.game.vfxGroup.remove(orb.mesh);
        disposeObjectMaterials(orb.mesh);
        this.ricochets.splice(i, 1);
      }
    }

    // Second pass in case an earlier-indexed orb in the same volley was processed before the hit orb
    if (clearedVolleys.size > 0) {
      for (let i = this.ricochets.length - 1; i >= 0; i--) {
        const orb = this.ricochets[i];
        if (clearedVolleys.has(orb.volleyId)) {
          this.game.spawnSparks(orb.x, 0.72, orb.z, 0xc084fc, 4);
          this.vfx.releaseLight(orb.lightSlot);
          this.game.vfxGroup.remove(orb.mesh);
          disposeObjectMaterials(orb.mesh);
          this.ricochets.splice(i, 1);
        }
      }
    }

    // 7. Update Wall-Piercing Laser Charges (1.0s charge -> Fire Map-Wide Hyper-Beam)
    for (let i = this.laserCharges.length - 1; i >= 0; i--) {
      const lc = this.laserCharges[i];
      lc.timer -= dt;
      const caster = this.game.players.get(lc.casterId);
      if (caster) {
        lc.aim = caster.aim;
        const bx = caster.x + Math.sin(lc.aim) * 0.75;
        const bz = caster.z + Math.cos(lc.aim) * 0.75;
        lc.mesh.position.set(bx, 0.78, bz);
        lc.mesh.rotation.y = lc.aim;
        const u = 1 - Math.max(0, lc.timer);
        lc.orb.scale.setScalar(0.35 + u * 0.75);
        if (lc.lightSlot) {
          lc.lightSlot.light.position.set(bx, 1.0, bz);
          lc.lightSlot.light.intensity = 2.0 + u * 4.0;
        }
      }

      if (lc.timer <= 0) {
        this.vfx.releaseLight(lc.lightSlot);
        this.game.vfxGroup.remove(lc.mesh);
        disposeObjectMaterials(lc.mesh);
        this.laserCharges.splice(i, 1);
        if (caster) this.fireWallLaserBeam(caster, lc.aim);
      }
    }

    // 8. Update Cross-Bombs (2.0s Fuse -> 4-Way Hallway Detonation)
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.timer -= dt;
      b.sparkTimer -= dt;
      const pulse = 1 + Math.sin(nowSec * (b.timer < 0.7 ? 26 : 12)) * 0.14;
      b.mesh.scale.setScalar(pulse);
      b.mesh.userData.dangerRing.scale.setScalar(1.0 + Math.sin(nowSec * 16) * 0.2);
      b.mesh.userData.bombMat.emissive.setHex(b.timer < 0.7 ? 0xdc2626 : 0x000000);
      b.mesh.userData.bombMat.emissiveIntensity = b.timer < 0.7 ? 0.65 : 0;

      if (b.sparkTimer <= 0) {
        b.sparkTimer = 0.08;
        this.game.spawnSparks(b.x + 0.16, 1.38, b.z, 0xfef08a, 2);
      }

      if (b.timer <= 0) {
        this.game.entityGroup.remove(b.mesh);
        disposeObjectMaterials(b.mesh);
        this.bombs.splice(i, 1);
        this.detonateCrossBomb(b);
      }
    }

    // 9. Update Active Slime Traps beneath stuck victims (3s bubbling goo visual!)
    for (let i = this.slimes.length - 1; i >= 0; i--) {
      const sl = this.slimes[i];
      sl.life -= dt;
      const stuckVictim = sl.targetId ? this.game.players.get(sl.targetId) : null;
      if (stuckVictim) {
        sl.mesh.position.set(stuckVictim.x, 0, stuckVictim.z);
      }
      sl.mesh.userData.bubbles.forEach((bu) => {
        const s = 0.18 + Math.abs(Math.sin(nowSec * 5.2 + bu.phase)) * 0.24;
        bu.mesh.scale.setScalar(s);
      });

      if (sl.life <= 0) {
        this.game.entityGroup.remove(sl.mesh);
        disposeObjectMaterials(sl.mesh);
        this.slimes.splice(i, 1);
      }
    }

    // 10. Update Mini-Turrets (10s auto-aiming sentry shooting passing enemies)
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const tr = this.turrets[i];
      tr.life -= dt;
      tr.fireCd -= dt;
      tr.mesh.userData.keyStem.rotation.y += dt * 7;

      // Find nearest opponent in LOS within 8.5 units
      let target = null;
      let bestDist = 8.5;
      for (const opp of this.game.players.values()) {
        if (opp.id === tr.casterId) continue;
        const d = Math.hypot(opp.x - tr.x, opp.z - tr.z);
        if (d < bestDist && this.game.hasLineOfSight(tr.x, tr.z, opp.x, opp.z)) {
          bestDist = d;
          target = opp;
        }
      }

      if (target) {
        const wantAim = Math.atan2(target.x - tr.x, target.z - tr.z);
        let diff = ((wantAim - tr.aim + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        tr.aim += diff * Math.min(1, dt * 14);
        tr.mesh.userData.headPivot.rotation.y = tr.aim;

        if (tr.fireCd <= 0 && Math.abs(diff) < 0.35) {
          tr.fireCd = 0.92;
          const bx = tr.x + Math.sin(tr.aim) * 0.65;
          const bz = tr.z + Math.cos(tr.aim) * 0.65;
          const bolt = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.14, 0.48),
            new THREE.MeshBasicMaterial({ color: 0xfb7185 })
          );
          bolt.position.set(bx, 0.65, bz);
          bolt.rotation.y = tr.aim;
          this.game.vfxGroup.add(bolt);
          this.game.spawnSparks(bx, 0.65, bz, 0xfef08a, 3);
          this.game.sfx.playShotgun(0.18);

          this.turretBolts.push({
            casterId: tr.casterId,
            x: bx,
            z: bz,
            vx: Math.sin(tr.aim) * 18.0,
            vz: Math.cos(tr.aim) * 18.0,
            dist: 0,
            mesh: bolt,
          });
        }
      } else {
        tr.aim += dt * 1.4;
        tr.mesh.userData.headPivot.rotation.y = tr.aim;
      }

      if (tr.life <= 0) {
        this.game.spawnSparks(tr.x, 0.6, tr.z, 0xfacc15, 12);
        this.game.entityGroup.remove(tr.mesh);
        disposeObjectMaterials(tr.mesh);
        this.turrets.splice(i, 1);
      }
    }

    // 11. Update Turret Tracer Bolts
    for (let i = this.turretBolts.length - 1; i >= 0; i--) {
      const tb = this.turretBolts[i];
      const sx = tb.vx * dt;
      const sz = tb.vz * dt;
      tb.x += sx;
      tb.z += sz;
      tb.dist += Math.hypot(sx, sz);
      tb.mesh.position.set(tb.x, 0.65, tb.z);

      let remove = tb.dist >= 9.5 || this.game.pointHitsObstacle(tb.x, tb.z, 0.08);
      if (!remove) {
        const caster = this.game.players.get(tb.casterId);
        for (const opp of this.game.players.values()) {
          if (opp.id === tb.casterId) continue;
          if (Math.hypot(opp.x - tb.x, opp.z - tb.z) < 0.65) {
            if (this.isPlayerShielded(opp, nowSec)) {
              this.flashShieldRipple(opp);
              tb.casterId = opp.id;
              tb.vx = -tb.vx;
              tb.vz = -tb.vz;
              tb.dist = 0;
            } else {
              if (caster) this.stealCoins(caster, opp, 1, false);
              this.game.spawnSparks(opp.x, 0.7, opp.z, 0xfb7185, 6);
              this.game.sfx.playHitSteal();
              remove = true;
            }
            break;
          }
        }
      }
      if (remove) {
        this.game.vfxGroup.remove(tb.mesh);
        disposeObjectMaterials(tb.mesh);
        this.turretBolts.splice(i, 1);
      }
    }

    // Keep quick-tap target picker scores fresh when holding Homing Missile / Swap
    this.updateLocalWeaponHUD(false);
  }

  // Draw pulsing Mystery Chest markers on the corner 2D Minimap
  drawMinimapMarkers(ctx, w, h, halfWorld, mazeSpan) {
    if (this.chests.length === 0) return;
    const pulse = 0.6 + Math.sin(performance.now() * 0.01) * 0.4;
    for (const ch of this.chests) {
      const cx = ((ch.x + halfWorld) / mazeSpan) * w;
      const cz = ((ch.z + halfWorld) / mazeSpan) * h;

      ctx.beginPath();
      ctx.arc(cx, cz, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(250, 204, 21, ${pulse * 0.42})`;
      ctx.fill();

      ctx.fillStyle = '#facc15';
      ctx.fillRect(cx - 4, cz - 3.5, 8, 7);
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(cx - 4, cz - 3.5, 8, 7);
    }
  }
}
