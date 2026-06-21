import * as THREE from 'three';
import { TankType } from '@shared/tankTypes.js';

/** Shared soft round particle sprite texture (built once). */
let PARTICLE_TEX: THREE.Texture | null = null;
function particleTexture(): THREE.Texture {
  if (PARTICLE_TEX) return PARTICLE_TEX;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,220,150,0.9)');
  g.addColorStop(1, 'rgba(255,120,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  PARTICLE_TEX = new THREE.CanvasTexture(c);
  return PARTICLE_TEX;
}

interface FlameParticle {
  sprite: THREE.Sprite;
  life: number;
  maxLife: number;
  vz: number;
  spread: THREE.Vector2;
}

export class TankModel {
  public root: THREE.Group;
  public body: THREE.Group | null = null;
  public turret: THREE.Group | null = null;
  private barrel: THREE.Mesh | null = null;
  private barrelBaseZ = 0;
  private recoil = 0;
  private type: TankType;

  // Smooth interpolation of networked transforms.
  private targetPos = new THREE.Vector3();
  private targetRot = 0;
  private targetTurret = 0;

  // FX
  private muzzleFlash: THREE.Sprite | null = null;
  private muzzleLight: THREE.PointLight | null = null;
  private muzzleTimer = 0;
  private flameGroup: THREE.Group | null = null;
  private flameParticles: FlameParticle[] = [];
  private flameLight: THREE.PointLight | null = null;
  private flaming = false;
  private barrelLen = 2;
  /** Local player tank: transforms are applied instantly (client-predicted),
   *  remote tanks are interpolated to smooth out 20Hz network updates. */
  private local = false;

  constructor(scene: THREE.Scene, type: TankType, color: string) {
    this.type = type;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.build(type, color);
  }

  private build(type: TankType, color: string) {
    const hullMat = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.45 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x20242b, metalness: 0.7, roughness: 0.5 });
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x14161a, metalness: 0.3, roughness: 0.9 });
    const accentMat = new THREE.MeshStandardMaterial({
      color,
      emissive: new THREE.Color(color),
      emissiveIntensity: 0.5,
      metalness: 0.4,
      roughness: 0.4
    });

    // Dimensions per class.
    let bodyW = 2.2, bodyH = 0.9, bodyD = 3.2;
    let turretR = 1.0, turretH = 0.8;
    let barrelR = 0.14, barrelL = 2.2;
    if (type === TankType.Scout) {
      bodyW = 1.8; bodyH = 0.75; bodyD = 2.6; turretR = 0.8; turretH = 0.6; barrelR = 0.1; barrelL = 1.7;
    } else if (type === TankType.Titan) {
      bodyW = 2.9; bodyH = 1.25; bodyD = 3.8; turretR = 1.35; turretH = 1.05; barrelR = 0.26; barrelL = 2.7;
    } else if (type === TankType.Sniper) {
      bodyW = 2.0; bodyH = 0.7; bodyD = 3.2; turretR = 0.85; turretH = 0.6; barrelR = 0.1; barrelL = 4.2;
    } else if (type === TankType.Flamer) {
      bodyW = 2.4; bodyH = 1.0; bodyD = 3.3; turretR = 1.05; turretH = 0.8; barrelR = 0.22; barrelL = 1.6;
    }

    // ---- Body group ----
    this.body = new THREE.Group();
    this.root.add(this.body);

    // Lower hull
    const hull = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), hullMat);
    hull.position.y = bodyH / 2 + 0.35;
    hull.castShadow = hull.receiveShadow = true;
    this.body.add(hull);

    // Sloped glacis (front armor) — a rotated thin box.
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.96, bodyH * 0.9, 0.5), hullMat);
    glacis.position.set(0, bodyH / 2 + 0.2, -bodyD / 2 + 0.1);
    glacis.rotation.x = -0.5;
    glacis.castShadow = true;
    this.body.add(glacis);

    // Team accent stripe on the hull top.
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(bodyW * 0.25, 0.06, bodyD * 0.8), accentMat);
    stripe.position.set(0, bodyH + 0.36, 0);
    this.body.add(stripe);

    // Tracks + road wheels on both sides.
    const trackY = 0.45;
    const trackW = 0.5;
    for (const side of [-1, 1]) {
      const track = new THREE.Mesh(new THREE.BoxGeometry(trackW, 0.9, bodyD + 0.3), trackMat);
      track.position.set(side * (bodyW / 2 + trackW / 2 - 0.05), trackY, 0);
      track.castShadow = track.receiveShadow = true;
      this.body.add(track);

      const wheels = type === TankType.Titan ? 5 : 4;
      for (let i = 0; i < wheels; i++) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, trackW + 0.06, 12), darkMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(
          side * (bodyW / 2 + trackW / 2 - 0.05),
          0.42,
          -bodyD / 2 + 0.6 + (i * (bodyD - 1.0)) / (wheels - 1)
        );
        wheel.castShadow = true;
        this.body.add(wheel);
      }
    }

    // ---- Turret group ----
    this.turret = new THREE.Group();
    this.turret.position.y = bodyH + 0.4;
    this.root.add(this.turret);

    const turretGeo =
      type === TankType.Titan || type === TankType.Flamer
        ? new THREE.CylinderGeometry(turretR, turretR * 1.1, turretH, 16)
        : new THREE.BoxGeometry(turretR * 1.8, turretH, turretR * 1.9);
    const turretMesh = new THREE.Mesh(turretGeo, hullMat);
    turretMesh.position.y = turretH / 2;
    turretMesh.castShadow = true;
    this.turret.add(turretMesh);

    // Commander cupola.
    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(turretR * 0.35, turretR * 0.4, 0.3, 12), darkMat);
    cupola.position.set(turretR * 0.3, turretH + 0.15, -turretR * 0.2);
    this.turret.add(cupola);

    // Antenna.
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 6), darkMat);
    antenna.position.set(-turretR * 0.4, turretH + 0.7, -turretR * 0.3);
    this.turret.add(antenna);

    this.barrelLen = barrelL;

    if (type === TankType.Flamer) {
      // Wide flame nozzle + fuel canister.
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(barrelR * 0.6, barrelR * 1.4, barrelL, 14), darkMat);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(0, turretH * 0.5, barrelL / 2 + turretR * 0.6);
      nozzle.castShadow = true;
      this.barrel = nozzle;
      this.barrelBaseZ = nozzle.position.z;
      this.turret.add(nozzle);

      const tankCan = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.35, 1.1, 12),
        new THREE.MeshStandardMaterial({ color: 0xb33b00, metalness: 0.5, roughness: 0.4 })
      );
      tankCan.position.set(0, turretH * 0.6, -turretR * 0.7);
      this.turret.add(tankCan);

      this.setupFlameEmitter(barrelL / 2 + turretR * 0.6 + barrelL / 2);
    } else {
      // Cannon barrel + muzzle brake.
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(barrelR, barrelR, barrelL, 14),
        darkMat
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, turretH * 0.5, turretR * 0.6 + barrelL / 2);
      barrel.castShadow = true;
      this.barrel = barrel;
      this.barrelBaseZ = barrel.position.z;
      this.turret.add(barrel);

      const brake = new THREE.Mesh(
        new THREE.CylinderGeometry(barrelR * 1.6, barrelR * 1.6, 0.4, 14),
        darkMat
      );
      brake.rotation.x = Math.PI / 2;
      brake.position.set(0, turretH * 0.5, turretR * 0.6 + barrelL);
      this.turret.add(brake);

      this.setupMuzzleFlash(turretH * 0.5, turretR * 0.6 + barrelL + 0.3);
    }
  }

  private setupMuzzleFlash(y: number, z: number) {
    const mat = new THREE.SpriteMaterial({
      map: particleTexture(),
      color: 0xffdd66,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false
    });
    this.muzzleFlash = new THREE.Sprite(mat);
    this.muzzleFlash.scale.set(0, 0, 0);
    this.muzzleFlash.position.set(0, y, z);
    this.turret!.add(this.muzzleFlash);

    this.muzzleLight = new THREE.PointLight(0xffaa33, 0, 14, 2);
    this.muzzleLight.position.set(0, y, z);
    this.turret!.add(this.muzzleLight);
  }

  private setupFlameEmitter(z: number) {
    this.flameGroup = new THREE.Group();
    this.flameGroup.position.set(0, this.turret ? 0.4 : 0.4, z * 0.5);
    this.turret!.add(this.flameGroup);

    for (let i = 0; i < 40; i++) {
      const mat = new THREE.SpriteMaterial({
        map: particleTexture(),
        color: 0xff7a18,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0
      });
      const s = new THREE.Sprite(mat);
      s.scale.set(0, 0, 0);
      this.flameGroup.add(s);
      this.flameParticles.push({
        sprite: s,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
        vz: 12 + Math.random() * 10,
        spread: new THREE.Vector2((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2)
      });
    }

    this.flameLight = new THREE.PointLight(0xff5a10, 0, 18, 2);
    this.flameLight.position.set(0, 0.5, z);
    this.turret!.add(this.flameLight);
  }

  /** Trigger the muzzle flash + barrel recoil (cannon tanks). */
  public fire() {
    this.recoil = 1;
    this.muzzleTimer = 0.07;
  }

  public setFlaming(active: boolean) {
    this.flaming = active;
  }

  public setLocal(local: boolean) {
    this.local = local;
  }

  public updateState(x: number, y: number, z: number, rotation: number, turretRotation: number) {
    this.targetPos.set(x, y, z);
    this.targetRot = rotation;
    this.targetTurret = turretRotation;
  }

  /** Per-frame visual update (interpolation + FX). */
  public update(dt: number) {
    if (this.local) {
      // Instant: the local client is authoritative over its own prediction, so
      // any smoothing here would just feel like input lag.
      this.root.position.copy(this.targetPos);
      if (this.body) this.body.rotation.y = this.targetRot;
      if (this.turret) this.turret.rotation.y = this.targetTurret;
    } else {
      // Smoothly chase the latest networked transform.
      this.root.position.lerp(this.targetPos, Math.min(1, 18 * dt));
      if (this.body) this.body.rotation.y = lerpAngle(this.body.rotation.y, this.targetRot, Math.min(1, 18 * dt));
      if (this.turret) this.turret.rotation.y = lerpAngle(this.turret.rotation.y, this.targetTurret, Math.min(1, 22 * dt));
    }

    // Barrel recoil.
    if (this.barrel) {
      this.recoil = Math.max(0, this.recoil - dt * 6);
      const back = this.type === TankType.Flamer ? 0 : this.recoil * 0.5;
      this.barrel.position.z = this.barrelBaseZ - back;
    }

    // Muzzle flash decay.
    if (this.muzzleFlash && this.muzzleLight) {
      if (this.muzzleTimer > 0) {
        this.muzzleTimer -= dt;
        const s = 1.8 + Math.random() * 0.6;
        this.muzzleFlash.scale.set(s, s, s);
        this.muzzleFlash.material.rotation = Math.random() * Math.PI;
        this.muzzleLight.intensity = 6 + Math.random() * 3;
      } else {
        this.muzzleFlash.scale.set(0, 0, 0);
        this.muzzleLight.intensity = 0;
      }
    }

    // Flame particle system.
    if (this.flameGroup) this.updateFlame(dt);
  }

  private updateFlame(dt: number) {
    let lit = 0;
    for (const p of this.flameParticles) {
      if (this.flaming && p.life <= 0 && Math.random() < 0.6) {
        // (re)spawn at the nozzle
        p.life = p.maxLife;
        p.sprite.position.set(0, 0, 0);
      }
      if (p.life > 0) {
        p.life -= dt;
        const t = 1 - p.life / p.maxLife; // 0..1 over lifetime
        p.sprite.position.z += p.vz * dt;
        p.sprite.position.x += p.spread.x * dt * 2;
        p.sprite.position.y += p.spread.y * dt * 1.2;
        const scale = 0.4 + t * 2.6;
        p.sprite.scale.set(scale, scale, scale);
        // color shift white -> yellow -> orange -> dark red
        const col = new THREE.Color().setHSL(0.09 - t * 0.09, 1, Math.max(0.15, 0.65 - t * 0.5));
        (p.sprite.material as THREE.SpriteMaterial).color = col;
        (p.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, (1 - t) * 0.9);
        lit++;
      } else {
        p.sprite.scale.set(0, 0, 0);
      }
    }
    if (this.flameLight) {
      this.flameLight.intensity = this.flaming ? 5 + Math.random() * 3 : Math.max(0, this.flameLight.intensity - dt * 20);
    }
    void lit;
  }

  public dispose(scene: THREE.Scene) {
    scene.remove(this.root);
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
