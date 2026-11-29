import * as THREE from 'three';

/** Los tres planos anatómicos estándar. `axis` es el eje al que son perpendiculares. */
const CUT_DEFINITIONS = [
  { id: 'sagittal', label: 'Sagital', hint: 'izquierda–derecha', axis: 'x', color: 0xff6b6b },
  { id: 'coronal', label: 'Coronal', hint: 'frente–atrás', axis: 'z', color: 0x4dabf7 },
  { id: 'axial', label: 'Axial', hint: 'arriba–abajo', axis: 'y', color: 0x69db7c },
];

/**
 * Gestiona los planos de corte (clipping). Cada plano elimina, en todas las capas,
 * la parte de la geometría que queda de un lado; así se ve el interior del modelo.
 *
 * Un `THREE.Plane` conserva los puntos con  normal·p + constante ≥ 0.
 * Con normal = signo·eje y constante = −signo·posición se conserva el lado
 * donde  signo·(p_eje − posición) ≥ 0.
 * Por defecto (signo = −1) se conserva la parte de coordenada menor, es decir, se
 * retira la mitad que mira hacia la cámara inicial y el corte muestra el interior;
 * `flip` invierte el lado.
 */
export class ClippingManager {
  /**
   * @param {THREE.Scene} scene
   * @param {import('../layers/LayerManager.js').LayerManager} layerManager
   */
  constructor(scene, layerManager) {
    this.layerManager = layerManager;
    // El rango de los controles sale de la caja envolvente de la corteza (+5 %).
    const box = layerManager.getBounds('cortex');
    box.expandByScalar(0.05);
    this.bounds = box;

    this.cuts = new Map();
    for (const definition of CUT_DEFINITIONS) {
      const helper = this.#createHelper(definition, box);
      scene.add(helper);
      const cut = {
        ...definition,
        min: box.min[definition.axis],
        max: box.max[definition.axis],
        enabled: false,
        t: 0.5,        // posición normalizada en [0, 1] dentro del rango
        flip: false,
        plane: new THREE.Plane(),
        helper,
      };
      this.cuts.set(definition.id, cut);
      this.#updateCut(cut);
    }
  }

  getDefinitions() {
    return CUT_DEFINITIONS;
  }

  getState(id) {
    const { enabled, t, flip } = this.#get(id);
    return { enabled, t, flip };
  }

  setEnabled(id, enabled) {
    this.#get(id).enabled = enabled;
    this.#sync();
  }

  /** @param {number} t Posición normalizada en [0, 1]. */
  setPosition(id, t) {
    const cut = this.#get(id);
    cut.t = Math.min(Math.max(t, 0), 1);
    this.#updateCut(cut);
    this.#sync();
  }

  setFlip(id, flip) {
    const cut = this.#get(id);
    cut.flip = flip;
    this.#updateCut(cut);
    this.#sync();
  }

  /** Planos actualmente activos. */
  activePlanes() {
    return [...this.cuts.values()].filter((cut) => cut.enabled).map((cut) => cut.plane);
  }

  /** ¿Queda `point` en la parte recortada (no visible) por algún plano activo? */
  isClipped(point) {
    return this.activePlanes().some((plane) => plane.distanceToPoint(point) < 0);
  }

  // ---- internos ----

  #get(id) {
    const cut = this.cuts.get(id);
    if (!cut) throw new Error(`Plano de corte desconocido: "${id}"`);
    return cut;
  }

  #updateCut(cut) {
    const position = cut.min + cut.t * (cut.max - cut.min);
    const sign = cut.flip ? 1 : -1;
    cut.plane.normal.set(0, 0, 0).setComponent('xyz'.indexOf(cut.axis), sign);
    cut.plane.constant = -sign * position;
    cut.helper.position.set(0, 0, 0).setComponent('xyz'.indexOf(cut.axis), position);
  }

  #sync() {
    for (const cut of this.cuts.values()) cut.helper.visible = cut.enabled;
    this.layerManager.setClippingPlanes(this.activePlanes());
  }

  /** Rectángulo translúcido con borde que muestra dónde está el plano. */
  #createHelper({ axis, color }, box) {
    const size = box.getSize(new THREE.Vector3()).multiplyScalar(1.15);
    const group = new THREE.Group();
    group.visible = false;

    let width, height;
    if (axis === 'x') { width = size.z; height = size.y; }
    else if (axis === 'y') { width = size.x; height = size.z; }
    else { width = size.x; height = size.y; }

    const geometry = new THREE.PlaneGeometry(width, height);
    // PlaneGeometry mira a +Z: se orienta para que su normal coincida con el eje.
    if (axis === 'x') geometry.rotateY(Math.PI / 2);
    if (axis === 'y') geometry.rotateX(-Math.PI / 2);

    const fill = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false,
    }));
    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(geometry),
      new THREE.LineBasicMaterial({ color }),
    );
    fill.renderOrder = outline.renderOrder = 20;
    group.add(fill, outline);
    return group;
  }
}
