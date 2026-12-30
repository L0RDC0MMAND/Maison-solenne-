import type * as GeoJSON from 'geojson';
import type { SubstationNode } from '../data/nigeriaGrid';

export type LngLat = [number, number];

interface ElevationFeatureCenter {
  lon: number;
  lat: number;
  heightM: number;
  radiusLon: number;
  radiusLat: number;
}

/**
 * Major Nigerian topographic relief features (meters above sea level) used to
 * synthesize crisp offline vector elevation contours and relief bands.
 */
const RELIEF_CENTERS: ElevationFeatureCenter[] = [
  // Jos Plateau (North-Central highland)
  { lon: 8.88, lat: 9.85, heightM: 1280, radiusLon: 1.55, radiusLat: 1.2 },
  // Mambilla Plateau (Taraba/Adamawa border)
  { lon: 11.15, lat: 6.95, heightM: 1620, radiusLon: 1.1, radiusLat: 0.95 },
  // Mandara Mountains (NE Borno/Adamawa)
  { lon: 13.45, lat: 10.65, heightM: 920, radiusLon: 1.0, radiusLat: 1.15 },
  // Biu Plateau
  { lon: 12.15, lat: 10.62, heightM: 760, radiusLon: 0.95, radiusLat: 0.85 },
  // Western Uplands (Oyo/Osun/Ekiti/Ondo hills)
  { lon: 4.95, lat: 7.85, heightM: 560, radiusLon: 1.85, radiusLat: 1.25 },
  // North-Central Kaduna/Zaria/Katsina plains
  { lon: 7.45, lat: 10.85, heightM: 640, radiusLon: 2.3, radiusLat: 1.55 },
  // Enugu-Nsukka Udi Escarpment
  { lon: 7.42, lat: 6.55, heightM: 420, radiusLon: 0.9, radiusLat: 1.1 },
  // Obudu / Cross River highlands
  { lon: 9.35, lat: 6.45, heightM: 1150, radiusLon: 0.85, radiusLat: 0.78 },
];

/**
 * Generates smooth closed topographic contour polygons for a set of elevation
 * thresholds around Nigeria's real plateau and highland zones.
 */
export function buildTopographicContoursGeoJSON(): {
  fills: GeoJSON.FeatureCollection;
  lines: GeoJSON.FeatureCollection;
  labels: GeoJSON.FeatureCollection;
} {
  const fillFeatures: GeoJSON.Feature[] = [];
  const lineFeatures: GeoJSON.Feature[] = [];
  const labelFeatures: GeoJSON.Feature[] = [];

  const levels = [
    { elev: 200, color: '#111d2e', stroke: '#1e3a52' },
    { elev: 400, color: '#142336', stroke: '#254a66' },
    { elev: 600, color: '#192a3d', stroke: '#2e5d75' },
    { elev: 850, color: '#1e3245', stroke: '#3d7180' },
    { elev: 1150, color: '#243a4d', stroke: '#50848a' },
    { elev: 1450, color: '#2c4354', stroke: '#6d9b92' },
  ];

  // Sample realistic ellipse-modulated contour rings around each relief center
  const sampleRing = (
    c: ElevationFeatureCenter,
    ratio: number,
    seed: number,
    steps = 44
  ): LngLat[] => {
    const ring: LngLat[] = [];
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      // Gentle deterministic organic modulation mimicking natural topo lines
      const mod =
        1 +
        0.12 * Math.sin(a * 3 + seed) +
        0.07 * Math.cos(a * 5 - seed * 0.7) +
        0.04 * Math.sin(a * 7 + seed * 1.4);
      const lon = c.lon + Math.cos(a) * c.radiusLon * ratio * mod;
      const lat = c.lat + Math.sin(a) * c.radiusLat * ratio * mod;
      ring.push([Number(lon.toFixed(4)), Number(lat.toFixed(4))]);
    }
    return ring;
  };

  levels.forEach((lvl, li) => {
    RELIEF_CENTERS.forEach((center, ci) => {
      if (center.heightM < lvl.elev) return;
      const ratio = Math.max(0.18, Math.sqrt(1 - lvl.elev / (center.heightM * 1.12)));
      const ring = sampleRing(center, ratio, ci * 1.9 + li * 0.65);

      fillFeatures.push({
        type: 'Feature',
        properties: {
          elev: lvl.elev,
          color: lvl.color,
          extrudeHeight: Math.round(lvl.elev * 22),
        },
        geometry: {
          type: 'Polygon',
          coordinates: [ring],
        },
      });

      lineFeatures.push({
        type: 'Feature',
        properties: {
          elev: lvl.elev,
          stroke: lvl.stroke,
          major: lvl.elev === 400 || lvl.elev === 850 || lvl.elev === 1450 ? 1 : 0,
        },
        geometry: {
          type: 'LineString',
          coordinates: ring,
        },
      });

      // Place clean sparse elevation contour labels on major ridges
      if (
        (ci === 0 && (lvl.elev === 600 || lvl.elev === 1150)) ||
        (ci === 1 && (lvl.elev === 850 || lvl.elev === 1450)) ||
        (ci === 4 && lvl.elev === 400) ||
        (ci === 7 && lvl.elev === 850)
      ) {
        const pt = ring[Math.floor(ring.length * 0.2)];
        labelFeatures.push({
          type: 'Feature',
          properties: {
            label: `${lvl.elev} m`,
          },
          geometry: {
            type: 'Point',
            coordinates: pt,
          },
        });
      }
    });
  });

  return {
    fills: { type: 'FeatureCollection', features: fillFeatures },
    lines: { type: 'FeatureCollection', features: lineFeatures },
    labels: { type: 'FeatureCollection', features: labelFeatures },
  };
}

/**
 * Generates an extruded polygon ring centered exactly on [lon, lat].
 */
function buildFootprint(
  lon: number,
  lat: number,
  radiusLon: number,
  radiusLat: number,
  sides: number,
  rotationRad = 0
): LngLat[] {
  const ring: LngLat[] = [];
  for (let i = 0; i <= sides; i++) {
    const a = rotationRad + (i / sides) * Math.PI * 2;
    ring.push([lon + Math.cos(a) * radiusLon, lat + Math.sin(a) * radiusLat]);
  }
  return ring;
}

function buildRectFootprint(
  lon: number,
  lat: number,
  halfW: number,
  halfH: number
): LngLat[] {
  return [
    [lon - halfW, lat - halfH],
    [lon + halfW, lat - halfH],
    [lon + halfW, lat + halfH],
    [lon - halfW, lat + halfH],
    [lon - halfW, lat - halfH],
  ];
}

export interface FacilityExtrusionMeta {
  id: string;
  baseColor: string;
  loadPct: number;
  busVoltageKv: number;
  level: 'normal' | 'elevated' | 'alert';
  isSelected: boolean;
}

/**
 * Builds crisp 3D extruded architectural footprints for every Nigerian grid
 * facility centered at its exact WGS84 [longitude, latitude] coordinate.
 * Heights scale dynamically with live simulated load % so grid demand rises
 * visibly across the 3D topographic map.
 */
export function build3DFacilityMarkersGeoJSON(
  stations: SubstationNode[],
  metaById: Record<string, FacilityExtrusionMeta>,
  zoomScale = 1
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  const s = Math.max(0.04, Math.min(1.5, zoomScale));

  for (const st of stations) {
    const [lon, lat] = st.coordinates;
    const meta = metaById[st.id];
    if (!meta) continue;

    const loadFactor = Math.max(0.35, Math.min(1.45, meta.loadPct / 72));
    const selBoost = meta.isSelected ? 1.28 : 1.0;

    const baseProps = {
      id: st.id,
      code: st.code,
      name: st.name,
      voltageKv: st.voltageKv,
      busVoltageKv: meta.busVoltageKv,
      loadPct: meta.loadPct,
      level: meta.level,
      isSelected: meta.isSelected ? 1 : 0,
      color: meta.isSelected ? '#f8fafc' : meta.baseColor,
      accentColor: meta.baseColor,
    };

    if (st.category === 'generation' && st.isHydro) {
      // Hydroelectric Dam: wide concrete base + elevated intake tower
      features.push({
        type: 'Feature',
        properties: {
          ...baseProps,
          color: meta.isSelected ? '#f8fafc' : '#38bdf8',
          baseHeight: 0,
          height: Math.round(52000 * loadFactor * selBoost * s),
        },
        geometry: {
          type: 'Polygon',
          coordinates: [buildRectFootprint(lon, lat, 0.14 * s, 0.085 * s)],
        },
      });
      features.push({
        type: 'Feature',
        properties: {
          ...baseProps,
          baseHeight: Math.round(52000 * loadFactor * selBoost * s),
          height: Math.round(92000 * loadFactor * selBoost * s),
        },
        geometry: {
          type: 'Polygon',
          coordinates: [buildFootprint(lon, lat, 0.055 * s, 0.055 * s, 8)],
        },
      });
    } else if (st.category === 'generation') {
      // Thermal / Gas Plant: turbine hall plinth + twin tall exhaust stacks
      features.push({
        type: 'Feature',
        properties: {
          ...baseProps,
          baseHeight: 0,
          height: Math.round(42000 * loadFactor * selBoost * s),
        },
        geometry: {
          type: 'Polygon',
          coordinates: [buildRectFootprint(lon, lat, 0.135 * s, 0.095 * s)],
        },
      });
      for (const offset of [-0.055, 0.055]) {
        features.push({
          type: 'Feature',
          properties: {
            ...baseProps,
            color: meta.isSelected ? '#f8fafc' : meta.level === 'alert' ? '#ef4444' : '#f59e0b',
            baseHeight: Math.round(42000 * loadFactor * selBoost * s),
            height: Math.round(108000 * loadFactor * selBoost * s),
          },
          geometry: {
            type: 'Polygon',
            coordinates: [buildFootprint(lon + offset * s, lat, 0.028 * s, 0.028 * s, 8)],
          },
        });
      }
    } else if (st.isScadaMaster) {
      // Osogbo National SCADA Master: stepped plinth + glowing tall beacon spire
      features.push({
        type: 'Feature',
        properties: {
          ...baseProps,
          color: '#fde047',
          baseHeight: 0,
          height: Math.round(48000 * selBoost * s),
        },
        geometry: {
          type: 'Polygon',
          coordinates: [buildFootprint(lon, lat, 0.14 * s, 0.14 * s, 6, Math.PI / 6)],
        },
      });
      features.push({
        type: 'Feature',
        properties: {
          ...baseProps,
          color: '#fef08a',
          baseHeight: Math.round(48000 * selBoost * s),
          height: Math.round(145000 * selBoost * s),
        },
        geometry: {
          type: 'Polygon',
          coordinates: [buildFootprint(lon, lat, 0.048 * s, 0.048 * s, 6)],
        },
      });
    } else if (st.category === 'transmission-330') {
      // 330 kV Hub: stepped diamond switchyard + live load column
      features.push({
        type: 'Feature',
        properties: {
          ...baseProps,
          baseHeight: 0,
          height: Math.round(28000 * selBoost * s),
        },
        geometry: {
          type: 'Polygon',
          coordinates: [buildFootprint(lon, lat, 0.115 * s, 0.115 * s, 4, Math.PI / 4)],
        },
      });
      features.push({
        type: 'Feature',
        properties: {
          ...baseProps,
          baseHeight: Math.round(28000 * selBoost * s),
          height: Math.round(78000 * loadFactor * selBoost * s),
        },
        geometry: {
          type: 'Polygon',
          coordinates: [buildFootprint(lon, lat, 0.056 * s, 0.056 * s, 4, Math.PI / 4)],
        },
      });
    } else if (st.category === 'transmission-132') {
      // 132 kV Sub-Transmission: hexagonal substation column
      features.push({
        type: 'Feature',
        properties: {
          ...baseProps,
          baseHeight: 0,
          height: Math.round(46000 * loadFactor * selBoost * s),
        },
        geometry: {
          type: 'Polygon',
          coordinates: [buildFootprint(lon, lat, 0.072 * s, 0.072 * s, 6)],
        },
      });
    } else {
      // 33/11 kV DisCo Injection: compact urban square pad
      features.push({
        type: 'Feature',
        properties: {
          ...baseProps,
          baseHeight: 0,
          height: Math.round(28000 * loadFactor * selBoost * s),
        },
        geometry: {
          type: 'Polygon',
          coordinates: [buildRectFootprint(lon, lat, 0.046 * s, 0.046 * s)],
        },
      });
    }
  }

  return { type: 'FeatureCollection', features };
}
