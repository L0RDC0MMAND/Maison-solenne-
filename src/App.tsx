import { useEffect, useState } from 'react';
import { NigeriaGeoMap } from './components/NigeriaGeoMap';
import { EducationDrawer, type DrawerTab } from './components/EducationDrawer';
import { ComponentInspector } from './components/ComponentInspector';
import { LessonStepper } from './components/LessonStepper';
import { BottomMetricCards } from './components/BottomMetricCards';
import { GuidedCalloutBanner } from './components/GuidedCalloutBanner';
import {
  NIGERIA_GRID,
  type PowerLine,
  type SubstationNode,
  type VoltageKv,
} from './data/nigeriaGrid';
import { GRID_LESSONS, type GridLesson, type LessonActionType } from './data/gridLessons';
import {
  computeTelemetrySnapshot,
  type GridTelemetrySnapshot,
  type TelemetryScenario,
} from './data/telemetryEngine';
import type { AnnotationMode } from './components/SubstationModel';
import {
  describeFrequencyNarrative,
  estimateHomesPowered,
  loadInitialDetailMode,
  saveDetailMode,
  type DetailMode,
} from './data/detailMode';

export function App() {
  const [outlineThickness, setOutlineThickness] = useState(0.012);
  const [bands, setBands] = useState(3);
  const [lightAngleDeg, setLightAngleDeg] = useState(48);
  const [hatching, setHatching] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  const [visibleVoltages, setVisibleVoltages] = useState<Record<VoltageKv, boolean>>({
    330: true,
    132: true,
    33: true,
  });
  const [showDiscos, setShowDiscos] = useState(true);
  const [showTowers, setShowTowers] = useState(true);
  const [showPulses, setShowPulses] = useState(true);
  const [showStateLabels, setShowStateLabels] = useState(false);
  const [annotationMode, setAnnotationMode] = useState<AnnotationMode>('key');

  // Global Beginner vs Technical detail mode (persisted in localStorage)
  const [detailMode, setDetailMode] = useState<DetailMode>(() => loadInitialDetailMode());
  const handleDetailModeChange = (nextMode: DetailMode) => {
    setDetailMode(nextMode);
    saveDetailMode(nextMode);
  };

  // Educational lesson & drawer tab state
  const [activeLessonId, setActiveLessonId] = useState<string>(GRID_LESSONS[0].id);
  const [activeTab, setActiveTab] = useState<DrawerTab>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modulesOpen, setModulesOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [rightPaneTab, setRightPaneTab] = useState<'controls' | 'inspector'>('controls');
  const [guideOpen, setGuideOpen] = useState(true);
  const [guideStepIndex, setGuideStepIndex] = useState(0);
  const [completedStepIds, setCompletedStepIds] = useState<Set<string>>(() => new Set());
  const [masteredLessonIds, setMasteredLessonIds] = useState<Set<string>>(() => new Set());

  const hasRightDock = guideOpen || drawerOpen || inspectorOpen;
  const effectiveRightTab: 'controls' | 'inspector' | null =
    drawerOpen && inspectorOpen
      ? rightPaneTab
      : inspectorOpen
        ? 'inspector'
        : drawerOpen
          ? 'controls'
          : null;

  // Simulated telemetry feed state
  const [isPlaying, setIsPlaying] = useState(true);
  const [simSpeed, setSimSpeed] = useState<number>(1);
  const [scenario, setScenario] = useState<TelemetryScenario>('normal');
  const [telemetry, setTelemetry] = useState<GridTelemetrySnapshot>(() =>
    computeTelemetrySnapshot(0, 'normal')
  );

  const [selectedStation, setSelectedStation] = useState<SubstationNode | null>(null);
  const [selectedLine, setSelectedLine] = useState<PowerLine | null>(null);
  const [focusTarget, setFocusTarget] = useState<[number, number] | null>(null);
  const [focusSignal, setFocusSignal] = useState(0);

  const activeIndex = Math.max(
    0,
    GRID_LESSONS.findIndex((l) => l.id === activeLessonId)
  );
  const activeLesson = GRID_LESSONS[activeIndex] ?? GRID_LESSONS[0];
  const unlockedLessonIds = new Set<string>();
  GRID_LESSONS.forEach((lesson, idx) => {
    if (
      idx === 0 ||
      masteredLessonIds.has(GRID_LESSONS[idx - 1].id) ||
      masteredLessonIds.has(lesson.id)
    ) {
      unlockedLessonIds.add(lesson.id);
    }
  });
  const isCurrentLessonMastered = masteredLessonIds.has(activeLesson.id);
  const canGoNextLesson =
    activeIndex < GRID_LESSONS.length - 1 && isCurrentLessonMastered;

  // Advance simulated SCADA telemetry feed every second while playing
  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = Math.max(350, Math.round(1000 / simSpeed));
    const id = window.setInterval(() => {
      setTelemetry((prev) => computeTelemetrySnapshot(prev.tick + 1, scenario, prev));
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isPlaying, simSpeed, scenario]);

  // Dismiss click-to-inspect pop-up & inspector on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedStation(null);
        setSelectedLine(null);
        setInspectorOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleScenarioChange = (nextScenario: TelemetryScenario) => {
    setScenario(nextScenario);
    setTelemetry((prev) => computeTelemetrySnapshot(prev.tick + 1, nextScenario, prev));
  };

  const handleSelectStation = (station: SubstationNode | null) => {
    setSelectedStation(station);
    if (station) {
      setInspectorOpen(true);
      setRightPaneTab('inspector');
    }
  };

  const handleSelectLine = (line: PowerLine | null) => {
    setSelectedLine(line);
    if (line) {
      setInspectorOpen(true);
      setRightPaneTab('inspector');
    }
  };

  const handleSelectStationById = (id: string, focus = false) => {
    const station = NIGERIA_GRID.substations.find((s) => s.id === id);
    if (!station) return;
    setSelectedLine(null);
    setSelectedStation(station);
    setInspectorOpen(true);
    setRightPaneTab('inspector');
    if (!visibleVoltages[station.voltageKv]) {
      setVisibleVoltages((prev) => ({ ...prev, [station.voltageKv]: true }));
    }
    if (focus) {
      setFocusTarget(station.coordinates);
      setFocusSignal((s) => s + 1);
    }
  };

  const handleSelectLineById = (id: string) => {
    const line = NIGERIA_GRID.powerLines.find((l) => l.id === id);
    if (!line) return;
    setSelectedStation(null);
    setSelectedLine(line);
    setInspectorOpen(true);
    setRightPaneTab('inspector');
    if (!visibleVoltages[line.voltageKv]) {
      setVisibleVoltages((prev) => ({ ...prev, [line.voltageKv]: true }));
    }
  };

  const handleSelectLesson = (lesson: GridLesson) => {
    if (!unlockedLessonIds.has(lesson.id)) return;
    setActiveLessonId(lesson.id);
    setGuideStepIndex(0);
    setGuideOpen(true);
    if (lesson.preferredTab) {
      setActiveTab(lesson.preferredTab);
    }
    setVisibleVoltages(lesson.visibleVoltages);
    setShowDiscos(lesson.showDiscos);
    setShowTowers(lesson.showTowers);
    setShowPulses(lesson.showPulses);
    setAnnotationMode(lesson.annotationMode);
    if (lesson.scenario) {
      handleScenarioChange(lesson.scenario);
    }

    if (lesson.focusStationId) {
      const station = NIGERIA_GRID.substations.find(
        (s) => s.id === lesson.focusStationId
      );
      if (station) {
        setSelectedLine(null);
        setSelectedStation(station);
        setFocusTarget(station.coordinates);
        setFocusSignal((s) => s + 1);
      }
    } else {
      setSelectedStation(null);
      setSelectedLine(null);
      setResetSignal((s) => s + 1);
    }

    if (lesson.highlightLineId) {
      const line = NIGERIA_GRID.powerLines.find(
        (l) => l.id === lesson.highlightLineId
      );
      if (line) {
        setSelectedStation(null);
        setSelectedLine(line);
      }
    }
  };

  const handleCompleteStep = (stepId: string) => {
    const ownerLesson = GRID_LESSONS.find((l) =>
      l.steps.some((s) => s.id === stepId)
    );
    if (!ownerLesson) return;
    const stepIdx = ownerLesson.steps.findIndex((s) => s.id === stepId);
    if (stepIdx < 0) return;

    setCompletedStepIds((prev) => {
      const priorComplete = ownerLesson.steps
        .slice(0, stepIdx)
        .every((s) => prev.has(s.id));
      if (!priorComplete || prev.has(stepId)) return prev;
      const next = new Set(prev);
      next.add(stepId);
      return next;
    });
  };

  const handleMasterLesson = (lessonId: string) => {
    const lesson = GRID_LESSONS.find((l) => l.id === lessonId);
    if (!lesson) return;
    const allStepsVerified = lesson.steps.every((s) => completedStepIds.has(s.id));
    if (!allStepsVerified) return;

    setMasteredLessonIds((prev) => {
      if (prev.has(lessonId)) return prev;
      const next = new Set(prev);
      next.add(lessonId);
      return next;
    });
  };

  const handleRunLessonAction = (action: LessonActionType) => {
    switch (action) {
      case 'show-all':
        setVisibleVoltages({ 330: true, 132: true, 33: true });
        break;
      case 'isolate-330':
        setVisibleVoltages({ 330: true, 132: false, 33: false });
        break;
      case 'isolate-132':
        setVisibleVoltages({ 330: false, 132: true, 33: false });
        break;
      case 'set-normal':
        handleScenarioChange('normal');
        break;
      case 'set-peak':
        handleScenarioChange('peak');
        break;
      case 'set-stress':
        handleScenarioChange('stress');
        break;
      case 'open-controls':
        setDrawerOpen(true);
        setRightPaneTab('controls');
        setActiveTab('overview');
        break;
      case 'open-circuit':
        setDrawerOpen(true);
        setRightPaneTab('controls');
        setActiveTab('circuit');
        break;
      case 'open-maths':
        setDrawerOpen(true);
        setRightPaneTab('controls');
        setActiveTab('maths');
        break;
      case 'open-components':
        setDrawerOpen(true);
        setRightPaneTab('controls');
        setActiveTab('components');
        break;
      case 'focus-station':
        if (activeLesson.focusStationId) {
          handleSelectStationById(activeLesson.focusStationId, true);
        }
        break;
    }
  };

  const toggleVoltage = (kv: VoltageKv) => {
    setVisibleVoltages((prev) => ({ ...prev, [kv]: !prev[kv] }));
  };

  const activeStationCount = NIGERIA_GRID.substations.filter(
    (s) => visibleVoltages[s.voltageKv]
  ).length;
  const activeLineCount = NIGERIA_GRID.powerLines.filter(
    (l) => visibleVoltages[l.voltageKv]
  ).length;

  return (
    <main
      className={`paper-stage dark-control-room mode-${detailMode} ${hasRightDock ? 'has-right-dock' : ''} ${drawerOpen ? 'has-edu-drawer' : ''} ${inspectorOpen ? 'has-inspector' : ''}`}
    >
      {/* Main full-bleed geospatial MapLibre viewport */}
      <div className="canvas-viewport">
        {/* Ultra-compact single-row top bar (~40px) */}
        <div className="viewport-top-bar is-compact">
          <header className="editorial-header is-compact">
            <h1 className="editorial-title is-compact">Nigeria National Grid</h1>
            <span className="top-bar-divider" aria-hidden="true" />
            <span className="header-meta-pill is-telemetry mono">
              <i className={`tele-dot ${isPlaying ? 'is-live' : ''}`} />
              {detailMode === 'beginner' ? (
                <>
                  <span className="pill-domain-tag">GRID</span>
                  Powering {estimateHomesPowered(telemetry.totalGenerationMw)} ·{' '}
                  {describeFrequencyNarrative(telemetry.frequencyHz).headline}
                </>
              ) : (
                <>
                  <span className="pill-domain-tag">SCADA</span>
                  {activeStationCount} Nodes · {activeLineCount} Lines ·{' '}
                  {telemetry.frequencyHz.toFixed(2)} Hz ·{' '}
                  {(telemetry.avgBusVoltage330Kv / 330).toFixed(3)} p.u.
                </>
              )}
            </span>
          </header>

          <div className="top-bar-right">
            <div
              id="detail-mode-toggle"
              className="detail-mode-switch"
              role="radiogroup"
              aria-label="Interface detail mode"
            >
              <button
                id="mode-beginner-btn"
                type="button"
                role="radio"
                aria-checked={detailMode === 'beginner'}
                className={`detail-mode-btn is-beginner ${detailMode === 'beginner' ? 'is-active' : ''}`}
                onClick={() => handleDetailModeChange('beginner')}
                title="Beginner mode: simple narrative metrics and plain-English explanations"
              >
                Beginner
              </button>
              <button
                id="mode-technical-btn"
                type="button"
                role="radio"
                aria-checked={detailMode === 'technical'}
                className={`detail-mode-btn is-technical ${detailMode === 'technical' ? 'is-active' : ''}`}
                onClick={() => handleDetailModeChange('technical')}
                title="Technical mode: unfiltered engineering telemetry (MW, MVA, A, p.u., Hz, RTU tags)"
              >
                Technical
              </button>
            </div>

            <nav className="top-nav-cluster" aria-label="Workspace panels">
              <span className="nav-cluster-label mono">Panels</span>
              <button
                id="toggle-guide-btn"
                type="button"
                className={`inspector-toggle-btn is-learning-btn ${guideOpen ? 'is-active' : ''}`}
                aria-pressed={guideOpen}
                onClick={() => setGuideOpen((v) => !v)}
                title="Toggle docked guided walkthrough inside the right drawer"
              >
                <span className="btn-domain-dot is-learning" aria-hidden="true" />
                <span>Guide</span>
              </button>
              <button
                id="toggle-controls-btn"
                type="button"
                className={`inspector-toggle-btn is-nav-btn ${drawerOpen ? 'is-active' : ''}`}
                aria-pressed={drawerOpen}
                onClick={() => {
                  setDrawerOpen((v) => {
                    const next = !v;
                    if (next) setRightPaneTab('controls');
                    return next;
                  });
                }}
                title="Toggle Controls, Charts & Learning Drawer"
              >
                <span className="btn-domain-dot is-nav" aria-hidden="true" />
                <span>{drawerOpen ? 'Hide Controls' : 'Controls'}</span>
              </button>
              <button
                id="toggle-inspector-btn"
                type="button"
                className={`inspector-toggle-btn is-telemetry-btn ${inspectorOpen ? 'is-active' : ''}`}
                aria-pressed={inspectorOpen}
                onClick={() => {
                  setInspectorOpen((v) => {
                    const next = !v;
                    if (next) setRightPaneTab('inspector');
                    return next;
                  });
                }}
                title="Toggle dedicated Component Inspector panel"
              >
                <span className="inspector-dot" aria-hidden="true" />
                <span>Inspector</span>
              </button>
            </nav>
          </div>
        </div>

        <div className="map-area">
          <NigeriaGeoMap
            visibleVoltages={visibleVoltages}
            showDiscos={showDiscos}
            showTowers={showTowers}
            showPulses={showPulses}
            showStateLabels={showStateLabels}
            annotationMode={annotationMode}
            detailMode={detailMode}
            isPlaying={isPlaying}
            simSpeed={simSpeed}
            telemetry={telemetry}
            selectedStation={selectedStation}
            selectedLine={selectedLine}
            focusTarget={focusTarget}
            focusSignal={focusSignal}
            resetSignal={resetSignal}
            onSelectStation={handleSelectStation}
            onSelectLine={handleSelectLine}
            onZoomStation={(station) => {
              setFocusTarget(station.coordinates);
              setFocusSignal((s) => s + 1);
            }}
            onTraceStation={(station) => {
              setSelectedStation(station);
              setInspectorOpen(true);
              setDrawerOpen(true);
              setRightPaneTab('controls');
              setActiveTab('circuit');
            }}
            onToggleVoltage={toggleVoltage}
            onSetVoltages={setVisibleVoltages}
            onToggleDiscos={() => setShowDiscos((v) => !v)}
            onToggleTowers={() => setShowTowers((v) => !v)}
          />
        </div>

        {/* Ultra-slim docked bottom strip (~40px) — Modules expand on demand */}
        <div className="bottom-dock is-slim">
          {modulesOpen && (
            <div className="bottom-modules-drawer">
              <LessonStepper
                activeLessonId={activeLesson.id}
                completedIds={masteredLessonIds}
                unlockedIds={unlockedLessonIds}
                onSelectLesson={handleSelectLesson}
              />
            </div>
          )}
          <div className="bottom-slim-row">
            <div className="bottom-telemetry-zone">
              <span className="dock-domain-pill is-telemetry mono">
                {detailMode === 'technical' ? 'SCADA' : 'GRID'}
              </span>
              <BottomMetricCards
                telemetry={telemetry}
                isPlaying={isPlaying}
                detailMode={detailMode}
              />
            </div>
            <span className="dock-zone-divider" aria-hidden="true" />
            <div className="bottom-nav-zone">
              <button
                id="toggle-modules-btn"
                type="button"
                className={`modules-toggle-btn mono ${modulesOpen ? 'is-active' : ''}`}
                aria-expanded={modulesOpen}
                onClick={() => setModulesOpen((v) => !v)}
                title="Show or hide chapter & lesson navigation"
              >
                <span className="modules-nav-tag">NAV</span>
                <span>
                  Module {activeLesson.chapter}.{activeLesson.indexInChapter}
                </span>
                <span className="modules-mastery-count">
                  {masteredLessonIds.size}/{GRID_LESSONS.length}
                </span>
                <span aria-hidden="true">{modulesOpen ? '▾' : '▴'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Unified Dedicated Right-Side Drawer — Docks Guide, Controls & Inspector cleanly off the map */}
      {hasRightDock && (
        <aside
          id="right-side-dock"
          className="right-side-dock"
          aria-label="Walkthrough Guide, Controls, and Component Inspector drawer"
        >
          <div className="rsd-header">
            <div className="rsd-tab-group" role="tablist" aria-label="Right drawer sections">
              <button
                id="rsd-tab-guide-btn"
                type="button"
                className={`rsd-pill is-learning ${guideOpen ? 'is-active' : ''}`}
                aria-pressed={guideOpen}
                onClick={() => setGuideOpen((v) => !v)}
                title={guideOpen ? 'Hide walkthrough guide' : 'Show walkthrough guide'}
              >
                <span className="btn-domain-dot is-learning" aria-hidden="true" />
                <span>Guide</span>
              </button>
              <button
                id="rsd-tab-controls-btn"
                type="button"
                role="tab"
                aria-selected={effectiveRightTab === 'controls'}
                className={`rsd-pill is-nav ${effectiveRightTab === 'controls' ? 'is-active' : drawerOpen ? 'is-open' : ''}`}
                onClick={() => {
                  setDrawerOpen(true);
                  setRightPaneTab('controls');
                }}
                title="Show Controls, Charts & Lesson Drawer"
              >
                <span className="btn-domain-dot is-nav" aria-hidden="true" />
                <span>Controls</span>
              </button>
              <button
                id="rsd-tab-inspector-btn"
                type="button"
                role="tab"
                aria-selected={effectiveRightTab === 'inspector'}
                className={`rsd-pill is-telemetry ${effectiveRightTab === 'inspector' ? 'is-active' : inspectorOpen ? 'is-open' : ''}`}
                onClick={() => {
                  setInspectorOpen(true);
                  setRightPaneTab('inspector');
                }}
                title="Show Component Inspector"
              >
                <span className="inspector-dot" aria-hidden="true" />
                <span>Inspector</span>
              </button>
            </div>
            <button
              id="rsd-close-all-btn"
              type="button"
              className="rsd-close-btn"
              aria-label="Collapse right drawer"
              title="Collapse right drawer to maximize map"
              onClick={() => {
                setGuideOpen(false);
                setDrawerOpen(false);
                setInspectorOpen(false);
              }}
            >
              ×
            </button>
          </div>

          {guideOpen && (
            <div
              className={`rsd-guide-slot ${effectiveRightTab === null ? 'is-solo' : 'is-split'}`}
            >
              <GuidedCalloutBanner
                lesson={activeLesson}
                stepIndex={guideStepIndex}
                completedStepIds={completedStepIds}
                isMastered={masteredLessonIds.has(activeLesson.id)}
                onStepIndexChange={setGuideStepIndex}
                onCompleteStep={handleCompleteStep}
                onRunAction={handleRunLessonAction}
                onOpenTakeawayCheck={() => {
                  setDrawerOpen(true);
                  setRightPaneTab('controls');
                  setActiveTab('overview');
                  window.setTimeout(() => {
                    document
                      .getElementById('lesson-quick-check')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }, 80);
                }}
                onNextLesson={() => {
                  if (canGoNextLesson) {
                    handleSelectLesson(GRID_LESSONS[activeIndex + 1]);
                  }
                }}
                canGoNext={canGoNextLesson}
                onDismiss={() => setGuideOpen(false)}
              />

              {effectiveRightTab === null && (
                <div className="rsd-guide-context">
                  <div className="rsd-story-card is-map">
                    <span className="story-card-label mono">On the Map</span>
                    <p>{activeLesson.onMap}</p>
                  </div>
                  <div className="rsd-story-card is-dynamic">
                    <span className="story-card-label mono">Physical Dynamic</span>
                    <p>{activeLesson.physicalDynamic}</p>
                  </div>
                  <div className="rsd-story-card is-impact">
                    <span className="story-card-label mono">Why It Matters</span>
                    <p>{activeLesson.whyItMatters}</p>
                  </div>
                  <div className="rsd-quick-actions">
                    <button
                      type="button"
                      className="gb-btn is-primary"
                      onClick={() => {
                        setDrawerOpen(true);
                        setRightPaneTab('controls');
                      }}
                    >
                      Open Controls &amp; Quiz
                    </button>
                    <button
                      type="button"
                      className="gb-btn"
                      onClick={() => {
                        setInspectorOpen(true);
                        setRightPaneTab('inspector');
                      }}
                    >
                      Open Inspector
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {effectiveRightTab !== null && (
            <div className="rsd-content-slot">
              {effectiveRightTab === 'controls' && (
                <EducationDrawer
                  lesson={activeLesson}
                  telemetry={telemetry}
                  detailMode={detailMode}
                  onDetailModeChange={handleDetailModeChange}
                  isPlaying={isPlaying}
                  simSpeed={simSpeed}
                  scenario={scenario}
                  visibleVoltages={visibleVoltages}
                  showDiscos={showDiscos}
                  showTowers={showTowers}
                  showPulses={showPulses}
                  showStateLabels={showStateLabels}
                  annotationMode={annotationMode}
                  outlineThickness={outlineThickness}
                  bands={bands}
                  lightAngleDeg={lightAngleDeg}
                  hatching={hatching}
                  autoRotate={autoRotate}
                  selectedStation={selectedStation}
                  selectedLine={selectedLine}
                  onTogglePlaying={() => setIsPlaying((p) => !p)}
                  onCycleSpeed={() => setSimSpeed((s) => (s === 1 ? 2 : s === 2 ? 0.5 : 1))}
                  onScenarioChange={handleScenarioChange}
                  onToggleVoltage={toggleVoltage}
                  onToggleDiscos={() => setShowDiscos((v) => !v)}
                  onToggleTowers={() => setShowTowers((v) => !v)}
                  onTogglePulses={() => setShowPulses((v) => !v)}
                  onToggleStateLabels={() => setShowStateLabels((v) => !v)}
                  onAnnotationModeChange={setAnnotationMode}
                  onOutlineChange={setOutlineThickness}
                  onBandsChange={setBands}
                  onLightAngleChange={setLightAngleDeg}
                  onToggleHatching={() => setHatching((v) => !v)}
                  onToggleRotate={() => setAutoRotate((v) => !v)}
                  onResetView={() => {
                    setSelectedStation(null);
                    setSelectedLine(null);
                    setResetSignal((s) => s + 1);
                  }}
                  onSelectStationById={handleSelectStationById}
                  onSelectLineById={handleSelectLineById}
                  onClearSelection={() => {
                    setSelectedStation(null);
                    setSelectedLine(null);
                  }}
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  onPrevLesson={() => {
                    if (activeIndex > 0) handleSelectLesson(GRID_LESSONS[activeIndex - 1]);
                  }}
                  onNextLesson={() => {
                    if (canGoNextLesson) {
                      handleSelectLesson(GRID_LESSONS[activeIndex + 1]);
                    }
                  }}
                  canGoPrev={activeIndex > 0}
                  canGoNext={canGoNextLesson}
                  progressLabel={`${masteredLessonIds.size}/${GRID_LESSONS.length} mastered`}
                  completedStepIds={completedStepIds}
                  masteredLessonIds={masteredLessonIds}
                  onCompleteStep={handleCompleteStep}
                  onRunLessonAction={handleRunLessonAction}
                  onMasterLesson={handleMasterLesson}
                />
              )}

              {effectiveRightTab === 'inspector' && (
                <ComponentInspector
                  isOpen={inspectorOpen}
                  selectedStation={selectedStation}
                  selectedLine={selectedLine}
                  telemetry={telemetry}
                  hasLiveTelemetry={isPlaying}
                  detailMode={detailMode}
                  onClose={() => setInspectorOpen(false)}
                  onClearSelection={() => {
                    setSelectedStation(null);
                    setSelectedLine(null);
                  }}
                  onSelectStationById={handleSelectStationById}
                  onSelectLineById={handleSelectLineById}
                  onZoomStation={(station) => {
                    setFocusTarget(station.coordinates);
                    setFocusSignal((s) => s + 1);
                  }}
                  onOpenCircuitTab={() => {
                    setDrawerOpen(true);
                    setRightPaneTab('controls');
                    setActiveTab('circuit');
                  }}
                  onOpenMathsTab={() => {
                    setDrawerOpen(true);
                    setRightPaneTab('controls');
                    setActiveTab('maths');
                  }}
                />
              )}
            </div>
          )}
        </aside>
      )}
    </main>
  );
}

export default App;
