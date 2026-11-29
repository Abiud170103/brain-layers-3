/**
 * Panel de información de la estructura seleccionada.
 * @param {HTMLElement} container  Elemento (inicialmente oculto) que aloja el panel.
 * @param {{onClose?: () => void}} [options]
 * @returns {{show: (info: object) => void, hide: () => void}}
 */
export function createInfoPanel(container, { onClose } = {}) {
  const hide = () => {
    container.hidden = true;
    container.replaceChildren();
  };

  const field = (title, text) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'info-field';
    const heading = document.createElement('h3');
    heading.textContent = title;
    const body = document.createElement('p');
    body.textContent = text;
    wrapper.append(heading, body);
    return wrapper;
  };

  const show = (info) => {
    container.replaceChildren();

    const header = document.createElement('div');
    header.className = 'info-header';
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = info.color;
    const title = document.createElement('h2');
    title.textContent = info.name;
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Cerrar panel de información');
    close.addEventListener('click', () => { hide(); onClose?.(); });
    header.append(swatch, title, close);
    container.appendChild(header);

    if (info.name !== info.layerName) {
      const layer = document.createElement('p');
      layer.className = 'info-layer';
      layer.textContent = `Capa: ${info.layerName}`;
      container.appendChild(layer);
    }
    container.appendChild(field('Descripción', info.description));
    if (info.function) container.appendChild(field('Función', info.function));
    container.hidden = false;
  };

  hide();
  return { show, hide };
}
