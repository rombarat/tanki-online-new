import * as THREE from 'three';

export class CameraManager {
  private cam: THREE.PerspectiveCamera;
  private target: THREE.Object3D | null = null;

  public yaw: number = 0;
  public pitch: number = 0.32; // vertical aim, 0 = horizon, larger = look down
  public distance: number = 10;

  private trauma = 0;
  private camPos = new THREE.Vector3();
  private lookAt = new THREE.Vector3();
  private tmp = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera) {
    this.cam = camera;
  }

  /** Expose the underlying camera (used for crosshair raycasting). */
  public get camera() {
    return this.cam;
  }

  public setTarget(target: THREE.Object3D) {
    this.target = target;
  }

  /** Add screen shake. amount ~0.12 small, ~0.3 big hit. */
  public addShake(amount: number) {
    this.trauma = Math.min(0.7, this.trauma + amount);
  }

  public update(dt: number) {
    if (!this.target) return;

    const tankPos = this.tmp;
    this.target.getWorldPosition(tankPos);

    // Horizontal forward direction the camera/turret faces.
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);

    // Camera sits behind and above the tank.
    const height = 4.5 + this.pitch * 6;
    this.camPos.set(tankPos.x - fx * this.distance, tankPos.y + height, tankPos.z - fz * this.distance);
    this.cam.position.lerp(this.camPos, Math.min(1, 22 * dt));

    // IMPORTANT: look *forward past* the tank (not at it) so the centre-screen
    // crosshair points downrange instead of onto your own tank. pitch lowers it.
    const lookY = tankPos.y + 3.0 - this.pitch * 12;
    this.lookAt.set(tankPos.x + fx * 18, lookY, tankPos.z + fz * 18);
    this.cam.lookAt(this.lookAt);

    // Subtle, fast-decaying shake (never enough to feel like lag).
    if (this.trauma > 0.001) {
      const s = this.trauma * this.trauma;
      this.cam.position.x += (Math.random() - 0.5) * s * 0.3;
      this.cam.position.y += (Math.random() - 0.5) * s * 0.3;
      this.cam.rotation.z += (Math.random() - 0.5) * s * 0.025;
      this.trauma = Math.max(0, this.trauma - dt * 3);
    }
  }
}
