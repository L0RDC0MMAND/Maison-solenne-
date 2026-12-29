import type { SubstationNode } from '../data/nigeriaGrid';
import type { AlertLevel } from '../data/telemetryEngine';

function glyphSvg(station: SubstationNode): string {
  if (station.isScadaMaster) {
    // Radio beacon / SCADA master star
    return `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.6" fill="currentColor"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4"/></svg>`;
  }
  if (station.category === 'generation' && station.isHydro) {
    // Hydroelectric water drop
    return `<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M12 2.5C12 2.5 5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.5 12 2.5Z"/></svg>`;
  }
  if (station.category === 'generation') {
    // Thermal / Gas generation bolt
    return `<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2"/></svg>`;
  }
  if (station.category === 'transmission-330') {
    // 330kV diamond bus
    return `<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.6"><polygon points="12 4 20 12 12 20 4 12"/></svg>`;
  }
  if (station.category === 'transmission-132') {
    // 132kV hexagon node
    return `<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.6"><polygon points="12 3 20 7.5 20 16.5 12 21 4 16.5 4 7.5"/></svg>`;
  }
  // 33/11kV distribution dot
  return `<svg viewBox="0 0 24 24" width="7" height="7" fill="currentColor"><circle cx="12" cy="12" r="7"/></svg>`;
}

export interface MarkerVisualUpdate {
  color: string;
  level: AlertLevel;
  isSelected: boolean;
  labelText: string;
}

export function createSubstationMarkerElement(station: SubstationNode): HTMLElement {
  const root = document.createElement('div');
  const sizeClass =
    station.category === 'generation' || station.isScadaMaster
      ? 'pin-lg'
      : station.category === 'transmission-330'
        ? 'pin-md'
        : station.category === 'transmission-132'
          ? 'pin-sm'
          : 'pin-xs';

  root.className = `geo-pin ${sizeClass} kv-${station.voltageKv}${station.isScadaMaster ? ' is-scada' : ''}`;
  root.dataset.stationId = station.id;
  root.setAttribute('role', 'button');
  root.setAttribute('tabindex', '0');
  root.setAttribute('aria-label', `${station.name} (${station.voltageKv} kV)`);

  // Ground anchor pulse ring (sits right on the exact lat/lon point)
  const pulse = document.createElement('span');
  pulse.className = 'geo-pin-pulse';
  root.appendChild(pulse);

  // Exact coordinate anchor dot at bottom-center
  const anchor = document.createElement('span');
  anchor.className = 'geo-pin-anchor';
  root.appendChild(anchor);

  // Teardrop marker body pointing straight down to exact coordinate
  const body = document.createElement('div');
  body.className = 'geo-pin-body';
  body.innerHTML = `<span class="geo-pin-glyph">${glyphSvg(station)}</span>`;
  root.appendChild(body);

  // Optional floating callout tag beside/under marker
  const label = document.createElement('div');
  label.className = 'geo-pin-label';
  root.appendChild(label);

  return root;
}

export function updateSubstationMarkerElement(
  el: HTMLElement,
  { color, level, isSelected, labelText }: MarkerVisualUpdate
): void {
  el.style.setProperty('--pin-color', color);
  el.classList.toggle('is-selected', isSelected);
  el.classList.toggle('level-normal', level === 'normal');
  el.classList.toggle('level-elevated', level === 'elevated');
  el.classList.toggle('level-alert', level === 'alert');

  const label = el.querySelector('.geo-pin-label') as HTMLElement | null;
  if (label) {
    if (labelText && !isSelected) {
      label.textContent = labelText;
      label.style.display = 'block';
    } else {
      label.style.display = 'none';
    }
  }
}
