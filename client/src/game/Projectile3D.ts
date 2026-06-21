import * as THREE from 'three';

/** Soft additive glow sprite texture (shared). */
let GLOW_TEX: THREE.Texture | null = null;
function glowTexture(): THREE.Texture {
  if (GLOW_TEX) return GLOW_TEX;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,230,160,0.6)');
  g.addColorStop(1, 'rgba(255,180,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  GLOW_TEX = new THREE.CanvasTexture(c);
  return GLOW_TEX;
}

export class Projectile3D {
  public mesh: THREE.Group;
  public id: string;
  private core: THREE.Mesh;
  private light: THREE.PointLight;
  private prev = new THREE.Vector3();
  private hasPrev = false;

  constructor(scene: THREE.Scene, id: string, x: number, y: number, z: number, type: string) {
    this.id = id;
    this.mesh = new THREE.Group();

    let len = 0.9;
    let rad = 0.16;
    let color = 0xffe08a; // warm tracer
    if (type === 'Scout') { len = 0.7; rad = 0.12; color = 0x9fffff; }
    else if (type === 'Titan') { len = 1.3; rad = 0.3; color = 0xffb04a; }
    else if (type === 'Sniper') { len = 1.6; rad = 0.09; color = 0xff6bf0; }

    // Bright elongated core (will bloom).
    const coreGeo = new THREE.CylinderGeometry(rad, rad * 0.6, len, 8);
    coreGeo.rotateX(Math.PI / 2); // align with +Z
    this.core = new THREE.Mesh(
      coreGeo,
      new THREE.MeshBasicMaterial({ color })
    );
    this.mesh.add(this.core);

    // Additive glow halo.
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false
      })
    );
    glow.scale.set(len * 2.2, len * 2.2, len * 2.2);
    this.mesh.add(glow);

    this.light = new THREE.PointLight(color, 4, 10, 2);
    this.mesh.add(this.light);

    this.mesh.position.set(x, y, z);
    this.prev.set(x, y, z);
    scene.add(this.mesh);
  }

  public updatePosition(x: number, y: number, z: number) {
    const next = new THREE.Vector3(x, y, z);
    if (this.hasPrev && next.distanceToSquared(this.prev) > 1e-6) {
      // Orient the tracer along its travel direction.
      this.mesh.lookAt(next);
    }
    this.prev.copy(this.mesh.position);
    this.hasPrev = true;
    this.mesh.position.set(x, y, z);
  }

  public destroy(scene: THREE.Scene) {
    scene.remove(this.mesh);
    this.core.geometry.dispose();
    (this.core.material as THREE.Material).dispose();
  }
}
