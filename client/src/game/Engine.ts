import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export class Engine {
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private animationId: number = 0;
  private updatables: Set<{ update: (dt: number) => void }> = new Set();
  private clock: THREE.Clock;

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();

    // Bright daytime sky + light haze for depth.
    this.scene.background = new THREE.Color(0x9ecbf0);
    this.scene.fog = new THREE.FogExp2(0xc4ddf2, 0.0016);

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 2000);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    // Post-processing: cinematic bloom for tracers, muzzle flash and fire.
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.6,  // strength (subtler in daylight)
      0.5,  // radius
      0.9   // threshold (only very bright emissive things bloom)
    );
    this.composer.addPass(bloom);

    this.clock = new THREE.Clock();
    this.setupLighting();

    window.addEventListener('resize', this.onWindowResize.bind(this));
  }

  private setupLighting() {
    // Bright sky/ground hemisphere fill.
    const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x6f7a55, 0.95);
    this.scene.add(hemi);

    const ambient = new THREE.AmbientLight(0xffffff, 0.45);
    this.scene.add(ambient);

    // Strong overhead sun.
    const dirLight = new THREE.DirectionalLight(0xfff4e0, 2.1);
    dirLight.position.set(120, 220, 90);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 600;
    dirLight.shadow.bias = -0.0004;
    const d = 150;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    this.scene.add(dirLight);

    // Cool sky rim/back light for shape separation.
    const rim = new THREE.DirectionalLight(0x9ec3ff, 0.3);
    rim.position.set(-100, 80, -120);
    this.scene.add(rim);
  }

  public addUpdatable(obj: { update: (dt: number) => void }) {
    this.updatables.add(obj);
  }

  public removeUpdatable(obj: { update: (dt: number) => void }) {
    this.updatables.delete(obj);
  }

  public start() {
    this.clock.start();
    this.animate();
  }

  public stop() {
    cancelAnimationFrame(this.animationId);
  }

  private animate = () => {
    this.animationId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    for (const obj of this.updatables) {
      obj.update(dt);
    }
    this.composer.render();
  };

  private onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }
}
