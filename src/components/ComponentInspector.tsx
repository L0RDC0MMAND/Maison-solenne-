import { useState } from 'react';
import { NIGERIA_GRID, formatCoordPair, type PowerLine, type SubstationNode } from '../data/nigeriaGrid';
import { NIGERIA_GRID_SCHEMA, traceConnectedPowerFlow } from '../data/gridSchema';
import {
  THRESHOLD_ALERT_PCT,
  THRESHOLD_ELEVATED_PCT,
  getAlertLevel,
  type GridTelemetrySnapshot,
} from '../data/telemetryEngine';
import {
  computeApparentMva,
  computeReactiveMvar,
  describeFacilityRoleBeginner,
  describeLoadNarrative,
  describeVoltageNarrative,
  estimateHomesPowered,
  friendlyTierName,
  type DetailMode,
} from '../data/detailMode';
import type { SelectedEquipmentAsset } from '../data/equipmentEducation';
import { Facility3DViewer } from './Facility3DViewer';
import { EquipmentBreakdownCard } from './EquipmentBreakdownCard';
import { CollapsibleSection } from './CollapsibleSection';

export interface ComponentInspectorProps {
  isOpen: boolean;
  selectedStation: SubstationNode | null;
  selectedLine: PowerLine | null;
  /** Optional telemetry snapshot — inspector operates fully from static GIS specs when omitted or null */
  telemetry?: GridTelemetrySnapshot | null;
  /** Explicit flag showing whether streaming telemetry is active */
  hasLiveTelemetry?: boolean;
  /** Detail level: simple narrative metrics vs. unfiltered engineering telemetry */
  detailMode?: DetailMode;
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
  'dist-vi-ekedc',
].filter((id) => Boolean(NIGERIA_GRID_SCHEMA.nodesById[id]));

const FEATURED_LINES = ['ln-egb-ikw', 'ln-knj-jeb', 'ln-jeb-osg'].filter((id) =>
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
  if (station.category === 'generation') {
    return station.isHydro ? 'GENCO · HYDRO PLANT' : 'GENCO · THERMAL PLANT';
  }
  if (station.voltageKv >= 330) return 'TCN · 330 kV HUB';
  if (station.voltageKv >= 132) return 'TCN · 132 kV SUB';
  return 'DISCO · 33/11 kV INJECTION';
}

/**
 * Computes facility-specific static & optional-live metric cards tailored
 * to GenCos, TCN transmission substations, and DisCo injection substations.
 */
function buildStationMetricCards(
  station: SubstationNode,
  busVoltageKv: number,
  frequencyHz: number,
  connectedCount: number,
  hasLive: boolean,
  loadPct: number | null
): Array<{ label: string; value: string; sub: string }> {
  const isGen = station.category === 'generation';
  const isInjection = station.category === 'distribution-33';
  const installedMw = station.installedCapacityMw;
  const availMw = station.availableCapacityMw;

  if (isGen) {
    const genCount = Math.max(1, station.generatorCount || 1);
    const stepUpRatio =
      station.voltageKv >= 330
        ? '16 → 330 kV (20.6×)'
        : station.voltageKv >= 132
          ? '11 → 132 kV (12.0×)'
          : '11 → 33 kV (3.0×)';
    const availPct =
      installedMw && availMw != null ? `${Math.round((availMw / installedMw) * 100)}% avail.` : 'Nameplate rating';
    return [
      {
        label: 'Installed Cap.',
        value: installedMw != null ? `${installedMw.toLocaleString()} MW` : '—',
        sub: `${genCount} turbine unit${genCount > 1 ? 's' : ''}`,
      },
      {
        label: 'Available Cap.',
        value: availMw != null ? `${availMw.toLocaleString()} MW` : '—',
        sub: availPct,
      },
      {
        label: 'Plant Type',
        value: station.isHydro ? 'Hydroelectric' : 'Gas / Thermal',
        sub: station.isHydro ? 'Black-start capable' : 'Baseload supply',
      },
      {
        label: 'Step-Up Ratio',
        value: stepUpRatio,
        sub: `${busVoltageKv.toFixed(1)} kV bus`,
      },
      {
        label: 'Grid Frequency',
        value: `${frequencyHz.toFixed(2)} Hz`,
        sub: hasLive ? 'Live sync' : 'Nominal 50 Hz',
      },
      {
        label: 'Evacuation Lines',
        value: `${connectedCount} corridor${connectedCount === 1 ? '' : 's'}`,
        sub: `${station.transformerCount > 0 ? station.transformerCount : genCount} GSU Tx`,
      },
    ];
  }

  if (isInjection) {
    const txCount = Math.max(1, station.transformerCount || 1);
    const estMva = txCount * 15;
    return [
      {
        label: 'Step-Down Ratio',
        value: '33 → 11 kV',
        sub: 'Street drop: 415/230 V',
      },
      {
        label: 'Transformer Bank',
        value: `${txCount} × 15 MVA`,
        sub: `~${estMva} MVA est. rating`,
      },
      {
        label: 'Bus Voltage',
        value: `${busVoltageKv.toFixed(1)} kV`,
        sub: hasLive ? 'Live reading' : 'Nominal 33.0 kV',
      },
      {
        label: 'DisCo Operator',
        value: station.operator.split(' ')[0] || station.operator,
        sub: 'Local distribution',
      },
      {
        label: 'Feeder Links',
        value: `${connectedCount} feeder${connectedCount === 1 ? '' : 's'}`,
        sub: 'Upstream 132/33 kV',
      },
      {
        label: 'Service Tier',
        value: 'Urban Pad',
        sub: loadPct != null ? `${loadPct}% load` : 'Static spec',
      },
    ];
  }

  // TCN Transmission Substation (330 kV / 132 kV)
  const is330 = station.voltageKv >= 330;
  const txCount = Math.max(1, station.transformerCount || (is330 ? 3 : 2));
  const unitMva = is330 ? 150 : 60;
  return [
    {
      label: 'Tx Ratio',
      value: is330 ? '330 / 132 kV' : '132 / 33 kV',
      sub: station.isScadaMaster ? 'NCC Control Master' : 'TCN switchyard',
    },
    {
      label: 'Transformer Bays',
      value: `${txCount} × ${unitMva} MVA`,
      sub: `~${(txCount * unitMva).toLocaleString()} MVA bank`,
    },
    {
      label: 'Bus Voltage',
      value: `${busVoltageKv.toFixed(1)} kV`,
      sub: hasLive ? 'Live reading' : `Nom. ${station.voltageKv} kV`,
    },
    {
      label: 'Frequency',
      value: `${frequencyHz.toFixed(2)} Hz`,
      sub: hasLive ? 'Live sync' : 'Nominal 50 Hz',
    },
    {
      label: 'Connected Lines',
      value: `${connectedCount} corridor${connectedCount === 1 ? '' : 's'}`,
      sub: station.operator,
    },
    {
      label: 'Est. Oil Temp',
      value: hasLive && loadPct != null ? `${(42 + loadPct * 0.37).toFixed(1)} °C` : 'Rated ≤85 °C',
      sub: hasLive ? 'Load-estimated' : 'Thermal ceiling',
    },
  ];
}

/**
 * Dedicated right-hand inspector rail displaying detailed GenCo, substation,
 * injection pad, and corridor metrics — functioning independently of live telemetry.
 */
export function ComponentInspector({
  isOpen,
  selectedStation,
  selectedLine,
  telemetry,
  hasLiveTelemetry = false,
  detailMode = 'beginner',
  onClose,
  onClearSelection,
  onSelectStationById,
  onSelectLineById,
  onZoomStation,
  onOpenCircuitTab,
  onOpenMathsTab,
}: ComponentInspectorProps) {
  const [selectedEquipmentState, setSelectedEquipmentState] = useState<{
    stationId: string;
    asset: SelectedEquipmentAsset;
  } | null>(null);

  if (!isOpen) return null;

  const activeEquipment =
    selectedStation && selectedEquipmentState?.stationId === selectedStation.id
      ? selectedEquipmentState.asset
      : null;

  const handleSelectEquipment = (asset: SelectedEquipmentAsset | null) => {
    if (!selectedStation || !asset) {
      setSelectedEquipmentState(null);
      return;
    }
    setSelectedEquipmentState({ stationId: selectedStation.id, asset });
    window.setTimeout(() => {
      document
        .getElementById('inspector-equipment-breakdown')
        ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 70);
  };

  const isTech = detailMode === 'technical';
  const stationLive = selectedStation && telemetry ? telemetry.stations[selectedStation.id] : null;
  const lineLive = selectedLine && telemetry ? telemetry.lines[selectedLine.id] : null;
  const showLiveBadge = Boolean(hasLiveTelemetry && (stationLive || lineLive));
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
          <span
            className="inspector-dot"
            style={{
              backgroundColor: showLiveBadge ? '#10b981' : '#38bdf8',
              boxShadow: showLiveBadge
                ? '0 0 8px rgba(16, 185, 129, 0.7)'
                : '0 0 8px rgba(56, 189, 248, 0.75)',
            }}
            aria-hidden="true"
          />
          <span>Component Inspector</span>
          <span className={`inspector-mode-pill mono ${isTech ? 'is-tech-mode' : 'is-beginner-mode'}`}>
            {isTech ? 'TECH' : 'SIMPLE'}
          </span>
          <span className={`inspector-mode-pill mono ${showLiveBadge ? 'is-live' : 'is-static'}`}>
            {showLiveBadge ? 'LIVE' : 'STATIC'}
          </span>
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
            <section className="domain-section is-learning" aria-label="Asset inspection guide">
              <div className="domain-section-head">
                <div className="domain-head-left">
                  <span className="domain-tag is-learning">Guide</span>
                  <span className="domain-section-title">Asset Inspection</span>
                </div>
              </div>
              <div className="domain-section-body">
                <p className="inspector-empty-title" style={{ marginTop: 0 }}>
                  No component selected
                </p>
                <p className="inspector-empty-sub">
                  Click any substation, GenCo, injection pad, or transmission corridor on the map to
                  inspect its detailed asset specs, 3D equipment, and topology — works with or without
                  live telemetry.
                </p>
              </div>
            </section>

            <section className="domain-section is-nav" aria-label="Quick inspect facilities">
              <div className="domain-section-head">
                <div className="domain-head-left">
                  <span className="domain-tag is-nav">Navigation</span>
                  <span className="domain-section-title">Quick Inspect · Facilities</span>
                </div>
                <span className="mono domain-meta-pill">{FEATURED_STATIONS.length}</span>
              </div>
              <div className="domain-section-body">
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
            </section>

            {FEATURED_LINES.length > 0 && (
              <section className="domain-section is-nav" aria-label="Quick inspect corridors">
                <div className="domain-section-head">
                  <div className="domain-head-left">
                    <span className="domain-tag is-nav">Navigation</span>
                    <span className="domain-section-title">Quick Inspect · Corridors</span>
                  </div>
                  <span className="mono domain-meta-pill">{FEATURED_LINES.length}</span>
                </div>
                <div className="domain-section-body">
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
              </section>
            )}
          </div>
        )}

        {/* === SELECTED SUBSTATION / GENCO / INJECTION PAD === */}
        {selectedStation && (() => {
          const hasStationData = Boolean(stationLive);
          const loadPct = stationLive ? stationLive.loadPct : null;
          const busVoltageKv =
            stationLive?.busVoltageKv ?? selectedStation.busVoltageKv ?? selectedStation.voltageKv;
          const frequencyHz = stationLive?.frequencyHz ?? selectedStation.frequencyHz ?? 50;
          const lvl = loadPct != null ? getAlertLevel(loadPct) : 'normal';
          const color = loadPct != null ? statusColor(loadPct) : '#38bdf8';
          const metricCards = buildStationMetricCards(
            selectedStation,
            busVoltageKv,
            frequencyHz,
            connectedLineIds.length,
            hasStationData,
            loadPct
          );
          const statusText = hasStationData
            ? lvl === 'alert'
              ? 'ALERT ≥85%'
              : lvl === 'elevated'
                ? 'ELEVATED'
                : 'NORMAL'
            : selectedStation.status.toUpperCase();

          return (
            <div className="inspector-content">
              {/* 1. Asset Identity & 3D Equipment (Learning) */}
              <section className="domain-section is-learning" aria-label="Facility identity and 3D model">
                <div className="domain-section-head">
                  <div className="domain-head-left">
                    <span className="domain-tag is-learning">Asset</span>
                    <span className="domain-section-title">Identity &amp; 3D Model</span>
                  </div>
                  <span className="mono kv-pill" data-kv={selectedStation.voltageKv}>
                    {selectedStation.voltageKv} kV
                  </span>
                </div>
                <div className="domain-section-body">
                  <div className="inspector-hero" style={{ paddingBottom: 8 }}>
                    <div className="inspector-badges">
                      <span className="inspector-tier-badge">
                        {tierBadgeLabel(selectedStation)}
                      </span>
                      <span className={`status-tag status-${stationLive?.status ?? selectedStation.status}`}>
                        {statusText}
                      </span>
                    </div>
                    <h2 className="inspector-name">{selectedStation.name}</h2>
                    <p className="inspector-sub">
                      <span className="mono">{selectedStation.code}</span> · {selectedStation.state} ·{' '}
                      {selectedStation.operator}
                    </p>
                  </div>

                  {/* Interactive 3D Miniature Asset Viewer (works with or without live telemetry) */}
                  <Facility3DViewer
                    key={selectedStation.id}
                    station={selectedStation}
                    live={stationLive}
                    detailMode={detailMode}
                    selectedAssetId={activeEquipment?.id ?? null}
                    onSelectEquipment={handleSelectEquipment}
                  />
                </div>
              </section>

              {/* Selected 3D Switchyard Hardware Educational Breakdown */}
              {activeEquipment && (
                <EquipmentBreakdownCard
                  asset={activeEquipment}
                  station={selectedStation}
                  live={stationLive}
                  detailMode={detailMode}
                  onDismiss={() => setSelectedEquipmentState(null)}
                />
              )}

              {/* 2. Narrative Summary / Collapsible Unfiltered Engineering Telemetry */}
              {!isTech ? (
                <section
                  className="domain-section is-learning"
                  aria-label="Plain-English facility overview"
                >
                  <div className="domain-section-head">
                    <div className="domain-head-left">
                      <span className="domain-tag is-learning">Summary</span>
                      <span className="domain-section-title">Plain-English Overview</span>
                    </div>
                  </div>
                  <div className="domain-section-body">
                    <p className="role-narrative-box">
                      {describeFacilityRoleBeginner(selectedStation)}
                    </p>

                    {stationLive && loadPct != null && (
                      <div className="load-gauge-card">
                        <div className="load-gauge-head">
                          <span>Station Effort</span>
                          <span className="mono" style={{ color, fontWeight: 700 }}>
                            {describeLoadNarrative(loadPct).label} — {loadPct}% used ·{' '}
                            {estimateHomesPowered(stationLive.loadMw)}
                          </span>
                        </div>
                        <div className="threshold-bar-track">
                          <div
                            className="threshold-bar-fill"
                            style={{
                              width: `${Math.min(100, Math.max(3, loadPct))}%`,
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
                      </div>
                    )}

                    <CollapsibleSection
                      id="inspector-beginner-specs"
                      title="Facility Specs &amp; Details"
                      domain="learning"
                      nested
                      summary={`${selectedStation.voltageKv} kV · ${connectedLineIds.length} links`}
                      summaryTone="static"
                    >
                      <div className="inspector-spec-grid">
                        <div className="panel-kpi-card">
                          <span className="kpi-label">What It Is</span>
                          <span className="kpi-value">
                            {friendlyTierName(selectedStation.voltageKv, selectedStation.category)}
                          </span>
                          <span className="kpi-sub">
                            {selectedStation.isHydro
                              ? 'Clean water power'
                              : selectedStation.category === 'generation'
                                ? 'Natural gas / steam'
                                : 'Grid junction'}
                          </span>
                        </div>
                        <div className="panel-kpi-card">
                          <span className="kpi-label">Power Scale</span>
                          <span className="kpi-value mono">
                            {selectedStation.installedCapacityMw
                              ? estimateHomesPowered(selectedStation.installedCapacityMw)
                              : stationLive
                                ? estimateHomesPowered(stationLive.loadMw)
                                : friendlyTierName(selectedStation.voltageKv)}
                          </span>
                          <span className="kpi-sub">
                            {selectedStation.installedCapacityMw
                              ? `${selectedStation.installedCapacityMw} MW max capacity`
                              : 'Regional transfer capacity'}
                          </span>
                        </div>
                        <div className="panel-kpi-card">
                          <span className="kpi-label">Line Pressure</span>
                          <span className="kpi-value">
                            {describeVoltageNarrative(busVoltageKv, selectedStation.voltageKv).label}
                          </span>
                          <span className="kpi-sub">{selectedStation.voltageKv} kV tier</span>
                        </div>
                        <div className="panel-kpi-card">
                          <span className="kpi-label">Grid Links</span>
                          <span className="kpi-value mono">
                            {connectedLineIds.length} power line{connectedLineIds.length === 1 ? '' : 's'}
                          </span>
                          <span className="kpi-sub">In {selectedStation.state}</span>
                        </div>
                      </div>

                      <div className="subsection-divider">
                        <dl className="inspector-dl">
                          <div>
                            <dt>State</dt>
                            <dd>{selectedStation.state}</dd>
                          </div>
                          <div>
                            <dt>Managed By</dt>
                            <dd>{selectedStation.operator}</dd>
                          </div>
                        </dl>
                      </div>
                    </CollapsibleSection>
                  </div>
                </section>
              ) : (
                <CollapsibleSection
                  id="inspector-tech-telemetry"
                  tag="Telemetry"
                  title="Unfiltered Engineering Specs"
                  domain="telemetry"
                  summary={
                    showLiveBadge && loadPct != null
                      ? `LIVE · ${loadPct}%`
                      : hasStationData
                        ? 'BASELINE'
                        : `STATIC · ${selectedStation.voltageKv}kV`
                  }
                  summaryTone={showLiveBadge ? (lvl === 'alert' ? 'warn' : 'live') : 'static'}
                >
                  {/* Compact SCADA RTU & Telemetry Source Row */}
                  <div className="inspector-rtu-row">
                    <div>
                      <span className="kpi-label">Data Source</span>
                      <strong className="mono" style={{ color: hasStationData ? '#6ee7b7' : '#7dd3fc' }}>
                        {showLiveBadge ? 'Live Feed' : hasStationData ? 'Baseline Snapshot' : 'Static GIS Specs'}
                      </strong>
                    </div>
                    <div>
                      <span className="kpi-label">SCADA RTU / ASDU</span>
                      <strong className="mono">
                        {selectedStation.asdu ||
                          `RTU-${selectedStation.code.split('-')[0]}-${selectedStation.voltageKv}`}
                      </strong>
                    </div>
                  </div>

                  {/* Load Capacity Gauge (only shows active load bar when telemetry exists) */}
                  {stationLive && loadPct != null && (
                    <div className="load-gauge-card">
                      <div className="load-gauge-head">
                        <span>Active / Apparent Load</span>
                        <span className="mono" style={{ color, fontWeight: 700 }}>
                          {stationLive.loadMw.toFixed(1)} MW · {computeApparentMva(stationLive.loadMw).toFixed(1)} MVA ({loadPct}%)
                        </span>
                      </div>
                      <div className="threshold-bar-track">
                        <div
                          className="threshold-bar-fill"
                          style={{
                            width: `${Math.min(100, Math.max(3, loadPct))}%`,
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
                  )}

                  {/* 8 Unfiltered Engineering Cards */}
                  <div className="inspector-spec-grid">
                    {metricCards.map((card) => (
                      <div key={card.label} className="panel-kpi-card">
                        <span className="kpi-label">{card.label}</span>
                        <span className="kpi-value mono">{card.value}</span>
                        <span className="kpi-sub">{card.sub}</span>
                      </div>
                    ))}
                    <div className="panel-kpi-card">
                      <span className="kpi-label">Per-Unit Bus V</span>
                      <span className="kpi-value mono">
                        {(busVoltageKv / selectedStation.voltageKv).toFixed(3)} p.u.
                      </span>
                      <span className="kpi-sub">
                        ΔV {describeVoltageNarrative(busVoltageKv, selectedStation.voltageKv).deltaKv}
                      </span>
                    </div>
                    <div className="panel-kpi-card">
                      <span className="kpi-label">Reactive / Apparent</span>
                      <span className="kpi-value mono">
                        {stationLive
                          ? `${computeReactiveMvar(stationLive.loadMw).toFixed(1)} MVAr`
                          : '—'}
                      </span>
                      <span className="kpi-sub">
                        {stationLive
                          ? `${computeApparentMva(stationLive.loadMw).toFixed(1)} MVA @ 0.92pf`
                          : 'cos φ = 0.92 lag'}
                      </span>
                    </div>
                  </div>

                  {/* Nested SCADA Classification & Coordinates */}
                  <CollapsibleSection
                    id="inspector-scada-meta"
                    title="Location &amp; SCADA Classification"
                    domain="controls"
                    nested
                    summary={`${selectedStation.code} · ${selectedStation.state}`}
                    summaryTone="neutral"
                  >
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
                        <dt>Sub-Type</dt>
                        <dd className="mono">{selectedStation.subType || selectedStation.category}</dd>
                      </div>
                      <div>
                        <dt>ASDU Address</dt>
                        <dd className="mono">{selectedStation.asdu || 'UNASSIGNED'}</dd>
                      </div>
                      <div>
                        <dt>Nominal Tier</dt>
                        <dd className="mono">{selectedStation.voltageKv} kV AC · 50 Hz</dd>
                      </div>
                    </dl>
                  </CollapsibleSection>
                </CollapsibleSection>
              )}

              {/* 3. Connected Topology (Collapsible) + Primary Quick Actions */}
              <CollapsibleSection
                id="inspector-station-topology"
                tag="Topology"
                title="Connected Lines &amp; Hops"
                domain="nav"
                summary={`${connectedLineIds.length} lines`}
              >
                {traced && (
                  <>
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
                      <div className="trace-group">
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
                      <div className="inspector-line-list" style={{ marginTop: 2 }}>
                        {connectedLineIds.slice(0, 6).map((lid) => {
                          const ln = NIGERIA_GRID.powerLines.find((l) => l.id === lid);
                          const lLive = telemetry?.lines[lid];
                          if (!ln) return null;
                          const lp = lLive?.loadingPct ?? ln.loadingPct;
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
                                style={{ color: lp != null ? statusColor(lp) : '#7dd3fc' }}
                              >
                                {ln.voltageKv}kV{lp != null ? ` · ${lp}%` : ''}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </CollapsibleSection>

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

        {/* === SELECTED TRANSMISSION LINE (works with or without live telemetry) === */}
        {!selectedStation && selectedLine && (() => {
          const flowMw = lineLive?.flowMw ?? selectedLine.flowMw;
          const currentA = lineLive?.currentA ?? selectedLine.currentA;
          const loadingPct = lineLive?.loadingPct ?? selectedLine.loadingPct;
          const lossesMw = lineLive?.lossesMw ?? selectedLine.lossesMw;
          const status = lineLive?.status ?? selectedLine.status;
          const lvl = loadingPct != null ? getAlertLevel(loadingPct) : 'normal';
          const color = loadingPct != null ? statusColor(loadingPct) : '#38bdf8';
          const ratingMw =
            selectedLine.thermalRatingMw ??
            Math.round(selectedLine.voltageKv * 3.4 * Math.max(1, selectedLine.circuits));
          const hasFlowPair = flowMw != null && lossesMw != null && flowMw > 0;
          const deliveredMw = hasFlowPair ? Math.max(0, flowMw - lossesMw) : null;
          const effPct =
            hasFlowPair && deliveredMw != null ? (deliveredMw / flowMw) * 100 : null;
          const lossShare = effPct != null ? Math.max(0, 100 - effPct) : 0;
          const edge = NIGERIA_GRID_SCHEMA.edgesById[selectedLine.id];

          return (
            <div className="inspector-content">
              {/* 1. Corridor Overview (Asset / Learning) */}
              <section className="domain-section is-learning" aria-label="Corridor identity">
                <div className="domain-section-head">
                  <div className="domain-head-left">
                    <span className="domain-tag is-learning">Asset</span>
                    <span className="domain-section-title">Corridor Identity</span>
                  </div>
                  <span className="mono kv-pill" data-kv={selectedLine.voltageKv}>
                    {selectedLine.voltageKv} kV
                  </span>
                </div>
                <div className="domain-section-body">
                  <div className="inspector-hero" style={{ paddingBottom: 0, borderBottom: 'none' }}>
                    <div className="inspector-badges">
                      <span className="inspector-tier-badge">
                        {selectedLine.circuits > 1 ? 'DOUBLE CIRCUIT' : 'SINGLE CIRCUIT'}
                      </span>
                      <span className={`status-tag status-${status}`}>
                        {loadingPct != null
                          ? lvl === 'alert'
                            ? 'ALERT ≥85%'
                            : lvl === 'elevated'
                              ? 'ELEVATED'
                              : 'NORMAL'
                          : status.toUpperCase()}
                      </span>
                    </div>
                    <h2 className="inspector-name">{selectedLine.name}</h2>
                    <p className="inspector-sub">
                      <span className="mono">{selectedLine.scadaTag || selectedLine.id}</span> ·{' '}
                      {selectedLine.fromName} → {selectedLine.toName}
                    </p>
                  </div>
                </div>
              </section>

              {/* 2. Corridor Telemetry & Specs (adapts to Beginner vs Technical mode) */}
              <section
                className={`domain-section ${isTech ? 'is-telemetry' : 'is-learning'}`}
                aria-label={isTech ? 'Unfiltered corridor telemetry' : 'How this power line works'}
              >
                <div className="domain-section-head">
                  <div className="domain-head-left">
                    <span className={`domain-tag ${isTech ? 'is-telemetry' : 'is-learning'}`}>
                      {isTech ? 'Telemetry' : 'Summary'}
                    </span>
                    <span className="domain-section-title">
                      {isTech ? 'Unfiltered Corridor Telemetry' : 'How This Power Line Works'}
                    </span>
                  </div>
                  {isTech && (
                    <span className={`inspector-mode-pill mono ${showLiveBadge ? 'is-live' : 'is-static'}`}>
                      {showLiveBadge ? 'LIVE' : lineLive ? 'BASELINE' : 'STATIC'}
                    </span>
                  )}
                </div>
                <div className="domain-section-body">
                  {!isTech && (
                    <p className="role-narrative-box">
                      Carries electricity from {selectedLine.fromName} to {selectedLine.toName}
                      {selectedLine.lengthKm ? ` across ${selectedLine.lengthKm} km` : ''} on the{' '}
                      {friendlyTierName(selectedLine.voltageKv)} network.
                    </p>
                  )}

                  {/* Thermal Loading Gauge / Cable Effort (when loading data exists) */}
                  {loadingPct != null && (
                    <div className="load-gauge-card">
                      <div className="load-gauge-head">
                        <span>{isTech ? 'Thermal Loading' : 'Cable Effort'}</span>
                        <span className="mono" style={{ color, fontWeight: 700 }}>
                          {isTech
                            ? `${loadingPct}%${flowMw != null ? ` (${flowMw.toFixed(1)} MW)` : ''}`
                            : `${describeLoadNarrative(loadingPct).label} · ${loadingPct}%`}
                        </span>
                      </div>
                      <div className="threshold-bar-track">
                        <div
                          className="threshold-bar-fill"
                          style={{
                            width: `${Math.min(100, Math.max(3, loadingPct))}%`,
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
                        {isTech ? (
                          <>
                            <span>0%</span>
                            <span className="lbl-elev">75% Warn</span>
                            <span className="lbl-alert">85% Alert</span>
                            <span>100%</span>
                          </>
                        ) : (
                          <>
                            <span>0% Easy</span>
                            <span className="lbl-elev">75% Busy</span>
                            <span className="lbl-alert">85% Hot</span>
                            <span>100% Max</span>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Delivery vs. Loss Split Bar (when flow & loss exist) */}
                  {effPct != null && deliveredMw != null && lossesMw != null && (
                    <div className="efficiency-block" style={{ marginTop: 0 }}>
                      <div className="load-gauge-head">
                        <span>{isTech ? 'Delivery vs. I²R Loss' : 'Useful Power vs. Heat Lost'}</span>
                        <span className="mono" style={{ color: '#6ee7b7', fontWeight: 600 }}>
                          {effPct.toFixed(1)}% {isTech ? 'eff.' : 'reaches destination'}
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
                          <i className="legend-dot is-del" />{' '}
                          {isTech
                            ? `${deliveredMw.toFixed(1)} MW delivered`
                            : estimateHomesPowered(deliveredMw)}
                        </span>
                        <span>
                          <i className="legend-dot is-loss" />{' '}
                          {isTech
                            ? `${lossesMw.toFixed(2)} MW loss`
                            : `${lossShare.toFixed(1)}% heat lost`}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Corridor Detailed Specs Grid (Collapsible Data Stream) */}
                  <CollapsibleSection
                    id="inspector-line-specs"
                    tag={isTech ? 'Telemetry' : 'Details'}
                    title={isTech ? 'Unfiltered Line Specs' : 'Corridor Details'}
                    domain={isTech ? 'telemetry' : 'learning'}
                    nested
                    summary={
                      flowMw != null
                        ? `${Math.round(flowMw)} MW${currentA != null && isTech ? ` · ${currentA} A` : ''}`
                        : `${selectedLine.voltageKv} kV`
                    }
                    summaryTone={showLiveBadge ? (lvl === 'alert' ? 'warn' : 'live') : 'static'}
                  >
                    {!isTech ? (
                      <div className="inspector-spec-grid">
                        <div className="panel-kpi-card">
                          <span className="kpi-label">Homes Supplied</span>
                          <span className="kpi-value mono">
                            {flowMw != null ? estimateHomesPowered(flowMw) : '—'}
                          </span>
                          <span className="kpi-sub">Active power carried</span>
                        </div>
                        <div className="panel-kpi-card">
                          <span className="kpi-label">Route Distance</span>
                          <span className="kpi-value mono">
                            {selectedLine.lengthKm != null
                              ? `${selectedLine.lengthKm} km`
                              : 'Regional span'}
                          </span>
                          <span className="kpi-sub">
                            {selectedLine.circuits > 1 ? 'Twin parallel lines' : 'Single overhead line'}
                          </span>
                        </div>
                        <div className="panel-kpi-card">
                          <span className="kpi-label">Highway Tier</span>
                          <span className="kpi-value">{friendlyTierName(selectedLine.voltageKv)}</span>
                          <span className="kpi-sub">{selectedLine.voltageKv} kV voltage level</span>
                        </div>
                        <div className="panel-kpi-card">
                          <span className="kpi-label">Wire Condition</span>
                          <span className="kpi-value">
                            {loadingPct != null ? describeLoadNarrative(loadingPct).label : 'Normal'}
                          </span>
                          <span className="kpi-sub">
                            {lossesMw != null
                              ? `${lossesMw.toFixed(1)} MW lost as heat`
                              : 'Within safe limits'}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="inspector-spec-grid">
                        <div className="panel-kpi-card">
                          <span className="kpi-label">Active Flow (P)</span>
                          <span className="kpi-value mono">
                            {flowMw != null ? `${flowMw.toFixed(1)} MW` : '—'}
                          </span>
                          <span className="kpi-sub">
                            {lineLive
                              ? `Dir: ${lineLive.direction > 0 ? '+1 Fwd' : '-1 Rev'}`
                              : 'Static corridor spec'}
                          </span>
                        </div>
                        <div className="panel-kpi-card">
                          <span className="kpi-label">Apparent / Reactive</span>
                          <span className="kpi-value mono">
                            {flowMw != null ? `${computeApparentMva(flowMw).toFixed(1)} MVA` : '—'}
                          </span>
                          <span className="kpi-sub">
                            {flowMw != null
                              ? `Q ${computeReactiveMvar(flowMw).toFixed(1)} MVAr`
                              : 'cos φ = 0.92'}
                          </span>
                        </div>
                        <div className="panel-kpi-card">
                          <span className="kpi-label">RMS Current (I)</span>
                          <span className="kpi-value mono">
                            {currentA != null ? `${currentA.toLocaleString()} A` : '—'}
                          </span>
                          <span className="kpi-sub">I = P / (√3·V·0.92)</span>
                        </div>
                        <div className="panel-kpi-card">
                          <span className="kpi-label">Thermal Rating</span>
                          <span className="kpi-value mono">{ratingMw.toLocaleString()} MW</span>
                          <span className="kpi-sub">Ampacity ceiling</span>
                        </div>
                        <div className="panel-kpi-card">
                          <span className="kpi-label">I²R Thermal Loss</span>
                          <span className="kpi-value mono">
                            {lossesMw != null ? `${lossesMw.toFixed(2)} MW` : '—'}
                          </span>
                          <span className="kpi-sub">
                            {lossesMw != null && selectedLine.lengthKm
                              ? `${((lossesMw * 1000) / Math.max(1, selectedLine.lengthKm)).toFixed(1)} kW/km`
                              : 'Series R loss'}
                          </span>
                        </div>
                        <div className="panel-kpi-card">
                          <span className="kpi-label">Corridor Geometry</span>
                          <span className="kpi-value mono">
                            {selectedLine.lengthKm != null ? `${selectedLine.lengthKm} km` : '—'}
                          </span>
                          <span className="kpi-sub">
                            {selectedLine.circuits} cct · {selectedLine.coordinates.length} GIS pts
                          </span>
                        </div>
                        <div className="panel-kpi-card">
                          <span className="kpi-label">Conductor Bundle</span>
                          <span className="kpi-value mono">{selectedLine.conductor || 'ACSR'}</span>
                          <span className="kpi-sub">Overhead EHV/HV</span>
                        </div>
                        <div className="panel-kpi-card">
                          <span className="kpi-label">SCADA Line Tag</span>
                          <span className="kpi-value mono">{selectedLine.scadaTag || selectedLine.id}</span>
                          <span className="kpi-sub">{selectedLine.operator || 'TCN'}</span>
                        </div>
                      </div>
                    )}
                  </CollapsibleSection>
                </div>
              </section>

              {/* 3. Connected Endpoints (Collapsible) + Actions */}
              {edge && (
                <CollapsibleSection
                  id="inspector-line-endpoints"
                  tag="Topology"
                  title="Endpoint Substations"
                  domain="nav"
                  summary="2 nodes"
                >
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
                          <span className="mono quick-dir">{idx === 0 ? 'FROM' : 'TO'}</span>
                          <span className="quick-name">{st.name}</span>
                          <span className="mono quick-code">{st.code}</span>
                        </button>
                      );
                    })}
                  </div>
                </CollapsibleSection>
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
