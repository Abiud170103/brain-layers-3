# Cerebro 3D por capas

Modelo tridimensional interactivo por capas del cerebro humano para visualización anatómica mediante gráficos por computadora. Proyecto final de **Graficación por Computadora** (Semestre agosto–diciembre 2026).

> Propósito educativo y de divulgación. No tiene fines diagnósticos.

## Descripción general

Aplicación en tiempo real, ejecutable en el navegador, que presenta el cerebro humano dividido en capas anatómicas: cráneo, meninges, corteza cerebral, sustancia blanca, estructuras profundas, y tronco encefálico con cerebelo. El usuario puede mostrar u ocultar cada capa, ajustar su transparencia, recortar el modelo con los tres planos anatómicos (sagital, coronal y axial) para ver su interior, y seleccionar estructuras con el ratón para consultar su descripción y función.

### Estado actual

- [x] Escena base con cámara orbital, iluminación y sombreado de Phong
- [x] Geometría procedural por capa con cisuras principales, giros temporales y centrales, fisura longitudinal, cerebelo bilateral con vermis y estructuras profundas ampliadas
- [x] Visibilidad y opacidad por capa
- [x] Planos de corte sagital, coronal y axial (posición ajustable e invertibles)
- [x] Selección por rayos (con BVH), resaltado y panel de información
- [x] Pruebas automáticas de la lógica (`npm test`)
- [ ] Pruebas de rendimiento y usabilidad con usuarios
- [ ] Manual de usuario, presentación y video de demostración

## Tecnologías utilizadas

- JavaScript (ES modules)
- [Three.js](https://threejs.org) sobre WebGL
- [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) para acelerar el trazado de rayos
- [Vite](https://vitejs.dev) como servidor de desarrollo y empaquetador

## Integrantes

- Trejo Jiménez Abiud

Profesora: Rosaura Palma Orozco

## Instalación

Requisitos: [Node.js](https://nodejs.org) 18 o superior.

```bash
git clone <URL-del-repositorio>
cd brain-layers
npm install
```

## Ejecución

```bash
npm run dev
```

Abre en el navegador la dirección que indica la terminal (normalmente `http://localhost:5173`).

Para generar la versión de producción: `npm run build`.

Para ejecutar las pruebas de lógica: `npm test`.

## Controles

| Acción | Control |
| --- | --- |
| Rotar | Arrastrar con el botón izquierdo |
| Acercar / alejar | Rueda del ratón |
| Desplazar | Arrastrar con el botón derecho |
| Mostrar/ocultar capa | Casilla del panel de capas |
| Transparencia de capa | Deslizador del panel de capas |
| Activar un plano de corte | Casilla del panel de planos de corte |
| Mover el plano | Deslizador del plano |
| Cambiar la mitad que se retira | Botón "Invertir lado" |
| Ver el nombre de una estructura | Pasar el puntero sobre ella |
| Ver su descripción y función | Clic sobre ella (clic en el vacío o `Esc` para deseleccionar) |

Las capas casi transparentes (opacidad menor a 0.25, como el cráneo y las meninges por defecto) no bloquean la selección: el clic atraviesa hasta la estructura sólida que está debajo.

## Estructura del proyecto

```
src/
  main.js              Punto de entrada
  scene/SceneManager.js   Renderer, cámara, controles, luces, bucle de render
  layers/LayerFactory.js  Geometría procedural de cada capa
  layers/LayerManager.js  Visibilidad, opacidad, resaltado, recorte e información de capas
  clipping/ClippingManager.js  Planos de corte sagital, coronal y axial
  picking/Picker.js       Selección por rayos (hover y clic)
  picking/bvh.js          Aceleración del trazado de rayos con BVH
  data/layers.json        Metadatos de capas y estructuras (nombre, descripción, función, color)
  ui/LayerPanel.js        Panel de capas
  ui/ClipPanel.js         Panel de planos de corte
  ui/InfoPanel.js         Panel de información de la estructura seleccionada
  utils/noise.js          Ruido 3D para deformar mallas
tests/
  logic.test.mjs          Pruebas automáticas de selección, cortes y resaltado
docs/
  uso-de-ia.md            Registro del uso de herramientas de IA
```

## Evidencias visuales

Capturas de la versión actual (se irán reemplazando conforme avance el proyecto):

![Vista general con todas las capas](docs/img/vista-general.png)
![Corteza cerebral, vista lateral](docs/img/corteza-lateral.png)
![Corteza y cerebelo, vista posterior](docs/img/cerebelo-y-corteza.png)
![Estructuras profundas: tálamo, caudado, hipocampo y cuerpo calloso](docs/img/estructuras-profundas.png)
![Plano de corte sagital](docs/img/corte-sagital.png)
![Plano de corte axial](docs/img/corte-axial.png)
![Plano de corte coronal](docs/img/corte-coronal.png)
![Selección de la corteza con panel de información](docs/img/seleccion-corteza.png)
![Selección del tálamo entre las estructuras profundas](docs/img/seleccion-talamo.png)

## Uso de herramientas de IA

Consulta [`docs/uso-de-ia.md`](docs/uso-de-ia.md).
