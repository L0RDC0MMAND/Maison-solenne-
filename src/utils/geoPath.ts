import type { PowerLine } from '../data/nigeriaGrid';

export type LngLat = [number, number];

function hashLineId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/**
 * Evaluates a centripetal Catmull-Rom spline segment between p1 and p2.
 */
function catmullRomPoint(
  p0: LngLat,
  p1: LngLat,
  p2: LngLat,
  p3: LngLat,
  t: number
): LngLat {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

/**
 * Densifies and smooths a geographic control-point array while preserving exact
 * start/end substation coordinates and intermediate waypoints.
 */
function smoothSpline(points: LngLat[], samplesPerSegment = 10): LngLat[] {
  if (points.length < 2) return points;
  if (points.length === 2) return points;

  const out: LngLat[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    for (let s = 0; s < samplesPerSegment; s++) {
      out.push(catmullRomPoint(p0, p1, p2, p3, s / samplesPerSegment));
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * Builds realistic right-of-way geographic transmission line geometry from a
 * PowerLine's WGS84 coordinates:
 *  - Preserves exact start & end substation coordinates.
 *  - Uses real intermediate waypoints when available and smooths them via spline.
 *  - For 2-point lines longer than ~10km, introduces subtle deterministic RoW
 *    deflection waypoints (mimicking terrain/road avoidance) before splining.
 */
export function buildGeographicLinePath(line: PowerLine): LngLat[] {
  const raw = line.coordinates;
  if (raw.length < 2) return raw;

  let controlPoints: LngLat[] = raw;

  if (raw.length === 2) {
    const [a, b] = raw;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dist = Math.hypot(dx, dy);

    // Very short urban 33kV/evacuator runs (< ~12km) stay nearly direct
    if (dist > 0.1) {
      const seed = hashLineId(line.id);
      const sign = seed > 0.5 ? 1 : -1;
      const nx = -dy / dist;
      const ny = dx / dist;

      // Keep deflection realistic (4%–9% of span, capped at 0.26°)
      const amp = Math.min(0.26, dist * (0.045 + (seed % 0.045)));
      const mid1: LngLat = [
        a[0] + dx * 0.33 + nx * amp * sign * 0.85,
        a[1] + dy * 0.33 + ny * amp * sign * 0.85,
      ];
      const mid2: LngLat = [
        a[0] + dx * 0.67 + nx * amp * sign * -0.45,
        a[1] + dy * 0.67 + ny * amp * sign * -0.45,
      ];
      controlPoints = [a, mid1, mid2, b];
    }
  }

  return smoothSpline(controlPoints, controlPoints.length > 2 ? 10 : 1);
}

/**
 * Computes total Euclidean length in degrees for smooth pulse speed scaling.
 */
export function getGeoPathLength(coords: LngLat[]): number {
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    total += Math.hypot(coords[i + 1][0] - coords[i][0], coords[i + 1][1] - coords[i][1]);
  }
  return Math.max(0.05, total);
}

/**
 * Interpolates a WGS84 [lon, lat] position at normalized distance u ∈ [0, 1].
 */
export function interpolateGeoPath(coords: LngLat[], u: number): LngLat {
  if (coords.length === 0) return [8.6753, 9.082];
  if (coords.length === 1) return coords[0];

  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const l = Math.hypot(coords[i + 1][0] - coords[i][0], coords[i + 1][1] - coords[i][1]);
    segLens.push(l);
    total += l;
  }
  if (total === 0) return coords[0];

  let dist = Math.max(0, Math.min(1, u)) * total;
  for (let i = 0; i < segLens.length; i++) {
    if (dist <= segLens[i] || i === segLens.length - 1) {
      const f = segLens[i] === 0 ? 0 : dist / segLens[i];
      return [
        coords[i][0] + (coords[i + 1][0] - coords[i][0]) * f,
        coords[i][1] + (coords[i + 1][1] - coords[i][1]) * f,
      ];
    }
    dist -= segLens[i];
  }
  return coords[coords.length - 1];
}
