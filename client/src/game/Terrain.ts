import * as THREE from 'three';
import { GameConfig } from '@shared/gameConfig.js';

export class Terrain {
  public mesh: THREE.Mesh;
  public walls: THREE.Group;

  constructor(scene: THREE.Scene, size: number) {
    // ---- Sky dome (vertical gradient) ----
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(900, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          top: { value: new THREE.Color(0x4a93e0) },
          bottom: { value: new THREE.Color(0xcfe6fa) }
        },
        vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 bottom;
          void main(){ float h = clamp((normalize(vP).y*0.5+0.5),0.0,1.0); gl_FragColor = vec4(mix(bottom, top, h),1.0); }`
      })
    );
    scene.add(sky);

    // ---- Ground with baked tactical grid texture ----
    const tex = this.makeGroundTexture();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(size / 10, size / 10);
    tex.anisotropy = 8;

    const geometry = new THREE.PlaneGeometry(size, size, 1, 1);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0x6f9152,
      roughness: 0.95,
      metalness: 0.05
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);

    this.walls = new THREE.Group();
    this.buildArenaLayout(size);
    scene.add(this.walls);
  }

  private makeGroundTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d')!;
    // mottled dirt base
    ctx.fillStyle = '#3c4a2f';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) {
      const v = 30 + Math.random() * 40;
      ctx.fillStyle = `rgba(${v},${v + 10},${v - 12},0.12)`;
      const r = Math.random() * 3 + 1;
      ctx.beginPath();
      ctx.arc(Math.random() * 256, Math.random() * 256, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // subtle grid lines
    ctx.strokeStyle = 'rgba(120,150,110,0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }

  private buildArenaLayout(size: number) {
    const wallMaterial = new THREE.MeshStandardMaterial({
      color: 0x6b7280,
      roughness: 0.6,
      metalness: 0.45
    });

    for (const w of GameConfig.WALLS) {
      let mat = wallMaterial;
      // Glowing team bases.
      if (w.z === 40 && w.h === 1) {
        mat = new THREE.MeshStandardMaterial({
          color: 0x3a0d0d,
          emissive: 0xff2a2a,
          emissiveIntensity: 0.9,
          roughness: 0.5,
          metalness: 0.3
        });
      }
      if (w.z === -40 && w.h === 1) {
        mat = new THREE.MeshStandardMaterial({
          color: 0x0d1a3a,
          emissive: 0x2a6bff,
          emissiveIntensity: 0.9,
          roughness: 0.5,
          metalness: 0.3
        });
      }
      this.createWall(w.x, w.y, w.z, w.w, w.h, w.d, mat);
    }

    // Battlefield props: armored crates + barrels (purely decorative).
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x5a4a32, roughness: 0.8, metalness: 0.2 });
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x394a3a, roughness: 0.6, metalness: 0.5 });
    for (let i = 0; i < 26; i++) {
      const tx = (Math.random() - 0.5) * (size - 24);
      const tz = (Math.random() - 0.5) * (size - 24);
      if (Math.abs(tx) < 16 && Math.abs(tz) < 16) continue;

      if (Math.random() < 0.5) {
        const s = 1.4 + Math.random() * 1.2;
        const crate = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
        crate.position.set(tx, s / 2, tz);
        crate.rotation.y = Math.random() * Math.PI;
        crate.castShadow = crate.receiveShadow = true;
        this.walls.add(crate);
      } else {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 2.2, 12), barrelMat);
        barrel.position.set(tx, 1.1, tz);
        barrel.castShadow = barrel.receiveShadow = true;
        this.walls.add(barrel);
      }
    }
  }

  private createWall(x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const wall = new THREE.Mesh(geo, mat);
    wall.position.set(x, y + h / 2, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    this.walls.add(wall);
  }
}
