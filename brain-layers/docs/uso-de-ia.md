# Uso de herramientas de IA

Registro para la sección "Uso de Herramientas de IA" del documento técnico (exigida por la rúbrica). Mantenlo actualizado conforme avance el proyecto y **completa las columnas de contribución propia**: la rúbrica evalúa que puedas explicar y justificar cada componente.

| Fecha | Herramienta | Propósito | Componentes | Revisión y contribución propia del equipo |
| --- | --- | --- | --- | --- |
| 2026-11-18 | Claude (Anthropic) | Generación inicial de estructura del repositorio y escena base | `SceneManager`, `LayerFactory`, `LayerManager`, `LayerPanel`, `noise.js`, README | _Completar: qué revisaste, qué modificaste, qué decisiones tomaste_ |
| 2026-11-20 | Claude (Anthropic) | Refinamiento de la forma del cerebro (lóbulos, cisuras, surcos, sombreado por vértice) | `LayerFactory.js`, `layers.json` | _Completar: qué parámetros ajustaste y por qué_ |
| 2026-11-22 | Claude (Anthropic) | Anatomía más cercana: surco central, polo temporal, patrón de surcos por suma de ondas, cerebelo, tronco, cuerpo calloso, caudado e hipocampo | `LayerFactory.js`, `layers.json` | _Completar: qué parámetros ajustaste y por qué_ |
| 2026-11-22 | Claude (Anthropic) | Planos de corte, selección por rayos con BVH, resaltado, paneles de interfaz y pruebas automáticas | `ClippingManager`, `Picker`, `bvh.js`, `LayerManager`, `ClipPanel`, `InfoPanel`, `main.js`, `tests/logic.test.mjs`, textos de `layers.json` | _Completar: qué revisaste, qué modificaste; verifica el contenido anatómico de `layers.json` con tu bibliografía_ |

## Recursos de terceros

| Recurso | Uso | Licencia / fuente |
| --- | --- | --- |
| Three.js | Biblioteca de gráficos 3D sobre WebGL | MIT — https://threejs.org |
| three-mesh-bvh | Jerarquía de volúmenes envolventes (BVH) para acelerar el trazado de rayos | MIT — https://github.com/gkjohnson/three-mesh-bvh |
| Vite | Servidor de desarrollo y empaquetado | MIT — https://vitejs.dev |

No se utilizan modelos, texturas ni conjuntos de datos externos: la geometría se genera proceduralmente en `src/layers/LayerFactory.js`.

## Guía para la defensa técnica

Antes de cada commit, asegúrate de poder explicar:
- Cómo se transforma una icosfera en una elipsoide y cómo se deforma con ruido (`createDeformedEllipsoid`).
- Por qué las capas translúcidas usan `depthWrite: false` y `renderOrder` de adentro hacia afuera (mezcla alfa), y por qué con un corte activo se activa `depthWrite` y se dibujan ambas caras (`DoubleSide`).
- Cómo funcionan la cámara en perspectiva, las matrices de modelo/vista/proyección y el modelo de iluminación de Phong en Three.js.
- Cómo funciona un plano de corte: ecuación `normal·p + constante ≥ 0`, qué lado se conserva y cómo el *clipping* se aplica por fragmento en el sombreador (`localClippingEnabled`).
- Cómo se lanza un rayo desde la cámara: coordenadas de pantalla → NDC → rayo en el espacio del mundo (inversa de proyección y vista), y por qué se descartan las intersecciones en la parte recortada.
- Qué es un BVH y por qué reduce la intersección rayo–malla de O(n) a aproximadamente O(log n).
- Qué hace `emissive` en el modelo de Phong y cómo se usa para resaltar estructuras.
