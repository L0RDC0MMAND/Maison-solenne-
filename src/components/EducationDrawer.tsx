import { useState } from 'react';
import {
  NIGERIA_GRID_SCHEMA,
  traceConnectedPowerFlow,
  type GridNodeSchema,
} from '../data/gridSchema';
import {
  NIGERIA_GRID,
  formatCoordPair,
  type PowerLine,
  type SubstationNode,
  type VoltageKv,
} from '../data/nigeriaGrid';
import type { GridLesson } from '../data/gridLessons';
import type { GridTelemetrySnapshot, TelemetryScenario } from '../data/telemetryEngine';
import type { AnnotationMode } from './SubstationModel';

export type DrawerTab = 'overview' | 'components' | 'circuit' | 'maths';

export interface EducationDrawerProps {
  lesson: GridLesson;
  telemetry: GridTelemetrySnapshot;
  isPlaying: boolean;
  simSpeed: number;
  scenario: TelemetryScenario;
  visibleVoltages: Record<VoltageKv, boolean>;
  showDiscos: boolean;
  showTowers: boolean;
  showPulses: boolean;
  showStateLabels: boolean;
  annotationMode: AnnotationMode;
  outlineThickness: number;
  bands: number;
  lightAngleDeg: number;
  hatching: boolean;
  autoRotate: boolean;
  selectedStation: SubstationNode | null;
  selectedLine: PowerLine | null;
  onTogglePlaying: () => void;
  onCycleSpeed: () => void;
  onScenarioChange: (sc: TelemetryScenario) => void;
  onToggleVoltage: (kv: VoltageKv) => void;
  onToggleDiscos: () => void;
  onToggleTowers: () => void;
  onTogglePulses: () => void;
  onToggleStateLabels: () => void;
  onAnnotationModeChange: (mode: AnnotationMode) => void;
  onOutlineChange: (val: number) => void;
  onBandsChange: (val: number) => void;
  onLightAngleChange: (val: number) => void;
  onToggleHatching: () => void;
  onToggleRotate: () => void;
  onResetView: () => void;
  onSelectStationById: (id: string, focus?: boolean) => void;
  onSelectLineById: (id: string) => void;
  onClearSelection: () => void;
  activeTab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
  onPrevLesson: () => void;
  onNextLesson: () => void;
  canGoPrev: boolean;
  canGoNext: boolean;
  progressLabel: string;
}

const COMPONENT_CATALOG = [
  {
    id: 'comp-hydro',
    title: 'Hydroelectric Dam',
    badge: 'GEN · HYDRO',
    swatch: '#6c919e',
    description:
      'Stepped concrete dam wall with spillway and intake towers. Converts River Niger and Kaduna head pressure into synchronous 50 Hz generation.',
    examples: ['gen-kainji', 'gen-jebba', 'gen-shiroro'],
  },
  {
    id: 'comp-thermal',
    title: 'Gas / Thermal Plant',
    badge: 'GEN · GAS/STEAM',
    swatch: '#c46845',
    description:
      'Turbine hall with twin exhaust stacks and step-up transformer yard. Supplies Nigeria’s primary baseload across Lagos and the Niger Delta.',
    examples: ['gen-egbin', 'gen-afam', 'gen-delta'],
  },
  {
    id: 'comp-330',
    title: '330 kV Transmission Hub',
    badge: 'TCN · 330/132 kV',
    swatch: '#b85636',
    description:
      'Steel H-frame gantry switchyard with auto-transformers and ceramic bushings. Links regional corridors at high voltage to slash I²R losses.',
    examples: ['ts-ikeja-west', 'ts-osogbo', 'ts-katampe'],
  },
  {
    id: 'comp-132',
    title: '132 kV Sub-Transmission',
    badge: 'TCN · 132/33 kV',
    swatch: '#4e6f7a',
    description:
      'Compact twin-bay switchyard stepping 330 kV backbone power down to regional sub-transmission loops serving cities and industrial estates.',
    examples: ['ts-apapa-132', 'ts-akure-132'].filter((id) => NIGERIA_GRID_SCHEMA.nodesById[id]),
  },
  {
    id: 'comp-33',
    title: '33/11 kV Injection Sub',
    badge: 'DISCO · FEEDER',
    swatch: '#8d7d63',
    description:
      'Urban pad-mounted transformer and feeder cabinet operated by the 11 DisCos for final distribution toward street transformers and homes.',
    examples: NIGERIA_GRID.substations
      .filter((s) => s.category === 'distribution-33')
      .slice(0, 2)
      .map((s) => s.id),
  },
];

export function EducationDrawer({
  lesson,
  telemetry,
  isPlaying,
  simSpeed,
  scenario,
  visibleVoltages,
  showDiscos,
  showTowers,
  showPulses,
  showStateLabels,
  annotationMode,
  outlineThickness,
  bands,
  lightAngleDeg,
  hatching,
  autoRotate,
  selectedStation,
  selectedLine,
  onTogglePlaying,
  onCycleSpeed,
  onScenarioChange,
  onToggleVoltage,
  onToggleDiscos,
  onToggleTowers,
  onTogglePulses,
  onToggleStateLabels,
  onAnnotationModeChange,
  onOutlineChange,
  onBandsChange,
  onLightAngleChange,
  onToggleHatching,
  onToggleRotate,
  onResetView,
  onSelectStationById,
  onSelectLineById,
  onClearSelection,
  activeTab,
  onTabChange,
  onPrevLesson,
  onNextLesson,
  canGoPrev,
  canGoNext,
  progressLabel,
}: EducationDrawerProps) {
  const [showInkSettings, setShowInkSettings] = useState(false);

  const totalAlerts = telemetry.warningStations + telemetry.warningLines;
  const liveStation = selectedStation ? telemetry.stations[selectedStation.id] : null;
  const liveLine = selectedLine ? telemetry.lines[selectedLine.id] : null;

  // Trace schema hops around selected node (or Egbin by default for Maths/Circuit)
  const tracedNodeId = selectedStation?.id ?? 'ts-ikeja-west';
  const tracedSubgraph = traceConnectedPowerFlow(tracedNodeId, 1);
  const tracedNode: GridNodeSchema | undefined = NIGERIA_GRID_SCHEMA.nodesById[tracedNodeId];

  // Live worked example line for the Maths tab
  const mathLine =
    selectedLine ??
    NIGERIA_GRID.powerLines.find((l) => l.id === 'ln-egb-ikw') ??
    NIGERIA_GRID.powerLines[0];
  const mathLineLive = mathLine ? telemetry.lines[mathLine.id] : null;
  const mathRating =
    mathLine?.thermalRatingMw ?? (mathLine ? mathLine.voltageKv * 3.4 : 1120);

  return (
    <aside className="edu-drawer" aria-label="Grid Learning Panel">
      {/* 4-Tab Bar matching How It's Wired */}
      <nav className="edu-tabs" role="tablist">
        {(['overview', 'components', 'circuit', 'maths'] as DrawerTab[]).map((tab) => (
          <button
            key={tab}
            id={`tab-${tab}-btn`}
            role="tab"
            type="button"
            aria-selected={activeTab === tab}
            className={`edu-tab ${activeTab === tab ? 'is-active' : ''}`}
            onClick={() => onTabChange(tab)}
          >
            {tab}
          </button>
        ))}
      </nav>

      <div className="edu-body">
        {/* === SELECTED LINE BANNER (substations display in anchored 3D pop-up) === */}
        {selectedLine && (
          <div className="selected-card">
            <div className="selected-card-head">
              <div>
                <p className="selected-card-eyebrow">
                  {selectedStation
                    ? `${selectedStation.code} · ${selectedStation.voltageKv} kV · ${selectedStation.state}`
                    : `${selectedLine?.voltageKv} kV LINE · ${selectedLine?.scadaTag || selectedLine?.id}`}
                </p>
                <h3 className="selected-card-title">
                  {selectedStation ? selectedStation.name : selectedLine?.name}
                </h3>
              </div>
              <button
                id="close-spec-btn"
                type="button"
                className="icon-close-btn"
                onClick={onClearSelection}
                aria-label="Clear selection"
              >
                ×
              </button>
            </div>

            {selectedStation && liveStation && (
              <>
                <dl className="mini-spec-grid">
                  <div>
                    <dt>Coords</dt>
                    <dd className="mono">{formatCoordPair(selectedStation.coordinates)}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>
                      <span className={`status-tag status-${liveStation.status}`}>
                        {liveStation.status.toUpperCase()}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt>Live Load</dt>
                    <dd className="mono">
                      {liveStation.loadMw.toFixed(1)} MW ({liveStation.loadPct}%)
                    </dd>
                  </div>
                  <div>
                    <dt>Bus Volt.</dt>
                    <dd className="mono">{liveStation.busVoltageKv.toFixed(1)} kV</dd>
                  </div>
                </dl>
                <div className="selected-card-actions">
                  <button
                    id="focus-station-btn"
                    type="button"
                    className="chip-btn is-active"
                    onClick={() => onSelectStationById(selectedStation.id, true)}
                  >
                    Zoom In
                  </button>
                  <button
                    id="trace-circuit-btn"
                    type="button"
                    className="chip-btn"
                    onClick={() => onTabChange('circuit')}
                  >
                    View Schema
                  </button>
                  <button
                    id="reset-from-spec-btn"
                    type="button"
                    className="chip-btn"
                    onClick={onResetView}
                  >
                    Full Map
                  </button>
                </div>
              </>
            )}

            {selectedLine && liveLine && (
              <dl className="mini-spec-grid">
                <div className="span-2">
                  <dt>Path</dt>
                  <dd>
                    {selectedLine.fromName} → {selectedLine.toName}
                  </dd>
                </div>
                <div>
                  <dt>Live Flow</dt>
                  <dd className="mono">{liveLine.flowMw.toFixed(1)} MW</dd>
                </div>
                <div>
                  <dt>Loading</dt>
                  <dd>
                    <span className={`status-tag status-${liveLine.status}`}>
                      {liveLine.loadingPct}% {liveLine.status === 'warning' ? 'HIGH' : 'OK'}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>Current</dt>
                  <dd className="mono">{liveLine.currentA.toLocaleString()} A</dd>
                </div>
                <div>
                  <dt>Losses</dt>
                  <dd className="mono">{liveLine.lossesMw.toFixed(2)} MW</dd>
                </div>
              </dl>
            )}
          </div>
        )}

        {/* === TAB 1: OVERVIEW (Lesson Narrative + Interactive Switches) === */}
        {activeTab === 'overview' && (
          <div className="tab-pane">
            <div className="lesson-heading-row">
              <span className="lesson-kicker">
                {lesson.scaleLabel}
              </span>
              <span
                className={`state-pill ${totalAlerts > 0 ? 'is-warn' : 'is-on'}`}
              >
                {totalAlerts > 0 ? `${totalAlerts} Alert${totalAlerts > 1 ? 's' : ''}` : 'Power on'}
              </span>
            </div>

            <h2 className="lesson-title">{lesson.title}</h2>
            <p className="lesson-copy">{lesson.summary}</p>
            <p className="lesson-prompt">{lesson.tryPrompt}</p>

            {/* Interactive circuit switches */}
            <div className="panel-section">
              <div className="section-label">Voltage layers</div>
              <p className="section-sub">Press a switch to connect or isolate a voltage tier.</p>
              <div className="switch-row">
                {([330, 132, 33] as VoltageKv[]).map((kv) => (
                  <button
                    key={kv}
                    id={`toggle-${kv}kv-btn`}
                    type="button"
                    className={`wire-switch kv-${kv} ${visibleVoltages[kv] ? 'is-on' : ''}`}
                    onClick={() => onToggleVoltage(kv)}
                  >
                    <i className="wire-dot" />
                    <span>{kv} kV</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="panel-section">
              <div className="section-label">Operating scenario</div>
              <div className="chip-row">
                {(['normal', 'peak', 'stress'] as TelemetryScenario[]).map((sc) => (
                  <button
                    key={sc}
                    id={`scenario-${sc}-btn`}
                    type="button"
                    className={`chip-btn ${scenario === sc ? 'is-active' : ''}`}
                    onClick={() => onScenarioChange(sc)}
                  >
                    {sc}
                  </button>
                ))}
              </div>
              <div className="chip-row" style={{ marginTop: 6 }}>
                <button
                  id="tele-play-btn"
                  type="button"
                  className={`chip-btn ${isPlaying ? 'is-active' : ''}`}
                  onClick={onTogglePlaying}
                >
                  {isPlaying ? 'Pause Feed' : 'Play Feed'}
                </button>
                <button
                  id="tele-speed-btn"
                  type="button"
                  className="chip-btn"
                  onClick={onCycleSpeed}
                >
                  Speed {simSpeed}×
                </button>
              </div>
            </div>

            <div className="panel-section">
              <div className="section-label">Drafting overlays</div>
              <div className="chip-row">
                <button
                  id="toggle-pulses-btn"
                  type="button"
                  className={`chip-btn ${showPulses ? 'is-active' : ''}`}
                  onClick={onTogglePulses}
                >
                  Pulses
                </button>
                <button
                  id="toggle-discos-btn"
                  type="button"
                  className={`chip-btn ${showDiscos ? 'is-active' : ''}`}
                  onClick={onToggleDiscos}
                >
                  DisCos
                </button>
                <button
                  id="toggle-towers-btn"
                  type="button"
                  className={`chip-btn ${showTowers ? 'is-active' : ''}`}
                  onClick={onToggleTowers}
                >
                  Towers
                </button>
              </div>
              <div className="chip-row" style={{ marginTop: 6 }}>
                <button
                  id="toggle-states-btn"
                  type="button"
                  className={`chip-btn ${showStateLabels ? 'is-active' : ''}`}
                  onClick={onToggleStateLabels}
                >
                  State Names
                </button>
                <button
                  id="toggle-rotate-btn"
                  type="button"
                  className={`chip-btn ${autoRotate ? 'is-active' : ''}`}
                  onClick={onToggleRotate}
                >
                  Auto Orbit
                </button>
                <button
                  id="reset-camera-btn"
                  type="button"
                  className="chip-btn"
                  onClick={onResetView}
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Compact live readout strip mirroring reference style */}
            <div className="readout-box">
              <span className="mono">{telemetry.frequencyHz.toFixed(2)} Hz</span>
              <span>Gen: {telemetry.totalGenerationMw.toLocaleString()} MW</span>
              <span>Loss: {telemetry.totalLossesMw.toFixed(1)} MW</span>
            </div>

            <p className="takeaway-note">
              <strong>Key idea:</strong> {lesson.keyTakeaway}
            </p>

            {/* Collapsible Ink & Shader settings */}
            <button
              id="toggle-ink-settings-btn"
              type="button"
              className="ink-accordion-btn"
              onClick={() => setShowInkSettings((v) => !v)}
            >
              <span>Ink &amp; Shader Settings</span>
              <span>{showInkSettings ? '−' : '+'}</span>
            </button>

            {showInkSettings && (
              <div className="ink-settings-box">
                <div className="section-label">Annotations</div>
                <div className="chip-row" style={{ marginBottom: 10 }}>
                  {(['key', '330', 'all', 'off'] as AnnotationMode[]).map((mode) => (
                    <button
                      key={mode}
                      id={`annot-${mode}-btn`}
                      type="button"
                      className={`chip-btn ${annotationMode === mode ? 'is-active' : ''}`}
                      onClick={() => onAnnotationModeChange(mode)}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                <div className="control-row">
                  <label className="control-label" htmlFor="outline-thickness">
                    <span>Outline Weight</span>
                    <span className="control-value">{outlineThickness.toFixed(3)}</span>
                  </label>
                  <input
                    id="outline-thickness"
                    type="range"
                    min={0}
                    max={0.03}
                    step={0.002}
                    value={outlineThickness}
                    onChange={(e) => onOutlineChange(Number(e.target.value))}
                  />
                </div>
                <div className="control-row">
                  <label className="control-label" htmlFor="cel-bands">
                    <span>Cel Bands</span>
                    <span className="control-value">{bands}</span>
                  </label>
                  <input
                    id="cel-bands"
                    type="range"
                    min={2}
                    max={5}
                    step={1}
                    value={bands}
                    onChange={(e) => onBandsChange(Number(e.target.value))}
                  />
                </div>
                <div className="control-row">
                  <label className="control-label" htmlFor="light-angle">
                    <span>Sun Angle</span>
                    <span className="control-value">{lightAngleDeg}°</span>
                  </label>
                  <input
                    id="light-angle"
                    type="range"
                    min={0}
                    max={360}
                    step={1}
                    value={lightAngleDeg}
                    onChange={(e) => onLightAngleChange(Number(e.target.value))}
                  />
                </div>
                <div className="chip-row" style={{ marginTop: 8 }}>
                  <button
                    id="toggle-hatching-btn"
                    type="button"
                    className={`chip-btn ${hatching ? 'is-active' : ''}`}
                    onClick={onToggleHatching}
                  >
                    Ink Hatching: {hatching ? 'On' : 'Off'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* === TAB 2: COMPONENTS === */}
        {activeTab === 'components' && (
          <div className="tab-pane">
            <h2 className="lesson-title">Grid Components</h2>
            <p className="lesson-copy">
              Every 3D model on the drafting plate maps to a real TCN, GenCo, or DisCo facility
              type in your GIS dataset. Click any example below to inspect it up close.
            </p>

            <div className="component-list">
              {COMPONENT_CATALOG.map((comp) => (
                <article key={comp.id} className="component-card">
                  <div className="component-card-head">
                    <i className="comp-swatch" style={{ background: comp.swatch }} />
                    <div>
                      <h3>{comp.title}</h3>
                      <span className="comp-badge">{comp.badge}</span>
                    </div>
                  </div>
                  <p>{comp.description}</p>
                  <div className="comp-examples">
                    {comp.examples.map((id) => {
                      const node = NIGERIA_GRID_SCHEMA.nodesById[id];
                      if (!node) return null;
                      return (
                        <button
                          key={id}
                          type="button"
                          className="comp-link-chip"
                          onClick={() => onSelectStationById(id, true)}
                        >
                          {node.code} · {node.state}
                        </button>
                      );
                    })}
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* === TAB 3: CIRCUIT / POWER-FLOW SCHEMA === */}
        {activeTab === 'circuit' && (
          <div className="tab-pane">
            <h2 className="lesson-title">Power-Flow Schema</h2>
            <p className="lesson-copy">
              Directed relational graph compiled from your dataset connecting{' '}
              <strong>{NIGERIA_GRID_SCHEMA.stats.totalNodes} nodes</strong> and{' '}
              <strong>{NIGERIA_GRID_SCHEMA.stats.validEdges} validated corridors</strong> (
              {NIGERIA_GRID_SCHEMA.stats.orphanEdges.length} orphan edges).
            </p>

            {/* Clean hand-drawn SVG tier architecture diagram */}
            <div className="schema-diagram-wrap">
              <svg viewBox="0 0 280 218" className="schema-svg" role="img" aria-label="Nigerian National Grid 4-tier power-flow schema">
                {/* Connectors */}
                <g stroke="#2b2520" strokeWidth="1.2" fill="none">
                  <line x1="140" y1="44" x2="140" y2="62" />
                  <polygon points="136,57 144,57 140,63" fill="#2b2520" />
                  <line x1="140" y1="100" x2="140" y2="118" />
                  <polygon points="136,113 144,113 140,119" fill="#2b2520" />
                  <line x1="140" y1="156" x2="140" y2="174" />
                  <polygon points="136,169 144,169 140,175" fill="#2b2520" />
                </g>

                {NIGERIA_GRID_SCHEMA.tiers.map((tier, idx) => {
                  const y = 8 + idx * 56;
                  const fill =
                    tier.tier === 'generation'
                      ? '#efe3d2'
                      : tier.tier === 'transmission-330'
                        ? '#f0ded5'
                        : tier.tier === 'transmission-132'
                          ? '#dde6e9'
                          : '#eae4d8';
                  const accent =
                    tier.tier === 'generation'
                      ? '#c46845'
                      : tier.tier === 'transmission-330'
                        ? '#b85636'
                        : tier.tier === 'transmission-132'
                          ? '#41636e'
                          : '#73644e';
                  return (
                    <g key={tier.tier}>
                      <rect
                        x="14"
                        y={y}
                        width="252"
                        height="36"
                        rx="3"
                        fill={fill}
                        stroke="#2b2520"
                        strokeWidth="1"
                      />
                      <rect x="14" y={y} width="5" height="36" fill={accent} />
                      <text x="27" y={y + 15} className="svg-tier-title">
                        {tier.shortLabel} ({tier.nodeCount})
                      </text>
                      <text x="27" y={y + 28} className="svg-tier-meta">
                        {tier.nominalVoltage}
                      </text>
                      <text x="256" y={y + 22} textAnchor="end" className="svg-tier-stat">
                        {tier.installedMw > 0 ? `${tier.installedMw.toLocaleString()} MW` : `${tier.nodeCount} nodes`}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Schema Transition Counts */}
            <div className="panel-section">
              <div className="section-label">Edge breakdown ({NIGERIA_GRID_SCHEMA.stats.totalEdges})</div>
              <dl className="schema-stats-list">
                <div>
                  <dt>Gen → Grid evacuation</dt>
                  <dd className="mono">{NIGERIA_GRID_SCHEMA.stats.edgesByTransition['gen-evacuation']}</dd>
                </div>
                <div>
                  <dt>330 kV backbone ties</dt>
                  <dd className="mono">{NIGERIA_GRID_SCHEMA.stats.edgesByTransition['backbone-330']}</dd>
                </div>
                <div>
                  <dt>330 → 132 kV step-down</dt>
                  <dd className="mono">{NIGERIA_GRID_SCHEMA.stats.edgesByTransition['step-down-132']}</dd>
                </div>
                <div>
                  <dt>132 kV sub-transmission</dt>
                  <dd className="mono">{NIGERIA_GRID_SCHEMA.stats.edgesByTransition['sub-transmission-132']}</dd>
                </div>
                <div>
                  <dt>132 → 33 kV injection</dt>
                  <dd className="mono">{NIGERIA_GRID_SCHEMA.stats.edgesByTransition['step-down-33']}</dd>
                </div>
                <div>
                  <dt>Total mapped length</dt>
                  <dd className="mono">{NIGERIA_GRID_SCHEMA.stats.totalLineLengthKm.toLocaleString()} km</dd>
                </div>
              </dl>
            </div>

            {/* Interactive Hop-by-Hop Node Tracer */}
            {tracedNode && (
              <div className="panel-section">
                <div className="section-label">
                  Connected path · {tracedNode.code}
                </div>
                <p className="section-sub">
                  Upstream &amp; downstream links traced directly from the schema:
                </p>

                <div className="trace-group">
                  <span className="trace-heading">
                    Upstream sources ({tracedSubgraph.upstreamNodes.length})
                  </span>
                  {tracedSubgraph.upstreamNodes.length === 0 ? (
                    <span className="trace-empty">Primary generation / source node</span>
                  ) : (
                    <div className="comp-examples">
                      {tracedSubgraph.upstreamNodes.map((n) => (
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
                  )}
                </div>

                <div className="trace-group" style={{ marginTop: 8 }}>
                  <span className="trace-heading">
                    Downstream feeders ({tracedSubgraph.downstreamNodes.length})
                  </span>
                  {tracedSubgraph.downstreamNodes.length === 0 ? (
                    <span className="trace-empty">Terminal distribution / load endpoint</span>
                  ) : (
                    <div className="comp-examples">
                      {tracedSubgraph.downstreamNodes.map((n) => (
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
                  )}
                </div>

                {tracedNode.outgoingEdgeIds.length > 0 && (
                  <div className="trace-group" style={{ marginTop: 8 }}>
                    <span className="trace-heading">Outgoing lines</span>
                    <div className="comp-examples">
                      {tracedNode.outgoingEdgeIds.slice(0, 6).map((eid) => {
                        const edge = NIGERIA_GRID_SCHEMA.edgesById[eid];
                        if (!edge) return null;
                        return (
                          <button
                            key={eid}
                            type="button"
                            className="comp-link-chip"
                            onClick={() => onSelectLineById(eid)}
                          >
                            {edge.voltageKv}kV · {edge.toNodeId.replace(/^(ts-|gen-|ds-)/, '')}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* === TAB 4: MATHS (Live Engineering Formulas) === */}
        {activeTab === 'maths' && (
          <div className="tab-pane">
            <h2 className="lesson-title">{lesson.mathTitle}</h2>
            <div className="formula-card mono">{lesson.mathFormula}</div>
            <p className="lesson-copy">{lesson.mathExplanation}</p>

            {mathLine && mathLineLive && (
              <div className="panel-section">
                <div className="section-label">
                  Live worked example · {mathLine.name.split(' 330kV')[0].split(' 132kV')[0]}
                </div>
                <dl className="schema-stats-list">
                  <div>
                    <dt>Voltage (V)</dt>
                    <dd className="mono">{mathLine.voltageKv} kV</dd>
                  </div>
                  <div>
                    <dt>Power flow (P)</dt>
                    <dd className="mono">{mathLineLive.flowMw.toFixed(1)} MW</dd>
                  </div>
                  <div>
                    <dt>Current I = P/(√3·V·0.92)</dt>
                    <dd className="mono">{mathLineLive.currentA.toLocaleString()} A</dd>
                  </div>
                  <div>
                    <dt>Loading (P / {mathRating} MW)</dt>
                    <dd className="mono">{mathLineLive.loadingPct}%</dd>
                  </div>
                  <div>
                    <dt>Est. line loss</dt>
                    <dd className="mono">{mathLineLive.lossesMw.toFixed(2)} MW</dd>
                  </div>
                  <div>
                    <dt>Grid frequency</dt>
                    <dd className="mono">{telemetry.frequencyHz.toFixed(2)} Hz</dd>
                  </div>
                </dl>
              </div>
            )}

            <div className="panel-section">
              <div className="section-label">National balance (live)</div>
              <div className="readout-box" style={{ marginTop: 4 }}>
                <span>Gen {telemetry.totalGenerationMw.toLocaleString()} MW</span>
                <span>− Loss {telemetry.totalLossesMw.toFixed(1)} MW</span>
                <span>
                  = {(telemetry.totalGenerationMw - telemetry.totalLossesMw).toFixed(0)} MW net
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Progressive Module Navigation Footer */}
      <div className="edu-footer">
        <button
          id="prev-lesson-btn"
          type="button"
          className="nav-step-btn"
          disabled={!canGoPrev}
          onClick={onPrevLesson}
        >
          ← Prev
        </button>
        <span className="nav-progress mono">{progressLabel}</span>
        <button
          id="next-lesson-btn"
          type="button"
          className="nav-step-btn is-primary"
          disabled={!canGoNext}
          onClick={onNextLesson}
        >
          Next →
        </button>
      </div>
    </aside>
  );
}
