import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/** Escena base: renderer, cámara en perspectiva con control orbital e iluminación. */
export class SceneManager {
  /** @param {HTMLElement} container Elemento que aloja el canvas. */
  constructor(container) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0e1116);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    this.camera.position.set(3.6, 1.6, 4.2);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.localClippingEnabled = true; // necesario para los planos de corte por material
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.minDistance = 1.5;
    this.controls.maxDistance = 12;

    this.#setupLights();
    this.#handleResize();
    window.addEventListener('resize', () => this.#handleResize());
  }

  #setupLights() {
    // Iluminación de Phong: ambiental + direccional principal + relleno suave.
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.45));

    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(4, 5, 6);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0x9db8ff, 0.6);
    fill.position.set(-5, -2, -4);
    this.scene.add(fill);
  }

  #handleResize() {
    const { clientWidth: width, clientHeight: height } = this.container;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  /**
   * Inicia el ciclo de render.
   * @param {(fps: number) => void} [onFpsUpdate] Se invoca cada ~0.5 s con los FPS medidos.
   */
  start(onFpsUpdate) {
    let frames = 0;
    let lastReport = performance.now();

    const loop = (now) => {
      this.controls.update();
      this.renderer.render(this.scene, this.camera);

      frames++;
      if (now - lastReport >= 500) {
        onFpsUpdate?.((frames * 1000) / (now - lastReport));
        frames = 0;
        lastReport = now;
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
