import type * as GeoJSON from 'geojson';
import type * as maplibregl from 'maplibre-gl';
import type { PowerLine, VoltageKv } from '../data/nigeriaGrid';
import { getAlertLevel, type GridTelemetrySnapshot } from '../data/telemetryEngine';
import { getGeoPathLength, interpolateGeoPath } from './geoPath';

export interface TowerHoverInfo {
  id: string;
  towerCode: string;
  towerType: string;
  lineId: string;
  lineName: string;
  voltageKv: VoltageKv;
  circuits: number;
  conductor: string;
  loadingPct: number;
  flowMw: number;
  coordinates: [number, number];
}

interface TowerSpriteSpec {
  id: string;
  stroke: string;
  halo: string;
  accent: string;
  variant: '330' | '132' | '33';
}

const TOWER_SPRITES: TowerSpriteSpec[] = [
  { id: 'tower-330-light', stroke: '#b91c1c', halo: '#ffffff', accent: '#7f1d1d', variant: '330' },
  { id: 'tower-330-dark', stroke: '#f59e0b', halo: '#040810', accent: '#fef3c7', variant: '330' },
  { id: 'tower-132-light', stroke: '#1d4ed8', halo: '#ffffff', accent: '#1e3a8a', variant: '132' },
  { id: 'tower-132-dark', stroke: '#38bdf8', halo: '#040810', accent: '#e0f2fe', variant: '132' },
  { id: 'tower-33-light', stroke: '#047857', halo: '#ffffff', accent: '#064e3b', variant: '33' },
  { id: 'tower-33-dark', stroke: '#94a3b8', halo: '#040810', accent: '#e2e8f0', variant: '33' },
  { id: 'tower-elevated', stroke: '#fbbf24', halo: '#1c1204', accent: '#fef3c7', variant: '330' },
  { id: 'tower-alert', stroke: '#ef4444', halo: '#ffffff', accent: '#7f1d1d', variant: '330' },
];

const TOWER_SPRITE_BY_ID = new Map<string, TowerSpriteSpec>(
  TOWER_SPRITES.map((s) => [s.id, s])
);

function drawTowerGeometry(
  ctx: CanvasRenderingContext2D,
  variant: '330' | '132' | '33',
  color: string,
  lineWidth: number
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const cx = 32;
  const baseY = 58;

  const line = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  if (variant === '33') {
    // Compact H-frame / feeder pole
    line(cx - 10, baseY, cx - 10, 24);
    line(cx + 10, baseY, cx + 10, 24);
    line(cx - 18, 28, cx + 18, 28);
    line(cx - 10, 42, cx + 10, 42);
    line(cx - 10, 28, cx + 10, 42);
    line(cx + 10, 28, cx - 10, 42);
    // Footings
    line(cx - 14, baseY, cx - 6, baseY);
    line(cx + 6, baseY, cx + 14, baseY);
    // Insulator drops
    line(cx - 16, 28, cx - 16, 33);
    line(cx, 28, cx, 33);
    line(cx + 16, 28, cx + 16, 33);
    return;
  }

  const peakY = variant === '330' ? 6 : 12;
  const footHalf = variant === '330' ? 16 : 13;
  const waistY = variant === '330' ? 36 : 38;
  const waistHalf = variant === '330' ? 8 : 6.5;
  const neckY = variant === '330' ? 18 : 24;
  const neckHalf = variant === '330' ? 4.5 : 3.5;

  // Tapered A-frame legs
  line(cx - footHalf, baseY, cx - waistHalf, waistY);
  line(cx + footHalf, baseY, cx + waistHalf, waistY);
  line(cx - waistHalf, waistY, cx - neckHalf, neckY);
  line(cx + waistHalf, waistY, cx + neckHalf, neckY);
  line(cx - neckHalf, neckY, cx, peakY);
  line(cx + neckHalf, neckY, cx, peakY);

  // Horizontal struts
  line(cx - footHalf - 3, baseY, cx - footHalf + 5, baseY);
  line(cx + footHalf - 5, baseY, cx + footHalf + 3, baseY);
  line(cx - waistHalf, waistY, cx + waistHalf, waistY);
  line(cx - neckHalf, neckY, cx + neckHalf, neckY);

  // Lower X-bracing
  line(cx - footHalf, baseY, cx + waistHalf, waistY);
  line(cx + footHalf, baseY, cx - waistHalf, waistY);
  // Mid X-bracing
  line(cx - waistHalf, waistY, cx + neckHalf, neckY);
  line(cx + waistHalf, waistY, cx - neckHalf, neckY);

  if (variant === '330') {
    // Upper cross-arm (double circuit 330 kV)
    line(cx - 22, 18, cx + 22, 18);
    line(cx - 22, 18, cx - neckHalf, 13);
    line(cx + 22, 18, cx + neckHalf, 13);
    line(cx - 21, 18, cx - 21, 23);
    line(cx + 21, 18, cx + 21, 23);

    // Lower wider cross-arm
    line(cx - 26, 30, cx + 26, 30);
    line(cx - 26, 30, cx - waistHalf + 1, 24);
    line(cx + 26, 30, cx + waistHalf - 1, 24);
    line(cx - 25, 30, cx - 25, 35);
    line(cx + 25, 30, cx + 25, 35);
  } else {
    // Single wide cross-arm (132 kV)
    line(cx - 22, 24, cx + 22, 24);
    line(cx - 22, 24, cx - neckHalf + 1, 18);
    line(cx + 22, 24, cx + neckHalf - 1, 18);
    line(cx - 21, 24, cx - 21, 29);
    line(cx + 21, 24, cx + 21, 29);
  }
}

function renderTowerImageData(spec: TowerSpriteSpec): ImageData | null {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);

  // Outer contrast halo
  drawTowerGeometry(ctx, spec.variant, spec.halo, spec.variant === '330' ? 7.2 : 6.4);
  // Primary metallic lattice
  drawTowerGeometry(ctx, spec.variant, spec.stroke, spec.variant === '330' ? 3.2 : 2.8);
  // Fine inner highlight stroke for crispness over satellite/terrain
  drawTowerGeometry(ctx, spec.variant, spec.accent, 0.9);

  return ctx.getImageData(0, 0, size, size);
}

/**
 * Synchronously registers all steel lattice transmission tower sprites into
 * MapLibre using offscreen canvas ImageData (zero async network or onload races).
 */
export function registerTowerSprites(map: maplibregl.Map): void {
  for (const spec of TOWER_SPRITES) {
    if (map.hasImage(spec.id)) continue;
    const data = renderTowerImageData(spec);
    if (data) {
      map.addImage(spec.id, data, { pixelRatio: 2 });
    }
  }
}

/**
 * Regenerates a tower sprite on demand when MapLibre emits `styleimagemissing`.
 */
export function ensureTowerSprite(map: maplibregl.Map, id: string): void {
  const spec = TOWER_SPRITE_BY_ID.get(id);
  if (!spec || map.hasImage(id)) return;
  const data = renderTowerImageData(spec);
  if (data) {
    map.addImage(id, data, { pixelRatio: 2 });
  }
}

/**
 * Computes normalized path distance u ∈ [0, 1] of the closest point on `path`
 * to a recorded GIS turning waypoint.
 */
function projectPointToPathU(path: [number, number][], target: [number, number]): number {
  let total = 0;
  const segLens: number[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const l = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]);
    segLens.push(l);
    total += l;
  }
  if (total === 0) return 0.5;

  let bestDistSq = Infinity;
  let bestLen = 0;
  let accum = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [x1, y1] = path[i];
    const [x2, y2] = path[i + 1];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const segLenSq = dx * dx + dy * dy;
    const t =
      segLenSq > 0
        ? Math.max(0, Math.min(1, ((target[0] - x1) * dx + (target[1] - y1) * dy) / segLenSq))
        : 0;
    const px = x1 + t * dx;
    const py = y1 + t * dy;
    const distSq = (target[0] - px) ** 2 + (target[1] - py) ** 2;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestLen = accum + t * segLens[i];
    }
    accum += segLens[i];
  }

  return bestLen / total;
}

function towerSpriteId(
  voltageKv: VoltageKv,
  level: 'normal' | 'elevated' | 'alert',
  isLightBasemap: boolean
): string {
  if (level === 'alert') return 'tower-alert';
  if (level === 'elevated') return 'tower-elevated';
  if (voltageKv >= 330) return isLightBasemap ? 'tower-330-light' : 'tower-330-dark';
  if (voltageKv >= 132) return isLightBasemap ? 'tower-132-light' : 'tower-132-dark';
  return isLightBasemap ? 'tower-33-light' : 'tower-33-dark';
}

function towerPadColor(
  voltageKv: VoltageKv,
  level: 'normal' | 'elevated' | 'alert',
  isLightBasemap: boolean
): string {
  if (level === 'alert') return '#ef4444';
  if (level === 'elevated') return '#fbbf24';
  if (isLightBasemap) {
    if (voltageKv >= 330) return '#dc2626';
    if (voltageKv >= 132) return '#2563eb';
    return '#059669';
  }
  if (voltageKv >= 330) return '#f59e0b';
  if (voltageKv >= 132) return '#38bdf8';
  return '#94a3b8';
}

interface SampledTower {
  u: number;
  coord: [number, number];
  isAngleTower: boolean;
}

/**
 * Generates multi-tier geodesic transmission tower point features aligned to
 * true WGS84 transmission line paths.
 *
 * - `tier 1`: visible at ALL zoom levels (z >= 4.0)
 * - `tier 2`: visible from regional zoom (z >= 5.8)
 * - `tier 3`: visible from corridor/local zoom (z >= 7.2)
 */
export function buildTransmissionTowersGeoJSON(params: {
  lines: PowerLine[];
  geoPathsById: Map<string, [number, number][]>;
  visibleVoltages: Record<VoltageKv, boolean>;
  telemetry: GridTelemetrySnapshot;
  isLightBasemap: boolean;
  selectedLineId: string | null;
}): GeoJSON.FeatureCollection {
  const { lines, geoPathsById, visibleVoltages, telemetry, isLightBasemap, selectedLineId } = params;
  const features: GeoJSON.Feature[] = [];

  for (const line of lines) {
    if (!visibleVoltages[line.voltageKv]) continue;

    const path = geoPathsById.get(line.id) ?? line.coordinates;
    if (path.length < 2) continue;

    const totalDeg = getGeoPathLength(path);
    const isSelected = selectedLineId === line.id;
    const live = telemetry.lines[line.id];
    const loadingPct = live?.loadingPct ?? line.loadingPct ?? 50;
    const flowMw = live?.flowMw ?? line.flowMw ?? 0;
    const level = getAlertLevel(loadingPct);

    const endMarginDeg = Math.min(
      totalDeg * 0.18,
      line.voltageKv >= 330 ? 0.15 : line.voltageKv >= 132 ? 0.1 : 0.055
    );
    const uMin = Math.min(0.45, endMarginDeg / totalDeg);
    const uMax = Math.max(0.55, 1 - endMarginDeg / totalDeg);
    const usableDeg = Math.max(0, totalDeg * (uMax - uMin));

    const spacingDeg =
      line.voltageKv >= 330 ? 0.16 : line.voltageKv >= 132 ? 0.15 : 0.08;
    const maxCount =
      line.voltageKv >= 330 ? 26 : line.voltageKv >= 132 ? 16 : 10;

    const samples: SampledTower[] = [];

    // 1. Add real GIS turning waypoints as Angle / Tension Towers
    if (line.coordinates.length > 2) {
      for (let i = 1; i < line.coordinates.length - 1; i++) {
        const wp = line.coordinates[i];
        const u = projectPointToPathU(path, wp);
        if (u > uMin && u < uMax) {
          samples.push({ u, coord: wp, isAngleTower: true });
        }
      }
    }

    // 2. Add evenly spaced intermediate Suspension Towers along the geodesic path
    const desiredCount = Math.min(maxCount, Math.max(0, Math.floor(usableDeg / spacingDeg)));
    for (let k = 1; k <= desiredCount; k++) {
      const u = uMin + ((uMax - uMin) * k) / (desiredCount + 1);
      const coord = interpolateGeoPath(path, u);
      const nearAngle = samples.some(
        (s) => s.isAngleTower && Math.hypot(s.coord[0] - coord[0], s.coord[1] - coord[1]) < 0.045
      );
      if (!nearAngle) {
        samples.push({ u, coord, isAngleTower: false });
      }
    }

    // 3. Guarantee at least one midpoint tower on short corridors
    if (samples.length === 0) {
      samples.push({
        u: 0.5,
        coord: interpolateGeoPath(path, 0.5),
        isAngleTower: false,
      });
    }

    samples.sort((a, b) => a.u - b.u);

    const codePrefix = (line.scadaTag || line.id).toUpperCase().replace(/^LN-/, '');
    const icon = towerSpriteId(line.voltageKv, level, isLightBasemap);
    const padColor = towerPadColor(line.voltageKv, level, isLightBasemap);
    const midIdx = Math.floor(samples.length / 2);

    samples.forEach((sample, idx) => {
      let tier: 1 | 2 | 3 = 3;

      if (line.voltageKv >= 330) {
        if (
          sample.isAngleTower ||
          idx === midIdx ||
          idx % 4 === 0 ||
          (isSelected && idx % 2 === 0)
        ) {
          tier = 1;
        } else if (idx % 2 === 0) {
          tier = 2;
        }
      } else if (line.voltageKv >= 132) {
        if (
          (totalDeg >= 0.5 && (idx === midIdx || sample.isAngleTower)) ||
          (isSelected && idx % 2 === 0)
        ) {
          tier = 1;
        } else if (idx === midIdx || idx % 2 === 0) {
          tier = 2;
        }
      } else {
        // 33 kV feeders
        if (isSelected && idx === midIdx) {
          tier = 2;
        } else {
          tier = 3;
        }
      }

      const scaleBase = line.voltageKv >= 330 ? 1.0 : line.voltageKv >= 132 ? 0.84 : 0.72;
      const scale = Number(
        (scaleBase * (isSelected ? 1.16 : 1.0) * (sample.isAngleTower ? 1.08 : 1.0)).toFixed(2)
      );
      const towerType = sample.isAngleTower
        ? 'Angle / Tension Tower'
        : line.voltageKv >= 330
          ? line.circuits > 1
            ? 'Double-Circuit Lattice Pylon'
            : 'Single-Circuit Lattice Pylon'
          : line.voltageKv >= 132
            ? 'Sub-Transmission Lattice Tower'
            : '33 kV Feeder H-Frame';

      features.push({
        type: 'Feature',
        properties: {
          id: `${line.id}-t${idx + 1}`,
          towerCode: `${codePrefix}-T${String(idx + 1).padStart(2, '0')}`,
          towerType,
          lineId: line.id,
          lineName: line.name,
          voltageKv: line.voltageKv,
          circuits: line.circuits,
          conductor: line.conductor || 'ACSR',
          loadingPct,
          flowMw: Number(Math.abs(flowMw).toFixed(1)),
          level,
          tier,
          icon,
          scale,
          padColor,
        },
        geometry: {
          type: 'Point',
          coordinates: sample.coord,
        },
      });
    });
  }

  return { type: 'FeatureCollection', features };
}

/**
 * Builds zoom-adaptive 3D extruded diamond footprints for active towers
 * so pylons render proportionally inside MapLibre's pitched 3D view.
 */
export function build3DTowersGeoJSON(
  towersGeo: GeoJSON.FeatureCollection,
  zoomBucket: number,
  zoomScale: number
): GeoJSON.FeatureCollection {
  const maxTier = zoomBucket >= 7.2 ? 3 : zoomBucket >= 5.8 ? 2 : 1;
  const features: GeoJSON.Feature[] = [];

  for (const feat of towersGeo.features) {
    if (feat.geometry.type !== 'Point') continue;
    const props = feat.properties ?? {};
    const tier = Number(props.tier ?? 3);
    if (tier > maxTier) continue;

    const voltageKv = Number(props.voltageKv ?? 132);
    const [lon, lat] = feat.geometry.coordinates as [number, number];
    const baseRadiusDeg = voltageKv >= 330 ? 0.03 : voltageKv >= 132 ? 0.022 : 0.016;
    const baseHeightM = voltageKv >= 330 ? 44000 : voltageKv >= 132 ? 31000 : 20000;
    const r = baseRadiusDeg * zoomScale;
    const h = Math.round(baseHeightM * zoomScale);

    const ring: [number, number][] = [];
    for (let i = 0; i <= 4; i++) {
      const a = Math.PI / 4 + (i / 4) * Math.PI * 2;
      ring.push([lon + Math.cos(a) * r, lat + Math.sin(a) * r]);
    }

    features.push({
      type: 'Feature',
      properties: {
        ...props,
        color: props.padColor || '#38bdf8',
        height: h,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [ring],
      },
    });
  }

  return { type: 'FeatureCollection', features };
}
