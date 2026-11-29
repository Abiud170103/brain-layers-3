import * as THREE from 'three';
import './bvh.js';

/** Movimiento máximo (px) entre pulsar y soltar para considerarlo un clic y no un arrastre. */
const CLICK_TOLERANCE_PX = 5;

/** @typedef {{layerId: string, structureId: string | null, point: THREE.Vector3}} Pick */

/**
 * Selección por rayos: convierte la posición del puntero en un rayo desde la cámara,
 * lo lanza contra las capas visibles y devuelve la primera estructura "sólida" que
 * toca y que no ha sido recortada por un plano de corte.
 */
export class Picker {
  /**
   * @param {object} options
   * @param {THREE.Camera} options.camera
   * @param {HTMLElement} options.domElement  Canvas sobre el que se escuchan los eventos.
   * @param {import('../layers/LayerManager.js').LayerManager} options.layerManager
   * @param {import('../clipping/ClippingManager.js').ClippingManager} options.clipping
   * @param {(pick: Pick | null, event: PointerEvent) => void} [options.onHover]
   * @param {(pick: Pick | null) => void} [options.onSelect]  Se invoca con `null` al hacer clic en el vacío.
   */
  constructor({ camera, domElement, layerManager, clipping, onHover, onSelect }) {
    this.camera = camera;
    this.dom = domElement;
    this.layerManager = layerManager;
    this.clipping = clipping;
    this.onHover = onHover;
    this.onSelect = onSelect;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.pointerDown = null;
    this.pendingMove = null;

    domElement.addEventListener('pointerdown', (e) => {
      this.pointerDown = { x: e.clientX, y: e.clientY };
      this.onHover?.(null, e); // al arrastrar (orbitar) no se muestra etiqueta
    });
    domElement.addEventListener('pointerup', (e) => {
      const start = this.pointerDown;
      this.pointerDown = null;
      if (!start) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) <= CLICK_TOLERANCE_PX) {
        this.onSelect?.(this.pick(e.clientX, e.clientY));
      }
    });
    domElement.addEventListener('pointermove', (e) => {
      if (e.buttons) return; // arrastrando: lo atiende OrbitControls
      // Se limita a una evaluación por fotograma.
      const alreadyPending = this.pendingMove !== null;
      this.pendingMove = e;
      if (alreadyPending) return;
      requestAnimationFrame(() => {
        const event = this.pendingMove;
        this.pendingMove = null;
        if (event) this.onHover?.(this.pick(event.clientX, event.clientY), event);
      });
    });
    domElement.addEventListener('pointerleave', (e) => this.onHover?.(null, e));
  }

  /** Estructura bajo la posición de pantalla indicada, o `null`. */
  pick(clientX, clientY) {
    const rect = this.dom.getBoundingClientRect();
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.pickFromRaycaster(this.raycaster);
  }

  /** Igual que `pick`, pero con un rayo ya configurado (útil para pruebas). */
  pickFromRaycaster(raycaster) {
    const hits = raycaster.intersectObjects(this.layerManager.getPickableMeshes(), false);
    for (const hit of hits) {
      if (this.clipping.isClipped(hit.point)) continue; // la parte recortada no se ve: no se selecciona
      return {
        layerId: hit.object.userData.layerId,
        structureId: hit.object.userData.structureId ?? null,
        point: hit.point,
      };
    }
    return null;
  }
}
