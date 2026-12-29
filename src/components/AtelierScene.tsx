import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  KEY_HUB_IDS,
  NIGERIA_GRID,
  PLATE_TOP_Y,
  projectLonLat,
  type PowerLine,
  type SubstationNode,
  type VoltageKv,
} from '../data/nigeriaGrid';
import type { GridTelemetrySnapshot } from '../data/telemetryEngine';
import { NigeriaDraftPlate } from './NigeriaDraftPlate';
import { SubstationLayer, type AnnotationMode } from './SubstationModel';
import { TransmissionLines } from './TransmissionLines';

export interface AtelierSceneProps {
  outlineThickness: number;
  bands: number;
  lightAngleDeg: number;
  hatching: boolean;
  autoRotate: boolean;
  resetSignal: number;
  visibleVoltages: Record<VoltageKv, boolean>;
  showDiscos: boolean;
  showTowers: boolean;
  showPulses: boolean;
  isPlaying: boolean;
  simSpeed: number;
  telemetry: GridTelemetrySnapshot;
  showStateLabels: boolean;
  annotationMode: AnnotationMode;
  selectedStation: SubstationNode | null;
  selectedLine: PowerLine | null;
  focusTarget: [number, number] | null;
  focusSignal: number;
  onSelectStation: (station: SubstationNode | null) => void;
  onSelectLine: (line: PowerLine | null) => void;
  onZoomStation?: (station: SubstationNode) => void;
  onTraceStation?: (station: SubstationNode) => void;
}

const DEFAULT_CAMERA_POS = new THREE.Vector3(11.5, 13.5, 14.5);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.25, 0.15);
const DEFAULT_ZOOM = 44;

export function AtelierScene({
  outlineThickness,
  bands,
  lightAngleDeg,
  hatching,
  autoRotate,
  resetSignal,
  visibleVoltages,
  showDiscos,
  showTowers,
  showPulses,
  isPlaying,
  simSpeed,
  telemetry,
  showStateLabels,
  annotationMode,
  selectedStation,
  selectedLine,
  focusTarget,
  focusSignal,
  onSelectStation,
  onSelectLine,
  onZoomStation,
  onTraceStation,
}: AtelierSceneProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const gridGroupRef = useRef<THREE.Group | null>(null);

  const lightDir = useMemo(() => {
    const rad = THREE.MathUtils.degToRad(lightAngleDeg);
    return new THREE.Vector3(Math.cos(rad) * 14, 16, Math.sin(rad) * 14);
  }, [lightAngleDeg]);

  const filteredStations = useMemo(
    () => NIGERIA_GRID.substations.filter((s) => visibleVoltages[s.voltageKv]),
    [visibleVoltages]
  );

  const filteredLines = useMemo(
    () => NIGERIA_GRID.powerLines.filter((l) => visibleVoltages[l.voltageKv]),
    [visibleVoltages]
  );

  const showLabelFor = useMemo(() => {
    return (station: SubstationNode) => {
      if (annotationMode === 'off') return false;
      if (annotationMode === 'all') return true;
      if (annotationMode === '330') return station.voltageKv === 330;
      return KEY_HUB_IDS.has(station.id) || station.isScadaMaster || station.status === 'warning';
    };
  }, [annotationMode]);

  // Reset full Nigeria orthographic view
  useEffect(() => {
    if (resetSignal === 0) return;
    const controls = controlsRef.current;
    if (!controls) return;
    if (gridGroupRef.current) {
      gridGroupRef.current.rotation.y = 0;
    }
    controls.object.position.copy(DEFAULT_CAMERA_POS);
    controls.target.copy(DEFAULT_TARGET);
    if (controls.object instanceof THREE.OrthographicCamera) {
      controls.object.zoom = DEFAULT_ZOOM;
      controls.object.updateProjectionMatrix();
    }
    controls.update();
  }, [resetSignal]);

  // Focus camera tightly onto a selected substation's GIS coordinate
  useEffect(() => {
    if (focusSignal === 0 || !focusTarget) return;
    const controls = controlsRef.current;
    if (!controls) return;
    const [x, z] = projectLonLat(focusTarget[0], focusTarget[1]);
    controls.target.set(x, PLATE_TOP_Y + 0.25, z);
    controls.object.position.set(x + 5.2, 6.2, z + 6.4);
    if (controls.object instanceof THREE.OrthographicCamera) {
      controls.object.zoom = 135;
      controls.object.updateProjectionMatrix();
    }
    controls.update();
  }, [focusSignal, focusTarget]);

  useFrame((_state, delta) => {
    if (autoRotate && gridGroupRef.current) {
      gridGroupRef.current.rotation.y += delta * 0.12;
    }
  });

  return (
    <>
      <OrbitControls
        ref={controlsRef}
        target={[DEFAULT_TARGET.x, DEFAULT_TARGET.y, DEFAULT_TARGET.z]}
        enableDamping
        dampingFactor={0.075}
        minZoom={24}
        maxZoom={220}
        minPolarAngle={0.18}
        maxPolarAngle={Math.PI / 2 - 0.08}
      />

      <ambientLight intensity={0.75} color="#fff9f0" />
      <directionalLight
        position={[lightDir.x, lightDir.y, lightDir.z]}
        intensity={1.05}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-camera-near={1}
        shadow-camera-far={45}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />

      {/* Click empty paper to clear selection */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.02, 0]}
        onClick={() => {
          onSelectStation(null);
          onSelectLine(null);
        }}
      >
        <planeGeometry args={[80, 80]} />
        <meshBasicMaterial transparent opacity={0} />
      </mesh>

      <group ref={gridGroupRef}>
        <NigeriaDraftPlate
          showDiscos={showDiscos}
          showStateLabels={showStateLabels}
        />

        <TransmissionLines
          lines={filteredLines}
          showTowers={showTowers}
          showPulses={showPulses}
          isPlaying={isPlaying}
          simSpeed={simSpeed}
          telemetry={telemetry}
          selectedLineId={selectedLine?.id ?? null}
          onSelectLine={(line) => {
            onSelectStation(null);
            onSelectLine(line);
          }}
        />

        <SubstationLayer
          stations={filteredStations}
          telemetry={telemetry}
          lightDir={lightDir}
          bands={bands}
          outlineThickness={outlineThickness}
          hatching={hatching}
          selectedId={selectedStation?.id ?? null}
          onSelect={(station) => {
            onSelectLine(null);
            onSelectStation(station);
          }}
          onCloseSelection={() => onSelectStation(null)}
          onZoomStation={onZoomStation}
          onTraceStation={onTraceStation}
          showLabelFor={showLabelFor}
        />
      </group>
    </>
  );
}
