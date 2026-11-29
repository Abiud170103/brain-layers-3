import { SceneManager } from './scene/SceneManager.js';
import { LayerManager } from './layers/LayerManager.js';
import { ClippingManager } from './clipping/ClippingManager.js';
import { Picker } from './picking/Picker.js';
import { createLayerPanel } from './ui/LayerPanel.js';
import { createClipPanel } from './ui/ClipPanel.js';
import { createInfoPanel } from './ui/InfoPanel.js';
import layerDefinitions from './data/layers.json';

const sceneManager = new SceneManager(document.getElementById('viewport'));
const layerManager = new LayerManager(sceneManager.scene, layerDefinitions);
const clipping = new ClippingManager(sceneManager.scene, layerManager);

// Estado de selección: { layerId, structureId } o null.
let selected = null;
let hovered = null;
const refreshHighlight = () => layerManager.setHighlight({ selected, hovered });
const sameTarget = (a, b) =>
  a === b || (a && b && a.layerId === b.layerId && (a.structureId ?? null) === (b.structureId ?? null));

const infoPanel = createInfoPanel(document.getElementById('info-panel'), {
  onClose: () => { selected = null; refreshHighlight(); },
});
const tooltip = document.getElementById('tooltip');

createLayerPanel(document.getElementById('layer-list'), layerManager, {
  onVisibilityChange: (layerId, visible) => {
    // Si se oculta la capa seleccionada, se limpia la selección.
    if (!visible && selected?.layerId === layerId) {
      selected = null;
      infoPanel.hide();
      refreshHighlight();
    }
  },
});
createClipPanel(document.getElementById('clip-list'), clipping);

new Picker({
  camera: sceneManager.camera,
  domElement: sceneManager.renderer.domElement,
  layerManager,
  clipping,
  onHover: (pick, event) => {
    const next = pick && { layerId: pick.layerId, structureId: pick.structureId };
    if (!sameTarget(next, hovered)) {
      hovered = next;
      refreshHighlight();
    }
    sceneManager.renderer.domElement.style.cursor = pick ? 'pointer' : '';
    if (pick) {
      tooltip.textContent = layerManager.getInfo(pick.layerId, pick.structureId).name;
      tooltip.style.left = `${event.clientX + 14}px`;
      tooltip.style.top = `${event.clientY + 14}px`;
      tooltip.hidden = false;
    } else {
      tooltip.hidden = true;
    }
  },
  onSelect: (pick) => {
    selected = pick && { layerId: pick.layerId, structureId: pick.structureId };
    if (selected) infoPanel.show(layerManager.getInfo(selected.layerId, selected.structureId));
    else infoPanel.hide();
    refreshHighlight();
  },
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && selected) {
    selected = null;
    infoPanel.hide();
    refreshHighlight();
  }
});

const fpsLabel = document.getElementById('fps');
sceneManager.start((fps) => {
  fpsLabel.textContent = `${fps.toFixed(0)} FPS`;
});
