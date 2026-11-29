/**
 * Panel lateral con una casilla de visibilidad y un control de opacidad por capa.
 * @param {HTMLElement} container
 * @param {import('../layers/LayerManager.js').LayerManager} layerManager
 * @param {{onVisibilityChange?: (layerId: string, visible: boolean) => void}} [options]
 */
export function createLayerPanel(container, layerManager, { onVisibilityChange } = {}) {
  container.replaceChildren();

  for (const def of layerManager.getDefinitions()) {
    const row = document.createElement('div');

    const label = document.createElement('label');
    label.title = def.description;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = layerManager.isVisible(def.id);
    checkbox.addEventListener('change', () => {
      layerManager.setVisible(def.id, checkbox.checked);
      onVisibilityChange?.(def.id, checkbox.checked);
    });

    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = def.color;

    label.append(checkbox, swatch, document.createTextNode(def.name));

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0.05';
    slider.max = '1';
    slider.step = '0.05';
    slider.value = String(layerManager.getOpacity(def.id));
    slider.style.width = '100%';
    slider.setAttribute('aria-label', `Opacidad de ${def.name}`);
    slider.addEventListener('input', () => layerManager.setOpacity(def.id, Number(slider.value)));

    row.append(label, slider);
    container.appendChild(row);
  }
}
