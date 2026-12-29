import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import {
  PLATE_TOP_Y,
  formatCoordPair,
  projectLonLat,
  voltagePalette,
  type SubstationNode,
} from '../data/nigeriaGrid';
import { getAlertLevel, type GridTelemetrySnapshot } from '../data/telemetryEngine';
import { CelMesh } from './CelMesh';
import { DEFAULT_INK_COLOR } from '../shaders/celOutlineShader';

export type AnnotationMode = 'key' | '330' | 'all' | 'off';

export interface SubstationLayerProps {
  stations: SubstationNode[];
  telemetry: GridTelemetrySnapshot;
  lightDir: THREE.Vector3;
  bands: number;
  outlineThickness: number;
  hatching: boolean;
  selectedId: string | null;
  onSelect: (station: SubstationNode) => void;
  onCloseSelection?: () => void;
  onZoomStation?: (station: SubstationNode) => void;
  onTraceStation?: (station: SubstationNode) => void;
  showLabelFor: (station: SubstationNode) => boolean;
}

function useSharedSubstationGeometries() {
  const geos = useMemo(() => {
    return {
      // 330kV & Generation bases
      plinth330: new THREE.BoxGeometry(0.56, 0.08, 0.44),
      controlHouse330: new THREE.BoxGeometry(0.24, 0.16, 0.16),
      txBlock330: new THREE.BoxGeometry(0.11, 0.14, 0.09),
      bushing: new THREE.CylinderGeometry(0.012, 0.018, 0.11, 6),
      gantryLeg: new THREE.BoxGeometry(0.025, 0.34, 0.025),
      gantryBeam: new THREE.BoxGeometry(0.38, 0.028, 0.028),
      mast: new THREE.CylinderGeometry(0.01, 0.024, 0.56, 6),
      scadaBeacon: new THREE.OctahedronGeometry(0.075, 0),

      // Hydro dam
      damWall: new THREE.BoxGeometry(0.62, 0.32, 0.22),
      damSpill: new THREE.BoxGeometry(0.42, 0.09, 0.26),
      damTower: new THREE.BoxGeometry(0.1, 0.42, 0.1),

      // Thermal/Gas plant
      turbineHall: new THREE.BoxGeometry(0.38, 0.24, 0.28),
      stack: new THREE.CylinderGeometry(0.042, 0.056, 0.58, 8),
      stackBand: new THREE.CylinderGeometry(0.046, 0.049, 0.06, 8),

      // 132kV Sub-transmission
      plinth132: new THREE.BoxGeometry(0.38, 0.06, 0.32),
      txBlock132: new THREE.BoxGeometry(0.09, 0.11, 0.08),
      gantryLeg132: new THREE.BoxGeometry(0.02, 0.24, 0.02),
      gantryBeam132: new THREE.BoxGeometry(0.26, 0.022, 0.022),
      kiosk132: new THREE.BoxGeometry(0.12, 0.11, 0.1),

      // 33/11kV Distribution injection
      plinth33: new THREE.BoxGeometry(0.24, 0.045, 0.22),
      txBlock33: new THREE.BoxGeometry(0.09, 0.095, 0.08),
      cabinet33: new THREE.BoxGeometry(0.065, 0.085, 0.065),

      // Ground selection, hover & warning reticle rings
      selectRing: new THREE.RingGeometry(0.38, 0.44, 32),
      hoverRing: new THREE.RingGeometry(0.41, 0.445, 32),
      warnRing: new THREE.RingGeometry(0.32, 0.36, 6),

      // Technical vertical load-bar gauge
      loadBar: new THREE.BoxGeometry(0.048, 1, 0.048),
      loadBarTrack: new THREE.BoxGeometry(0.06, 0.46, 0.016),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  return geos;
}

export function SubstationLayer({
  stations,
  telemetry,
  lightDir,
  bands,
  outlineThickness,
  hatching,
  selectedId,
  onSelect,
  onCloseSelection,
  onZoomStation,
  onTraceStation,
  showLabelFor,
}: SubstationLayerProps) {
  const geos = useSharedSubstationGeometries();
  const baseOutline = Math.min(outlineThickness, 0.016);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'default';
    };
  }, []);

  return (
    <group>
      {stations.map((station) => {
        const [x, z] = projectLonLat(station.coordinates[0], station.coordinates[1]);
        const live = telemetry.stations[station.id];
        const liveLoadPct = live?.loadPct ?? 60;
        const liveVoltageKv = live?.busVoltageKv ?? station.voltageKv;
        const alertLevel = getAlertLevel(liveLoadPct);
        const isSelected = selectedId === station.id;
        const isHovered = hoveredId === station.id;
        const isWarning = alertLevel === 'alert';
        const isElevated = alertLevel === 'elevated';
        const palette = voltagePalette(station.voltageKv);
        const showLabel = !isSelected && !isHovered && showLabelFor(station);
        const nodeScale = isSelected ? 1.09 : isHovered ? 1.07 : 1;
        const barHeight = Math.max(0.05, Math.min(1.15, liveLoadPct / 100) * 0.44);
        const barColor = isWarning
          ? '#c43b1e'
          : isElevated
            ? '#c98a2e'
            : palette.base;
        const barX =
          station.category === 'distribution-33' ? 0.17 : station.category === 'transmission-132' ? 0.24 : 0.34;

        const common = {
          lightDir,
          bands,
          outlineThickness: baseOutline,
          hatching,
          inkColor: DEFAULT_INK_COLOR,
          creaseThreshold: 22,
          edgeOpacity: isHovered || isSelected ? 0.96 : 0.78,
        };

        const labelHeight =
          station.category === 'generation'
            ? 0.92
            : station.category === 'transmission-330'
              ? 0.78
              : station.category === 'transmission-132'
                ? 0.56
                : 0.4;

        return (
          <group
            key={station.id}
            position={[x, PLATE_TOP_Y, z]}
            scale={nodeScale}
            onClick={(e) => {
              e.stopPropagation();
              onSelect(station);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHoveredId(station.id);
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              setHoveredId((prev) => (prev === station.id ? null : prev));
              document.body.style.cursor = 'default';
            }}
          >
            {/* Selection / Hover / Elevated / Alert technical ground reticles */}
            {isSelected && (
              <mesh
                geometry={geos.selectRing}
                rotation={[-Math.PI / 2, 0, 0]}
                position={[0, 0.016, 0]}
              >
                <meshBasicMaterial color={DEFAULT_INK_COLOR} />
              </mesh>
            )}
            {isHovered && !isSelected && (
              <mesh
                geometry={geos.hoverRing}
                rotation={[-Math.PI / 2, 0, 0]}
                position={[0, 0.015, 0]}
              >
                <meshBasicMaterial color={palette.line} transparent opacity={0.85} />
              </mesh>
            )}
            {isElevated && !isWarning && (
              <mesh
                geometry={geos.warnRing}
                rotation={[-Math.PI / 2, 0, 0]}
                position={[0, 0.014, 0]}
              >
                <meshBasicMaterial color="#c98a2e" transparent opacity={0.82} />
              </mesh>
            )}
            {isWarning && (
              <AlertPulseRing geometry={geos.warnRing} />
            )}

            {/* === HYDROELECTRIC GENERATION PLANT === */}
            {station.category === 'generation' && station.isHydro && (
              <group>
                <CelMesh
                  {...common}
                  geometry={geos.plinth330}
                  position={[0, 0.04, 0]}
                  color="#dfd7c8"
                  shadowColor="#b3a691"
                  highlightColor="#f3ede2"
                />
                <CelMesh
                  {...common}
                  geometry={geos.damWall}
                  position={[0, 0.24, -0.06]}
                  color="#cfc6b6"
                  shadowColor="#9d9281"
                  highlightColor="#ebe5da"
                />
                <CelMesh
                  {...common}
                  geometry={geos.damSpill}
                  position={[0, 0.12, 0.1]}
                  color="#6c919e"
                  shadowColor="#45636e"
                  highlightColor="#a5c2cc"
                />
                <CelMesh
                  {...common}
                  geometry={geos.damTower}
                  position={[-0.2, 0.29, -0.06]}
                  color="#b9b0a1"
                  shadowColor="#8a8173"
                  highlightColor="#e0d8cc"
                />
                <CelMesh
                  {...common}
                  geometry={geos.damTower}
                  position={[0.2, 0.29, -0.06]}
                  color="#b9b0a1"
                  shadowColor="#8a8173"
                  highlightColor="#e0d8cc"
                />
                <CelMesh
                  {...common}
                  geometry={geos.txBlock330}
                  position={[0, 0.15, 0.16]}
                  color={palette.base}
                  shadowColor={palette.shadow}
                  highlightColor={palette.highlight}
                />
              </group>
            )}

            {/* === THERMAL / GAS TURBINE GENERATION PLANT === */}
            {station.category === 'generation' && !station.isHydro && (
              <group>
                <CelMesh
                  {...common}
                  geometry={geos.plinth330}
                  position={[0, 0.04, 0]}
                  color="#ded5c5"
                  shadowColor="#afa38f"
                  highlightColor="#f2ece0"
                />
                <CelMesh
                  {...common}
                  geometry={geos.turbineHall}
                  position={[-0.06, 0.2, 0.04]}
                  color="#d9cbb7"
                  shadowColor="#a89882"
                  highlightColor="#efe7d9"
                />
                {/* Twin exhaust stacks with terracotta aviation bands */}
                {[-0.14, 0.1].map((sx, idx) => (
                  <group key={idx} position={[sx, 0, -0.11]}>
                    <CelMesh
                      {...common}
                      geometry={geos.stack}
                      position={[0, 0.37, 0]}
                      color="#c9bfb0"
                      shadowColor="#948a7b"
                      highlightColor="#ebe5dc"
                      creaseThreshold={38}
                    />
                    <CelMesh
                      {...common}
                      geometry={geos.stackBand}
                      position={[0, 0.56, 0]}
                      color={palette.base}
                      shadowColor={palette.shadow}
                      highlightColor={palette.highlight}
                      creaseThreshold={45}
                    />
                  </group>
                ))}
                <CelMesh
                  {...common}
                  geometry={geos.txBlock330}
                  position={[0.18, 0.15, 0.09]}
                  color={palette.base}
                  shadowColor={palette.shadow}
                  highlightColor={palette.highlight}
                />
              </group>
            )}

            {/* === 330kV TCN TRANSMISSION HUB === */}
            {station.category === 'transmission-330' && (
              <group>
                <CelMesh
                  {...common}
                  geometry={geos.plinth330}
                  position={[0, 0.04, 0]}
                  color="#e3dacb"
                  shadowColor="#b5a996"
                  highlightColor="#f6f1e7"
                />
                {/* Control House */}
                <CelMesh
                  {...common}
                  geometry={geos.controlHouse330}
                  position={[-0.13, 0.16, 0.1]}
                  color="#ebe2d3"
                  shadowColor="#bfb29d"
                  highlightColor="#faf6ee"
                />
                {/* Step-up / Auto-transformers */}
                {[-0.12, 0.03, 0.17].map((tx, idx) => (
                  <group key={idx} position={[tx, 0.15, -0.09]}>
                    <CelMesh
                      {...common}
                      geometry={geos.txBlock330}
                      color={palette.base}
                      shadowColor={palette.shadow}
                      highlightColor={palette.highlight}
                    />
                    <CelMesh
                      {...common}
                      geometry={geos.bushing}
                      position={[0, 0.12, 0]}
                      color="#f0e8da"
                      shadowColor="#bfb5a3"
                      highlightColor="#ffffff"
                      outlineThickness={0}
                      creaseThreshold={-1}
                    />
                  </group>
                ))}
                {/* Steel H-frame gantry portal */}
                <CelMesh
                  {...common}
                  geometry={geos.gantryLeg}
                  position={[-0.18, 0.25, -0.09]}
                  color="#5b544c"
                  shadowColor="#39332d"
                  highlightColor="#8a8076"
                  outlineThickness={0}
                />
                <CelMesh
                  {...common}
                  geometry={geos.gantryLeg}
                  position={[0.18, 0.25, -0.09]}
                  color="#5b544c"
                  shadowColor="#39332d"
                  highlightColor="#8a8076"
                  outlineThickness={0}
                />
                <CelMesh
                  {...common}
                  geometry={geos.gantryBeam}
                  position={[0, 0.41, -0.09]}
                  color="#5b544c"
                  shadowColor="#39332d"
                  highlightColor="#8a8076"
                  outlineThickness={0}
                />
                {/* Special brass octahedron beacon for Osogbo National SCADA Master */}
                {station.isScadaMaster && (
                  <group position={[0.16, 0, 0.11]}>
                    <CelMesh
                      {...common}
                      geometry={geos.mast}
                      position={[0, 0.32, 0]}
                      color="#5b544c"
                      outlineThickness={0}
                      creaseThreshold={-1}
                    />
                    <CelMesh
                      {...common}
                      geometry={geos.scadaBeacon}
                      position={[0, 0.65, 0]}
                      color="#d4a052"
                      shadowColor="#996c2a"
                      highlightColor="#f3d49c"
                    />
                  </group>
                )}
              </group>
            )}

            {/* === 132kV SUB-TRANSMISSION SUBSTATION === */}
            {station.category === 'transmission-132' && (
              <group>
                <CelMesh
                  {...common}
                  geometry={geos.plinth132}
                  position={[0, 0.03, 0]}
                  color="#e2dad0"
                  shadowColor="#b5aba0"
                  highlightColor="#f4efe8"
                />
                <CelMesh
                  {...common}
                  geometry={geos.kiosk132}
                  position={[-0.08, 0.115, 0.07]}
                  color="#ebe3d5"
                  shadowColor="#bcb1a0"
                  highlightColor="#faf6ef"
                />
                <CelMesh
                  {...common}
                  geometry={geos.txBlock132}
                  position={[0.07, 0.115, -0.06]}
                  color={palette.base}
                  shadowColor={palette.shadow}
                  highlightColor={palette.highlight}
                />
                <CelMesh
                  {...common}
                  geometry={geos.gantryLeg132}
                  position={[-0.12, 0.18, -0.06]}
                  color="#4d5a60"
                  outlineThickness={0}
                />
                <CelMesh
                  {...common}
                  geometry={geos.gantryLeg132}
                  position={[0.12, 0.18, -0.06]}
                  color="#4d5a60"
                  outlineThickness={0}
                />
                <CelMesh
                  {...common}
                  geometry={geos.gantryBeam132}
                  position={[0, 0.29, -0.06]}
                  color="#4d5a60"
                  outlineThickness={0}
                />
              </group>
            )}

            {/* === 33/11kV DISTRIBUTION INJECTION === */}
            {station.category === 'distribution-33' && (
              <group>
                <CelMesh
                  {...common}
                  geometry={geos.plinth33}
                  position={[0, 0.022, 0]}
                  color="#e5ddcf"
                  shadowColor="#b9ae9c"
                  highlightColor="#f6f1e8"
                />
                <CelMesh
                  {...common}
                  geometry={geos.txBlock33}
                  position={[0.04, 0.09, -0.02]}
                  color={palette.base}
                  shadowColor={palette.shadow}
                  highlightColor={palette.highlight}
                />
                <CelMesh
                  {...common}
                  geometry={geos.cabinet33}
                  position={[-0.055, 0.085, 0.04]}
                  color="#dcd2c2"
                  shadowColor="#ada290"
                  highlightColor="#efe9de"
                />
              </group>
            )}

            {/* Live technical vertical load-bar gauge */}
            <group position={[barX, 0, 0.14]}>
              <mesh geometry={geos.loadBarTrack} position={[0, 0.23, -0.015]}>
                <meshBasicMaterial color={DEFAULT_INK_COLOR} transparent opacity={0.18} />
              </mesh>
              <mesh
                geometry={geos.loadBar}
                position={[0, barHeight * 0.5, 0]}
                scale={[1, barHeight, 1]}
              >
                <meshBasicMaterial color={barColor} />
              </mesh>
            </group>

            {/* Technical annotation callout with vertical hairline leader */}
            {showLabel && (
              <Html
                position={[0, labelHeight, 0]}
                center
                zIndexRange={[15, 40]}
              >
                <button
                  type="button"
                  className={`tech-callout kv-${station.voltageKv} ${isWarning ? 'is-warning' : isElevated ? 'is-elevated' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(station);
                  }}
                >
                  <span className="callout-code">
                    <i className={`callout-dot level-${alertLevel}`} />
                    {station.code}
                  </span>
                  <span className="callout-meta">
                    {liveVoltageKv.toFixed(0)}kV · {liveLoadPct}%
                  </span>
                  <span className="callout-leader" aria-hidden="true" />
                </button>
              </Html>
            )}

            {/* Subtle Hover Tooltip (non-selected nodes) */}
            {isHovered && !isSelected && (
              <Html
                position={[0, labelHeight + 0.14, 0]}
                center
                zIndexRange={[45, 58]}
                style={{ pointerEvents: 'none' }}
              >
                <div className={`hover-tooltip kv-${station.voltageKv} ${isWarning ? 'is-warning' : ''}`}>
                  <div className="hover-tooltip-head">
                    <span className="mono">{station.code}</span>
                    <span className="hover-tooltip-kv">{station.voltageKv} kV</span>
                  </div>
                  <div className="hover-tooltip-name">{station.name}</div>
                  <div className="hover-tooltip-meta mono">
                    Load {liveLoadPct}% · {(live?.busVoltageKv ?? station.voltageKv).toFixed(1)} kV · Click to inspect
                  </div>
                </div>
              </Html>
            )}

            {/* Click-to-Inspect Technical Metrics Pop-Up */}
            {isSelected && (
              <Html
                position={[0, labelHeight + 0.08, 0]}
                center
                zIndexRange={[60, 95]}
              >
                <div
                  className={`node-popup kv-${station.voltageKv} ${isWarning ? 'is-warning' : ''}`}
                  role="dialog"
                  aria-label={`${station.name} technical specifications`}
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <div className="node-popup-head">
                    <div>
                      <div className="node-popup-eyebrow">
                        <span className="mono">{station.code}</span>
                        <span>· {station.voltageKv} kV</span>
                        <span className={`status-tag status-${live?.status ?? station.status}`}>
                          {(live?.status ?? station.status).toUpperCase()}
                        </span>
                      </div>
                      <h3 className="node-popup-title">{station.name}</h3>
                      <p className="node-popup-sub">
                        {station.state} · {station.operator}
                      </p>
                    </div>
                    {onCloseSelection && (
                      <button
                        type="button"
                        className="icon-close-btn"
                        aria-label="Close pop-up"
                        onClick={onCloseSelection}
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {/* Inline live load meter */}
                  <div className="node-popup-meter">
                    <div className="meter-label-row">
                      <span>Live Load</span>
                      <span className="mono">
                        {(live?.loadMw ?? 0).toFixed(1)} MW ({liveLoadPct}%)
                      </span>
                    </div>
                    <div className="meter-track">
                      <div
                        className={`meter-fill ${isWarning ? 'is-warning' : ''}`}
                        style={{
                          width: `${Math.min(100, Math.max(4, liveLoadPct))}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                  </div>

                  <dl className="node-popup-grid">
                    <div>
                      <dt>Bus Voltage</dt>
                      <dd className="mono">
                        {(live?.busVoltageKv ?? station.voltageKv).toFixed(1)} kV
                      </dd>
                    </div>
                    <div>
                      <dt>Frequency</dt>
                      <dd className="mono">
                        {(live?.frequencyHz ?? 50).toFixed(2)} Hz
                      </dd>
                    </div>
                    <div>
                      <dt>Installed Cap.</dt>
                      <dd className="mono">
                        {station.installedCapacityMw != null
                          ? `${station.installedCapacityMw} MW`
                          : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt>Equipment</dt>
                      <dd className="mono">
                        {station.transformerCount > 0 ? `${station.transformerCount} Tx` : '—'}
                        {station.generatorCount > 0 ? ` · ${station.generatorCount} Gen` : ''}
                      </dd>
                    </div>
                    <div className="span-2">
                      <dt>WGS84 Coordinates</dt>
                      <dd className="mono">{formatCoordPair(station.coordinates)}</dd>
                    </div>
                  </dl>

                  <div className="node-popup-actions">
                    {onZoomStation && (
                      <button
                        type="button"
                        className="chip-btn is-active"
                        onClick={() => onZoomStation(station)}
                      >
                        Zoom In
                      </button>
                    )}
                    {onTraceStation && (
                      <button
                        type="button"
                        className="chip-btn"
                        onClick={() => onTraceStation(station)}
                      >
                        Trace Path
                      </button>
                    )}
                  </div>

                  <span className="node-popup-stem" aria-hidden="true" />
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

function AlertPulseRing({ geometry }: { geometry: THREE.BufferGeometry }) {
  const ringRef = useRef<THREE.Mesh | null>(null);
  const matRef = useRef<THREE.MeshBasicMaterial | null>(null);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    const wave = (Math.sin(t * 4.2) + 1) * 0.5;
    if (ringRef.current) {
      const s = 1.0 + wave * 0.34;
      ringRef.current.scale.set(s, s, 1);
    }
    if (matRef.current) {
      matRef.current.opacity = 0.92 - wave * 0.42;
    }
  });

  return (
    <mesh
      ref={ringRef}
      geometry={geometry}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.017, 0]}
    >
      <meshBasicMaterial ref={matRef} color="#c43b1e" transparent opacity={0.85} />
    </mesh>
  );
}
