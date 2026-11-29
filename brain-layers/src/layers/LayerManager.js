import * as THREE from 'three';
import { createLayer } from './LayerFactory.js';
import { buildBVH } from '../picking/bvh.js';

/** Las capas casi transparentes (p. ej. cráneo y meninges por defecto) no bloquean la selección. */
const PICK_MIN_OPACITY = 0.25;

/** Intensidad del tono emisivo con que se resalta una estructura. */
const HOVER_STRENGTH = 0.18;
const SELECTED_STRENGTH = 0.4;

const sameTarget = (target, layerId, structureId) =>
  target !== null && target.layerId === layerId && (target.structureId ?? null) === structureId;

/**
 * Gestiona las capas anatómicas: creación, visibilidad, opacidad, recorte,
 * resaltado e información. El orden de dibujado (renderOrder) va de las capas
 * internas a las externas, de modo que la mezcla alfa componga de atrás hacia adelante.
 */
export class LayerManager {
  /**
   * @param {THREE.Scene} scene
   * @param {Array<object>} definitions  Contenido de `layers.json`.
   */
  constructor(scene, definitions) {
    this.layers = new Map();
    for (const def of definitions) {
      const group = createLayer(def);
      buildBVH(group);
      scene.add(group);
      this.layers.set(def.id, { def, group, opacity: def.opacity });
    }
  }

  getDefinitions() {
    return [...this.layers.values()].map((layer) => layer.def);
  }

  getOpacity(id) {
    return this.#get(id).opacity;
  }

  isVisible(id) {
    return this.#get(id).group.visible;
  }

  setVisible(id, visible) {
    this.#get(id).group.visible = visible;
  }

  setOpacity(id, opacity) {
    const layer = this.#get(id);
    layer.opacity = opacity;
    layer.group.traverse((child) => {
      if (child.isMesh) child.material.opacity = opacity;
    });
  }

  /** Caja envolvente (en coordenadas de mundo) de una capa. */
  getBounds(id) {
    const { group } = this.#get(id);
    group.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(group);
  }

  /** Mallas que pueden ser seleccionadas: capas visibles y con opacidad suficiente. */
  getPickableMeshes() {
    const meshes = [];
    for (const { group, opacity } of this.layers.values()) {
      if (!group.visible || opacity < PICK_MIN_OPACITY) continue;
      group.updateMatrixWorld(true); // el rayo usa matrixWorld: debe estar al día aunque aún no se haya renderizado
      group.traverse((child) => { if (child.isMesh) meshes.push(child); });
    }
    return meshes;
  }

  /** Información para mostrar de una estructura (o de la capa si no tiene estructuras propias). */
  getInfo(layerId, structureId = null) {
    const { def } = this.#get(layerId);
    const structure = structureId ? def.structures?.[structureId] : null;
    return {
      layerId,
      structureId,
      layerName: def.name,
      name: structure?.name ?? def.name,
      description: structure?.description ?? def.description,
      function: structure?.function ?? def.function ?? '',
      color: def.color,
    };
  }

  /**
   * Resalta la estructura seleccionada y la que está bajo el puntero.
   * @param {{selected?: {layerId: string, structureId?: string|null}|null, hovered?: {layerId: string, structureId?: string|null}|null}} targets
   */
  setHighlight({ selected = null, hovered = null } = {}) {
    for (const { def, group } of this.layers.values()) {
      group.traverse((mesh) => {
        if (!mesh.isMesh) return;
        const structureId = mesh.userData.structureId ?? null;
        let strength = 0;
        if (sameTarget(selected, def.id, structureId)) strength = SELECTED_STRENGTH;
        else if (sameTarget(hovered, def.id, structureId)) strength = HOVER_STRENGTH;
        mesh.material.emissive.set(def.color).multiplyScalar(strength);
      });
    }
  }

  /** Asigna los planos de corte activos a todos los materiales. */
  setClippingPlanes(planes) {
    const clipped = planes.length > 0;
    for (const { group } of this.layers.values()) {
      group.traverse((mesh) => {
        if (!mesh.isMesh) return;
        mesh.material.clippingPlanes = planes;
        // Con el corte activo se ve el interior de las carcasas: hay que dibujar ambas caras.
        mesh.material.side = clipped ? THREE.DoubleSide : THREE.FrontSide;
        // Las capas se dibujan de dentro hacia fuera. Sin corte, no escribir profundidad evita
        // que una capa exterior translúcida oculte a las internas; con corte, la pared lejana de
        // una capa exterior quedaría pintada sobre las internas, así que se activa la profundidad.
        mesh.material.depthWrite = clipped;
        mesh.material.needsUpdate = true;
      });
    }
  }

  #get(id) {
    const layer = this.layers.get(id);
    if (!layer) throw new Error(`Capa desconocida: "${id}"`);
    return layer;
  }
}
