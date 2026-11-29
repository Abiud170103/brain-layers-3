import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { valueNoise3 } from '../utils/noise.js';

// Convención de ejes: X = lateral, Y = superior, Z = anterior (frente del cerebro).

const smoothstep = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const gauss = (x, width) => Math.exp(-((x / width) ** 2));

// ---- Utilidades de malla -----------------------------------------------------

/**
 * Crea una elipsoide a partir de una icosfera y la deforma.
 * @param {number[]} radii    Semiejes [rx, ry, rz].
 * @param {number} detail     Subdivisión de la icosfera (triángulos ≈ 20·(detail+1)²).
 * @param {(d: THREE.Vector3) => number} radialScale
 *        Factor radial según la dirección unitaria `d` (relieve).
 * @param {object} [options]
 * @param {(p: THREE.Vector3, radii: number[]) => void} [options.post]
 *        Deformación global sobre la posición ya escalada (modifica `p` en sitio).
 * @param {(d: THREE.Vector3) => number} [options.shade]
 *        Brillo por vértice en [0, 1]; genera el atributo `color` (surcos más oscuros).
 */
function createDeformedEllipsoid(radii, detail, radialScale = () => 1, options = {}) {
  const { post, shade } = options;
  let geometry = new THREE.IcosahedronGeometry(1, detail);
  // Soldamos vértices duplicados para obtener normales suaves.
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  geometry = mergeVertices(geometry);

  const position = geometry.attributes.position;
  const direction = new THREE.Vector3();
  const p = new THREE.Vector3();
  const shades = shade ? new Float32Array(position.count) : null;

  for (let i = 0; i < position.count; i++) {
    direction.fromBufferAttribute(position, i).normalize();
    const r = radialScale(direction);
    p.set(direction.x * r * radii[0], direction.y * r * radii[1], direction.z * r * radii[2]);
    post?.(p, radii);
    position.setXYZ(i, p.x, p.y, p.z);
    if (shades) shades[i] = shade(direction);
  }
  if (shades) geometry.userData.shades = shades;
  geometry.computeVertexNormals();
  return geometry;
}

/** Convierte los brillos por vértice en un atributo de color tintado con `baseColor`. */
function applyVertexShading(geometry, baseColor) {
  const shades = geometry.userData.shades;
  const colors = new Float32Array(shades.length * 3);
  const base = new THREE.Color(baseColor);
  for (let i = 0; i < shades.length; i++) {
    colors[i * 3] = base.r * shades[i];
    colors[i * 3 + 1] = base.g * shades[i];
    colors[i * 3 + 2] = base.b * shades[i];
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function createMaterial(def, { vertexColors = false } = {}) {
  return new THREE.MeshPhongMaterial({
    color: vertexColors ? 0xffffff : new THREE.Color(def.color),
    vertexColors,
    shininess: 40,
    transparent: true,
    opacity: def.opacity,
    depthWrite: false, // evita que una capa translúcida oculte a las internas
  });
}

function addMesh(group, geometry, material, layerId, position = [0, 0, 0], rotation = [0, 0, 0], structureId = null) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.userData.layerId = layerId;       // capa a la que pertenece (selección por rayos)
  mesh.userData.structureId = structureId; // estructura concreta dentro de la capa, si la hay
  group.add(mesh);
  return mesh;
}

/**
 * Estructura alargada y curva (tubo con extremos redondeados) que sigue una
 * curva de Catmull-Rom. `side` (±1) la refleja respecto al plano sagital.
 */
function addTube(group, material, layerId, points, radius, { side = 1, scaleX = 1, structureId = null } = {}) {
  const pts = points.map(([x, y, z]) => new THREE.Vector3(x * side, y, z));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const tube = new THREE.TubeGeometry(curve, 64, radius, 14, false);
  const meshes = [addMesh(group, tube, material, layerId, [0, 0, 0], [0, 0, 0], structureId)];
  for (const end of [pts[0], pts[pts.length - 1]]) {
    const cap = new THREE.SphereGeometry(radius, 14, 10);
    meshes.push(addMesh(group, cap, material, layerId, [end.x, end.y, end.z], [0, 0, 0], structureId));
  }
  if (scaleX !== 1) meshes.forEach((m) => { m.scale.x = scaleX; });
  return meshes;
}

// ---- Forma general del cerebro ----------------------------------------------
// Aproximación estilizada pero reconocible: frente angosto con superficie orbital
// elevada, lóbulos temporales con polo hacia delante, cisuras de Silvio y
// longitudinal, surco central, surco parieto-occipital y muesca ventral.

const BRAIN_RADII = [0.9, 0.8, 1.15];

/** Subdivisión de la malla de la corteza (triángulos ≈ 20·(n+1)²). Bájala si el equipo va lento. */
const CORTEX_DETAIL = 120;

/** Rasgos anatómicos como funciones suaves de la dirección unitaria `d`. */
function brainFeatures(d) {
  const lateral = smoothstep(0.3, 0.75, Math.abs(d.x));

  // Cisura de Silvio: surco lateral que baja hacia delante.
  const sylvianY = -0.06 - 0.3 * d.z;
  const sylvianWindow = smoothstep(-0.85, -0.2, d.z) * (1 - smoothstep(0.3, 0.9, d.z));
  const sylvian = gauss(d.y - sylvianY, 0.055) * lateral * sylvianWindow;

  // Lóbulo temporal: abultamiento bajo la cisura de Silvio, con polo hacia delante.
  const temporal = gauss(d.y + 0.5, 0.25) * gauss(d.z - 0.05, 0.5) * lateral;

  // Superficie orbital: la base del lóbulo frontal queda más alta que el temporal.
  const orbital = smoothstep(0.3, 0.8, d.z) * smoothstep(0, -0.5, d.y);

  // Cisura longitudinal entre hemisferios (solo en la parte superior).
  const longitudinal = gauss(d.x, 0.035) * smoothstep(-0.25, 0.3, d.y);

  // Muesca ventral por donde sale el tronco encefálico.
  const ventral = gauss(d.x, 0.25) * smoothstep(-0.55, -0.85, d.y) * gauss(d.z + 0.1, 0.5);

  // Surco central: baja desde la línea media hacia delante y hacia el lado.
  const centralZ = 0.18 - 0.42 * d.y + 0.03 * Math.sin(d.x * 9);
  const central = gauss(d.z - centralZ, 0.04) * smoothstep(-0.05, 0.3, d.y) * smoothstep(0.06, 0.2, Math.abs(d.x));

  // Surco parieto-occipital: separa los lóbulos parietal y occipital.
  const poZ = -0.62 - 0.12 * d.y;
  const parietoOccipital = gauss(d.z - poZ, 0.04) * smoothstep(0.1, 0.5, d.y) * smoothstep(0.06, 0.2, Math.abs(d.x));

  // Giros precentral y poscentral, a ambos lados del surco central.
  const precentral = gauss(d.z - (centralZ - 0.11), 0.055) * smoothstep(-0.05, 0.3, d.y) * lateral;
  const postcentral = gauss(d.z - (centralZ + 0.12), 0.055) * smoothstep(-0.05, 0.3, d.y) * lateral;

  // Surcos temporales: dan al lóbulo temporal una escala y textura menos uniformes.
  const superiorTemporal = gauss(d.y + 0.18 - 0.12 * d.z, 0.045) * lateral * smoothstep(-0.45, 0.45, d.z);
  const inferiorTemporal = gauss(d.y + 0.7 - 0.08 * d.z, 0.045) * lateral * smoothstep(-0.35, 0.55, d.z);

  // Surco calcarino y delimitación occipital posterior.
  const calcarine = gauss(d.y + 0.02 * d.z - 0.18, 0.05) * gauss(d.z + 0.82, 0.18) * smoothstep(-0.65, -0.25, d.y);

  return {
    sylvian, temporal, orbital, longitudinal, ventral, central, parietoOccipital,
    precentral, postcentral, superiorTemporal, inferiorTemporal, calcarine,
  };
}

/** Factor radial de la forma cerebral; `k` escala los rasgos (0 = elipsoide lisa). */
function radialFromFeatures(f, k = 1) {
  return 1 + k * (
    0.09 * f.temporal
    - 0.1 * f.orbital
    - 0.13 * f.sylvian
    - 0.15 * f.longitudinal
    - 0.22 * f.ventral
    - 0.06 * f.central
    - 0.05 * f.parietoOccipital
    - 0.018 * f.superiorTemporal
    - 0.014 * f.inferiorTemporal
    - 0.035 * f.calcarine
    + 0.018 * f.precentral
    + 0.018 * f.postcentral
  );
}

const brainRadial = (d, k = 1) => radialFromFeatures(brainFeatures(d), k);

/**
 * Deformación global: frente angosto, polo occipital algo más fino y base aplanada.
 * @param {number} taper  Cuánto se angosta el cerebro en los extremos.
 * @param {number} flat   Cuánto se aplana la base.
 */
function makeBrainPost(taper = 1, flat = 1) {
  return (p, radii) => {
    const nz = p.z / radii[2];
    const nyNeg = Math.max(-p.y / radii[1], 0);
    p.x *= 1 - 0.22 * taper * smoothstep(0, 1, nz) - 0.08 * taper * smoothstep(0, 1, -nz);
    p.y *= 1 - 0.12 * taper * smoothstep(0.3, 1, nz); // polo frontal algo más bajo
    p.y *= 1 - 0.25 * flat * smoothstep(0, 0.5, nyNeg);
    // Abre ligeramente la cisura longitudinal sobre el dorso cerebral.
    const midline = smoothstep(-0.15, 0.55, p.y / radii[1]) * smoothstep(-0.5, 0.2, p.z / radii[2]);
    p.x += Math.sign(p.x || 1) * 0.018 * taper * midline;
  };
}

// ---- Capas externas -----------------------------------------------------------

function buildCranium(def) {
  const group = new THREE.Group();

  // Bóveda craneal: más alta y ancha por los parietales, estrecha en las sienes
  // y menos esférica hacia la frente y el occipucio que el elipsoide anterior.
  const vault = createDeformedEllipsoid(
    [1.24, 1.08, 1.58], 36,
    (d) => {
      const temporalIndent = gauss(d.x, 0.34) * smoothstep(-0.25, 0.45, d.y);
      const frontalBoss = gauss(d.z - 0.72, 0.32) * smoothstep(-0.1, 0.55, d.y);
      const parietalBoss = gauss(d.x, 0.42) * gauss(d.z - 0.05, 0.65) * smoothstep(0.25, 0.75, d.y);
      const occipital = gauss(d.z + 0.72, 0.3) * gauss(d.y + 0.05, 0.6);
      const texture = valueNoise3(d.x * 3.2, d.y * 3.2, d.z * 3.2, 11) - 0.5;
      return 1 - 0.075 * temporalIndent + 0.035 * frontalBoss
        + 0.05 * parietalBoss + 0.025 * occipital + 0.012 * texture;
    },
    {
      post: (p, radii) => {
        const ny = p.y / radii[1];
        const nz = p.z / radii[2];
        p.y *= 1 - 0.34 * smoothstep(-0.15, -1, ny);
        p.z *= 1 - 0.12 * smoothstep(-0.15, -1, ny);
        p.x *= 1 - 0.08 * smoothstep(-0.2, -0.9, ny);
        p.z *= 1 - 0.12 * smoothstep(-0.1, 1, nz);
        // Escote posterior para sugerir la base alrededor del foramen magnum.
        p.y -= 0.1 * gauss(p.x / radii[0], 0.18) * gauss(p.z / radii[2] + 0.45, 0.25);
      },
    },
  );
  addMesh(group, vault, createMaterial(def), def.id);

  const bone = createMaterial(def);
  bone.opacity = def.opacity;

  // Frente facial más compacto que la bóveda y separado visualmente del cerebro.
  const face = createDeformedEllipsoid(
    [0.62, 0.48, 0.18], 18,
    () => 1,
    {
      post: (p) => {
        p.x *= 1 - 0.12 * gauss(p.y / 0.48, 0.55);
        p.y *= 0.82;
      },
    },
  );
  addMesh(group, face, bone, def.id, [0, -0.58, 0.88]);

  // Órbitas y cavidad nasal como concavidades oscuras sobre la cara anterior.
  const socketGeometry = createDeformedEllipsoid([0.19, 0.16, 0.055], 12);
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(socketGeometry, bone);
    socket.position.set(0.34 * side, -0.43, 1.02);
    socket.rotation.y = side * 0.12;
    socket.userData.layerId = def.id;
    group.add(socket);
  }
  const nasal = new THREE.Mesh(createDeformedEllipsoid([0.105, 0.18, 0.055], 12), bone);
  nasal.position.set(0, -0.68, 1.03);
  nasal.userData.layerId = def.id;
  group.add(nasal);

  // Arcos cigomáticos y procesos mastoideos acentúan las sienes y la base del cráneo.
  for (const side of [-1, 1]) {
    addTube(group, bone, def.id, [
      [0.42, -0.38, 0.78],
      [0.66, -0.36, 0.58],
      [0.82, -0.34, 0.28],
      [0.88, -0.42, -0.05],
    ], 0.065, { side, structureId: null });

    const mastoid = new THREE.Mesh(createDeformedEllipsoid([0.09, 0.18, 0.11], 12), bone);
    mastoid.position.set(0.9 * side, -0.64, -0.08);
    mastoid.userData.layerId = def.id;
    group.add(mastoid);
  }

  // Mandíbula abierta en U, con mentón y ramas ascendentes.
  addTube(group, bone, def.id, [
    [0.72, -0.68, 0.42],
    [0.64, -0.86, 0.58],
    [0.42, -0.94, 0.78],
    [0, -0.98, 0.84],
    [-0.42, -0.94, 0.78],
    [-0.64, -0.86, 0.58],
    [-0.72, -0.68, 0.42],
  ], 0.085);

  // Suturas visibles sobre la bóveda: coronal, sagital y lambdoidea.
  const sutureMaterial = createMaterial({
    ...def,
    color: '#f4efe2',
    opacity: Math.min(def.opacity * 2.2, 0.38),
  });
  addTube(group, sutureMaterial, def.id, [
    [-0.34, 0.52, 1.05], [-0.18, 0.82, 0.72], [0, 1.02, 0.42],
    [0.18, 0.82, 0.72], [0.34, 0.52, 1.05],
  ], 0.012);
  addTube(group, sutureMaterial, def.id, [
    [0, 1.03, 0.42], [0, 1.08, 0.05], [0, 1.03, -0.33],
  ], 0.012);
  addTube(group, sutureMaterial, def.id, [
    [-0.75, 0.48, -0.75], [-0.48, 0.78, -0.86], [0, 0.92, -1.08],
    [0.48, 0.78, -0.86], [0.75, 0.48, -0.75],
  ], 0.012);

  return group;
}

function buildMeninges(def) {
  const group = new THREE.Group();
  const geometry = createDeformedEllipsoid(
    BRAIN_RADII.map((r) => r * 1.2), 32,
    (d) => brainRadial(d, 0.35),
    { post: makeBrainPost(0.9, 0.9) },
  );
  addMesh(group, geometry, createMaterial(def), def.id);
  return group;
}

// ---- Campo de ondas (patrón de surcos tipo laberinto) ------------------------------

/**
 * Campo escalar formado por la suma de ondas planas con la misma frecuencia y
 * direcciones aleatorias (determinista). Sus curvas de nivel cero serpentean como
 * los surcos del cerebro, a diferencia del ruido, que tiende a cerrarse en anillos.
 * @returns {(x: number, y: number, z: number) => number} Valor normalizado (σ ≈ 1).
 */
function makeWaveField(seed, count, frequency) {
  let state = seed >>> 0;
  const rand = () => { // mulberry32
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const waves = [];
  for (let i = 0; i < count; i++) {
    // Dirección uniforme sobre la esfera.
    const u = 2 * rand() - 1, a = 2 * Math.PI * rand(), r = Math.sqrt(1 - u * u);
    waves.push({ kx: r * Math.cos(a) * frequency, ky: u * frequency, kz: r * Math.sin(a) * frequency, phase: 2 * Math.PI * rand() });
  }
  const norm = Math.sqrt(2 / count);
  return (x, y, z) => {
    let sum = 0;
    for (const w of waves) sum += Math.cos(w.kx * x + w.ky * y + w.kz * z + w.phase);
    return sum * norm;
  };
}

// ---- Corteza -------------------------------------------------------------------

/**
 * Muestreador de la corteza: calcula una sola vez por vértice los rasgos anatómicos
 * y los pliegues, y los comparte entre el relieve y el sombreado.
 *  - `primary`: surcos principales (anchos y profundos).
 *  - `secondary`: surcos secundarios (finos y someros).
 */
function makeCortexSampler() {
  const primaryField = makeWaveField(7, 9, 17);
  const secondaryField = makeWaveField(19, 9, 33);
  let kx, ky, kz, cache;
  return (d) => {
    if (d.x === kx && d.y === ky && d.z === kz) return cache;
    kx = d.x; ky = d.y; kz = d.z;

    // Deformación del dominio para que los surcos serpenteen de forma irregular.
    const wx = (valueNoise3(d.x * 2 + 5, d.y * 2, d.z * 2, 21) - 0.5) * 0.3;
    const wy = (valueNoise3(d.x * 2, d.y * 2 + 9, d.z * 2, 22) - 0.5) * 0.3;
    const wz = (valueNoise3(d.x * 2, d.y * 2, d.z * 2 + 13, 23) - 0.5) * 0.3;

    const f1 = primaryField(d.x + wx, d.y + wy, d.z + wz);
    const f2 = secondaryField(d.x + wx, d.y + wy, d.z + wz);

    cache = {
      features: brainFeatures(d),
      primary: 1 - smoothstep(0, 0.3, Math.abs(f1)),    // 1 en el fondo del surco, 0 en el giro
      secondary: 1 - smoothstep(0, 0.22, Math.abs(f2)),
      swell: valueNoise3(d.x * 5, d.y * 5, d.z * 5, 31) - 0.5,
    };
    return cache;
  };
}

function buildCortex(def) {
  const group = new THREE.Group();
  const sample = makeCortexSampler();
  const geometry = createDeformedEllipsoid(
    BRAIN_RADII.map((r) => r * 1.08), CORTEX_DETAIL,
    (d) => {
      const s = sample(d);
      return radialFromFeatures(s.features) - 0.045 * s.primary - 0.016 * s.secondary + 0.008 * s.swell;
    },
    {
      post: makeBrainPost(1, 1),
      shade: (d) => {
        const { features: f, primary, secondary } = sample(d);
        const fissure = Math.max(
          f.sylvian, f.longitudinal, 0.8 * f.central, 0.8 * f.parietoOccipital,
          0.7 * f.superiorTemporal, 0.7 * f.inferiorTemporal, 0.8 * f.calcarine,
        );
        const gyri = 0.025 * (f.precentral + f.postcentral);
        return 1 - 0.36 * primary - 0.16 * secondary - 0.4 * fissure + gyri;
      },
    },
  );
  applyVertexShading(geometry, def.color);
  addMesh(group, geometry, createMaterial(def, { vertexColors: true }), def.id);
  return group;
}

// ---- Sustancia blanca ------------------------------------------------------------

function buildWhiteMatter(def) {
  const group = new THREE.Group();
  const material = createMaterial(def);
  const geometry = createDeformedEllipsoid(
    BRAIN_RADII.map((r) => r * 0.88), 32,
    (d) => brainRadial(d, 0.6),
    { post: makeBrainPost(1, 1) },
  );
  addMesh(group, geometry, material, def.id);

  // Cuerpo calloso: banda de fibras que conecta ambos hemisferios.
  addTube(group, createMaterial(def), def.id, [
    [0, 0.2, 0.58], [0, 0.4, 0.42], [0, 0.5, 0.05], [0, 0.42, -0.4], [0, 0.22, -0.6],
  ], 0.05, { scaleX: 3.4, structureId: 'corpusCallosum' });

  // Fórnix: tracto bilateral en forma de arco implicado en el circuito de memoria.
  addTube(group, createMaterial(def), def.id, [
    [-0.32, 0.12, 0.28], [-0.2, 0.28, 0.16], [0, 0.34, 0.04],
    [0.2, 0.28, 0.16], [0.32, 0.12, 0.28],
  ], 0.022, { structureId: 'fornix' });
  return group;
}

// ---- Estructuras profundas ----------------------------------------------------------

function buildDeepStructures(def) {
  const group = new THREE.Group();
  // Un material por estructura, para poder resaltarlas por separado.
  const materials = new Map();
  const materialFor = (id) => {
    if (!materials.has(id)) materials.set(id, createMaterial(def));
    return materials.get(id);
  };
  const ellipsoid = (id, radii, detail, position) =>
    addMesh(group, createDeformedEllipsoid(radii, detail), materialFor(id), def.id, position, [0, 0, 0], id);

  for (const side of [1, -1]) {
    ellipsoid('thalamus', [0.15, 0.14, 0.2], 14, [0.17 * side, 0.05, -0.05]);
    ellipsoid('putamen', [0.09, 0.16, 0.22], 14, [0.46 * side, 0.03, 0.15]);
    ellipsoid('globusPallidus', [0.06, 0.1, 0.14], 12, [0.34 * side, 0.02, 0.1]);
    ellipsoid('amygdala', [0.08, 0.08, 0.09], 10, [0.42 * side, -0.46, 0.28]);
    ellipsoid('hypothalamus', [0.08, 0.07, 0.11], 10, [0.13 * side, -0.23, 0.08]);
    ellipsoid('lateralVentricle', [0.08, 0.09, 0.28], 12, [0.27 * side, 0.12, 0.02]);

    // Núcleo caudado: forma de "C" que rodea al tálamo.
    addTube(group, materialFor('caudate'), def.id, [
      [0.2, 0.2, 0.42], [0.26, 0.32, 0.26], [0.3, 0.38, -0.02],
      [0.4, 0.3, -0.3], [0.5, 0.05, -0.42], [0.55, -0.2, -0.3],
    ], 0.055, { side, structureId: 'caudate' });

    // Hipocampo: tubo curvo dentro del lóbulo temporal.
    addTube(group, materialFor('hippocampus'), def.id, [
      [0.36, -0.36, -0.4], [0.47, -0.43, -0.16], [0.5, -0.47, 0.08], [0.44, -0.46, 0.24],
    ], 0.05, { side, structureId: 'hippocampus' });
  }
  ellipsoid('pinealGland', [0.045, 0.045, 0.055], 10, [0, -0.02, -0.32]);
  ellipsoid('thirdVentricle', [0.055, 0.1, 0.16], 12, [0, -0.02, -0.08]);
  return group;
}

// ---- Tronco encefálico y cerebelo -------------------------------------------------------

function buildBrainstemCerebellum(def) {
  const group = new THREE.Group();

  // Tronco encefálico: mesencéfalo, puente (abultado) y bulbo raquídeo.
  const profile = new THREE.SplineCurve([
    new THREE.Vector2(0.0, 0.3), new THREE.Vector2(0.11, 0.26), new THREE.Vector2(0.13, 0.12),
    new THREE.Vector2(0.18, -0.08), new THREE.Vector2(0.17, -0.22), new THREE.Vector2(0.12, -0.38),
    new THREE.Vector2(0.095, -0.5), new THREE.Vector2(0.06, -0.58), new THREE.Vector2(0.0, -0.62),
  ]).getPoints(60).map((v) => new THREE.Vector2(Math.max(v.x, 0), v.y));
  const stem = new THREE.LatheGeometry(profile, 36);
  addMesh(group, stem, createMaterial(def), def.id, [0, -0.5, -0.12], [0.3, 0, 0], 'brainstem');

  // Cerebelo: dos hemisferios con folia fina y vermis central.
  const foliaPhase = (d) => Math.sin(54 * (d.y + 0.04 * d.z * d.z + 0.025 * d.x));
  for (const side of [-1, 1]) {
    const cerebellum = createDeformedEllipsoid(
      [0.31, 0.19, 0.31], 44,
      (d) => {
        const valley = smoothstep(0.3, 1, -foliaPhase(d));
        const medialNotch = gauss(d.x - side * 0.65, 0.25);
        const posteriorNotch = gauss(d.z + 0.75, 0.12);
        return 1 - 0.025 * valley - 0.04 * medialNotch - 0.05 * posteriorNotch;
      },
      {
        post: (p) => { if (p.y > 0) p.y *= 0.72; },
        shade: (d) => 1 - 0.34 * smoothstep(0.3, 1, -foliaPhase(d)),
      },
    );
    applyVertexShading(cerebellum, def.color);
    addMesh(group, cerebellum, createMaterial(def, { vertexColors: true }), def.id, [0.28 * side, -0.64, -0.64], [0, 0, 0], 'cerebellum');
  }
  const vermis = createDeformedEllipsoid([0.09, 0.16, 0.25], 18);
  addMesh(group, vermis, createMaterial(def), def.id, [0, -0.64, -0.64], [0, 0, 0], 'cerebellum');
  return group;
}

const BUILDERS = {
  cranium: buildCranium,
  meninges: buildMeninges,
  cortex: buildCortex,
  whiteMatter: buildWhiteMatter,
  deepStructures: buildDeepStructures,
  brainstemCerebellum: buildBrainstemCerebellum,
};

/** Construye el grupo 3D de una capa a partir de su definición de metadatos. */
export function createLayer(def) {
  const builder = BUILDERS[def.id];
  if (!builder) throw new Error(`No existe constructor para la capa "${def.id}"`);
  const group = builder(def);
  group.name = def.id;
  group.renderOrder = def.renderOrder;
  group.traverse((child) => { child.renderOrder = def.renderOrder; });
  return group;
}
