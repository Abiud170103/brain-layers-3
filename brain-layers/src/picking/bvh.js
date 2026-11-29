import * as THREE from 'three';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';

// Acelera Raycaster con una jerarquía de volúmenes envolventes (BVH): en lugar de
// probar cada triángulo (O(n)), el rayo desciende por el árbol (≈ O(log n)).
// Es lo que permite seleccionar sobre una malla de cientos de miles de triángulos.
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

/** Construye el BVH de todas las mallas de un objeto (una sola vez por geometría). */
export function buildBVH(object3d) {
  object3d.traverse((child) => {
    if (child.isMesh && !child.geometry.boundsTree) child.geometry.computeBoundsTree();
  });
}
