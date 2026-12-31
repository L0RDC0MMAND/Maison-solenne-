import type * as GeoJSON from 'geojson';
import {
  NIGERIA_GRID,
  type SubstationNode,
} from './nigeriaGrid';
import { estimateHomesPowered, type DetailMode } from './detailMode';

export interface DiscoCoverageProfile {
  id: string;
  shortName: string;
  name: string;
  color: string;
  lightLabelColor: string;
  darkLabelColor: string;
  hqCity: string;
  regionTag: string;
  coveredStates: string[];
  keyUrbanCenters: string[];
  mytoSharePct: number;
  peakDemandMw: number;
  customerCountM: number;
  meteringPct: number;
  bandASharePct: number;
  feeder33KvCount: number;
  networkLengthKm: number;
  labelAnchor: [number, number];
  labelTextAnchor: 'center' | 'top' | 'bottom' | 'left' | 'right';
  beginnerSummary: string;
  technicalNotes: string;
  polygon: [number, number][];
}

// Anchor vertices directly on Nigeria's national border (B[0]..B[39])
const B = NIGERIA_GRID.borderCoords;

function bChain(startIdx: number, endIdx: number): [number, number][] {
  const out: [number, number][] = [];
  for (let k = startIdx; ; k = (k + 1) % 40) {
    out.push([B[k][0], B[k][1]]);
    if (k === endIdx) break;
  }
  return out;
}

// Shared interior junction vertices guaranteeing a gap-free, zero-overlap planar tessellation
const J_LAG_1: [number, number] = [3.02, 6.52];
const J_LAG_2: [number, number] = [3.4, 6.53];
const J_LAG_3: [number, number] = [3.65, 6.5];
const J_OGU_1: [number, number] = [3.12, 6.68];
const J_OGU_2: [number, number] = [3.78, 6.66];

const J_OSUN_ONDO: [number, number] = [4.88, 7.15];
const J_EKITI_KW: [number, number] = [4.95, 7.88];
const J_KOGI_W: [number, number] = [5.55, 8.05];
const J_KW_NIG_1: [number, number] = [4.35, 9.45];
const J_KW_NIG_2: [number, number] = [5.15, 9.3];

const J_NIG_KAD_1: [number, number] = [5.6, 10.45];
const J_NIG_KAD_2: [number, number] = [6.75, 10.18];

const J_ANAM_DEL: [number, number] = [6.68, 5.45];
const J_ONITSHA_W: [number, number] = [6.68, 6.55];
const J_KOGI_ENU: [number, number] = [6.72, 7.02];

const J_BENUE_ENU: [number, number] = [7.85, 6.95];
const J_CROSS_EBO: [number, number] = [8.48, 6.55];
const J_ABIA_RIV: [number, number] = [7.18, 4.98];
const J_ABIA_AKW: [number, number] = [7.68, 5.08];
const J_EBO_CRS: [number, number] = [8.12, 5.65];

// Placed so Lafia (Nasarawa) falls in AEDC while Makurdi (Benue) and Jos (Plateau) fall in JED
const J_NAS_BEN: [number, number] = [8.25, 7.95];
const J_NAS_PLA: [number, number] = [8.82, 8.65];

const J_KAD_PLA: [number, number] = [8.35, 9.65];
const J_KAD_BAU: [number, number] = [8.52, 10.75];

const J_KAD_KTS_1: [number, number] = [7.15, 12.15];
const J_KAD_KTS_2: [number, number] = [8.05, 11.35];
const J_JIG_BAU: [number, number] = [9.35, 11.15];

const J_BAU_YOB: [number, number] = [10.65, 11.45];
const J_GOM_BOR: [number, number] = [11.55, 10.75];
const J_GOM_ADA: [number, number] = [11.55, 9.75];
const J_BEN_TAR: [number, number] = [9.85, 8.25];

/**
 * Authoritative 11 NERC Electricity Distribution Company (DisCo) franchise profiles
 * with neighbor-separated colors, MYTO load allocation quotas (summing to 100.0%),
 * and shared-vertex planar polygons covering 100% of Nigeria without gaps or overlaps.
 */
export const DISCO_PROFILES: DiscoCoverageProfile[] = [
  {
    id: 'disco-ekedc',
    shortName: 'EKEDC',
    name: 'Eko Electricity Distribution Company (EKEDC)',
    color: '#06b6d4',
    lightLabelColor: '#0e7490',
    darkLabelColor: '#67e8f9',
    hqCity: 'Marina, Lagos',
    regionTag: 'South-West Metro',
    coveredStates: ['Southern Lagos', 'Agbara (Ogun)'],
    keyUrbanCenters: ['Victoria Island', 'Lekki', 'Ikoyi', 'Surulere', 'Apapa', 'Badagry'],
    mytoSharePct: 12.5,
    peakDemandMw: 1280,
    customerCountM: 0.78,
    meteringPct: 71,
    bandASharePct: 42,
    feeder33KvCount: 68,
    networkLengthKm: 9840,
    labelAnchor: [3.26, 6.41],
    labelTextAnchor: 'top',
    beginnerSummary:
      'Supplies power to southern Lagos — including financial districts, ports, and island neighborhoods — where electricity use per home is among Nigeria’s highest.',
    technicalNotes:
      'High load-density coastal franchise anchored by 330/132 kV Akangba & Ajah BSPs with dense underground 33/11 kV ring feeders serving commercial Band A hubs.',
    polygon: [B[38], B[39], B[0], J_LAG_1, J_LAG_2, J_LAG_3, B[38]],
  },
  {
    id: 'disco-ikedc',
    shortName: 'IKEDC',
    name: 'Ikeja Electric (IE)',
    color: '#f97316',
    lightLabelColor: '#c2410c',
    darkLabelColor: '#fdba74',
    hqCity: 'Alausa, Ikeja',
    regionTag: 'South-West Industrial',
    coveredStates: ['Northern Lagos', 'Ikorodu Industrial'],
    keyUrbanCenters: ['Ikeja', 'Maryland', 'Ikorodu', 'Agege', 'Alimosho', 'Oshodi'],
    mytoSharePct: 15.0,
    peakDemandMw: 1540,
    customerCountM: 1.25,
    meteringPct: 74,
    bandASharePct: 44,
    feeder33KvCount: 84,
    networkLengthKm: 13200,
    labelAnchor: [3.62, 6.63],
    labelTextAnchor: 'bottom',
    beginnerSummary:
      'Nigeria’s single largest city utility, powering northern Lagos factories, airports, and densely populated residential suburbs.',
    technicalNotes:
      'Largest MYTO allocation (15.0%) backed directly by Ikeja West 330 kV hub and Egbin thermal plant; leads nationally in smart metering and Band A feeder reliability.',
    polygon: [J_LAG_1, J_OGU_1, J_OGU_2, B[38], J_LAG_3, J_LAG_2, J_LAG_1],
  },
  {
    id: 'disco-ibedc',
    shortName: 'IBEDC',
    name: 'Ibadan Electricity Distribution Company (IBEDC)',
    color: '#0d9488',
    lightLabelColor: '#0f766e',
    darkLabelColor: '#5eead4',
    hqCity: 'Ring Road, Ibadan',
    regionTag: 'South-West Corridor',
    coveredStates: ['Oyo', 'Ogun', 'Osun', 'Kwara'],
    keyUrbanCenters: ['Ibadan', 'Abeokuta', 'Osogbo', 'Ilorin', 'Sagamu', 'Ile-Ife'],
    mytoSharePct: 13.0,
    peakDemandMw: 1410,
    customerCountM: 2.35,
    meteringPct: 51,
    bandASharePct: 29,
    feeder33KvCount: 112,
    networkLengthKm: 28400,
    labelAnchor: [3.86, 8.12],
    labelTextAnchor: 'center',
    beginnerSummary:
      'Covers the widest customer base in the country across Oyo, Ogun, Osun, and Kwara — bridging Lagos industry with inland cities and farms.',
    technicalNotes:
      'Geographically expansive SW franchise spanning Ayede, Osogbo (NCC), and Ganmo 330 kV interfaces; heavy industrial growth around the Lagos–Ibadan–Sagamu axis.',
    polygon: [
      ...bChain(0, 4),
      J_KW_NIG_1,
      J_KW_NIG_2,
      J_KOGI_W,
      J_EKITI_KW,
      J_OSUN_ONDO,
      B[37],
      B[38],
      J_OGU_2,
      J_OGU_1,
      J_LAG_1,
      B[0],
    ],
  },
  {
    id: 'disco-bedc',
    shortName: 'BEDC',
    name: 'Benin Electricity Distribution Company (BEDC)',
    color: '#f59e0b',
    lightLabelColor: '#b45309',
    darkLabelColor: '#fcd34d',
    hqCity: 'Akpakpava, Benin City',
    regionTag: 'Mid-West / Delta',
    coveredStates: ['Edo', 'Delta', 'Ondo', 'Ekiti'],
    keyUrbanCenters: ['Benin City', 'Warri', 'Asaba', 'Akure', 'Ado-Ekiti', 'Sapele'],
    mytoSharePct: 9.0,
    peakDemandMw: 1020,
    customerCountM: 1.38,
    meteringPct: 49,
    bandASharePct: 28,
    feeder33KvCount: 94,
    networkLengthKm: 24100,
    labelAnchor: [5.56, 6.74],
    labelTextAnchor: 'center',
    beginnerSummary:
      'Distributes electricity across Edo, Delta, Ondo, and Ekiti — sitting right beside major gas power plants near Benin City and the Niger Delta.',
    technicalNotes:
      'Fed by Benin 330 kV switching hub adjacent to Azura, Delta, Omotosho, and Okpai GenCos; faces long coastal 33 kV spur lines across riverine Delta terrain.',
    polygon: [
      ...bChain(34, 37),
      J_OSUN_ONDO,
      J_EKITI_KW,
      J_KOGI_W,
      J_KOGI_ENU,
      J_ONITSHA_W,
      J_ANAM_DEL,
      B[34],
    ],
  },
  {
    id: 'disco-eedc',
    shortName: 'EEDC',
    name: 'Enugu Electricity Distribution Company (EEDC)',
    color: '#10b981',
    lightLabelColor: '#047857',
    darkLabelColor: '#6ee7b7',
    hqCity: 'Okpara Ave, Enugu',
    regionTag: 'South-East Commercial',
    coveredStates: ['Enugu', 'Anambra', 'Imo', 'Abia', 'Ebonyi'],
    keyUrbanCenters: ['Enugu', 'Onitsha', 'Aba', 'Owerri', 'Awka', 'Abakaliki'],
    mytoSharePct: 9.0,
    peakDemandMw: 1050,
    customerCountM: 1.3,
    meteringPct: 48,
    bandASharePct: 31,
    feeder33KvCount: 89,
    networkLengthKm: 21500,
    labelAnchor: [7.48, 5.96],
    labelTextAnchor: 'center',
    beginnerSummary:
      'Powers all five South-East states, fueling busy trading markets and manufacturing hubs from Onitsha and Aba to Enugu and Owerri.',
    technicalNotes:
      'Interconnected via Onitsha, New Haven, Ugwuaji, and Alaoji 330 kV BSPs; high commercial SME density with strong daytime peak demand and reactive power load.',
    polygon: [
      J_ANAM_DEL,
      J_ONITSHA_W,
      J_KOGI_ENU,
      J_BENUE_ENU,
      J_CROSS_EBO,
      J_EBO_CRS,
      J_ABIA_AKW,
      J_ABIA_RIV,
      J_ANAM_DEL,
    ],
  },
  {
    id: 'disco-phed',
    shortName: 'PHED',
    name: 'Port Harcourt Electricity Distribution (PHED)',
    color: '#d946ef',
    lightLabelColor: '#a21caf',
    darkLabelColor: '#f0abfc',
    hqCity: 'Moscow Rd, Port Harcourt',
    regionTag: 'South-South Coastal',
    coveredStates: ['Rivers', 'Bayelsa', 'Akwa Ibom', 'Cross River'],
    keyUrbanCenters: ['Port Harcourt', 'Uyo', 'Calabar', 'Yenagoa', 'Eket'],
    mytoSharePct: 6.5,
    peakDemandMw: 840,
    customerCountM: 0.74,
    meteringPct: 54,
    bandASharePct: 33,
    feeder33KvCount: 74,
    networkLengthKm: 18600,
    labelAnchor: [7.46, 4.76],
    labelTextAnchor: 'top',
    beginnerSummary:
      'Serves Nigeria’s southern Atlantic coast and oil-and-gas corridor across Rivers, Bayelsa, Akwa Ibom, and Cross River states.',
    technicalNotes:
      'Direct evacuation proximity to Afam and Calabar gas plants; coastal humidity and mangrove crossings drive elevated insulator maintenance on 33/11 kV feeders.',
    polygon: [
      ...bChain(28, 34),
      J_ANAM_DEL,
      J_ABIA_RIV,
      J_ABIA_AKW,
      J_EBO_CRS,
      J_CROSS_EBO,
      B[28],
    ],
  },
  {
    id: 'disco-aedc',
    shortName: 'AEDC',
    name: 'Abuja Electricity Distribution Company (AEDC)',
    color: '#3b82f6',
    lightLabelColor: '#1d4ed8',
    darkLabelColor: '#93c5fd',
    hqCity: 'Wuse Zone 4, Abuja',
    regionTag: 'North-Central Capital',
    coveredStates: ['FCT Abuja', 'Niger', 'Kogi', 'Nasarawa'],
    keyUrbanCenters: ['Abuja', 'Minna', 'Lokoja', 'Lafia', 'Suleja', 'Gwagwalada'],
    mytoSharePct: 13.5,
    peakDemandMw: 1460,
    customerCountM: 1.32,
    meteringPct: 58,
    bandASharePct: 36,
    feeder33KvCount: 106,
    networkLengthKm: 26300,
    labelAnchor: [6.42, 9.04],
    labelTextAnchor: 'center',
    beginnerSummary:
      'Delivers power to Abuja and its surrounding states — right beside Nigeria’s giant hydro dams at Kainji, Shiroro, and Zungeru.',
    technicalNotes:
      'Second-largest MYTO allocation (13.5%) fed by Katampe, Gwagwalada, and Ajaokuta 330 kV substations alongside Shiroro/Zungeru/Geregu bulk generation nodes.',
    polygon: [
      B[4],
      B[5],
      J_NIG_KAD_1,
      J_NIG_KAD_2,
      J_KAD_PLA,
      J_NAS_PLA,
      J_NAS_BEN,
      J_BENUE_ENU,
      J_KOGI_ENU,
      J_KOGI_W,
      J_KW_NIG_2,
      J_KW_NIG_1,
      B[4],
    ],
  },
  {
    id: 'disco-jed',
    shortName: 'JED',
    name: 'Jos Electricity Distribution (JED)',
    color: '#eab308',
    lightLabelColor: '#a16207',
    darkLabelColor: '#fde047',
    hqCity: 'Ahmadu Bello Way, Jos',
    regionTag: 'Middle Belt / Plateau',
    coveredStates: ['Plateau', 'Bauchi', 'Benue', 'Gombe'],
    keyUrbanCenters: ['Jos', 'Makurdi', 'Bauchi', 'Gombe', 'Bukuru', 'Gboko'],
    mytoSharePct: 3.5,
    peakDemandMw: 520,
    customerCountM: 0.68,
    meteringPct: 38,
    bandASharePct: 21,
    feeder33KvCount: 62,
    networkLengthKm: 22900,
    labelAnchor: [9.62, 9.1],
    labelTextAnchor: 'center',
    beginnerSummary:
      'Reaches highland communities, farms, and state capitals across Plateau, Bauchi, Benue, and Gombe through long regional power lines.',
    technicalNotes:
      'Sparsely populated rugged terrain supplied via Jos, Gombe, and Makurdi 330 kV radial corridors; long 33 kV feeders require voltage-regulation support at remote ends.',
    polygon: [
      B[26],
      B[27],
      B[28],
      J_CROSS_EBO,
      J_BENUE_ENU,
      J_NAS_BEN,
      J_NAS_PLA,
      J_KAD_PLA,
      J_KAD_BAU,
      J_JIG_BAU,
      J_BAU_YOB,
      J_GOM_BOR,
      J_GOM_ADA,
      J_BEN_TAR,
      B[26],
    ],
  },
  {
    id: 'disco-kaedco',
    shortName: 'KAEDCO',
    name: 'Kaduna Electric (KAEDCO)',
    color: '#ef4444',
    lightLabelColor: '#b91c1c',
    darkLabelColor: '#fca5a5',
    hqCity: 'Mogadishu Layout, Kaduna',
    regionTag: 'North-West Corridor',
    coveredStates: ['Kaduna', 'Sokoto', 'Kebbi', 'Zamfara'],
    keyUrbanCenters: ['Kaduna', 'Zaria', 'Sokoto', 'Birnin Kebbi', 'Gusau'],
    mytoSharePct: 7.5,
    peakDemandMw: 880,
    customerCountM: 0.84,
    meteringPct: 39,
    bandASharePct: 24,
    feeder33KvCount: 78,
    networkLengthKm: 29800,
    labelAnchor: [5.68, 11.95],
    labelTextAnchor: 'center',
    beginnerSummary:
      'Carries electricity across Nigeria’s vast North-West, linking Kaduna and Zaria with border cities in Sokoto, Kebbi, and Zamfara.',
    technicalNotes:
      'Key northern transit zone anchored by Kaduna and Birnin Kebbi 330 kV hubs (linking to Niger Republic WAPP line); faces long radial distances and voltage sag risk.',
    polygon: [
      ...bChain(5, 11),
      J_KAD_KTS_1,
      J_KAD_KTS_2,
      J_KAD_BAU,
      J_KAD_PLA,
      J_NIG_KAD_2,
      J_NIG_KAD_1,
      B[5],
    ],
  },
  {
    id: 'disco-kedco',
    shortName: 'KEDCO',
    name: 'Kano Electricity Distribution Company (KEDCO)',
    color: '#8b5cf6',
    lightLabelColor: '#6d28d9',
    darkLabelColor: '#c4b5fd',
    hqCity: 'Post Office Rd, Kano',
    regionTag: 'North-West Commercial',
    coveredStates: ['Kano', 'Katsina', 'Jigawa'],
    keyUrbanCenters: ['Kano', 'Katsina', 'Dutse', 'Bompai', 'Funtua'],
    mytoSharePct: 8.0,
    peakDemandMw: 940,
    customerCountM: 0.86,
    meteringPct: 41,
    bandASharePct: 26,
    feeder33KvCount: 66,
    networkLengthKm: 19400,
    labelAnchor: [8.76, 12.32],
    labelTextAnchor: 'center',
    beginnerSummary:
      'Powers the historic commercial engine of northern Nigeria — serving factories, markets, and homes across Kano, Katsina, and Jigawa.',
    technicalNotes:
      'Terminates the major Kaduna–Kano 330 kV spine; heavy industrial demand in Bompai/Sharada clusters amplifies I²R losses during hot-season cooling peaks.',
    polygon: [
      ...bChain(11, 14),
      J_BAU_YOB,
      J_JIG_BAU,
      J_KAD_BAU,
      J_KAD_KTS_2,
      J_KAD_KTS_1,
      B[11],
    ],
  },
  {
    id: 'disco-yedc',
    shortName: 'YEDC',
    name: 'Yola Electricity Distribution Company (YEDC)',
    color: '#22c55e',
    lightLabelColor: '#15803d',
    darkLabelColor: '#86efac',
    hqCity: 'Ahmadu Bello Way, Yola',
    regionTag: 'North-East Frontier',
    coveredStates: ['Adamawa', 'Borno', 'Taraba', 'Yobe'],
    keyUrbanCenters: ['Yola', 'Maiduguri', 'Damaturu', 'Jalingo', 'Mubi'],
    mytoSharePct: 2.5,
    peakDemandMw: 360,
    customerCountM: 0.48,
    meteringPct: 34,
    bandASharePct: 18,
    feeder33KvCount: 44,
    networkLengthKm: 20200,
    labelAnchor: [12.35, 10.75],
    labelTextAnchor: 'center',
    beginnerSummary:
      'Extends the national grid to Nigeria’s far North-East corner across Adamawa, Borno, Taraba, and Yobe — the longest journey from main power plants.',
    technicalNotes:
      'End-of-line 330/132 kV radial franchise fed from Gombe through Yola, Jalingo, Damaturu, and Maiduguri; highest reactive sensitivity and corridor reliability exposure.',
    polygon: [
      ...bChain(14, 26),
      J_BEN_TAR,
      J_GOM_ADA,
      J_GOM_BOR,
      J_BAU_YOB,
      B[14],
    ],
  },
];

export const DISCO_PROFILE_BY_ID: Record<string, DiscoCoverageProfile> =
  Object.fromEntries(DISCO_PROFILES.map((p) => [p.id, p]));

/** Standard ray-casting point-in-polygon check in WGS84 [lon, lat]. */
export function pointInPolygon(
  pt: [number, number],
  polygon: [number, number][]
): boolean {
  const [x, y] = pt;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersect =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Returns geographic bounding box [[minLon, minLat], [maxLon, maxLat]] for a DisCo zone. */
export function getDiscoBounds(
  profile: DiscoCoverageProfile
): [[number, number], [number, number]] {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of profile.polygon) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}

/** Finds all generation, TCN transmission, and 33/11 kV injection stations inside a DisCo zone. */
export function getDiscoSubstations(discoId: string): {
  injectionStations: SubstationNode[];
  tcnStations: SubstationNode[];
  generationStations: SubstationNode[];
} {
  const profile = DISCO_PROFILE_BY_ID[discoId];
  if (!profile) {
    return { injectionStations: [], tcnStations: [], generationStations: [] };
  }

  const injectionStations: SubstationNode[] = [];
  const tcnStations: SubstationNode[] = [];
  const generationStations: SubstationNode[] = [];

  for (const st of NIGERIA_GRID.substations) {
    const opMatches = st.operator
      .toUpperCase()
      .includes(profile.shortName.toUpperCase());
    const inside = pointInPolygon(st.coordinates, profile.polygon);
    if (!inside && !opMatches) continue;

    if (st.category === 'distribution-33') {
      injectionStations.push(st);
    } else if (st.category === 'generation') {
      generationStations.push(st);
    } else {
      tcnStations.push(st);
    }
  }

  tcnStations.sort((a, b) => b.voltageKv - a.voltageKv);
  return { injectionStations, tcnStations, generationStations };
}

export interface BuildDiscoGeoParams {
  hoveredDiscoId: string | null;
  selectedDiscoId: string | null;
  totalGenerationMw: number;
  isLightBasemap: boolean;
  currentZoom: number;
  detailMode: DetailMode;
}

/**
 * Generates GeoJSON FeatureCollections for the 11 color-coded DisCo zone polygons
 * and their persistent cartographic labels across all zoom tiers.
 */
export function buildDiscoZonesGeoJSON(params: BuildDiscoGeoParams): {
  polygonsGeo: GeoJSON.FeatureCollection;
  labelsGeo: GeoJSON.FeatureCollection;
} {
  const {
    hoveredDiscoId,
    selectedDiscoId,
    totalGenerationMw,
    isLightBasemap,
    currentZoom,
    detailMode,
  } = params;

  const polygonFeatures: GeoJSON.Feature[] = [];
  const labelFeatures: GeoJSON.Feature[] = [];

  DISCO_PROFILES.forEach((profile, idx) => {
    const isSelected = selectedDiscoId === profile.id;
    const isHovered = hoveredDiscoId === profile.id;
    const allocatedMw = Math.round(
      (totalGenerationMw * profile.mytoSharePct) / 100
    );
    const fulfillmentPct = Math.min(
      100,
      Math.round((allocatedMw / Math.max(1, profile.peakDemandMw)) * 100)
    );

    const fillOpacity = isLightBasemap
      ? isSelected
        ? 0.35
        : isHovered
          ? 0.28
          : 0.17
      : isSelected
        ? 0.4
        : isHovered
          ? 0.33
          : 0.21;

    const showSecondary = currentZoom >= 5.3 || isSelected || isHovered;
    const labelText = showSecondary
      ? detailMode === 'technical'
        ? `${profile.shortName}\n${profile.mytoSharePct.toFixed(1)}% · ${allocatedMw} MW`
        : `${profile.shortName}\n${estimateHomesPowered(allocatedMw)}`
      : profile.shortName;

    polygonFeatures.push({
      type: 'Feature',
      properties: {
        id: profile.id,
        shortName: profile.shortName,
        name: profile.name,
        color: profile.color,
        fillOpacity,
        isHovered: isHovered ? 1 : 0,
        isSelected: isSelected ? 1 : 0,
        mytoSharePct: profile.mytoSharePct,
        allocatedMw,
        fulfillmentPct,
      },
      geometry: {
        type: 'Polygon',
        coordinates: [profile.polygon],
      },
    });

    labelFeatures.push({
      type: 'Feature',
      properties: {
        id: profile.id,
        shortName: profile.shortName,
        color: profile.color,
        labelColor: isLightBasemap
          ? profile.lightLabelColor
          : profile.darkLabelColor,
        labelText,
        textAnchor: profile.labelTextAnchor,
        isHovered: isHovered ? 1 : 0,
        isSelected: isSelected ? 1 : 0,
        sortKey: isSelected ? 0 : isHovered ? 1 : idx + 2,
      },
      geometry: {
        type: 'Point',
        coordinates: profile.labelAnchor,
      },
    });
  });

  return {
    polygonsGeo: { type: 'FeatureCollection', features: polygonFeatures },
    labelsGeo: { type: 'FeatureCollection', features: labelFeatures },
  };
}
