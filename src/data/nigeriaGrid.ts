import rawDataset from './nigeriaGridDataset.json';

export type StationCategory =
  | 'generation'
  | 'transmission-330'
  | 'transmission-132'
  | 'distribution-33';

export type VoltageKv = 330 | 132 | 33;

export interface SubstationNode {
  id: string;
  name: string;
  code: string;
  category: StationCategory;
  subType: string;
  voltageKv: VoltageKv;
  state: string;
  operator: string;
  coordinates: [number, number]; // [lon, lat]
  installedCapacityMw: number | null;
  availableCapacityMw: number | null;
  busVoltageKv: number | null;
  frequencyHz: number;
  status: 'online' | 'warning' | 'offline' | string;
  transformerCount: number;
  generatorCount: number;
  isScadaMaster: boolean;
  isHydro: boolean;
  asdu: string | null;
}

export interface PowerLine {
  id: string;
  name: string;
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  voltageKv: VoltageKv;
  circuits: number;
  conductor: string;
  thermalRatingMw: number | null;
  lengthKm: number | null;
  operator: string;
  flowMw: number | null;
  currentA: number | null;
  loadingPct: number | null;
  lossesMw: number | null;
  status: 'online' | 'warning' | 'offline' | string;
  scadaTag: string;
  coordinates: [number, number][]; // [[lon, lat], ...]
}

export interface DiscoZone {
  id: string;
  shortName: string;
  name: string;
  color: string;
  polygon: [number, number][];
}

export interface RiverFeature {
  name: string;
  coordinates: [number, number][];
}

export interface StateLabel {
  name: string;
  coordinates: [number, number];
  polygon?: [number, number][];
  zone?: string;
  capital?: string;
}

export interface NigeriaGridDataset {
  center: [number, number];
  bounds: [[number, number], [number, number]];
  borderCoords: [number, number][];
  rivers: RiverFeature[];
  states: StateLabel[];
  discos: DiscoZone[];
  substations: SubstationNode[];
  powerLines: PowerLine[];
}

export const NIGERIA_GRID = rawDataset as unknown as NigeriaGridDataset;

const CENTER_LON = NIGERIA_GRID.center[0]; // 8.6753° E
const CENTER_LAT = NIGERIA_GRID.center[1]; // 9.082° N
const COS_LAT = Math.cos((CENTER_LAT * Math.PI) / 180);

/** 1 degree ≈ 1.48 world units (Nigeria spans ~17.5 × 14.2 units) */
export const WORLD_SCALE = 1.48;

/** Top surface elevation of the Nigeria topographic drafting plate */
export const PLATE_TOP_Y = 0.24;

/**
 * Projects WGS84 [longitude, latitude] into local Three.js [x, z] coordinates
 * using an aspect-corrected equirectangular projection centered on Nigeria.
 */
export function projectLonLat(lon: number, lat: number): [number, number] {
  const x = (lon - CENTER_LON) * COS_LAT * WORLD_SCALE;
  const z = -(lat - CENTER_LAT) * WORLD_SCALE;
  return [x, z];
}

export function formatCoordPair([lon, lat]: [number, number]): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(3)}°${ns} · ${Math.abs(lon).toFixed(3)}°${ew}`;
}

export function voltagePalette(voltageKv: number): {
  base: string;
  shadow: string;
  highlight: string;
  line: string;
} {
  if (voltageKv >= 330) {
    return {
      base: '#c46845',
      shadow: '#853f28',
      highlight: '#e6a587',
      line: '#b85636',
    };
  }
  if (voltageKv >= 132) {
    return {
      base: '#4e6f7a',
      shadow: '#314952',
      highlight: '#96b4bd',
      line: '#41636e',
    };
  }
  return {
    base: '#8d7d63',
    shadow: '#5d513e',
    highlight: '#c7b89e',
    line: '#73644e',
  };
}

/** Curated key hubs shown in default "Key" technical annotation mode */
export const KEY_HUB_IDS = new Set([
  'gen-egbin',
  'gen-kainji',
  'gen-shiroro',
  'gen-jebba',
  'gen-afam',
  'gen-delta',
  'ts-ikeja-west',
  'ts-osogbo',
  'ts-katampe',
  'ts-kano',
  'ts-kaduna',
  'ts-benin',
  'ts-onitsha',
  'ts-gombe',
  'ts-calabar',
  'ts-birnin-kebbi',
  'ts-yola',
  'ts-maiduguri',
  'ts-new-haven',
  'ts-port-harcourt',
]);
