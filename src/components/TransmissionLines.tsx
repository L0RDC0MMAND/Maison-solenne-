import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  PLATE_TOP_Y,
  projectLonLat,
  voltagePalette,
  type PowerLine,
} from '../data/nigeriaGrid';
import {
  computeFlowFactor,
  getAlertLevel,
  type GridTelemetrySnapshot,
} from '../data/telemetryEngine';
import { DEFAULT_INK_COLOR } from '../shaders/celOutlineShader';

export interface TransmissionLinesProps {
  lines: PowerLine[];
  showTowers: boolean;
  showPulses: boolean;
  isPlaying: boolean;
  simSpeed: number;
  telemetry: GridTelemetrySnapshot;
  selectedLineId: string | null;
  onSelectLine: (line: PowerLine) => void;
}

/**
 * Builds a single merged BufferGeometry of sharp-edged lattice steel
 * transmission pylons along 330kV and 132kV corridor spans.
 */
function buildLatticeTowersGeometry(lines: PowerLine[]): THREE.BufferGeometry {
  const verts: number[] = [];

  const pushSeg = (
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number
  ) => {
    verts.push(x1, y1, z1, x2, y2, z2);
  };

  for (const line of lines) {
    if (line.voltageKv < 132) continue;
    const is330 = line.voltageKv >= 330;
    const pts = line.coordinates.map(([lon, lat]) => projectLonLat(lon, lat));
    if (pts.length < 2) continue;

    const towerCoords: Array<{ x: number; z: number; yaw: number }> = [];
    if (pts.length === 2) {
      const [x1, z1] = pts[0];
      const [x2, z2] = pts[1];
      const dist = Math.hypot(x2 - x1, z2 - z1);
      if (dist > 0.9) {
        const yaw = Math.atan2(x2 - x1, z2 - z1);
        towerCoords.push({ x: (x1 + x2) * 0.5, z: (z1 + z2) * 0.5, yaw });
      }
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const [xp, zp] = pts[i - 1];
        const [xc, zc] = pts[i];
        const [xn, zn] = pts[i + 1];
        const yaw = Math.atan2(xn - xp, zn - zp);
        towerCoords.push({ x: xc, z: zc, yaw });
      }
    }

    const h = is330 ? 0.34 : 0.24;
    const bw = is330 ? 0.055 : 0.04;
    const tw = is330 ? 0.022 : 0.016;
    const armW = is330 ? 0.13 : 0.09;
    const y0 = PLATE_TOP_Y;

    for (const tc of towerCoords) {
      const c = Math.cos(tc.yaw);
      const s = Math.sin(tc.yaw);
      const rot = (lx: number, ly: number, lz: number): [number, number, number] => [
        tc.x + lx * c + lz * s,
        y0 + ly,
        tc.z - lx * s + lz * c,
      ];

      const b1 = rot(-bw, 0, -bw);
      const b2 = rot(bw, 0, -bw);
      const b3 = rot(bw, 0, bw);
      const b4 = rot(-bw, 0, bw);

      const t1 = rot(-tw, h, -tw);
      const t2 = rot(tw, h, -tw);
      const t3 = rot(tw, h, tw);
      const t4 = rot(-tw, h, tw);

      pushSeg(...b1, ...t1);
      pushSeg(...b2, ...t2);
      pushSeg(...b3, ...t3);
      pushSeg(...b4, ...t4);

      const m1 = rot(-bw * 0.62, h * 0.52, -bw * 0.62);
      const m2 = rot(bw * 0.62, h * 0.52, -bw * 0.62);
      const m3 = rot(bw * 0.62, h * 0.52, bw * 0.62);
      const m4 = rot(-bw * 0.62, h * 0.52, bw * 0.62);
      pushSeg(...m1, ...m2);
      pushSeg(...m2, ...m3);
      pushSeg(...m3, ...m4);
      pushSeg(...m4, ...m1);

      pushSeg(...b1, ...m2);
      pushSeg(...b2, ...m1);
      pushSeg(...b3, ...m4);
      pushSeg(...b4, ...m3);

      const armTopL = rot(-armW, h * 0.88, 0);
      const armTopR = rot(armW, h * 0.88, 0);
      pushSeg(...armTopL, ...armTopR);

      if (is330) {
        const armLowL = rot(-armW * 0.82, h * 0.68, 0);
        const armLowR = rot(armW * 0.82, h * 0.68, 0);
        pushSeg(...armLowL, ...armLowR);
      }

      const apex = rot(0, h + (is330 ? 0.08 : 0.055), 0);
      pushSeg(...t1, ...apex);
      pushSeg(...t2, ...apex);
      pushSeg(...t3, ...apex);
      pushSeg(...t4, ...apex);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

interface LineRenderItem {
  line: PowerLine;
  curve: THREE.CatmullRomCurve3;
  length: number;
  geo: THREE.TubeGeometry;
  baseColor: string;
}

const PULSE_COLOR_330 = new THREE.Color('#f7d594');
const PULSE_COLOR_132 = new THREE.Color('#d2e6ec');
const PULSE_COLOR_33 = new THREE.Color('#f0e5d1');
const PULSE_COLOR_ELEVATED = new THREE.Color('#e3a23a');
const PULSE_COLOR_WARN = new THREE.Color('#c93b1e');
const UP_AXIS = new THREE.Vector3(0, 1, 0);

export function TransmissionLines({
  lines,
  showTowers,
  showPulses,
  isPlaying,
  simSpeed,
  telemetry,
  selectedLineId,
  onSelectLine,
}: TransmissionLinesProps) {
  const pulseMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const clockRef = useRef(0);

  // Reusable scratch objects to avoid GC pressure in useFrame
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const posVec = useMemo(() => new THREE.Vector3(), []);
  const tanVec = useMemo(() => new THREE.Vector3(), []);
  const quat = useMemo(() => new THREE.Quaternion(), []);

  const lineItems = useMemo<LineRenderItem[]>(() => {
    return lines.map((line) => {
      const is330 = line.voltageKv >= 330;
      const is132 = line.voltageKv === 132;
      const anchorY = PLATE_TOP_Y + (is330 ? 0.31 : is132 ? 0.22 : 0.13);
      const sag = is330 ? 0.08 : is132 ? 0.055 : 0.032;

      const rawPts = line.coordinates.map(([lon, lat]) => {
        const [x, z] = projectLonLat(lon, lat);
        return new THREE.Vector3(x, anchorY, z);
      });

      const curvePts: THREE.Vector3[] = [];
      for (let i = 0; i < rawPts.length; i++) {
        curvePts.push(rawPts[i]);
        if (i < rawPts.length - 1) {
          const mid = rawPts[i].clone().add(rawPts[i + 1]).multiplyScalar(0.5);
          const spanLen = rawPts[i].distanceTo(rawPts[i + 1]);
          mid.y -= Math.min(sag, spanLen * 0.045);
          curvePts.push(mid);
        }
      }

      const curve = new THREE.CatmullRomCurve3(curvePts);
      const radius = is330 ? 0.022 : is132 ? 0.015 : 0.01;
      const tubularSegments = Math.max(16, rawPts.length * 10);
      const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, 5, false);

      return {
        line,
        curve,
        length: Math.max(0.5, curve.getLength()),
        geo,
        baseColor: voltagePalette(line.voltageKv).line,
      };
    });
  }, [lines]);

  // Pre-compute pulse slots: 2–3 pulses per corridor depending on length/voltage
  const pulseSlots = useMemo(() => {
    const slots: Array<{ itemIdx: number; phase: number }> = [];
    lineItems.forEach((item, itemIdx) => {
      const count =
        item.line.voltageKv >= 330
          ? item.length > 3.2
            ? 3
            : 2
          : item.line.voltageKv === 132
            ? 2
            : 1;
      for (let k = 0; k < count; k++) {
        slots.push({ itemIdx, phase: k / count });
      }
    });
    return slots;
  }, [lineItems]);

  const pulseGeometry = useMemo(() => new THREE.OctahedronGeometry(0.055, 0), []);
  const pulseMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        toneMapped: false,
      }),
    []
  );

  const towersGeo = useMemo(
    () => (showTowers ? buildLatticeTowersGeometry(lines) : null),
    [lines, showTowers]
  );

  useEffect(() => {
    return () => {
      lineItems.forEach((item) => item.geo.dispose());
    };
  }, [lineItems]);

  useEffect(() => {
    return () => {
      towersGeo?.dispose();
    };
  }, [towersGeo]);

  useEffect(() => {
    return () => {
      pulseGeometry.dispose();
      pulseMaterial.dispose();
    };
  }, [pulseGeometry, pulseMaterial]);

  // Keep telemetry in a ref so useFrame always reads latest rates without remounting
  const telemetryRef = useRef(telemetry);
  const linePhasesRef = useRef<Float32Array>(new Float32Array(0));
  useEffect(() => {
    telemetryRef.current = telemetry;
  }, [telemetry]);

  useEffect(() => {
    linePhasesRef.current = new Float32Array(lineItems.length);
  }, [lineItems]);

  useFrame((_state, delta) => {
    const mesh = pulseMeshRef.current;
    if (!mesh || !showPulses) return;

    const dt = Math.min(delta, 0.05);
    const snap = telemetryRef.current;
    const phases = linePhasesRef.current;

    if (isPlaying && phases.length === lineItems.length) {
      for (let idx = 0; idx < lineItems.length; idx++) {
        const item = lineItems[idx];
        const lineData = snap.lines[item.line.id];
        const loadPct = lineData?.loadingPct ?? 55;
        const flowMw = lineData?.flowMw ?? 0;
        const dir = lineData?.direction ?? 1;
        const flowFactor = computeFlowFactor(item.line.voltageKv, loadPct, flowMw);
        const worldSpeed = 0.22 + flowFactor * 1.18;
        const cycleRate = worldSpeed / item.length;
        phases[idx] = (phases[idx] + dt * simSpeed * cycleRate * dir) % 1;
      }
    }

    for (let i = 0; i < pulseSlots.length; i++) {
      const slot = pulseSlots[i];
      const item = lineItems[slot.itemIdx];
      if (!item) continue;

      const lineData = snap.lines[item.line.id];
      const loadPct = lineData?.loadingPct ?? 55;
      const flowMw = lineData?.flowMw ?? 0;
      const flowFactor = computeFlowFactor(item.line.voltageKv, loadPct, flowMw);
      const isWarn = lineData?.status === 'warning';
      const dir = lineData?.direction ?? 1;

      const basePhase = phases.length === lineItems.length ? phases[slot.itemIdx] : clockRef.current;
      const rawU = (slot.phase + basePhase) % 1;
      const u = rawU < 0 ? rawU + 1 : rawU;

      item.curve.getPointAt(u, posVec);
      item.curve.getTangentAt(u, tanVec);
      if (dir < 0) tanVec.negate();

      // Orient diamond pulse cleanly along the transmission cable tangent
      quat.setFromUnitVectors(UP_AXIS, tanVec.normalize());
      dummy.position.copy(posVec);
      dummy.quaternion.copy(quat);

      const scaleBase =
        item.line.voltageKv >= 330 ? 1.0 : item.line.voltageKv === 132 ? 0.76 : 0.56;
      const flowScale = 0.78 + flowFactor * 0.42;
      const warnBoost = isWarn ? 1.18 : 1.0;
      dummy.scale.set(
        scaleBase * 0.62 * flowScale * warnBoost,
        scaleBase * 1.9 * flowScale * warnBoost,
        scaleBase * 0.62 * flowScale * warnBoost
      );
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      const level = getAlertLevel(loadPct);
      const color =
        level === 'alert'
          ? PULSE_COLOR_WARN
          : level === 'elevated'
            ? PULSE_COLOR_ELEVATED
            : item.line.voltageKv >= 330
              ? PULSE_COLOR_330
              : item.line.voltageKv === 132
                ? PULSE_COLOR_132
                : PULSE_COLOR_33;
      mesh.setColorAt(i, color);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {lineItems.map(({ line, geo, baseColor }) => {
        const isSelected = selectedLineId === line.id;
        const liveLoad = telemetry.lines[line.id]?.loadingPct ?? 50;
        const level = getAlertLevel(liveLoad);
        const color = isSelected
          ? DEFAULT_INK_COLOR
          : level === 'alert'
            ? '#c43b1e'
            : level === 'elevated'
              ? '#c98a2e'
              : baseColor;

        return (
          <mesh
            key={line.id}
            geometry={geo}
            onClick={(e) => {
              e.stopPropagation();
              onSelectLine(line);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              document.body.style.cursor = 'default';
            }}
          >
            <meshBasicMaterial
              color={color}
              transparent={!isSelected && line.voltageKv === 33}
              opacity={isSelected ? 1 : line.voltageKv === 33 ? 0.72 : 0.94}
            />
          </mesh>
        );
      })}

      {/* Animated instanced power-flow telemetry pulses */}
      {showPulses && pulseSlots.length > 0 && (
        <instancedMesh
          key={pulseSlots.length}
          ref={pulseMeshRef}
          args={[pulseGeometry, pulseMaterial, pulseSlots.length]}
          frustumCulled={false}
        />
      )}

      {/* Sharp-edged ink-drawn lattice steel transmission pylons */}
      {towersGeo && (
        <lineSegments geometry={towersGeo}>
          <lineBasicMaterial color={DEFAULT_INK_COLOR} transparent opacity={0.78} />
        </lineSegments>
      )}
    </group>
  );
}
