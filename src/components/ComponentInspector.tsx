import { NIGERIA_GRID, formatCoordPair, type PowerLine, type SubstationNode } from '../data/nigeriaGrid';
import { NIGERIA_GRID_SCHEMA, traceConnectedPowerFlow } from '../data/gridSchema';
import {
  THRESHOLD_ALERT_PCT,
  THRESHOLD_ELEVATED_PCT,
  getAlertLevel,
  type GridTelemetrySnapshot,
} from '../data/telemetryEngine';
import { Facility3DViewer } from './Facility3DViewer';

export interface ComponentInspectorProps {
  isOpen: boolean;
  selectedStation: SubstationNode | null;
  selectedLine: PowerLine | null;
  telemetry: GridTelemetrySnapshot;
  onClose: () => void;
  onClearSelection: () => void;
  onSelectStationById: (id: string, focus?: boolean) => void;
  onSelectLineById: (id: string) => void;
  onZoomStation: (station: SubstationNode) => void;
  onOpenCircuitTab: () => void;
  onOpenMathsTab: () => void;
}

const FEATURED_STATIONS = [
  'gen-kainji',
  'gen-egbin',
  'ts-ikeja-west',
  'ts-osogbo',
  'ts-maiduguri',
].filter((id) => Boolean(NIGERIA_GRID_SCHEMA.nodesById[id]));

const FEATURED_LINES = ['ln-egb-ikw', 'ln-knj-jba', 'ln-osg-ikw'].filter((id) =>
  NIGERIA_GRID.powerLines.some((l) => l.id === id)
);

function statusColor(pct: number): string {
  const lvl = getAlertLevel(pct);
  if (lvl === 'alert') return '#ef4444';
  if (lvl === 'elevated') return '#fbbf24';
  return '#10b981';
}

function tierBadgeLabel(station: SubstationNode): string {
  if (station.isScadaMaster) return 'NCC · SCADA MASTER';
  if (station.category === 'generation') return 'GENCO · POWER PLANT';
  if (station.voltageKv >= 330) return 'TCN · 330 kV HUB';
  if (station.voltageKv >= 132) return 'TCN · 132 kV SUB';
  return 'DISCO · 33 kV INJECTION';
}

/**
 * Dedicated right-hand inspector rail displaying live telemetry,
 * specifications, geolocation, and topology for the selected grid component.
 */
export function ComponentInspector({
  isOpen,
  selectedStation,
  selectedLine,
  telemetry,
  onClose,
  onClearSelection,
  onSelectStationById,
  onSelectLineById,
  onZoomStation,
  onOpenCircuitTab,
  onOpenMathsTab,
}: ComponentInspectorProps) {
  if (!isOpen) return null;

  const stationLive = selectedStation ? telemetry.stations[selectedStation.id] : null;
  const lineLive = selectedLine ? telemetry.lines[selectedLine.id] : null;
  const traced = selectedStation ? traceConnectedPowerFlow(selectedStation.id, 1) : null;
  const stationNode = selectedStation
    ? NIGERIA_GRID_SCHEMA.nodesById[selectedStation.id]
    : undefined;

  const connectedLineIds = stationNode
    ? Array.from(new Set([...stationNode.incomingEdgeIds, ...stationNode.outgoingEdgeIds]))
    : [];

  return (
    <aside
      id="component-inspector-panel"
      className="component-inspector"
      aria-label="Component Inspector"
    >
      <header className="inspector-header">
        <div className="inspector-header-title">
          <span className="inspector-dot" aria-hidden="true" />
          <span>Component Inspector</span>
        </div>
        <button
          id="close-inspector-btn"
          type="button"
          className="icon-close-btn"
          aria-label="Close inspector panel"
          onClick={onClose}
        >
          ×
        </button>
      </header>

      <div className="inspector-body">
        {/* === EMPTY STATE === */}
        {!selectedStation && !selectedLine && (
          <div className="inspector-empty">
            <p className="inspector-empty-title">No component selected</p>
            <p className="inspector-empty-sub">
              Click any 3D substation marker or transmission corridor on the map to inspect its
              live telemetry, equipment, and connected paths.
            </p>

            <div className="inspector-section">
              <div className="section-label">Quick inspect · Substations</div>
              <div className="inspector-chip-list">
                {FEATURED_STATIONS.map((id) => {
                  const st = NIGERIA_GRID.substations.find((s) => s.id === id);
                  if (!st) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="inspector-quick-btn"
                      onClick={() => onSelectStationById(id, true)}
                    >
                      <span className="mono kv-pill" data-kv={st.voltageKv}>
                        {st.voltageKv}kV
                      </span>
                      <span className="quick-name">{st.name}</span>
                      <span className="mono quick-code">{st.code}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {FEATURED_LINES.length > 0 && (
              <div className="inspector-section">
                <div className="section-label">Quick inspect · Corridors</div>
                <div className="inspector-chip-list">
                  {FEATURED_LINES.map((id) => {
                    const line = NIGERIA_GRID.powerLines.find((l) => l.id === id);
                    if (!line) return null;
                    return (
                      <button
                        key={id}
                        type="button"
                        className="inspector-quick-btn"
                        onClick={() => onSelectLineById(id)}
                      >
                        <span className="mono kv-pill" data-kv={line.voltageKv}>
                          {line.voltageKv}kV
                        </span>
                        <span className="quick-name">
                          {line.fromName} → {line.toName}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* === SELECTED SUBSTATION / GENERATOR === */}
        {selectedStation && stationLive && (() => {
          const lvl = getAlertLevel(stationLive.loadPct);
          const color = statusColor(stationLive.loadPct);
          return (
            <div className="inspector-content">
              <div className="inspector-hero">
                <div className="inspector-badges">
                  <span className="mono kv-pill" data-kv={selectedStation.voltageKv}>
                    {selectedStation.voltageKv} kV
                  </span>
                  <span className="inspector-tier-badge">
                    {tierBadgeLabel(selectedStation)}
                  </span>
                  <span className={`status-tag status-${stationLive.status}`}>
                    {lvl === 'alert' ? 'ALERT ≥85%' : lvl === 'elevated' ? 'ELEVATED' : 'NORMAL'}
                  </span>
                </div>
                <h2 className="inspector-name">{selectedStation.name}</h2>
                <p className="inspector-sub">
                  <span className="mono">{selectedStation.code}</span> · {selectedStation.state} ·{' '}
                  {selectedStation.operator}
                </p>
              </div>

              {/* Interactive 3D Miniature Asset Viewer */}
              <Facility3DViewer
                key={selectedStation.id}
                station={selectedStation}
                live={stationLive}
              />

              {/* Compact SCADA RTU & Peak Oil Temp readouts */}
              <div className="inspector-rtu-row">
                <div>
                  <span className="kpi-label">Est. Oil Temp</span>
                  <strong className="mono">
                    {(42 + stationLive.loadPct * 0.37).toFixed(1)} °C
                  </strong>
                </div>
                <div>
                  <span className="kpi-label">SCADA RTU</span>
                  <strong className="mono">
                    {selectedStation.asdu || `RTU-${selectedStation.code.split('-')[0]}-${selectedStation.voltageKv}`}
                  </strong>
                </div>
              </div>

              {/* Live Load Capacity Gauge */}
              <div className="load-gauge-card">
                <div className="load-gauge-head">
                  <span>Live Load Capacity</span>
                  <span className="mono" style={{ color, fontWeight: 700 }}>
                    {stationLive.loadMw.toFixed(1)} MW ({stationLive.loadPct}%)
                  </span>
                </div>
                <div className="threshold-bar-track">
                  <div
                    className="threshold-bar-fill"
                    style={{
                      width: `${Math.min(100, Math.max(3, stationLive.loadPct))}%`,
                      backgroundColor: color,
                    }}
                  />
                  <span
                    className="threshold-tick is-elevated"
                    style={{ left: `${THRESHOLD_ELEVATED_PCT}%` }}
                  />
                  <span
                    className="threshold-tick is-alert"
                    style={{ left: `${THRESHOLD_ALERT_PCT}%` }}
                  />
                </div>
                <div className="threshold-scale-labels mono">
                  <span>0%</span>
                  <span className="lbl-elev">75% Warn</span>
                  <span className="lbl-alert">85% Alert</span>
                  <span>100%</span>
                </div>
              </div>

              {/* Key Electrical & Asset Specifications */}
              <div className="inspector-spec-grid">
                <div className="panel-kpi-card">
                  <span className="kpi-label">Bus Voltage</span>
                  <span className="kpi-value mono">
                    {stationLive.busVoltageKv.toFixed(1)} kV
                  </span>
                  <span className="kpi-sub">Nom. {selectedStation.voltageKv} kV</span>
                </div>
                <div className="panel-kpi-card">
                  <span className="kpi-label">Frequency</span>
                  <span className="kpi-value mono">
                    {stationLive.frequencyHz.toFixed(2)} Hz
                  </span>
                  <span className="kpi-sub">Sync 50.00 Hz</span>
                </div>
                <div className="panel-kpi-card">
                  <span className="kpi-label">Installed Cap.</span>
                  <span className="kpi-value mono">
                    {selectedStation.installedCapacityMw != null
                      ? `${selectedStation.installedCapacityMw} MW`
                      : '—'}
                  </span>
                  <span className="kpi-sub">Rated nameplate</span>
                </div>
                <div className="panel-kpi-card">
                  <span className="kpi-label">Equipment</span>
                  <span className="kpi-value mono">
                    {selectedStation.transformerCount > 0
                      ? `${selectedStation.transformerCount} Tx`
                      : '—'}
                  </span>
                  <span className="kpi-sub">
                    {selectedStation.generatorCount > 0
                      ? `${selectedStation.generatorCount} generators`
                      : 'Switchyard'}
                  </span>
                </div>
              </div>

              {/* Geolocation Details */}
              <div className="inspector-section">
                <div className="section-label">Location &amp; Operator</div>
                <dl className="inspector-dl">
                  <div>
                    <dt>WGS84 Coords</dt>
                    <dd className="mono">{formatCoordPair(selectedStation.coordinates)}</dd>
                  </div>
                  <div>
                    <dt>State / Region</dt>
                    <dd>{selectedStation.state}</dd>
                  </div>
                  <div>
                    <dt>Operator</dt>
                    <dd>{selectedStation.operator}</dd>
                  </div>
                  <div>
                    <dt>Category</dt>
                    <dd className="mono">{selectedStation.category}</dd>
                  </div>
                </dl>
              </div>

              {/* Connected Upstream / Downstream Topology */}
              {traced && (
                <div className="inspector-section">
                  <div className="section-label">
                    Connected Topology ({connectedLineIds.length} lines)
                  </div>

                  {traced.upstreamNodes.length > 0 && (
                    <div className="trace-group">
                      <span className="trace-heading">
                        Upstream ({traced.upstreamNodes.length})
                      </span>
                      <div className="comp-examples">
                        {traced.upstreamNodes.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            className="comp-link-chip"
                            onClick={() => onSelectStationById(n.id, true)}
                          >
                            ← {n.code}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {traced.downstreamNodes.length > 0 && (
                    <div className="trace-group" style={{ marginTop: 8 }}>
                      <span className="trace-heading">
                        Downstream ({traced.downstreamNodes.length})
                      </span>
                      <div className="comp-examples">
                        {traced.downstreamNodes.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            className="comp-link-chip"
                            onClick={() => onSelectStationById(n.id, true)}
                          >
                            → {n.code}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {connectedLineIds.length > 0 && (
                    <div className="inspector-line-list">
                      {connectedLineIds.slice(0, 6).map((lid) => {
                        const ln = NIGERIA_GRID.powerLines.find((l) => l.id === lid);
                        const lLive = telemetry.lines[lid];
                        if (!ln) return null;
                        const lp = lLive?.loadingPct ?? 0;
                        return (
                          <button
                            key={lid}
                            type="button"
                            className="inspector-line-row"
                            onClick={() => onSelectLineById(lid)}
                          >
                            <span className="line-row-name">
                              {ln.fromName} → {ln.toName}
                            </span>
                            <span
                              className="mono line-row-load"
                              style={{ color: statusColor(lp) }}
                            >
                              {ln.voltageKv}kV · {lp}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="inspector-actions">
                <button
                  type="button"
                  className="chip-btn is-active"
                  onClick={() => onZoomStation(selectedStation)}
                >
                  Fly To
                </button>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={onOpenCircuitTab}
                >
                  Schema
                </button>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={onClearSelection}
                >
                  Clear
                </button>
              </div>
            </div>
          );
        })()}

        {/* === SELECTED TRANSMISSION LINE === */}
        {!selectedStation && selectedLine && lineLive && (() => {
          const lvl = getAlertLevel(lineLive.loadingPct);
          const color = statusColor(lineLive.loadingPct);
          const ratingMw =
            selectedLine.thermalRatingMw ??
            Math.round(selectedLine.voltageKv * 3.4 * Math.max(1, selectedLine.circuits));
          const deliveredMw = Math.max(0, lineLive.flowMw - lineLive.lossesMw);
          const effPct = lineLive.flowMw > 0 ? (deliveredMw / lineLive.flowMw) * 100 : 100;
          const lossShare = Math.max(0, 100 - effPct);
          const edge = NIGERIA_GRID_SCHEMA.edgesById[selectedLine.id];

          return (
            <div className="inspector-content">
              <div className="inspector-hero">
                <div className="inspector-badges">
                  <span className="mono kv-pill" data-kv={selectedLine.voltageKv}>
                    {selectedLine.voltageKv} kV
                  </span>
                  <span className="inspector-tier-badge">
                    {selectedLine.circuits > 1 ? 'DOUBLE CIRCUIT' : 'SINGLE CIRCUIT'}
                  </span>
                  <span className={`status-tag status-${lineLive.status}`}>
                    {lvl === 'alert' ? 'ALERT ≥85%' : lvl === 'elevated' ? 'ELEVATED' : 'NORMAL'}
                  </span>
                </div>
                <h2 className="inspector-name">{selectedLine.name}</h2>
                <p className="inspector-sub">
                  <span className="mono">{selectedLine.scadaTag || selectedLine.id}</span> ·{' '}
                  {selectedLine.fromName} → {selectedLine.toName}
                </p>
              </div>

              {/* Thermal Loading Gauge */}
              <div className="load-gauge-card">
                <div className="load-gauge-head">
                  <span>Thermal Loading</span>
                  <span className="mono" style={{ color, fontWeight: 700 }}>
                    {lineLive.loadingPct}% ({lineLive.flowMw.toFixed(1)} MW)
                  </span>
                </div>
                <div className="threshold-bar-track">
                  <div
                    className="threshold-bar-fill"
                    style={{
                      width: `${Math.min(100, Math.max(3, lineLive.loadingPct))}%`,
                      backgroundColor: color,
                    }}
                  />
                  <span
                    className="threshold-tick is-elevated"
                    style={{ left: `${THRESHOLD_ELEVATED_PCT}%` }}
                  />
                  <span
                    className="threshold-tick is-alert"
                    style={{ left: `${THRESHOLD_ALERT_PCT}%` }}
                  />
                </div>
                <div className="threshold-scale-labels mono">
                  <span>0%</span>
                  <span className="lbl-elev">75% Warn</span>
                  <span className="lbl-alert">85% Alert</span>
                  <span>100%</span>
                </div>
              </div>

              {/* Delivery vs. Loss Split Bar */}
              <div className="efficiency-block" style={{ marginTop: 0 }}>
                <div className="load-gauge-head">
                  <span>Delivery vs. I²R Loss</span>
                  <span className="mono" style={{ color: '#6ee7b7', fontWeight: 600 }}>
                    {effPct.toFixed(1)}% eff.
                  </span>
                </div>
                <div className="split-bar-track">
                  <div className="split-bar-delivered" style={{ width: `${effPct}%` }} />
                  <div
                    className="split-bar-loss"
                    style={{ width: `${Math.max(lossShare > 0 ? 2 : 0, lossShare)}%` }}
                  />
                </div>
                <div className="split-bar-legend mono">
                  <span>
                    <i className="legend-dot is-del" /> {deliveredMw.toFixed(1)} MW delivered
                  </span>
                  <span>
                    <i className="legend-dot is-loss" /> {lineLive.lossesMw.toFixed(2)} MW loss
                  </span>
                </div>
              </div>

              {/* Corridor Electrical Specs */}
              <div className="inspector-spec-grid">
                <div className="panel-kpi-card">
                  <span className="kpi-label">Live Flow</span>
                  <span className="kpi-value mono">{lineLive.flowMw.toFixed(1)} MW</span>
                  <span className="kpi-sub">
                    {lineLive.direction > 0 ? 'Forward →' : 'Reverse ←'}
                  </span>
                </div>
                <div className="panel-kpi-card">
                  <span className="kpi-label">Line Current</span>
                  <span className="kpi-value mono">
                    {lineLive.currentA.toLocaleString()} A
                  </span>
                  <span className="kpi-sub">Estimated RMS</span>
                </div>
                <div className="panel-kpi-card">
                  <span className="kpi-label">Rated Capacity</span>
                  <span className="kpi-value mono">{ratingMw.toLocaleString()} MW</span>
                  <span className="kpi-sub">Thermal limit</span>
                </div>
                <div className="panel-kpi-card">
                  <span className="kpi-label">Corridor Length</span>
                  <span className="kpi-value mono">
                    {selectedLine.lengthKm != null
                      ? `${selectedLine.lengthKm} km`
                      : '—'}
                  </span>
                  <span className="kpi-sub">
                    {selectedLine.circuits} circuit{selectedLine.circuits > 1 ? 's' : ''}
                  </span>
                </div>
              </div>

              {/* Clickable Endpoint Substations */}
              {edge && (
                <div className="inspector-section">
                  <div className="section-label">Connected Substations</div>
                  <div className="inspector-chip-list">
                    {[edge.fromNodeId, edge.toNodeId].map((nid, idx) => {
                      const st = NIGERIA_GRID.substations.find((s) => s.id === nid);
                      if (!st) return null;
                      return (
                        <button
                          key={`${nid}-${idx}`}
                          type="button"
                          className="inspector-quick-btn"
                          onClick={() => onSelectStationById(nid, true)}
                        >
                          <span className="mono quick-dir">
                            {idx === 0 ? 'FROM' : 'TO'}
                          </span>
                          <span className="quick-name">{st.name}</span>
                          <span className="mono quick-code">{st.code}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="inspector-actions">
                <button
                  type="button"
                  className="chip-btn is-active"
                  onClick={onOpenMathsTab}
                >
                  Open Maths
                </button>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={onClearSelection}
                >
                  Clear
                </button>
              </div>
            </div>
          );
        })()}
      </div>
    </aside>
  );
}
