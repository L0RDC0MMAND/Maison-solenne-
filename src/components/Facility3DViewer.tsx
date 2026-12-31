import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { SubstationNode } from '../data/nigeriaGrid';
import { getAlertLevel, type StationTelemetry } from '../data/telemetryEngine';
import type { DetailMode } from '../data/detailMode';
import type {
  EquipmentKind,
  SelectedEquipmentAsset,
} from '../data/equipmentEducation';
import { EquipmentBreakdownCard } from './EquipmentBreakdownCard';

export interface Facility3DViewerProps {
  station: SubstationNode;
  /** Optional live/simulated telemetry — falls back to static dataset specifications when omitted */
  live?: StationTelemetry | null;
  detailMode?: DetailMode;
  selectedAssetId?: string | null;
  onSelectEquipment?: (asset: SelectedEquipmentAsset | null) => void;
}

type ViewPreset = 'iso' | 'bay' | 'switchgear' | 'plan';

interface FacilityAsset {
  id: string;
  shortTag: string;
  label: string;
  detail: string;
  status: 'normal' | 'elevated' | 'alert';
  focusPos: [number, number, number];
  camOffset: [number, number, number];
  labelPos: [number, number, number];
  kind: EquipmentKind;
}

function statusHex(level: 'normal' | 'elevated' | 'alert'): string {
  if (level === 'alert') return '#ef4444';
  if (level === 'elevated') return '#f59e0b';
  return '#10b981';
}

function buildFacilityAssets(
  station: SubstationNode,
  live?: StationTelemetry | null
): FacilityAsset[] {
  const hasLiveLoad = live != null && Number.isFinite(live.loadPct);
  const loadPct = hasLiveLoad ? live.loadPct : 0;
  const busVoltageKv = live?.busVoltageKv ?? station.busVoltageKv ?? station.voltageKv;
  const frequencyHz = live?.frequencyHz ?? station.frequencyHz ?? 50;
  const lvl: 'normal' | 'elevated' | 'alert' = hasLiveLoad ? getAlertLevel(loadPct) : 'normal';
  const assets: FacilityAsset[] = [];
  const prefix = station.code.split('-')[0] || 'ST';
  const isGen = station.category === 'generation';
  const isHydro = station.isHydro;
  const is330 = station.voltageKv >= 330;
  const is33 = station.category === 'distribution-33';

  const txCount = Math.max(
    1,
    Math.min(4, station.transformerCount > 0 ? station.transformerCount : is330 ? 3 : is33 ? 1 : 2)
  );
  const genCount = isGen
    ? Math.max(1, Math.min(4, station.generatorCount > 0 ? station.generatorCount : 2))
    : 0;

  if (isGen && isHydro) {
    assets.push({
      id: 'dam-wall',
      shortTag: 'DAM',
      label: 'Concrete Dam & Spillway',
      detail: `Headwater intake · ${station.installedCapacityMw ?? 0} MW plant`,
      status: 'normal',
      focusPos: [-2.6, 0.9, -1.6],
      camOffset: [4.2, 2.8, 4.4],
      labelPos: [-2.6, 2.05, -1.6],
      kind: 'dam',
    });
    for (let i = 0; i < genCount; i++) {
      const z = -1.6 + i * 1.15;
      assets.push({
        id: `gen-${i + 1}`,
        shortTag: `HG-${i + 1}`,
        label: `Hydro Unit ${i + 1}`,
        detail: `${Math.round((station.installedCapacityMw ?? 600) / genCount)} MW turbine`,
        status: lvl,
        focusPos: [-0.8, 0.65, z],
        camOffset: [3.2, 2.2, 3.0],
        labelPos: [-0.8, 1.55, z],
        kind: 'gen',
      });
    }
  } else if (isGen) {
    for (let i = 0; i < genCount; i++) {
      const x = -2.2 + i * 1.15;
      assets.push({
        id: `gt-${i + 1}`,
        shortTag: `GT-${i + 1}`,
        label: `Turbine Stack ${i + 1}`,
        detail: `Gas/Steam unit · ${Math.round((station.installedCapacityMw ?? 600) / genCount)} MW`,
        status: lvl,
        focusPos: [x, 1.1, -1.6],
        camOffset: [3.0, 2.4, 3.6],
        labelPos: [x, 2.55, -1.6],
        kind: 'stack',
      });
    }
  }

  // Power Transformers
  const txStartX = isGen ? -1.4 : -(txCount - 1) * 0.95;
  for (let i = 0; i < txCount; i++) {
    const x = isGen ? txStartX + i * 1.3 : txStartX + i * 1.9;
    const z = isGen ? 0.5 : -0.3;
    const mva = is330 ? 150 : is33 ? 15 : 60;
    const txRatio = `${station.voltageKv}/${station.voltageKv === 330 ? 132 : station.voltageKv === 132 ? 33 : 11}kV`;
    assets.push({
      id: `tx-${i + 1}`,
      shortTag: `${prefix}-T${i + 1}`,
      label: `${prefix}-T${i + 1} · ${mva} MVA`,
      detail: hasLiveLoad
        ? `${txRatio} auto-transformer · ${Math.min(100, loadPct + (i % 2 === 0 ? 1 : -2))}% load`
        : `${txRatio} transformer · rated static spec`,
      status: i === 0 && lvl !== 'normal' ? lvl : 'normal',
      focusPos: [x, 0.55, z],
      camOffset: [2.4, 1.6, 2.6],
      labelPos: [x, 1.32, z],
      kind: 'tx',
    });
  }

  // Overhead Busbar A/B
  assets.push({
    id: 'bus-ab',
    shortTag: 'Bus A/B',
    label: `${station.voltageKv}kV BUS A/B · ${busVoltageKv.toFixed(1)}kV`,
    detail: `Main & reserve tubular aluminium busbars · ${frequencyHz.toFixed(2)} Hz`,
    status: lvl,
    focusPos: [0, 1.4, -1.35],
    camOffset: [3.2, 1.9, 4.2],
    labelPos: [0, 1.85, -1.35],
    kind: 'bus',
  });

  // CT/CVT Instrument Bay
  assets.push({
    id: 'ct-cvt',
    shortTag: 'CT/CVT',
    label: `CT/CVT · ${station.voltageKv}kV`,
    detail: 'Current & capacitive voltage transformers (SCADA metering)',
    status: 'normal',
    focusPos: [-0.95, 0.65, 1.1],
    camOffset: [2.2, 1.4, 2.5],
    labelPos: [-0.95, 1.25, 1.1],
    kind: 'ct',
  });

  // Circuit Breakers / Switchgear
  assets.push({
    id: is33 ? 'swg' : 'cb-bay',
    shortTag: is33 ? 'SWG' : `CB-${prefix}`,
    label: is33 ? '33/11kV Switchgear' : `SF6 Breaker Bay`,
    detail: is33
      ? 'Indoor MV vacuum circuit breaker lineup'
      : `${station.voltageKv}kV live-tank SF6 breaker & isolator`,
    status: 'normal',
    focusPos: [0.95, 0.55, 1.1],
    camOffset: [2.2, 1.4, 2.5],
    labelPos: [0.95, 1.15, 1.1],
    kind: is33 ? 'swg' : 'cb',
  });

  // Control House
  assets.push({
    id: 'ctl-house',
    shortTag: 'CTL',
    label: station.isScadaMaster ? 'NCC SCADA Control Bldg' : 'Control & Relay House',
    detail: `RTU-${prefix}-${station.voltageKv} · Protection relays & DC bank`,
    status: 'normal',
    focusPos: [2.45, 0.55, 1.4],
    camOffset: [2.8, 1.7, 2.8],
    labelPos: [2.45, 1.42, 1.4],
    kind: 'ctl',
  });

  return assets;
}

const PRESET_VIEWS: Record<
  ViewPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  iso: { pos: [6.4, 4.4, 6.8], target: [0, 0.45, 0] },
  bay: { pos: [3.2, 2.3, 4.6], target: [-0.4, 0.55, -0.3] },
  switchgear: { pos: [0.4, 2.0, 4.8], target: [0, 0.65, 0.6] },
  plan: { pos: [0.01, 9.2, 0.01], target: [0, 0, 0] },
};

function CameraRig({
  targetPos,
  targetLookAt,
  controlsRef,
}: {
  targetPos: [number, number, number] | null;
  targetLookAt: [number, number, number] | null;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  const desiredPos = useMemo(() => new THREE.Vector3(), []);
  const desiredTarget = useMemo(() => new THREE.Vector3(), []);
  const activeRef = useRef(false);

  useEffect(() => {
    if (targetPos && targetLookAt) {
      desiredPos.set(...targetPos);
      desiredTarget.set(...targetLookAt);
      activeRef.current = true;
    }
  }, [targetPos, targetLookAt, desiredPos, desiredTarget]);

  useFrame((_, delta) => {
    if (!activeRef.current || !controlsRef.current) return;
    const t = Math.min(1, delta * 5.2);
    camera.position.lerp(desiredPos, t);
    controlsRef.current.target.lerp(desiredTarget, t);
    controlsRef.current.update();
    if (
      camera.position.distanceTo(desiredPos) < 0.05 &&
      controlsRef.current.target.distanceTo(desiredTarget) < 0.05
    ) {
      activeRef.current = false;
    }
  });

  return null;
}

function TransformerUnit({
  position,
  isSelected,
  night,
  colorAccent,
  onClick,
}: {
  position: [number, number, number];
  isSelected: boolean;
  night: boolean;
  colorAccent: string;
  onClick: () => void;
}) {
  const tankColor = isSelected ? '#0284c7' : night ? '#475569' : '#64748b';
  const finColor = night ? '#334155' : '#475569';
  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {/* Concrete bund plinth */}
      <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.1, 0.72]} />
        <meshStandardMaterial color={night ? '#334155' : '#cbd5e1'} roughness={0.9} />
      </mesh>
      {/* Main oil tank */}
      <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.62, 0.56, 0.44]} />
        <meshStandardMaterial color={tankColor} metalness={0.45} roughness={0.45} />
      </mesh>
      {/* Radiator cooling fin banks */}
      {[-0.22, 0, 0.22].map((ox) => (
        <mesh key={ox} position={[ox, 0.36, 0.27]} castShadow>
          <boxGeometry args={[0.08, 0.42, 0.1]} />
          <meshStandardMaterial color={finColor} metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
      {/* Overhead conservator oil tank */}
      <mesh position={[0, 0.78, -0.08]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.085, 0.085, 0.46, 12]} />
        <meshStandardMaterial color={night ? '#64748b' : '#94a3b8'} metalness={0.5} roughness={0.4} />
      </mesh>
      {/* 3 ceramic HV bushings */}
      {[-0.18, 0, 0.18].map((bx) => (
        <group key={bx} position={[bx, 0.84, 0.06]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.025, 0.038, 0.36, 8]} />
            <meshStandardMaterial color="#7c2d12" roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.2, 0]}>
            <sphereGeometry args={[0.028, 8, 8]} />
            <meshStandardMaterial color={colorAccent} emissive={colorAccent} emissiveIntensity={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function SteelGantryFrame({
  xSpan,
  height,
  zPos,
  night,
}: {
  xSpan: number;
  height: number;
  zPos: number;
  night: boolean;
}) {
  const steel = night ? '#64748b' : '#475569';
  const posts = [-xSpan / 2, 0, xSpan / 2];
  return (
    <group position={[0, 0, zPos]}>
      {posts.map((px) => (
        <group key={px} position={[px, 0, 0]}>
          <mesh position={[-0.06, height / 2, 0]} castShadow>
            <boxGeometry args={[0.045, height, 0.045]} />
            <meshStandardMaterial color={steel} metalness={0.65} roughness={0.4} />
          </mesh>
          <mesh position={[0.06, height / 2, 0]} castShadow>
            <boxGeometry args={[0.045, height, 0.045]} />
            <meshStandardMaterial color={steel} metalness={0.65} roughness={0.4} />
          </mesh>
          {/* Base footing */}
          <mesh position={[0, 0.06, 0]}>
            <boxGeometry args={[0.24, 0.12, 0.2]} />
            <meshStandardMaterial color={night ? '#334155' : '#94a3b8'} roughness={0.85} />
          </mesh>
        </group>
      ))}
      {/* Horizontal cross-beam girder */}
      <mesh position={[0, height - 0.08, 0]} castShadow>
        <boxGeometry args={[xSpan + 0.3, 0.065, 0.12]} />
        <meshStandardMaterial color={steel} metalness={0.65} roughness={0.4} />
      </mesh>
      {/* Twin tubular busbars */}
      {[-0.08, 0.08].map((bz) => (
        <mesh key={bz} position={[0, height + 0.04, bz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.022, 0.022, xSpan + 0.4, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
        </mesh>
      ))}
    </group>
  );
}

function PerimeterFence({ width, depth, night }: { width: number; depth: number; night: boolean }) {
  const col = night ? '#475569' : '#64748b';
  const hw = width / 2;
  const hd = depth / 2;
  return (
    <group>
      {/* Top & mid horizontal rails along all 4 sides */}
      {[0.25, 0.52].map((y) => (
        <group key={y}>
          <mesh position={[0, y, -hd]}>
            <boxGeometry args={[width, 0.02, 0.02]} />
            <meshStandardMaterial color={col} metalness={0.5} />
          </mesh>
          <mesh position={[0, y, hd]}>
            <boxGeometry args={[width, 0.02, 0.02]} />
            <meshStandardMaterial color={col} metalness={0.5} />
          </mesh>
          <mesh position={[-hw, y, 0]}>
            <boxGeometry args={[0.02, 0.02, depth]} />
            <meshStandardMaterial color={col} metalness={0.5} />
          </mesh>
          <mesh position={[hw, y, 0]}>
            <boxGeometry args={[0.02, 0.02, depth]} />
            <meshStandardMaterial color={col} metalness={0.5} />
          </mesh>
        </group>
      ))}
      {/* Corner posts */}
      {[
        [-hw, -hd],
        [hw, -hd],
        [-hw, hd],
        [hw, hd],
        [0, -hd],
        [0, hd],
      ].map(([px, pz], i) => (
        <mesh key={i} position={[px, 0.28, pz]}>
          <boxGeometry args={[0.04, 0.56, 0.04]} />
          <meshStandardMaterial color={col} metalness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

function FacilityScene({
  station,
  assets,
  showLabels,
  night,
  selectedAssetId,
  onSelectAsset,
  cameraTarget,
}: {
  station: SubstationNode;
  assets: FacilityAsset[];
  showLabels: boolean;
  night: boolean;
  selectedAssetId: string | null;
  onSelectAsset: (asset: FacilityAsset) => void;
  cameraTarget: { pos: [number, number, number]; target: [number, number, number] } | null;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const accent =
    station.category === 'generation'
      ? '#ea580c'
      : station.voltageKv >= 330
        ? '#dc2626'
        : station.voltageKv >= 132
          ? '#2563eb'
          : '#0d9488';

  const txAssets = assets.filter((a) => a.kind === 'tx');
  const genAssets = assets.filter((a) => a.kind === 'gen');
  const stackAssets = assets.filter((a) => a.kind === 'stack');
  const damAsset = assets.find((a) => a.kind === 'dam');
  const ctlAsset = assets.find((a) => a.kind === 'ctl');
  const ctAsset = assets.find((a) => a.kind === 'ct');
  const cbAsset = assets.find((a) => a.kind === 'cb' || a.kind === 'swg');
  const busAsset = assets.find((a) => a.kind === 'bus');

  return (
    <>
      <color attach="background" args={[night ? '#0b1220' : '#dfe3e8']} />
      <fog attach="fog" args={[night ? '#0b1220' : '#dfe3e8', 11, 24]} />

      {/* Lighting */}
      <ambientLight intensity={night ? 0.38 : 0.72} color={night ? '#93c5fd' : '#ffffff'} />
      <directionalLight
        position={[7, 10, 6]}
        intensity={night ? 0.65 : 1.35}
        color={night ? '#bfdbfe' : '#fff8ed'}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[-6, 4, -5]} intensity={night ? 0.25 : 0.4} color="#dbeafe" />

      {night && (
        <pointLight position={[2.4, 2.2, 1.4]} intensity={4} distance={7} color="#fde047" />
      )}

      {/* Ground gravel yard */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[24, 24]} />
        <meshStandardMaterial color={night ? '#131d2f' : '#cfd4d8'} roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.015, 0]} receiveShadow>
        <boxGeometry args={[6.8, 0.03, 5.2]} />
        <meshStandardMaterial color={night ? '#1e293b' : '#b8bec4'} roughness={0.95} />
      </mesh>

      <PerimeterFence width={6.9} depth={5.3} night={night} />

      {/* Hydroelectric Dam Wall & Reservoir */}
      {damAsset && (
        <group
          position={damAsset.focusPos}
          onClick={(e) => {
            e.stopPropagation();
            onSelectAsset(damAsset);
          }}
        >
          <mesh position={[0, -0.1, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.1, 1.6, 3.6]} />
            <meshStandardMaterial
              color={selectedAssetId === damAsset.id ? '#0284c7' : night ? '#475569' : '#94a3b8'}
              roughness={0.85}
            />
          </mesh>
          {/* Reservoir water surface */}
          <mesh position={[-1.05, 0.25, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.5, 3.6]} />
            <meshStandardMaterial color="#0284c7" roughness={0.2} metalness={0.3} />
          </mesh>
        </group>
      )}

      {/* Hydro turbine bays */}
      {genAssets.map((g) => (
        <group
          key={g.id}
          position={[g.focusPos[0], 0.35, g.focusPos[2]]}
          onClick={(e) => {
            e.stopPropagation();
            onSelectAsset(g);
          }}
        >
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.95, 0.7, 0.78]} />
            <meshStandardMaterial
              color={selectedAssetId === g.id ? '#0284c7' : night ? '#334155' : '#64748b'}
              roughness={0.55}
            />
          </mesh>
          <mesh position={[0, 0.42, 0]}>
            <cylinderGeometry args={[0.22, 0.25, 0.16, 12]} />
            <meshStandardMaterial color="#ea580c" metalness={0.4} roughness={0.45} />
          </mesh>
        </group>
      ))}

      {/* Gas / Thermal turbine hall & exhaust stacks */}
      {stackAssets.length > 0 && (
        <group>
          <mesh position={[-0.6, 0.48, -1.65]} castShadow receiveShadow>
            <boxGeometry args={[4.4, 0.96, 1.15]} />
            <meshStandardMaterial color={night ? '#334155' : '#64748b'} roughness={0.6} />
          </mesh>
          {stackAssets.map((st) => (
            <group
              key={st.id}
              position={[st.focusPos[0], 0, st.focusPos[2]]}
              onClick={(e) => {
                e.stopPropagation();
                onSelectAsset(st);
              }}
            >
              <mesh position={[0, 1.35, 0]} castShadow>
                <cylinderGeometry args={[0.14, 0.2, 1.5, 12]} />
                <meshStandardMaterial
                  color={selectedAssetId === st.id ? '#0284c7' : night ? '#94a3b8' : '#e2e8f0'}
                  metalness={0.4}
                  roughness={0.45}
                />
              </mesh>
              <mesh position={[0, 1.92, 0]}>
                <cylinderGeometry args={[0.155, 0.165, 0.16, 12]} />
                <meshStandardMaterial color="#ea580c" />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* Overhead Steel Gantry & Busbar A/B */}
      <group
        onClick={(e) => {
          e.stopPropagation();
          if (busAsset) onSelectAsset(busAsset);
        }}
      >
        <SteelGantryFrame xSpan={4.4} height={1.42} zPos={-1.35} night={night} />
        <SteelGantryFrame xSpan={4.4} height={1.15} zPos={0.55} night={night} />
      </group>

      {/* Power Transformers */}
      {txAssets.map((tx) => (
        <TransformerUnit
          key={tx.id}
          position={[tx.focusPos[0], 0, tx.focusPos[2]]}
          isSelected={selectedAssetId === tx.id}
          night={night}
          colorAccent={accent}
          onClick={() => onSelectAsset(tx)}
        />
      ))}

      {/* CT/CVT Instrument Columns */}
      {ctAsset && (
        <group
          position={[ctAsset.focusPos[0], 0, ctAsset.focusPos[2]]}
          onClick={(e) => {
            e.stopPropagation();
            onSelectAsset(ctAsset);
          }}
        >
          {[-0.24, 0, 0.24].map((ox) => (
            <group key={ox} position={[ox, 0, 0]}>
              <mesh position={[0, 0.28, 0]} castShadow>
                <boxGeometry args={[0.07, 0.56, 0.07]} />
                <meshStandardMaterial color={night ? '#64748b' : '#475569'} metalness={0.6} />
              </mesh>
              <mesh position={[0, 0.72, 0]} castShadow>
                <cylinderGeometry args={[0.045, 0.055, 0.36, 8]} />
                <meshStandardMaterial color={selectedAssetId === ctAsset.id ? '#0284c7' : '#7c2d12'} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* SF6 Circuit Breakers / Switchgear */}
      {cbAsset && (
        <group
          position={[cbAsset.focusPos[0], 0, cbAsset.focusPos[2]]}
          onClick={(e) => {
            e.stopPropagation();
            onSelectAsset(cbAsset);
          }}
        >
          <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.82, 0.68, 0.42]} />
            <meshStandardMaterial
              color={selectedAssetId === cbAsset.id ? '#0284c7' : night ? '#334155' : '#475569'}
              metalness={0.45}
              roughness={0.45}
            />
          </mesh>
          {[-0.25, 0, 0.25].map((ox) => (
            <mesh key={ox} position={[ox, 0.78, 0]}>
              <cylinderGeometry args={[0.032, 0.04, 0.28, 8]} />
              <meshStandardMaterial color={accent} />
            </mesh>
          ))}
        </group>
      )}

      {/* Control & Relay Building */}
      {ctlAsset && (
        <group
          position={[ctlAsset.focusPos[0], 0, ctlAsset.focusPos[2]]}
          onClick={(e) => {
            e.stopPropagation();
            onSelectAsset(ctlAsset);
          }}
        >
          <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.25, 0.84, 1.05]} />
            <meshStandardMaterial
              color={selectedAssetId === ctlAsset.id ? '#e0f2fe' : night ? '#1e293b' : '#f1f5f9'}
              roughness={0.75}
            />
          </mesh>
          {/* Roof fascia */}
          <mesh position={[0, 0.86, 0]} castShadow>
            <boxGeometry args={[1.38, 0.1, 1.18]} />
            <meshStandardMaterial color={night ? '#0f172a' : '#1e293b'} roughness={0.6} />
          </mesh>
          {/* SCADA RTU Antenna Mast */}
          <mesh position={[0.42, 1.28, -0.25]}>
            <cylinderGeometry args={[0.015, 0.025, 0.85, 6]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.8} />
          </mesh>
          <mesh position={[0.42, 1.72, -0.25]}>
            <sphereGeometry args={[0.045, 8, 8]} />
            <meshStandardMaterial
              color={station.isScadaMaster ? '#facc15' : '#10b981'}
              emissive={station.isScadaMaster ? '#facc15' : '#10b981'}
              emissiveIntensity={night ? 1.4 : 0.6}
            />
          </mesh>
        </group>
      )}

      {/* Floating 3D Component Labels (compact model-scale tags, completely unmounted when hidden) */}
      {showLabels && (
        <group key="f3d-equipment-labels">
          {assets.map((asset) => {
            const isSel = selectedAssetId === asset.id;
            return (
              <Html
                key={asset.id}
                position={asset.labelPos}
                center
                occlude={false}
                zIndexRange={[10, 0]}
                wrapperClass="asset-3d-label-wrap"
              >
                <button
                  type="button"
                  title={asset.label}
                  className={`asset-3d-label ${isSel ? 'is-selected' : ''} ${night ? 'is-night' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectAsset(asset);
                  }}
                >
                  <i
                    className="asset-label-dot"
                    style={{ backgroundColor: statusHex(asset.status) }}
                  />
                  <span>{asset.shortTag}</span>
                </button>
              </Html>
            );
          })}
        </group>
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={2.2}
        maxDistance={15}
        maxPolarAngle={Math.PI / 2 - 0.04}
      />
      <CameraRig
        targetPos={cameraTarget?.pos ?? null}
        targetLookAt={cameraTarget?.target ?? null}
        controlsRef={controlsRef}
      />
    </>
  );
}

/**
 * Interactive 3D Miniature Facility Asset Viewer embedded inside the Component Inspector,
 * with camera presets, clickable machines, floating labels, Day/Night toggle, and Expand modal.
 */
export function Facility3DViewer({
  station,
  live,
  detailMode = 'beginner',
  selectedAssetId: controlledAssetId,
  onSelectEquipment,
}: Facility3DViewerProps) {
  const [preset, setPreset] = useState<ViewPreset>('iso');
  const [showLabels, setShowLabels] = useState(true);
  const [night, setNight] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [internalAssetId, setInternalAssetId] = useState<string | null>(null);
  const selectedAssetId =
    controlledAssetId !== undefined ? controlledAssetId : internalAssetId;
  const [cameraTarget, setCameraTarget] = useState<{
    pos: [number, number, number];
    target: [number, number, number];
  } | null>(PRESET_VIEWS.iso);

  const assets = useMemo(() => buildFacilityAssets(station, live), [station, live]);
  const selectedAsset = assets.find((a) => a.id === selectedAssetId) ?? null;

  const setSelectedAsset = (asset: FacilityAsset | null) => {
    if (controlledAssetId === undefined) {
      setInternalAssetId(asset?.id ?? null);
    }
    onSelectEquipment?.(
      asset
        ? {
            id: asset.id,
            shortTag: asset.shortTag,
            label: asset.label,
            detail: asset.detail,
            status: asset.status,
            kind: asset.kind,
          }
        : null
    );
  };

  const handlePreset = (next: ViewPreset) => {
    setPreset(next);
    setSelectedAsset(null);
    setCameraTarget(PRESET_VIEWS[next]);
  };

  const handleSelectAsset = (asset: FacilityAsset) => {
    setSelectedAsset(asset);
    setCameraTarget({
      pos: [
        asset.focusPos[0] + asset.camOffset[0],
        asset.focusPos[1] + asset.camOffset[1],
        asset.focusPos[2] + asset.camOffset[2],
      ],
      target: asset.focusPos,
    });
  };

  const viewerBody = (isModal: boolean) => (
    <div
      className={`facility-3d-shell ${isModal ? 'is-modal' : ''} ${night ? 'is-night' : ''} ${!showLabels ? 'has-labels-off' : ''}`}
    >
      {/* Preset & Utility Toolbar */}
      <div className="facility-3d-toolbar" role="group" aria-label="3D View Controls">
        {([
          { id: 'iso', label: 'Iso 3D' },
          { id: 'bay', label: station.category === 'generation' ? 'Gen Hall' : 'Tx Bay' },
          { id: 'switchgear', label: 'Switchgear' },
          { id: 'plan', label: 'Plan' },
        ] as Array<{ id: ViewPreset; label: string }>).map((btn) => (
          <button
            key={btn.id}
            type="button"
            className={`f3d-btn ${preset === btn.id && !selectedAssetId ? 'is-active' : ''}`}
            onClick={() => handlePreset(btn.id)}
          >
            {btn.label}
          </button>
        ))}
        <button
          id="f3d-labels-toggle-btn"
          type="button"
          className={`f3d-btn ${showLabels ? 'is-active' : ''}`}
          aria-pressed={showLabels}
          title={showLabels ? 'Hide 3D equipment labels' : 'Show 3D equipment labels'}
          onClick={() => setShowLabels((v) => !v)}
        >
          Labels
        </button>
        <button
          type="button"
          className={`f3d-btn ${night ? 'is-active' : ''}`}
          onClick={() => setNight((v) => !v)}
        >
          Night
        </button>
        <button
          type="button"
          className="f3d-btn"
          onClick={() => setExpanded((v) => !v)}
        >
          {isModal ? 'Close' : 'Expand'}
        </button>
      </div>

      {/* Interactive R3F 3D Canvas */}
      <div className={`facility-3d-canvas-wrap ${isModal ? 'is-modal' : ''}`}>
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: PRESET_VIEWS.iso.pos, fov: 38, near: 0.1, far: 60 }}
          gl={{ antialias: true, powerPreference: 'high-performance' }}
        >
          <FacilityScene
            station={station}
            assets={assets}
            showLabels={showLabels}
            night={night}
            selectedAssetId={selectedAssetId}
            onSelectAsset={handleSelectAsset}
            cameraTarget={cameraTarget}
          />
        </Canvas>
        <p className="facility-3d-hint">
          {showLabels
            ? 'Drag to orbit · Scroll to zoom · Click any 3D machine or tag for breakdown'
            : 'Labels hidden · Drag to orbit · Scroll to zoom · Click any 3D machine'}
        </p>
      </div>

      {/* Clickable Asset Chips */}
      <div className="facility-asset-chips" aria-label="Facility assets">
        {assets.map((asset) => (
          <button
            key={asset.id}
            type="button"
            className={`asset-chip ${selectedAssetId === asset.id ? 'is-selected' : ''}`}
            onClick={() => handleSelectAsset(asset)}
          >
            <i
              className="asset-label-dot"
              style={{ backgroundColor: statusHex(asset.status) }}
            />
            <span className="mono">{asset.shortTag}</span>
          </button>
        ))}
      </div>

      {/* Focused Asset Educational Breakdown (modal shows full breakdown inline; docked renders inside ComponentInspector) */}
      {selectedAsset && isModal && (
        <EquipmentBreakdownCard
          asset={{
            id: selectedAsset.id,
            shortTag: selectedAsset.shortTag,
            label: selectedAsset.label,
            detail: selectedAsset.detail,
            status: selectedAsset.status,
            kind: selectedAsset.kind,
          }}
          station={station}
          live={live}
          detailMode={detailMode}
          compact
          onDismiss={() => handlePreset('iso')}
        />
      )}
      {selectedAsset && !isModal && !onSelectEquipment && (
        <div className="asset-focus-strip">
          <div>
            <strong>{selectedAsset.label}</strong>
            <span>{selectedAsset.detail}</span>
          </div>
          <button
            type="button"
            className="f3d-btn"
            onClick={() => handlePreset('iso')}
          >
            Reset
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {!expanded && viewerBody(false)}
      {expanded &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="facility-3d-modal-backdrop"
            role="dialog"
            aria-label={`${station.name} 3D asset view`}
            onClick={() => setExpanded(false)}
          >
            <div
              className="facility-3d-modal-card"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="facility-3d-modal-head">
                <div>
                  <span className="mono kv-pill" data-kv={station.voltageKv}>
                    {station.voltageKv} kV
                  </span>{' '}
                  <strong>{station.name}</strong>
                </div>
                <button
                  type="button"
                  className="icon-close-btn"
                  aria-label="Close expanded 3D view"
                  onClick={() => setExpanded(false)}
                >
                  ×
                </button>
              </div>
              {viewerBody(true)}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
