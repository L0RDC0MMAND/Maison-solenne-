import { type CSSProperties } from 'react';
import { DISCO_PROFILES } from '../data/discoProfiles';
import type { VoltageKv } from '../data/nigeriaGrid';

export type ToastTone = 'on' | 'off' | 'info' | 'loading';

export interface ToastItem {
  id: number;
  label: string;
  detail?: string;
  tone: ToastTone;
}

export interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

/**
 * Non-blocking toast notification stack confirming layer toggles,
 * isolation presets, basemap switches, and telemetry state changes.
 */
export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      id="map-toast-stack"
      className="toast-stack"
      role="status"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast-item tone-${toast.tone}`}
        >
          <span className="toast-indicator" aria-hidden="true">
            {toast.tone === 'loading' ? (
              <span className="inline-spinner is-amber" />
            ) : toast.tone === 'on' ? (
              '●'
            ) : toast.tone === 'off' ? (
              '○'
            ) : (
              'i'
            )}
          </span>
          <div className="toast-copy">
            <span className="toast-label">{toast.label}</span>
            {toast.detail && (
              <span className="toast-detail mono">{toast.detail}</span>
            )}
          </div>
          <button
            type="button"
            className="toast-dismiss"
            aria-label={`Dismiss notification: ${toast.label}`}
            onClick={() => onDismiss(toast.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

export interface UnifiedMapLegendProps {
  visibleVoltages: Record<VoltageKv, boolean>;
  lineCounts: Record<VoltageKv, number>;
  showTowers: boolean;
  showPulses: boolean;
  showDiscos: boolean;
  showStateLabels: boolean;
  isLightBasemap: boolean;
  isOpen: boolean;
  pendingKeys: Set<string>;
  recentKey: string | null;
  activeDiscoSelectedId: string | null;
  activeDiscoHoveredId: string | null;
  onToggleOpen: () => void;
  onToggleVoltage?: (kv: VoltageKv) => void;
  onToggleTowers?: () => void;
  onToggleDiscos?: () => void;
  onTogglePulses?: () => void;
  onHoverDisco: (id: string | null) => void;
  onSelectDisco: (id: string) => void;
}

/**
 * Dynamic, collapsible map legend mirroring every active transmission tier,
 * overlay state, and DisCo zone color swatch in real time.
 */
export function UnifiedMapLegend({
  visibleVoltages,
  lineCounts,
  showTowers,
  showPulses,
  showDiscos,
  showStateLabels,
  isLightBasemap,
  isOpen,
  pendingKeys,
  recentKey,
  activeDiscoSelectedId,
  activeDiscoHoveredId,
  onToggleOpen,
  onToggleVoltage,
  onToggleTowers,
  onToggleDiscos,
  onTogglePulses,
  onHoverDisco,
  onSelectDisco,
}: UnifiedMapLegendProps) {
  const activeCount =
    (visibleVoltages[330] ? 1 : 0) +
    (visibleVoltages[132] ? 1 : 0) +
    (visibleVoltages[33] ? 1 : 0) +
    (showTowers ? 1 : 0) +
    (showPulses ? 1 : 0) +
    (showDiscos ? 1 : 0) +
    (showStateLabels ? 1 : 0);

  const isBusy = pendingKeys.size > 0;
  const voltageRows: Array<{ kv: VoltageKv; label: string; color: string }> = [
    {
      kv: 330,
      label: '330 kV',
      color: isLightBasemap ? '#dc2626' : '#f59e0b',
    },
    {
      kv: 132,
      label: '132 kV',
      color: isLightBasemap ? '#2563eb' : '#38bdf8',
    },
    {
      kv: 33,
      label: '33 kV',
      color: isLightBasemap ? '#059669' : '#94a3b8',
    },
  ];

  return (
    <aside
      id="map-disco-legend"
      className={`map-disco-legend map-unified-legend ${isOpen ? 'is-open' : 'is-collapsed'} ${recentKey ? 'has-recent-update' : ''}`}
      aria-label="Live map layer legend"
    >
      <button
        type="button"
        className="mdl-header mono"
        aria-expanded={isOpen}
        onClick={onToggleOpen}
        title="Expand or collapse live map legend"
      >
        <span className="mdl-header-title">
          {isBusy && <span className="inline-spinner is-cyan" aria-hidden="true" />}
          <span>Legend · {activeCount}/7 on</span>
        </span>
        <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span>
      </button>

      {isOpen && (
        <div className="uml-body">
          <div className="uml-section-label mono">Lines</div>
          <div className="uml-rows">
            {voltageRows.map((row) => {
              const isOn = visibleVoltages[row.kv];
              const key = `kv-${row.kv}`;
              const isPending = pendingKeys.has(key);
              const isFlashing = recentKey === key;
              return (
                <button
                  key={row.kv}
                  type="button"
                  id={`legend-row-${row.kv}kv`}
                  className={`uml-row ${isOn ? 'is-on' : 'is-off'} ${isFlashing ? 'is-flash' : ''}`}
                  aria-pressed={isOn}
                  aria-busy={isPending}
                  onClick={() => onToggleVoltage?.(row.kv)}
                  title={`Toggle ${row.label} lines (${lineCounts[row.kv]} corridors)`}
                >
                  <span
                    className={`uml-line-swatch is-kv-${row.kv}`}
                    style={{ '--swatch-color': row.color } as CSSProperties}
                    aria-hidden="true"
                  />
                  <span className="uml-row-name">{row.label}</span>
                  <span className="uml-row-count mono">{lineCounts[row.kv]}</span>
                  <span className={`uml-status-pill mono ${isOn ? 'is-on' : 'is-off'}`}>
                    {isPending ? <span className="inline-spinner" aria-hidden="true" /> : isOn ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="uml-section-label mono">Overlays</div>
          <div className="uml-overlay-grid">
            <button
              type="button"
              id="legend-row-towers"
              className={`uml-ov-chip mono ${showTowers ? 'is-on' : 'is-off'} ${recentKey === 'towers' ? 'is-flash' : ''}`}
              aria-pressed={showTowers}
              aria-busy={pendingKeys.has('towers')}
              onClick={() => onToggleTowers?.()}
              title="Toggle transmission tower pylons"
            >
              {pendingKeys.has('towers') ? (
                <span className="inline-spinner" aria-hidden="true" />
              ) : (
                <span className="uml-ov-dot" aria-hidden="true" />
              )}
              <span>Towers</span>
            </button>
            <button
              type="button"
              id="legend-row-pulses"
              className={`uml-ov-chip mono ${showPulses ? 'is-on' : 'is-off'} ${recentKey === 'pulses' ? 'is-flash' : ''}`}
              aria-pressed={showPulses}
              aria-busy={pendingKeys.has('pulses')}
              onClick={() => onTogglePulses?.()}
              title="Toggle live power-flow pulses"
            >
              {pendingKeys.has('pulses') ? (
                <span className="inline-spinner" aria-hidden="true" />
              ) : (
                <span className="uml-ov-dot is-pulse" aria-hidden="true" />
              )}
              <span>Pulses</span>
            </button>
            <button
              type="button"
              id="legend-row-discos"
              className={`uml-ov-chip mono ${showDiscos ? 'is-on' : 'is-off'} ${recentKey === 'discos' ? 'is-flash' : ''}`}
              aria-pressed={showDiscos}
              aria-busy={pendingKeys.has('discos')}
              onClick={() => onToggleDiscos?.()}
              title="Toggle 11 DisCo franchise zones"
            >
              {pendingKeys.has('discos') ? (
                <span className="inline-spinner" aria-hidden="true" />
              ) : (
                <span className="uml-ov-dot is-disco" aria-hidden="true" />
              )}
              <span>DisCos</span>
            </button>
            <span
              id="legend-row-states"
              className={`uml-ov-chip mono is-static ${showStateLabels ? 'is-on' : 'is-off'} ${recentKey === 'states' ? 'is-flash' : ''}`}
              title={`State labels are currently ${showStateLabels ? 'visible' : 'hidden'}`}
            >
              <span className="uml-ov-dot is-state" aria-hidden="true" />
              <span>States</span>
            </span>
          </div>

          {showDiscos && (
            <>
              <div className="uml-section-label mono">DisCo Zones (11)</div>
              <div className="mdl-grid uml-disco-grid">
                {DISCO_PROFILES.map((p) => {
                  const isSelected = activeDiscoSelectedId === p.id;
                  const isHovered = activeDiscoHoveredId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`mdl-chip mono ${isSelected ? 'is-selected' : ''} ${isHovered ? 'is-hovered' : ''}`}
                      style={{ '--disco-swatch': p.color } as CSSProperties}
                      aria-pressed={isSelected}
                      onMouseEnter={() => onHoverDisco(p.id)}
                      onMouseLeave={() => onHoverDisco(null)}
                      onClick={() => onSelectDisco(p.id)}
                      title={`${p.name} — ${p.coveredStates.join(', ')}`}
                    >
                      <i className="mdl-dot" aria-hidden="true" />
                      <span>{p.shortName}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
