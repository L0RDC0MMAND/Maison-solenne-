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
import type { GridLesson, LessonActionType } from '../data/gridLessons';
import {
  THRESHOLD_ALERT_PCT,
  THRESHOLD_ELEVATED_PCT,
  getAlertLevel,
  type GridTelemetrySnapshot,
  type TelemetryScenario,
} from '../data/telemetryEngine';
import {
  EdgeDistributionBars,
  GridLoadBreakdownChart,
  LinePhysicsGaugeChart,
  TierArchitectureChart,
} from './PanelCharts';
import {
  computeApparentMva,
  computeReactiveMvar,
  describeLoadNarrative,
  estimateHomesPowered,
  type DetailMode,
} from '../data/detailMode';
import type { AnnotationMode } from './SubstationModel';
import { CollapsibleSection } from './CollapsibleSection';
import {
  LinkedLessonText,
  type GridDeepLinkTarget,
} from './LinkedLessonText';

export type DrawerTab = 'overview' | 'components' | 'circuit' | 'maths';
export type QuickControlTray = 'voltage' | 'scenario' | 'overlays' | null;
export type DrawerSectionKey =
  | 'controls'
  | 'telemetry'
  | 'corridorDist'
  | 'pathTracer'
  | 'mathsStream';

export interface EducationDrawerProps {
  lesson: GridLesson;
  telemetry: GridTelemetrySnapshot;
  detailMode: DetailMode;
  onDetailModeChange: (mode: DetailMode) => void;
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
  onSetVoltages?: (next: Record<VoltageKv, boolean>) => void;
  onToggleDiscos: () => void;
  onToggleTowers: () => void;
  onTogglePulses: () => void;
  onToggleStateLabels: () => void;
  pendingLayerKeys?: Set<string>;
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
  quickTray: QuickControlTray;
  onQuickTrayChange: (next: QuickControlTray) => void;
  sectionOpen: Record<DrawerSectionKey, boolean>;
  onToggleSection: (key: DrawerSectionKey, nextOpen: boolean) => void;
  onPrevLesson: () => void;
  onNextLesson: () => void;
  canGoPrev: boolean;
  canGoNext: boolean;
  progressLabel: string;
  completedStepIds: Set<string>;
  masteredLessonIds: Set<string>;
  onCompleteStep: (stepId: string) => void;
  onRunLessonAction: (action: LessonActionType) => void;
  onDeepLink?: (target: GridDeepLinkTarget) => void;
  onMasterLesson: (lessonId: string) => void;
}

type CatalogFilter = 'all' | 'gen' | '330' | '132' | '33';
type ControlAccordionKey = 'voltage' | 'scenario' | 'overlays' | 'ink';

const COMPONENT_CATALOG: Array<{
  id: string;
  filterKey: Exclude<CatalogFilter, 'all'>;
  title: string;
  badge: string;
  swatch: string;
  description: string;
  examples: string[];
}> = [
  {
    id: 'comp-hydro',
    filterKey: 'gen',
    title: 'Hydroelectric Dam',
    badge: 'GEN · HYDRO',
    swatch: '#6c919e',
    description:
      'Stepped concrete dam wall with spillway and intake towers. Converts River Niger and Kaduna head pressure into synchronous 50 Hz generation.',
    examples: ['gen-kainji', 'gen-jebba', 'gen-shiroro'],
  },
  {
    id: 'comp-thermal',
    filterKey: 'gen',
    title: 'Gas / Thermal Plant',
    badge: 'GEN · GAS/STEAM',
    swatch: '#c46845',
    description:
      'Turbine hall with twin exhaust stacks and step-up transformer yard. Supplies Nigeria’s primary baseload across Lagos and the Niger Delta.',
    examples: ['gen-egbin', 'gen-afam', 'gen-delta'],
  },
  {
    id: 'comp-330',
    filterKey: '330',
    title: '330 kV Transmission Hub',
    badge: 'TCN · 330/132 kV',
    swatch: '#f59e0b',
    description:
      'Steel H-frame gantry switchyard with auto-transformers and ceramic bushings. Links regional corridors at high voltage to slash I²R losses.',
    examples: ['ts-ikeja-west', 'ts-osogbo', 'ts-katampe'],
  },
  {
    id: 'comp-132',
    filterKey: '132',
    title: '132 kV Sub-Transmission',
    badge: 'TCN · 132/33 kV',
    swatch: '#38bdf8',
    description:
      'Compact twin-bay switchyard stepping 330 kV backbone power down to regional sub-transmission loops serving cities and industrial estates.',
    examples: ['ts-apapa-132', 'ts-akure-132'].filter((id) => NIGERIA_GRID_SCHEMA.nodesById[id]),
  },
  {
    id: 'comp-33',
    filterKey: '33',
    title: '33/11 kV Injection Sub',
    badge: 'DISCO · FEEDER',
    swatch: '#94a3b8',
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
  detailMode,
  onDetailModeChange,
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
  onSetVoltages,
  onToggleDiscos,
  onToggleTowers,
  onTogglePulses,
  onToggleStateLabels,
  pendingLayerKeys,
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
  quickTray,
  onQuickTrayChange,
  sectionOpen,
  onToggleSection,
  onPrevLesson,
  onNextLesson,
  canGoPrev,
  canGoNext,
  progressLabel,
  completedStepIds,
  masteredLessonIds,
  onCompleteStep,
  onRunLessonAction,
  onDeepLink,
  onMasterLesson,
}: EducationDrawerProps) {
  const activePendingKeys = pendingLayerKeys ?? new Set<string>();
  const [openAccordions, setOpenAccordions] = useState<Set<ControlAccordionKey>>(
    () => new Set(['voltage'])
  );
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('all');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [selectedOptionByLesson, setSelectedOptionByLesson] = useState<Record<string, number>>({});
  const isLessonMastered = masteredLessonIds.has(lesson.id);
  const pickedOption = selectedOptionByLesson[lesson.id];

  const toggleAccordion = (key: ControlAccordionKey) => {
    setOpenAccordions((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const activeVoltageCount = ([330, 132, 33] as VoltageKv[]).filter(
    (kv) => visibleVoltages[kv]
  ).length;
  const activeOverlayCount =
    (showPulses ? 1 : 0) +
    (showDiscos ? 1 : 0) +
    (showTowers ? 1 : 0) +
    (showStateLabels ? 1 : 0) +
    (autoRotate ? 1 : 0);

  const normalizedQuery = catalogQuery.trim().toLowerCase();
  const filteredCatalog = COMPONENT_CATALOG.filter((comp) => {
    if (catalogFilter !== 'all' && comp.filterKey !== catalogFilter) return false;
    if (!normalizedQuery) return true;
    return (
      comp.title.toLowerCase().includes(normalizedQuery) ||
      comp.badge.toLowerCase().includes(normalizedQuery) ||
      comp.description.toLowerCase().includes(normalizedQuery)
    );
  });

  const filteredFacilities = NIGERIA_GRID.substations.filter((st) => {
    if (catalogFilter === 'gen' && st.category !== 'generation') return false;
    if (catalogFilter === '330' && st.voltageKv !== 330) return false;
    if (catalogFilter === '132' && st.voltageKv !== 132) return false;
    if (catalogFilter === '33' && st.voltageKv !== 33) return false;
    if (!normalizedQuery) return catalogFilter !== 'all';
    return (
      st.name.toLowerCase().includes(normalizedQuery) ||
      st.code.toLowerCase().includes(normalizedQuery) ||
      st.state.toLowerCase().includes(normalizedQuery) ||
      st.operator.toLowerCase().includes(normalizedQuery)
    );
  });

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

      {/* Prominent Sticky Quick Controls Bar — Zero-scroll access to Voltage, Scenario & Overlays on every tab */}
      <div
        id="drawer-quick-controls"
        className="drawer-quick-controls"
        role="region"
        aria-label="Quick grid controls"
      >
        <div className="dqc-row">
          <button
            id="qc-voltage-btn"
            type="button"
            className={`dqc-pill ${quickTray === 'voltage' ? 'is-active' : ''}`}
            aria-expanded={quickTray === 'voltage'}
            aria-controls="qc-voltage-tray"
            onClick={() => onQuickTrayChange(quickTray === 'voltage' ? null : 'voltage')}
            title="Voltage Layers: toggle or isolate 330, 132, and 33 kV corridors"
          >
            <span className="dqc-label">Voltage</span>
            <span className="dqc-count mono">{activeVoltageCount}/3</span>
            <span className="dqc-chev" aria-hidden="true">▸</span>
          </button>

          <button
            id="qc-scenario-btn"
            type="button"
            className={`dqc-pill ${quickTray === 'scenario' ? 'is-active' : ''} ${scenario === 'stress' ? 'is-alert' : scenario === 'peak' ? 'is-warn' : ''}`}
            aria-expanded={quickTray === 'scenario'}
            aria-controls="qc-scenario-tray"
            onClick={() => onQuickTrayChange(quickTray === 'scenario' ? null : 'scenario')}
            title="Operating Scenario: switch between Normal, Peak, and Stress demand"
          >
            <span className="dqc-label">Scenario</span>
            <span className="dqc-count mono">{scenario}</span>
            <span className="dqc-chev" aria-hidden="true">▸</span>
          </button>

          <button
            id="qc-overlays-btn"
            type="button"
            className={`dqc-pill ${quickTray === 'overlays' ? 'is-active' : ''}`}
            aria-expanded={quickTray === 'overlays'}
            aria-controls="qc-overlays-tray"
            onClick={() => onQuickTrayChange(quickTray === 'overlays' ? null : 'overlays')}
            title="Map Overlays: toggle Pulses, DisCos, Towers, and State Names"
          >
            <span className="dqc-label">Overlays</span>
            <span className="dqc-count mono">
              {(showPulses ? 1 : 0) + (showDiscos ? 1 : 0) + (showTowers ? 1 : 0) + (showStateLabels ? 1 : 0)}/4
            </span>
            <span className="dqc-chev" aria-hidden="true">▸</span>
          </button>
        </div>

        {quickTray === 'voltage' && (
          <div id="qc-voltage-tray" className="dqc-tray" role="region" aria-label="Voltage Layers">
            <div className="dqc-tray-row">
              {([330, 132, 33] as VoltageKv[]).map((kv) => {
                const isPending = activePendingKeys.has(`kv-${kv}`);
                return (
                  <button
                    key={kv}
                    id={`qc-${kv}kv-btn`}
                    type="button"
                    className={`wire-switch kv-${kv} ${visibleVoltages[kv] ? 'is-on' : ''} ${isPending ? 'is-busy' : ''}`}
                    aria-pressed={visibleVoltages[kv]}
                    aria-busy={isPending}
                    onClick={() => onToggleVoltage(kv)}
                  >
                    {isPending ? (
                      <span className="inline-spinner" aria-hidden="true" />
                    ) : (
                      <i className="wire-dot" />
                    )}
                    <span>{kv} kV</span>
                  </button>
                );
              })}
              {onSetVoltages && (
                <>
                  <button
                    id="qc-iso-all-btn"
                    type="button"
                    className={`chip-btn ${activeVoltageCount === 3 ? 'is-active' : ''}`}
                    onClick={() => onSetVoltages({ 330: true, 132: true, 33: true })}
                  >
                    All
                  </button>
                  <button
                    id="qc-iso-330-btn"
                    type="button"
                    className={`chip-btn ${visibleVoltages[330] && !visibleVoltages[132] && !visibleVoltages[33] ? 'is-active' : ''}`}
                    onClick={() => onSetVoltages({ 330: true, 132: false, 33: false })}
                  >
                    330 Only
                  </button>
                  <button
                    id="qc-iso-132-btn"
                    type="button"
                    className={`chip-btn ${!visibleVoltages[330] && visibleVoltages[132] && !visibleVoltages[33] ? 'is-active' : ''}`}
                    onClick={() => onSetVoltages({ 330: false, 132: true, 33: false })}
                  >
                    132 Only
                  </button>
                </>
              )}
            </div>
            <p className="dqc-tray-note">
              <span>Also mirrored on the top-left map Layers bar.</span>
              <button
                type="button"
                className="dqc-more-btn"
                onClick={() => onQuickTrayChange(null)}
              >
                Close
              </button>
            </p>
          </div>
        )}

        {quickTray === 'scenario' && (
          <div id="qc-scenario-tray" className="dqc-tray" role="region" aria-label="Operating Scenario">
            <div className="dqc-tray-row">
              {(['normal', 'peak', 'stress'] as TelemetryScenario[]).map((sc) => (
                <button
                  key={sc}
                  id={`qc-scenario-${sc}-btn`}
                  type="button"
                  className={`chip-btn ${scenario === sc ? 'is-active' : ''}`}
                  onClick={() => onScenarioChange(sc)}
                >
                  {sc}
                </button>
              ))}
              <button
                id="qc-play-btn"
                type="button"
                className={`chip-btn ${isPlaying ? 'is-active' : ''}`}
                onClick={onTogglePlaying}
              >
                {isPlaying ? 'Pause Feed' : 'Play Feed'}
              </button>
              <button
                id="qc-speed-btn"
                type="button"
                className="chip-btn"
                onClick={onCycleSpeed}
              >
                {simSpeed}×
              </button>
            </div>
            <p className="dqc-tray-note">
              <span>Watch bottom cards &amp; cable widths respond live.</span>
              <button
                type="button"
                className="dqc-more-btn"
                onClick={() => onQuickTrayChange(null)}
              >
                Close
              </button>
            </p>
          </div>
        )}

        {quickTray === 'overlays' && (
          <div id="qc-overlays-tray" className="dqc-tray" role="region" aria-label="Map Overlays">
            <div className="dqc-tray-row">
              <button
                id="qc-pulses-btn"
                type="button"
                className={`chip-btn with-spinner ${showPulses ? 'is-active' : ''} ${activePendingKeys.has('pulses') ? 'is-busy' : ''}`}
                aria-pressed={showPulses}
                onClick={onTogglePulses}
              >
                {activePendingKeys.has('pulses') && (
                  <span className="inline-spinner" aria-hidden="true" />
                )}
                <span>Pulses</span>
              </button>
              <button
                id="qc-discos-btn"
                type="button"
                className={`chip-btn with-spinner ${showDiscos ? 'is-active' : ''} ${activePendingKeys.has('discos') ? 'is-busy' : ''}`}
                aria-pressed={showDiscos}
                onClick={onToggleDiscos}
              >
                {activePendingKeys.has('discos') && (
                  <span className="inline-spinner" aria-hidden="true" />
                )}
                <span>DisCos</span>
              </button>
              <button
                id="qc-towers-btn"
                type="button"
                className={`chip-btn with-spinner ${showTowers ? 'is-active' : ''} ${activePendingKeys.has('towers') ? 'is-busy' : ''}`}
                aria-pressed={showTowers}
                onClick={onToggleTowers}
              >
                {activePendingKeys.has('towers') && (
                  <span className="inline-spinner" aria-hidden="true" />
                )}
                <span>Towers</span>
              </button>
              <button
                id="qc-states-btn"
                type="button"
                className={`chip-btn with-spinner ${showStateLabels ? 'is-active' : ''} ${activePendingKeys.has('states') ? 'is-busy' : ''}`}
                aria-pressed={showStateLabels}
                onClick={onToggleStateLabels}
              >
                {activePendingKeys.has('states') && (
                  <span className="inline-spinner" aria-hidden="true" />
                )}
                <span>States</span>
              </button>
              <button
                id="qc-reset-btn"
                type="button"
                className="chip-btn"
                onClick={onResetView}
              >
                Reset
              </button>
            </div>
            <p className="dqc-tray-note">
              <span>DisCos &amp; Towers also toggle on the map toolbar.</span>
              <button
                type="button"
                className="dqc-more-btn"
                onClick={() => onQuickTrayChange(null)}
              >
                Close
              </button>
            </p>
          </div>
        )}
      </div>

      <div className="edu-body">
        {/* Synced Detail Mode Banner inside Drawer */}
        <div
          className={`drawer-mode-banner ${detailMode === 'technical' ? 'is-technical' : 'is-beginner'}`}
          role="status"
          aria-live="polite"
        >
          <span>
            <strong>{detailMode === 'technical' ? 'Technical Mode' : 'Beginner Mode'}</strong>
            {' · '}
            {detailMode === 'technical'
              ? 'Unfiltered engineering telemetry'
              : 'Simple narrative metrics'}
          </span>
          <button
            id="drawer-switch-mode-btn"
            type="button"
            className="drawer-mode-switch-btn mono"
            onClick={() =>
              onDetailModeChange(detailMode === 'technical' ? 'beginner' : 'technical')
            }
          >
            Switch to {detailMode === 'technical' ? 'Beginner' : 'Technical'}
          </button>
        </div>

        {/* === SELECTED LINE BANNER (substations display in anchored 3D pop-up) === */}
        {selectedLine && (
          <div className="selected-card domain-section is-telemetry">
            <div className="domain-section-head">
              <div className="domain-head-left">
                <span className="domain-tag is-telemetry">
                  {detailMode === 'technical' ? 'Telemetry' : 'Summary'}
                </span>
                <span className="domain-section-title">Selected Corridor</span>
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
            <div className="domain-section-body">
              <div className="selected-card-head">
                <div>
                  <p className="selected-card-eyebrow">
                    {selectedStation
                      ? `${selectedStation.code} · ${selectedStation.voltageKv} kV · ${selectedStation.state}`
                      : detailMode === 'technical'
                        ? `${selectedLine?.voltageKv} kV LINE · ${selectedLine?.scadaTag || selectedLine?.id}`
                        : `${selectedLine?.voltageKv} kV power highway`}
                  </p>
                  <h3 className="selected-card-title">
                    {selectedStation ? selectedStation.name : selectedLine?.name}
                  </h3>
                </div>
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

              {selectedLine && liveLine && (() => {
                const lvl = getAlertLevel(liveLine.loadingPct);
                const barColor =
                  lvl === 'alert' ? '#ef4444' : lvl === 'elevated' ? '#fbbf24' : '#10b981';
                const loadNar = describeLoadNarrative(liveLine.loadingPct);
                return (
                  <>
                    <div className="load-gauge-card" style={{ marginBottom: 4 }}>
                      <div className="load-gauge-head">
                        <span>
                          {detailMode === 'technical'
                            ? 'Corridor Thermal Loading'
                            : 'Cable Effort'}
                        </span>
                        <span className="mono" style={{ color: barColor, fontWeight: 700 }}>
                          {detailMode === 'technical'
                            ? `${liveLine.loadingPct}%`
                            : `${loadNar.label} · ${liveLine.loadingPct}%`}
                        </span>
                      </div>
                      <div className="threshold-bar-track">
                        <div
                          className="threshold-bar-fill"
                          style={{
                            width: `${Math.min(100, Math.max(3, liveLine.loadingPct))}%`,
                            backgroundColor: barColor,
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
                    <CollapsibleSection
                      id="selected-line-metrics"
                      title={detailMode === 'technical' ? 'Corridor Telemetry' : 'Route Details'}
                      domain="telemetry"
                      nested
                      summary={
                        detailMode === 'technical'
                          ? `${liveLine.flowMw.toFixed(0)} MW · ${liveLine.currentA} A`
                          : `${selectedLine.lengthKm ?? '—'} km`
                      }
                      summaryTone="live"
                    >
                      {detailMode === 'beginner' ? (
                        <dl className="mini-spec-grid">
                          <div className="span-2">
                            <dt>Route</dt>
                            <dd>
                              {selectedLine.fromName} → {selectedLine.toName}
                            </dd>
                          </div>
                          <div>
                            <dt>Homes Equivalent</dt>
                            <dd className="mono">{estimateHomesPowered(liveLine.flowMw)}</dd>
                          </div>
                          <div>
                            <dt>Heat Lost</dt>
                            <dd className="mono">{liveLine.lossesMw.toFixed(1)} MW</dd>
                          </div>
                        </dl>
                      ) : (
                        <dl className="mini-spec-grid">
                          <div className="span-2">
                            <dt>SCADA Tag · Path</dt>
                            <dd className="mono">
                              {selectedLine.scadaTag || selectedLine.id} · {selectedLine.fromName} → {selectedLine.toName}
                            </dd>
                          </div>
                          <div>
                            <dt>Active P</dt>
                            <dd className="mono">{liveLine.flowMw.toFixed(1)} MW</dd>
                          </div>
                          <div>
                            <dt>Apparent S / Q</dt>
                            <dd className="mono">
                              {computeApparentMva(liveLine.flowMw).toFixed(1)} MVA / {computeReactiveMvar(liveLine.flowMw).toFixed(1)} MVAr
                            </dd>
                          </div>
                          <div>
                            <dt>RMS Current I</dt>
                            <dd className="mono">{liveLine.currentA.toLocaleString()} A</dd>
                          </div>
                          <div>
                            <dt>I²R Loss</dt>
                            <dd className="mono">{liveLine.lossesMw.toFixed(2)} MW</dd>
                          </div>
                          <div className="span-2">
                            <dt>Conductor &amp; Length</dt>
                            <dd className="mono">
                              {selectedLine.conductor || 'ACSR'} · {selectedLine.lengthKm ?? '—'} km · {selectedLine.circuits} cct
                            </dd>
                          </div>
                        </dl>
                      )}
                    </CollapsibleSection>
                  </>
                );
              })()}
            </div>
          </div>
        )}

        {/* === TAB 1: OVERVIEW (Lesson Narrative + Interactive Switches) === */}
        {activeTab === 'overview' && (
          <div className="tab-pane">
            {/* 1. Module Narrative (Learning) */}
            <section className="domain-section is-learning" aria-label="Module learning narrative">
              <div className="domain-section-head">
                <div className="domain-head-left">
                  <span className="domain-tag is-learning">Learning</span>
                  <span className="lesson-kicker">{lesson.scaleLabel}</span>
                </div>
                <div className="domain-head-right">
                  <span className="mono domain-meta-pill">
                    Module {lesson.chapter}.{lesson.indexInChapter}
                  </span>
                  <span
                    className={`state-pill ${totalAlerts > 0 ? 'is-warn' : 'is-on'}`}
                  >
                    {totalAlerts > 0 ? `${totalAlerts} Alert${totalAlerts > 1 ? 's' : ''}` : 'Nominal'}
                  </span>
                </div>
              </div>

              <div className="domain-section-body">
                <h2 className="lesson-title">{lesson.title}</h2>
                <p className="lesson-copy">
                  <LinkedLessonText text={lesson.summary} onDeepLink={onDeepLink} />
                </p>

                {/* Direct 3-part storytelling: What's on the map → Physical dynamic → Why it matters */}
                <div className="story-cards" role="region" aria-label="Module breakdown">
                  <div className="story-card is-map">
                    <span className="story-card-label">On the map</span>
                    <p>
                      <LinkedLessonText text={lesson.onMap} onDeepLink={onDeepLink} />
                    </p>
                  </div>
                  <div className="story-card is-physics">
                    <span className="story-card-label">Physical dynamic</span>
                    <p>
                      <LinkedLessonText text={lesson.physicalDynamic} onDeepLink={onDeepLink} />
                    </p>
                  </div>
                  <div className="story-card is-impact">
                    <span className="story-card-label">Why it matters</span>
                    <p>
                      <LinkedLessonText text={lesson.whyItMatters} onDeepLink={onDeepLink} />
                    </p>
                  </div>
                </div>

                {detailMode === 'technical' && (
                  <div className="tech-spec-strip mono">
                    <div>
                      <strong>Formula:</strong> {lesson.mathFormula}
                    </div>
                    <div>
                      <strong>Scenario gain:</strong>{' '}
                      {scenario === 'stress'
                        ? '1.32× load / -3.8% V'
                        : scenario === 'peak'
                          ? '1.18× load / -1.8% V'
                          : '1.00× nominal'}
                    </div>
                  </div>
                )}

                <p className="takeaway-note">
                  <strong>Key idea:</strong>{' '}
                  <LinkedLessonText text={lesson.keyTakeaway} onDeepLink={onDeepLink} />
                </p>
              </div>
            </section>

            {/* 2. Active Learning Verification (Walkthrough + Quick Check) */}
            {(() => {
              const firstIncompleteIdx = lesson.steps.findIndex(
                (s) => !completedStepIds.has(s.id)
              );
              const maxUnlockedIdx =
                firstIncompleteIdx === -1
                  ? lesson.steps.length - 1
                  : firstIncompleteIdx;
              const allStepsDone = firstIncompleteIdx === -1;
              const doneStepCount = lesson.steps.filter((s) =>
                completedStepIds.has(s.id)
              ).length;

              return (
                <section
                  className={`domain-section is-learning ${isLessonMastered ? 'is-mastered' : ''}`}
                  aria-label="Walkthrough and mastery check"
                >
                  <div className="domain-section-head">
                    <div className="domain-head-left">
                      <span className="domain-tag is-learning">Verify</span>
                      <span className="domain-section-title">Walkthrough &amp; Mastery</span>
                    </div>
                    <span className="mono active-steps-count">
                      {doneStepCount}/{lesson.steps.length} steps
                    </span>
                  </div>

                  <div className="domain-section-body">
                    <div className="active-steps-card" role="region" aria-label="Interactive module steps">
                      <div className="active-steps-head">
                        <span className="section-label" style={{ margin: 0 }}>
                          Interactive Walkthrough
                        </span>
                        <span className="mono active-steps-count">
                          {doneStepCount}/{lesson.steps.length} done
                        </span>
                      </div>
                      <ol className="active-steps-list">
                        {lesson.steps.map((step, i) => {
                          const done = completedStepIds.has(step.id);
                          const locked = i > maxUnlockedIdx;
                          return (
                            <li
                              key={step.id}
                              className={`active-step-item ${done ? 'is-done' : ''} ${locked ? 'is-locked' : ''}`}
                            >
                              <button
                                type="button"
                                disabled={locked}
                                className="active-step-check"
                                aria-label={
                                  locked
                                    ? `Step ${i + 1} locked — complete step ${i} first`
                                    : `Mark step ${i + 1} ${done ? 'complete' : 'done'}`
                                }
                                title={locked ? `Complete step ${i} first to unlock` : undefined}
                                onClick={() => {
                                  if (!locked) onCompleteStep(step.id);
                                }}
                              >
                                {locked ? '🔒' : done ? '✓' : i + 1}
                              </button>
                              <div className="active-step-body">
                                <strong>{step.title}</strong>
                                <span>
                                  <LinkedLessonText text={step.prompt} onDeepLink={onDeepLink} />
                                </span>
                                {step.actionLabel && step.actionType && (
                                  <button
                                    type="button"
                                    disabled={locked}
                                    className="active-step-action"
                                    onClick={() => {
                                      if (locked) return;
                                      onCompleteStep(step.id);
                                      onRunLessonAction(step.actionType!);
                                    }}
                                  >
                                    {locked ? `🔒 ${step.actionLabel}` : `${step.actionLabel} →`}
                                  </button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    </div>

                    {/* Quick Takeaway Check (Active Learning Gate) */}
                    <div
                      id="lesson-quick-check"
                      className={`quick-check-card ${isLessonMastered ? 'is-mastered' : ''} ${!allStepsDone ? 'is-locked' : ''}`}
                      role="region"
                      aria-label="Quick Takeaway Check"
                    >
                      <div className="active-steps-head">
                        <span className="section-label" style={{ margin: 0 }}>
                          {!allStepsDone ? '🔒 Quick Check' : 'Quick Check'}
                        </span>
                        {isLessonMastered && (
                          <span className="gb-mastered-pill">Mastered ✓</span>
                        )}
                      </div>
                      {!allStepsDone ? (
                        <p className="qc-locked-note">
                          Complete walkthrough steps 1–{lesson.steps.length} above to unlock this mastery check and advance to the next module.
                        </p>
                      ) : (
                        <>
                          <p className="qc-prompt">{lesson.checkQuestion.prompt}</p>
                          <div className="qc-options">
                            {lesson.checkQuestion.options.map((opt, idx) => {
                              const isSelected = pickedOption === idx;
                              const isCorrect = idx === lesson.checkQuestion.correctIndex;
                              const showState = pickedOption !== undefined && (isSelected || isCorrect);
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  className={`qc-option ${
                                    showState
                                      ? isCorrect
                                        ? 'is-correct'
                                        : isSelected
                                          ? 'is-wrong'
                                          : ''
                                      : ''
                                  }`}
                                  onClick={() => {
                                    setSelectedOptionByLesson((prev) => ({
                                      ...prev,
                                      [lesson.id]: idx,
                                    }));
                                    if (isCorrect) {
                                      onMasterLesson(lesson.id);
                                    }
                                  }}
                                >
                                  <span className="mono qc-letter">
                                    {String.fromCharCode(65 + idx)}
                                  </span>
                                  <span>{opt}</span>
                                </button>
                              );
                            })}
                          </div>
                          {pickedOption !== undefined && (
                            <p
                              className={`qc-feedback ${
                                pickedOption === lesson.checkQuestion.correctIndex
                                  ? 'is-correct'
                                  : 'is-wrong'
                              }`}
                            >
                              {pickedOption === lesson.checkQuestion.correctIndex
                                ? '✓ Correct — '
                                : 'Not quite — '}
                              {lesson.checkQuestion.explanation}
                            </p>
                          )}
                        </>
                      )}
                    </div>

                    <p className="lesson-prompt">
                      <LinkedLessonText text={lesson.tryPrompt} onDeepLink={onDeepLink} />
                    </p>
                  </div>
                </section>
              );
            })()}

            {/* 3. Collapsible Secondary Controls (Map Layers, Scenario & Diagnostics) */}
            <CollapsibleSection
              id="drawer-controls-accordion"
              tag="Controls"
              title="Map Layers &amp; Scenario"
              domain="controls"
              summary={`${activeVoltageCount}/3 kV · ${scenario}${isPlaying ? '' : ' · paused'}`}
              summaryTone="static"
              open={sectionOpen.controls}
              onToggle={(next) => onToggleSection('controls', next)}
            >
              {/* Tidy Collapsible Control Sub-Accordions */}
              <div className="accordion-group" role="region" aria-label="Grid Control Panels">
                {/* 1. Voltage Layers */}
                <div className={`ctrl-accordion ${openAccordions.has('voltage') ? 'is-open' : ''}`}>
                  <button
                    id="accordion-voltage-btn"
                    type="button"
                    className="ctrl-accordion-head"
                    aria-expanded={openAccordions.has('voltage')}
                    onClick={() => toggleAccordion('voltage')}
                  >
                    <span className="ctrl-accordion-title">Voltage Layers</span>
                    <span className="ctrl-accordion-right">
                      <span className="ctrl-summary-pill mono">{activeVoltageCount}/3 on</span>
                      <span className="ctrl-chevron" aria-hidden="true">
                        {openAccordions.has('voltage') ? '−' : '+'}
                      </span>
                    </span>
                  </button>
                  {openAccordions.has('voltage') && (
                    <div className="ctrl-accordion-body">
                      <p className="section-sub">Switch to connect or isolate a voltage tier.</p>
                      <div className="switch-row">
                        {([330, 132, 33] as VoltageKv[]).map((kv) => {
                          const isPending = activePendingKeys.has(`kv-${kv}`);
                          return (
                            <button
                              key={kv}
                              id={`toggle-${kv}kv-btn`}
                              type="button"
                              className={`wire-switch kv-${kv} ${visibleVoltages[kv] ? 'is-on' : ''} ${isPending ? 'is-busy' : ''}`}
                              aria-pressed={visibleVoltages[kv]}
                              aria-busy={isPending}
                              onClick={() => onToggleVoltage(kv)}
                            >
                              {isPending ? (
                                <span className="inline-spinner" aria-hidden="true" />
                              ) : (
                                <i className="wire-dot" />
                              )}
                              <span>{kv} kV</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Operating Scenario & Feed Controls */}
                <div className={`ctrl-accordion ${openAccordions.has('scenario') ? 'is-open' : ''}`}>
                  <button
                    id="accordion-scenario-btn"
                    type="button"
                    className="ctrl-accordion-head"
                    aria-expanded={openAccordions.has('scenario')}
                    onClick={() => toggleAccordion('scenario')}
                  >
                    <span className="ctrl-accordion-title">Operating Scenario</span>
                    <span className="ctrl-accordion-right">
                      <span className="ctrl-summary-pill mono">
                        {scenario} · {isPlaying ? `${simSpeed}×` : 'paused'}
                      </span>
                      <span className="ctrl-chevron" aria-hidden="true">
                        {openAccordions.has('scenario') ? '−' : '+'}
                      </span>
                    </span>
                  </button>
                  {openAccordions.has('scenario') && (
                    <div className="ctrl-accordion-body">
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
                  )}
                </div>

                {/* 3. Map Overlays & Diagnostic Toggles */}
                <div className={`ctrl-accordion ${openAccordions.has('overlays') ? 'is-open' : ''}`}>
                  <button
                    id="accordion-overlays-btn"
                    type="button"
                    className="ctrl-accordion-head"
                    aria-expanded={openAccordions.has('overlays')}
                    onClick={() => toggleAccordion('overlays')}
                  >
                    <span className="ctrl-accordion-title">Map Overlays</span>
                    <span className="ctrl-accordion-right">
                      <span className="ctrl-summary-pill mono">{activeOverlayCount} active</span>
                      <span className="ctrl-chevron" aria-hidden="true">
                        {openAccordions.has('overlays') ? '−' : '+'}
                      </span>
                    </span>
                  </button>
                  {openAccordions.has('overlays') && (
                    <div className="ctrl-accordion-body">
                      <div className="chip-row">
                        <button
                          id="toggle-pulses-btn"
                          type="button"
                          className={`chip-btn with-spinner ${showPulses ? 'is-active' : ''} ${activePendingKeys.has('pulses') ? 'is-busy' : ''}`}
                          aria-pressed={showPulses}
                          aria-busy={activePendingKeys.has('pulses')}
                          onClick={onTogglePulses}
                        >
                          {activePendingKeys.has('pulses') && (
                            <span className="inline-spinner" aria-hidden="true" />
                          )}
                          <span>Pulses</span>
                        </button>
                        <button
                          id="toggle-discos-btn"
                          type="button"
                          className={`chip-btn with-spinner ${showDiscos ? 'is-active' : ''} ${activePendingKeys.has('discos') ? 'is-busy' : ''}`}
                          aria-pressed={showDiscos}
                          aria-busy={activePendingKeys.has('discos')}
                          onClick={onToggleDiscos}
                        >
                          {activePendingKeys.has('discos') && (
                            <span className="inline-spinner" aria-hidden="true" />
                          )}
                          <span>DisCos</span>
                        </button>
                        <button
                          id="toggle-towers-btn"
                          type="button"
                          className={`chip-btn with-spinner ${showTowers ? 'is-active' : ''} ${activePendingKeys.has('towers') ? 'is-busy' : ''}`}
                          aria-pressed={showTowers}
                          aria-busy={activePendingKeys.has('towers')}
                          onClick={onToggleTowers}
                        >
                          {activePendingKeys.has('towers') && (
                            <span className="inline-spinner" aria-hidden="true" />
                          )}
                          <span>Towers</span>
                        </button>
                      </div>
                      <div className="chip-row" style={{ marginTop: 6 }}>
                        <button
                          id="toggle-states-btn"
                          type="button"
                          className={`chip-btn with-spinner ${showStateLabels ? 'is-active' : ''} ${activePendingKeys.has('states') ? 'is-busy' : ''}`}
                          aria-pressed={showStateLabels}
                          aria-busy={activePendingKeys.has('states')}
                          onClick={onToggleStateLabels}
                        >
                          {activePendingKeys.has('states') && (
                            <span className="inline-spinner" aria-hidden="true" />
                          )}
                          <span>State Names</span>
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
                  )}
                </div>

                {/* 4. Ink & Shader Diagnostics (Technical mode only) */}
                {detailMode === 'technical' && (
                  <div className={`ctrl-accordion ${openAccordions.has('ink') ? 'is-open' : ''}`}>
                    <button
                      id="toggle-ink-settings-btn"
                      type="button"
                      className="ctrl-accordion-head"
                      aria-expanded={openAccordions.has('ink')}
                      onClick={() => toggleAccordion('ink')}
                    >
                      <span className="ctrl-accordion-title">Annotations &amp; Style</span>
                      <span className="ctrl-accordion-right">
                        <span className="ctrl-summary-pill mono">{annotationMode}</span>
                        <span className="ctrl-chevron" aria-hidden="true">
                          {openAccordions.has('ink') ? '−' : '+'}
                        </span>
                      </span>
                    </button>
                    {openAccordions.has('ink') && (
                      <div className="ctrl-accordion-body">
                        <div className="section-label">Labels</div>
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
              </div>
            </CollapsibleSection>

            {/* 4. Advanced Data Stream: Live Telemetry KPIs, capacity gauge & per-voltage breakdown */}
            <CollapsibleSection
              id="drawer-telemetry-stream"
              tag="Data Stream"
              title="Live Load Breakdown"
              domain="telemetry"
              summary={
                totalAlerts > 0
                  ? `${Math.round(telemetry.totalGenerationMw).toLocaleString()} MW · ${totalAlerts} alert${totalAlerts > 1 ? 's' : ''}`
                  : `${Math.round(telemetry.totalGenerationMw).toLocaleString()} MW · nominal`
              }
              summaryTone={totalAlerts > 0 ? 'warn' : 'live'}
              open={sectionOpen.telemetry}
              onToggle={(next) => onToggleSection('telemetry', next)}
            >
              <GridLoadBreakdownChart
                telemetry={telemetry}
                visibleVoltages={visibleVoltages}
                detailMode={detailMode}
              />
            </CollapsibleSection>
          </div>
        )}

        {/* === TAB 2: COMPONENTS (Filterable & Searchable Catalog) === */}
        {activeTab === 'components' && (
          <div className="tab-pane">
            {/* Navigation: Search & Filter */}
            <section className="domain-section is-nav" aria-label="Catalog search and filter">
              <div className="domain-section-head">
                <div className="domain-head-left">
                  <span className="domain-tag is-nav">Navigation</span>
                  <span className="domain-section-title">Catalog Search &amp; Filter</span>
                </div>
                <span className="mono domain-meta-pill">{filteredCatalog.length} classes</span>
              </div>
              <div className="domain-section-body">
                <h2 className="lesson-title">Grid Catalog</h2>
                <p className="lesson-copy">
                  Filter by facility tier or search by name, code, state, or operator. Click any
                  item to focus the map and open the Component Inspector.
                </p>

                <div className="catalog-toolbar" style={{ marginBottom: 0 }}>
                  <div className="catalog-search-wrap">
                    <input
                      id="catalog-search-input"
                      type="search"
                      className="catalog-search-input"
                      value={catalogQuery}
                      onChange={(e) => setCatalogQuery(e.target.value)}
                      placeholder="Search station, code, or state…"
                      aria-label="Filter grid components"
                    />
                    {(catalogQuery || catalogFilter !== 'all') && (
                      <button
                        type="button"
                        className="catalog-clear-btn"
                        onClick={() => {
                          setCatalogQuery('');
                          setCatalogFilter('all');
                        }}
                        aria-label="Clear catalog filters"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="catalog-filter-chips" role="group" aria-label="Filter by voltage tier">
                    {([
                      { key: 'all', label: 'All' },
                      { key: 'gen', label: 'Gen' },
                      { key: '330', label: '330 kV' },
                      { key: '132', label: '132 kV' },
                      { key: '33', label: '33 kV' },
                    ] as Array<{ key: CatalogFilter; label: string }>).map((chip) => (
                      <button
                        key={chip.key}
                        id={`catalog-filter-${chip.key}-btn`}
                        type="button"
                        className={`catalog-chip ${catalogFilter === chip.key ? 'is-active' : ''}`}
                        onClick={() => setCatalogFilter(chip.key)}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>

                  <div className="catalog-count-row mono">
                    <span>{filteredCatalog.length} types</span>
                    {(catalogFilter !== 'all' || normalizedQuery) && (
                      <span>· {filteredFacilities.length} matching facilities</span>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Learning: Equipment Classes Reference */}
            {filteredCatalog.length > 0 && (
              <section className="domain-section is-learning" aria-label="Grid equipment classes">
                <div className="domain-section-head">
                  <div className="domain-head-left">
                    <span className="domain-tag is-learning">Learning</span>
                    <span className="domain-section-title">Grid Equipment Classes</span>
                  </div>
                  <span className="mono domain-meta-pill">{filteredCatalog.length} classes</span>
                </div>
                <div className="domain-section-body">
                  <div className="component-list">
                    {filteredCatalog.map((comp) => (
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
              </section>
            )}

            {/* Navigation: Quick Jump to Matching Facilities */}
            {(catalogFilter !== 'all' || normalizedQuery) && (
              <section className="domain-section is-nav" aria-label="Matching facilities">
                <div className="domain-section-head">
                  <div className="domain-head-left">
                    <span className="domain-tag is-nav">Navigation</span>
                    <span className="domain-section-title">
                      Matching Facilities ({filteredFacilities.length})
                    </span>
                  </div>
                </div>
                <div className="domain-section-body">
                  {filteredFacilities.length === 0 ? (
                    <p className="trace-empty">No facilities match your current filter.</p>
                  ) : (
                    <div className="inspector-chip-list">
                      {filteredFacilities.slice(0, 18).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          className="inspector-quick-btn"
                          onClick={() => onSelectStationById(st.id, true)}
                        >
                          <span className="mono kv-pill" data-kv={st.voltageKv}>
                            {st.voltageKv}kV
                          </span>
                          <span className="quick-name">{st.name}</span>
                          <span className="mono quick-code">{st.state}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>
        )}

        {/* === TAB 3: CIRCUIT / POWER-FLOW SCHEMA === */}
        {activeTab === 'circuit' && (
          <div className="tab-pane">
            {/* Learning: 4-Tier Architecture & Corridor Breakdown */}
            <section className="domain-section is-learning" aria-label="Power-flow schema learning">
              <div className="domain-section-head">
                <div className="domain-head-left">
                  <span className="domain-tag is-learning">Learning</span>
                  <span className="domain-section-title">4-Tier Power-Flow Schema</span>
                </div>
                <span className="mono domain-meta-pill">
                  {NIGERIA_GRID_SCHEMA.stats.totalNodes} nodes
                </span>
              </div>
              <div className="domain-section-body">
                <h2 className="lesson-title">Power-Flow Schema</h2>
                <p className="lesson-copy">
                  Directed relational graph compiled from your dataset connecting{' '}
                  <strong>{NIGERIA_GRID_SCHEMA.stats.totalNodes} nodes</strong> and{' '}
                  <strong>{NIGERIA_GRID_SCHEMA.stats.validEdges} validated corridors</strong> (
                  {NIGERIA_GRID_SCHEMA.stats.orphanEdges.length} orphan edges).
                </p>

                {/* Visual 4-tier power-flow architecture with node share bars & transition labels */}
                <TierArchitectureChart detailMode={detailMode} />
              </div>
            </section>

            {/* Secondary Data Stream: Proportional corridor breakdown horizontal bar chart */}
            <CollapsibleSection
              id="circuit-edge-breakdown"
              tag="Data Stream"
              title="Corridor Distribution"
              domain="telemetry"
              summary={`${NIGERIA_GRID_SCHEMA.stats.validEdges} links`}
              summaryTone="static"
              open={sectionOpen.corridorDist}
              onToggle={(next) => onToggleSection('corridorDist', next)}
            >
              <EdgeDistributionBars detailMode={detailMode} />
            </CollapsibleSection>

            {/* Diagnostics / Navigation: Interactive Hop-by-Hop Node Tracer */}
            {tracedNode && (
              <CollapsibleSection
                id="circuit-topology-tracer"
                tag="Diagnostics"
                title={`Path Tracer · ${tracedNode.code}`}
                domain="nav"
                summary={`${tracedSubgraph.upstreamNodes.length} in · ${tracedSubgraph.downstreamNodes.length} out`}
                open={sectionOpen.pathTracer}
                onToggle={(next) => onToggleSection('pathTracer', next)}
              >
                <p className="section-sub" style={{ marginBottom: 0 }}>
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

                <div className="trace-group">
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
                  <div className="trace-group">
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
              </CollapsibleSection>
            )}
          </div>
        )}

        {/* === TAB 4: MATHS (Live Engineering Formulas) === */}
        {activeTab === 'maths' && (
          <div className="tab-pane">
            {/* Learning: Engineering Concept & Formula */}
            <section className="domain-section is-learning" aria-label="Grid physics formula">
              <div className="domain-section-head">
                <div className="domain-head-left">
                  <span className="domain-tag is-learning">Learning</span>
                  <span className="domain-section-title">
                    {detailMode === 'technical' ? 'Grid Physics Formula' : 'How Power Moves Efficiently'}
                  </span>
                </div>
              </div>
              <div className="domain-section-body">
                <h2 className="lesson-title">{lesson.mathTitle}</h2>
                {detailMode === 'beginner' ? (
                  <>
                    <div className="plain-math-card">
                      <strong>In Plain English</strong>
                      Boosting voltage lets the grid carry the same electricity using much less
                      current. Because heat wasted inside overhead cables grows with the square of
                      current, lower current dramatically cuts lost power across Nigeria’s long
                      corridors.
                    </div>
                    <p className="formula-ref-eyebrow mono">Engineering Formula Reference</p>
                    <div className="formula-card mono">{lesson.mathFormula}</div>
                  </>
                ) : (
                  <>
                    <div className="formula-card mono">{lesson.mathFormula}</div>
                    <p className="lesson-copy">{lesson.mathExplanation}</p>
                    <div className="tech-spec-strip mono">
                      3-Phase AC · cos φ = 0.92 lag · tan φ = 0.426 · Nominal f₀ = 50.00 Hz
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* Telemetry Data Stream: Live Worked Example & National Power Balance */}
            <CollapsibleSection
              id="maths-telemetry-stream"
              tag="Data Stream"
              title={
                detailMode === 'technical'
                  ? 'Live Corridor & Balance'
                  : 'Live Line & Power Balance'
              }
              domain="telemetry"
              summary={`${(
                ((telemetry.totalGenerationMw - telemetry.totalLossesMw) /
                  Math.max(1, telemetry.totalGenerationMw)) *
                100
              ).toFixed(1)}% delivered`}
              summaryTone="live"
              open={sectionOpen.mathsStream}
              onToggle={(next) => onToggleSection('mathsStream', next)}
            >
              {mathLine && mathLineLive && (
                <LinePhysicsGaugeChart
                  line={mathLine}
                  live={mathLineLive}
                  ratingMw={mathRating}
                  gridFrequencyHz={telemetry.frequencyHz}
                  isSelected={Boolean(selectedLine)}
                  detailMode={detailMode}
                />
              )}

              <div className="subsection-divider">
                <div className="chart-header-row">
                  <span className="section-label" style={{ margin: 0 }}>
                    {detailMode === 'technical'
                      ? 'National Power Balance (MW / MVA)'
                      : 'National Supply vs. Heat Loss'}
                  </span>
                </div>
                <div className="balance-equation-card mono">
                  <div>
                    <span>{detailMode === 'technical' ? 'Gen (P)' : 'Generated'}</span>
                    <strong>
                      {detailMode === 'technical'
                        ? `${telemetry.totalGenerationMw.toLocaleString()} MW`
                        : estimateHomesPowered(telemetry.totalGenerationMw)}
                    </strong>
                  </div>
                  <span className="balance-op">−</span>
                  <div>
                    <span>{detailMode === 'technical' ? 'I²R Loss' : 'Heat Lost'}</span>
                    <strong className="is-loss">
                      {detailMode === 'technical'
                        ? `${telemetry.totalLossesMw.toFixed(1)} MW`
                        : `${((telemetry.totalLossesMw / Math.max(1, telemetry.totalGenerationMw)) * 100).toFixed(1)}%`}
                    </strong>
                  </div>
                  <span className="balance-op">=</span>
                  <div>
                    <span>{detailMode === 'technical' ? 'Net Delivered' : 'Reaches Homes'}</span>
                    <strong className="is-net">
                      {detailMode === 'technical'
                        ? `${(telemetry.totalGenerationMw - telemetry.totalLossesMw).toFixed(0)} MW`
                        : estimateHomesPowered(
                            telemetry.totalGenerationMw - telemetry.totalLossesMw
                          )}
                    </strong>
                  </div>
                </div>
                {detailMode === 'technical' && (
                  <div className="tech-spec-strip mono" style={{ marginTop: 8 }}>
                    Apparent S = {computeApparentMva(telemetry.totalGenerationMw).toFixed(0)} MVA ·
                    Reactive Q = {computeReactiveMvar(telemetry.totalGenerationMw).toFixed(0)} MVAr ·
                    Loss share ={' '}
                    {(
                      (telemetry.totalLossesMw / Math.max(1, telemetry.totalGenerationMw)) *
                      100
                    ).toFixed(2)}
                    %
                  </div>
                )}
              </div>
            </CollapsibleSection>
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
        <div className="nav-progress-block">
          <span className="nav-footer-eyebrow mono">MODULE PROGRESS</span>
          <span className="nav-progress mono">{progressLabel}</span>
        </div>
        <button
          id="next-lesson-btn"
          type="button"
          className="nav-step-btn is-primary"
          disabled={!canGoNext}
          title={
            canGoNext
              ? 'Advance to the next module'
              : !isLessonMastered
                ? 'Complete all steps and pass Quick Check to unlock the next module'
                : 'You are on the final module'
          }
          onClick={onNextLesson}
        >
          {!canGoNext && !isLessonMastered ? '🔒 Next →' : 'Next →'}
        </button>
      </div>
    </aside>
  );
}
