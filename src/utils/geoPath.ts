import type { PowerLine } from '../data/nigeriaGrid';

export type LngLat = [number, number];

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Evaluates a spherical great-circle (slerp) point between two WGS84 [lon, lat]
 * coordinates so 2-endpoint transmission spans follow true geodesic paths on Earth.
 */
function greatCirclePoint(a: LngLat, b: LngLat, t: number): LngLat {
  const lat1 = a[1] * DEG_TO_RAD;
  const lon1 = a[0] * DEG_TO_RAD;
  const lat2 = b[1] * DEG_TO_RAD;
  const lon2 = b[0] * DEG_TO_RAD;

  const x1 = Math.cos(lat1) * Math.cos(lon1);
  const y1 = Math.cos(lat1) * Math.sin(lon1);
  const z1 = Math.sin(lat1);

  const x2 = Math.cos(lat2) * Math.cos(lon2);
  const y2 = Math.cos(lat2) * Math.sin(lon2);
  const z2 = Math.sin(lat2);

  const dot = Math.max(-1, Math.min(1, x1 * x2 + y1 * y2 + z1 * z2));
  const omega = Math.acos(dot);
  if (omega < 1e-6) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  const sinOmega = Math.sin(omega);
  const w1 = Math.sin((1 - t) * omega) / sinOmega;
  const w2 = Math.sin(t * omega) / sinOmega;

  const x = w1 * x1 + w2 * x2;
  const y = w1 * y1 + w2 * y2;
  const z = w1 * z1 + w2 * z2;

  const lat = Math.atan2(z, Math.hypot(x, y)) * RAD_TO_DEG;
  const lon = Math.atan2(y, x) * RAD_TO_DEG;
  return [lon, lat];
}

/**
 * Densifies a multi-waypoint geographic path along true great-circle segments,
 * strictly passing through every exact recorded GIS coordinate without synthetic bending.
 */
function buildTrueGeodesicPolyline(points: LngLat[], maxStepDeg = 0.18): LngLat[] {
  if (points.length < 2) return points;

  const out: LngLat[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const segDist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.min(16, Math.ceil(segDist / maxStepDeg)));

    for (let s = 0; s < steps; s++) {
      out.push(greatCirclePoint(a, b, s / steps));
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * Builds true WGS84 geographic transmission line paths directly from each
 * corridor's recorded GIS waypoints:
 *  - Preserves every real intermediate coordinate verbatim (no synthetic deflection).
 *  - Interpolates each span along its spherical great-circle geodesic arc so
 *    both straight spans and multi-waypoint corridors align truthfully to the map.
 */
export function buildGeographicLinePath(line: PowerLine): LngLat[] {
  const raw = line.coordinates;
  if (raw.length < 2) return raw;
  return buildTrueGeodesicPolyline(raw, 0.18);
}

/**
 * Computes total path length in degrees for smooth pulse speed scaling.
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
