import { useEffect, useState } from 'react';
import { NigeriaGeoMap } from './components/NigeriaGeoMap';
import { EducationDrawer, type DrawerTab } from './components/EducationDrawer';
import { ComponentInspector } from './components/ComponentInspector';
import { LessonStepper } from './components/LessonStepper';
import { BottomMetricCards } from './components/BottomMetricCards';
import {
  NIGERIA_GRID,
  type PowerLine,
  type SubstationNode,
  type VoltageKv,
} from './data/nigeriaGrid';
import { GRID_LESSONS, type GridLesson } from './data/gridLessons';
import {
  computeTelemetrySnapshot,
  type GridTelemetrySnapshot,
  type TelemetryScenario,
} from './data/telemetryEngine';
import type { AnnotationMode } from './components/SubstationModel';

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

  // Educational lesson & drawer tab state
  const [activeLessonId, setActiveLessonId] = useState<string>(GRID_LESSONS[0].id);
  const [completedLessonIds, setCompletedLessonIds] = useState<Set<string>>(
    () => new Set([GRID_LESSONS[0].id])
  );
  const [activeTab, setActiveTab] = useState<DrawerTab>('overview');
  const [inspectorOpen, setInspectorOpen] = useState(false);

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
    if (station) setInspectorOpen(true);
  };

  const handleSelectLine = (line: PowerLine | null) => {
    setSelectedLine(line);
    if (line) setInspectorOpen(true);
  };

  const handleSelectStationById = (id: string, focus = false) => {
    const station = NIGERIA_GRID.substations.find((s) => s.id === id);
    if (!station) return;
    setSelectedLine(null);
    setSelectedStation(station);
    setInspectorOpen(true);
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
    if (!visibleVoltages[line.voltageKv]) {
      setVisibleVoltages((prev) => ({ ...prev, [line.voltageKv]: true }));
    }
  };

  const handleSelectLesson = (lesson: GridLesson) => {
    setActiveLessonId(lesson.id);
    setCompletedLessonIds((prev) => {
      const next = new Set(prev);
      next.add(lesson.id);
      return next;
    });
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
      className={`paper-stage has-edu-drawer dark-control-room ${inspectorOpen ? 'has-inspector' : ''}`}
    >
      {/* Main true geospatial MapLibre viewport (3-row flex column: top bar / map / bottom dock) */}
      <div className="canvas-viewport">
        {/* Docked non-overlapping top bar for brand header + live metrics */}
        <div className="viewport-top-bar">
          <header className="editorial-header">
            <p className="editorial-eyebrow">
              <i className={`tele-dot ${isPlaying ? 'is-live' : ''}`} />
              WGS84 Geospatial SCADA · {activeStationCount} Nodes · {activeLineCount} Lines
            </p>
            <h1 className="editorial-title">Nigeria National Grid</h1>
            <p className="editorial-subtitle">
              Live Control Room · Osogbo NCC · 50 Hz
            </p>
          </header>

          <div className="top-bar-right">
            <button
              id="toggle-inspector-btn"
              type="button"
              className={`inspector-toggle-btn ${inspectorOpen ? 'is-active' : ''}`}
              aria-pressed={inspectorOpen}
              onClick={() => setInspectorOpen((v) => !v)}
              title="Toggle dedicated Component Inspector panel"
            >
              <span className="inspector-dot" aria-hidden="true" />
              <span>Inspector</span>
            </button>
          </div>
        </div>

        <div className="map-area">
          <NigeriaGeoMap
            visibleVoltages={visibleVoltages}
            showDiscos={showDiscos}
            showPulses={showPulses}
            showStateLabels={showStateLabels}
            annotationMode={annotationMode}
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
              setActiveTab('circuit');
            }}
            onToggleVoltage={toggleVoltage}
            onSetVoltages={setVisibleVoltages}
          />
        </div>

        {/* Docked bottom panel: dedicated summary metric cards + navigation stepper */}
        <div className="bottom-dock">
          <BottomMetricCards telemetry={telemetry} isPlaying={isPlaying} />
          <div className="bottom-nav-wrap">
            <p className="viewport-hint" aria-hidden="true">
              Drag to pan · Scroll to zoom · Click any substation or corridor
            </p>
            <LessonStepper
              activeLessonId={activeLesson.id}
              completedIds={completedLessonIds}
              onSelectLesson={handleSelectLesson}
            />
          </div>
        </div>
      </div>

      {/* Right-hand 4-tab Educational Drawer */}
      <EducationDrawer
        lesson={activeLesson}
        telemetry={telemetry}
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
          if (activeIndex < GRID_LESSONS.length - 1) {
            handleSelectLesson(GRID_LESSONS[activeIndex + 1]);
          }
        }}
        canGoPrev={activeIndex > 0}
        canGoNext={activeIndex < GRID_LESSONS.length - 1}
        progressLabel={`${completedLessonIds.size}/${GRID_LESSONS.length} done`}
      />

      {/* Dedicated Right-Hand Component Inspector Panel */}
      <ComponentInspector
        isOpen={inspectorOpen}
        selectedStation={selectedStation}
        selectedLine={selectedLine}
        telemetry={telemetry}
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
        onOpenCircuitTab={() => setActiveTab('circuit')}
        onOpenMathsTab={() => setActiveTab('maths')}
      />
    </main>
  );
}

export default App;
