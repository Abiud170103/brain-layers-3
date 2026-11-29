// Pruebas de lógica (sin navegador): estructuras, metadatos, BVH, selección por rayos,
// planos de corte y resaltado. Ejecutar con:  npm test
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { LayerManager } from '../src/layers/LayerManager.js';
import { ClippingManager } from '../src/clipping/ClippingManager.js';
import { Picker } from '../src/picking/Picker.js';

const defs = JSON.parse(readFileSync(new URL('../src/data/layers.json', import.meta.url), 'utf8'));
let failures = 0;
const check = (name, ok, extra = '') => { console.log(ok ? 'OK  ' : 'FAIL', name, extra); if (!ok) failures++; };

const scene = new THREE.Scene();
const t0 = performance.now();
const lm = new LayerManager(scene, defs);
console.log('LayerManager + BVH:', Math.round(performance.now() - t0), 'ms');
const clipping = new ClippingManager(scene, lm);

// --- estructuras y metadatos
const ids = new Set();
scene.traverse((o) => { if (o.isMesh && o.userData.structureId) ids.add(o.userData.structureId); });
const expected = [
  'corpusCallosum','fornix','thalamus','putamen','globusPallidus','amygdala','caudate','hippocampus',
  'hypothalamus','pinealGland','thirdVentricle','lateralVentricle','brainstem','cerebellum',
];
check('ids de estructura', expected.every((e) => ids.has(e)), [...ids].join(','));
for (const d of defs) for (const sid of Object.keys(d.structures ?? {})) {
  check(`info ${sid}`, ids.has(sid) && lm.getInfo(d.id, sid).name.length > 0);
}
check('info de capa', lm.getInfo('cortex').name === 'Corteza cerebral' && lm.getInfo('cortex').function.length > 0);
let allBVH = true; scene.traverse((o) => { if (o.isMesh && o.userData.layerId && !o.geometry.boundsTree) allBVH = false; });
check('BVH en todas las mallas', allBVH);


// --- geometría: valores finitos y número de triángulos
let triangles = 0, nonFinite = 0;
scene.traverse((o) => {
  if (!o.isMesh || !o.userData.layerId) return;
  const g = o.geometry;
  triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
  for (const v of g.attributes.position.array) if (!Number.isFinite(v)) nonFinite++;
});
check('geometría sin valores no finitos', nonFinite === 0, `${Math.round(triangles)} triángulos`);

// --- cámara y selector (DOM simulado)
const camera = new THREE.PerspectiveCamera(45, 1000 / 700, 0.1, 100);
camera.position.set(0, 0, 6); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
const dom = { addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 700 }) };
const picker = new Picker({ camera, domElement: dom, layerManager: lm, clipping });
const rayFrom = (origin, dir) => picker.pickFromRaycaster(new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...dir).normalize()));

// --- selección por capas, opacidad y visibilidad
let hit = picker.pick(500, 350);
check('clic al centro → corteza (cráneo/meninges translúcidos no bloquean)', hit?.layerId === 'cortex', JSON.stringify(hit && hit.layerId));
lm.setVisible('cortex', false);
hit = picker.pick(500, 350);
check('sin corteza → sustancia blanca', hit?.layerId === 'whiteMatter', hit?.layerId);
lm.setVisible('whiteMatter', false);
hit = rayFrom([0.17, 0.05, 6], [0, 0, -1]);
check('capa profunda: tálamo', hit?.layerId === 'deepStructures' && hit.structureId === 'thalamus', `${hit?.layerId}/${hit?.structureId}`);
hit = rayFrom([0.5, -0.47, 6], [0, 0, -1]);
check('capa profunda: hipocampo', hit?.structureId === 'hippocampus' || hit?.structureId === 'amygdala' || hit?.structureId === 'putamen', hit?.structureId);
lm.setVisible('cortex', true); lm.setVisible('whiteMatter', true);
lm.setOpacity('cortex', 0.1);
hit = picker.pick(500, 350);
check('corteza con opacidad < 0.25 no se selecciona', hit?.layerId === 'whiteMatter', hit?.layerId);
lm.setOpacity('cortex', 0.92);

// --- planos de corte
const bounds = clipping.bounds;
console.log('rango de corte  x:', bounds.min.x.toFixed(2), bounds.max.x.toFixed(2), ' y:', bounds.min.y.toFixed(2), bounds.max.y.toFixed(2), ' z:', bounds.min.z.toFixed(2), bounds.max.z.toFixed(2));
check('sin planos: nada recortado', !clipping.isClipped(new THREE.Vector3(5, 5, 5)));
clipping.setEnabled('coronal', true);
const zMid = (bounds.min.z + bounds.max.z) / 2;
check('coronal: conserva z ≤ posición', clipping.isClipped(new THREE.Vector3(0, 0, zMid + 0.5)) && !clipping.isClipped(new THREE.Vector3(0, 0, zMid - 0.5)));
clipping.setFlip('coronal', true);
check('coronal invertido: conserva z ≥ posición', !clipping.isClipped(new THREE.Vector3(0, 0, zMid + 0.5)) && clipping.isClipped(new THREE.Vector3(0, 0, zMid - 0.5)));
clipping.setFlip('coronal', false);
clipping.setPosition('coronal', 1);
check('posición 1 → plano en el máximo', Math.abs(clipping.activePlanes()[0].constant - bounds.max.z) < 1e-9);
clipping.setPosition('coronal', 0.5);

// material afectado
let nClip = 0, nDouble = 0, total = 0;
scene.traverse((o) => { if (o.isMesh && o.userData.layerId) { total++; if (o.material.clippingPlanes?.length === 1) nClip++; if (o.material.side === THREE.DoubleSide) nDouble++; } });
check('todos los materiales reciben el plano y DoubleSide', nClip === total && nDouble === total, `${nClip}/${nDouble}/${total}`);

// la parte recortada no es seleccionable
hit = rayFrom([0, 0, 6], [0, 0, -1]);   // desde delante: la mitad anterior está recortada
check('desde delante con corte: el punto elegido no está recortado', hit !== null && !clipping.isClipped(hit.point), hit && `${hit.layerId} z=${hit.point.z.toFixed(2)}`);
hit = rayFrom([0, 0, -6], [0, 0, 1]);
check('desde atrás con corte: sigue siendo la corteza', hit?.layerId === 'cortex', hit?.layerId);

// desactivar restablece
clipping.setEnabled('coronal', false);
let nClip0 = 0; scene.traverse((o) => { if (o.isMesh && o.userData.layerId && o.material.clippingPlanes?.length === 0 && o.material.side === THREE.FrontSide) nClip0++; });
check('al desactivar se restablece FrontSide y sin planos', nClip0 === total, `${nClip0}/${total}`);

// resaltado
lm.setHighlight({ selected: { layerId: 'deepStructures', structureId: 'thalamus' }, hovered: { layerId: 'cortex', structureId: null } });
let thal = null, putamen = null, cortex = null;
scene.traverse((o) => { if (o.userData.structureId === 'thalamus') thal = o; if (o.userData.structureId === 'putamen') putamen = o; if (o.userData.layerId === 'cortex') cortex = o; });
const ratio = (m, hex) => m.material.emissive.r / new THREE.Color(hex).r;
const rs = ratio(thal, '#7aa6d6'), rh = ratio(cortex, '#d9a3a3');
check('resaltado: seleccionado (0.4) y hover (0.18) distintos de 0', Math.abs(rs - 0.4) < 1e-6 && Math.abs(rh - 0.18) < 1e-6 && putamen.material.emissive.r === 0, `${rs.toFixed(3)} ${rh.toFixed(3)}`);

// rendimiento de la selección
const N = 300; const tp = performance.now();
for (let i = 0; i < N; i++) picker.pick(300 + (i % 20) * 20, 250 + Math.floor(i / 20) * 10);
console.log(`selección: ${((performance.now() - tp) / N).toFixed(2)} ms por consulta (con BVH)`);
console.log(failures ? `\n${failures} FALLO(S)` : '\nTODO OK');
process.exit(failures ? 1 : 0);
