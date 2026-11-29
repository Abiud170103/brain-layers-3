/**
 * Panel de planos de corte: activar, mover e invertir el lado de cada plano anatómico.
 * @param {HTMLElement} container
 * @param {import('../clipping/ClippingManager.js').ClippingManager} clipping
 */
export function createClipPanel(container, clipping) {
  container.replaceChildren();

  for (const definition of clipping.getDefinitions()) {
    const { id, label, hint, color } = definition;
    const row = document.createElement('div');
    row.className = 'clip-row';

    const header = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.setAttribute('aria-label', `Activar plano ${label.toLowerCase()}`);

    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = `#${color.toString(16).padStart(6, '0')}`;

    const small = document.createElement('small');
    small.textContent = hint;
    header.append(checkbox, swatch, document.createTextNode(`${label} `), small);

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '1';
    slider.step = '0.01';
    slider.value = String(clipping.getState(id).t);
    slider.disabled = true;
    slider.style.width = '100%';
    slider.setAttribute('aria-label', `Posición del plano ${label.toLowerCase()}`);

    const flip = document.createElement('button');
    flip.type = 'button';
    flip.textContent = 'Invertir lado';
    flip.disabled = true;

    checkbox.addEventListener('change', () => {
      clipping.setEnabled(id, checkbox.checked);
      slider.disabled = flip.disabled = !checkbox.checked;
    });
    slider.addEventListener('input', () => clipping.setPosition(id, Number(slider.value)));
    flip.addEventListener('click', () => clipping.setFlip(id, !clipping.getState(id).flip));

    row.append(header, slider, flip);
    container.appendChild(row);
  }
}
