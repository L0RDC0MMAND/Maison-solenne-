import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type * as GeoJSON from 'geojson';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  KEY_HUB_IDS,
  NIGERIA_GRID,
  formatCoordPair,
  type PowerLine,
  type SubstationNode,
  type VoltageKv,
} from '../data/nigeriaGrid';
import {
  DISCO_PROFILE_BY_ID,
  buildDiscoZonesGeoJSON,
  getDiscoBounds,
  getDiscoSubstations,
} from '../data/discoProfiles';
import { UnifiedMapLegend, type ToastTone } from './LayerFeedback';
import {
  computeFlowFactor,
  getAlertLevel,
  type GridTelemetrySnapshot,
} from '../data/telemetryEngine';
import type { AnnotationMode } from './SubstationModel';
import {
  computeApparentMva,
  computeReactiveMvar,
  describeFacilityRoleBeginner,
  describeFrequencyNarrative,
  describeLoadNarrative,
  describeVoltageNarrative,
  estimateHomesPowered,
  friendlyTierName,
  type DetailMode,
} from '../data/detailMode';
import {
  buildGeographicLinePath,
  getGeoPathLength,
  interpolateGeoPath,
} from '../utils/geoPath';
import {
  build3DFacilityMarkersGeoJSON,
  buildTopographicContoursGeoJSON,
  type FacilityExtrusionMeta,
} from '../utils/topoLayers';
import {
  build3DTowersGeoJSON,
  buildTransmissionTowersGeoJSON,
  ensureTowerSprite,
  registerTowerSprites,
  type TowerHoverInfo,
} from '../utils/towerMarkers';

// Bundle the MapLibre Web Worker properly under Vite so vector GeoJSON layers always render
maplibregl.setWorkerUrl(workerUrl);

const EMPTY_FC: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

export interface NigeriaGeoMapProps {
  visibleVoltages: Record<VoltageKv, boolean>;
  showDiscos: boolean;
  showTowers?: boolean;
  showPulses: boolean;
  showStateLabels: boolean;
  annotationMode: AnnotationMode;
  detailMode?: DetailMode;
  isPlaying: boolean;
  simSpeed: number;
  telemetry: GridTelemetrySnapshot;
  selectedStation: SubstationNode | null;
  selectedLine: PowerLine | null;
  focusTarget: [number, number] | null;
  focusZoom?: number;
  focusSignal: number;
  focusBounds?: [[number, number], [number, number]] | null;
  boundsSignal?: number;
  resetSignal: number;
  spotlightStationIds?: string[];
  spotlightLineIds?: string[];
  spotlightDiscoId?: string | null;
  onSelectStation: (station: SubstationNode | null) => void;
  onSelectLine: (line: PowerLine | null) => void;
  onZoomStation: (station: SubstationNode) => void;
  onTraceStation: (station: SubstationNode) => void;
  onToggleVoltage?: (kv: VoltageKv) => void;
  onSetVoltages?: (next: Record<VoltageKv, boolean>) => void;
  onToggleDiscos?: () => void;
  onToggleTowers?: () => void;
  onTogglePulses?: () => void;
  pendingLayerKeys?: Set<string>;
  recentLegendKey?: string | null;
  onPulseLayerKey?: (key: string, durationMs?: number) => void;
  onNotify?: (label: string, detail: string | undefined, tone: ToastTone, durationMs?: number) => void;
}

type BasemapMode = 'terrain' | 'map' | 'satellite' | 'dark';

const TOPO_DARK_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  name: 'Nigeria Grid Topographic GIS',
  sources: {
    'basemap-terrain': {
      type: 'raster',
      tiles: [
        'https://a.tile.opentopomap.org/{z}/{x}/{y}.png',
        'https://b.tile.opentopomap.org/{z}/{x}/{y}.png',
        'https://c.tile.opentopomap.org/{z}/{x}/{y}.png',
      ],
      tileSize: 256,
      maxzoom: 17,
      attribution: '© OpenTopoMap (CC-BY-SA), © OpenStreetMap',
    },
    'basemap-map': {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© OpenStreetMap contributors',
    },
    'basemap-satellite': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 18,
      attribution: '© Esri, Maxar, Earthstar Geographics',
    },
  },
  light: {
    anchor: 'viewport',
    color: '#dbeafe',
    intensity: 0.45,
    position: [1.35, 210, 48],
  },
  layers: [
    {
      id: 'bg',
      type: 'background',
      paint: {
        'background-color': '#e8ecef',
      },
    },
    {
      id: 'basemap-terrain-layer',
      type: 'raster',
      source: 'basemap-terrain',
      layout: { visibility: 'visible' },
      paint: { 'raster-opacity': 0.96 },
    },
    {
      id: 'basemap-map-layer',
      type: 'raster',
      source: 'basemap-map',
      layout: { visibility: 'none' },
      paint: { 'raster-opacity': 0.98 },
    },
    {
      id: 'basemap-satellite-layer',
      type: 'raster',
      source: 'basemap-satellite',
      layout: { visibility: 'none' },
      paint: { 'raster-opacity': 0.98 },
    },
  ],
};

const DEFAULT_CENTER: [number, number] = [8.6753, 9.082];
const DEFAULT_ZOOM = 5.45;
const DEFAULT_PITCH_3D = 46;
const DEFAULT_BEARING_3D = -8;
const NIGERIA_FIT_BOUNDS: [[number, number], [number, number]] = [
  [2.5, 4.05],
  [14.85, 14.08],
];
const FIT_PADDING = { top: 52, bottom: 48, left: 56, right: 56 };

/** Spaced anchor hubs shown in default macro zoom */
const MACRO_LABEL_IDS = new Set([
  'ts-birnin-kebbi',
  'ts-kano',
  'ts-maiduguri',
  'ts-yola',
  'ts-katampe',
  'ts-osogbo',
  'ts-ikeja-west',
  'ts-benin',
  'gen-kainji',
  'ts-calabar',
  'gen-afam',
]);

function colorForLevel(
  voltageKv: number,
  level: 'normal' | 'elevated' | 'alert',
  lightMode = false
): string {
  if (lightMode) {
    if (level === 'alert') return '#b91c1c';
    if (level === 'elevated') return '#d97706';
    if (voltageKv >= 330) return '#dc2626';
    if (voltageKv >= 132) return '#2563eb';
    return '#059669';
  }
  if (level === 'alert') return '#ef4444';
  if (level === 'elevated') return '#fbbf24';
  if (voltageKv >= 330) return '#f59e0b';
  if (voltageKv >= 132) return '#38bdf8';
  return '#94a3b8';
}

function stationMarkerColor(
  st: SubstationNode,
  level: 'normal' | 'elevated' | 'alert',
  lightMode: boolean
): string {
  if (lightMode) {
    if (st.category === 'generation') return '#ea580c';
    if (st.voltageKv >= 330) return '#dc2626';
    if (st.voltageKv >= 132) return '#2563eb';
    return '#0d9488';
  }
  if (st.isScadaMaster) return '#fde047';
  return colorForLevel(st.voltageKv, level, false);
}

export function NigeriaGeoMap({
  visibleVoltages,
  showDiscos,
  showTowers = true,
  showPulses,
  showStateLabels,
  annotationMode,
  detailMode = 'beginner',
  isPlaying,
  simSpeed,
  telemetry,
  selectedStation,
  selectedLine,
  focusTarget,
  focusZoom = 8.6,
  focusSignal,
  focusBounds = null,
  boundsSignal = 0,
  resetSignal,
  spotlightStationIds,
  spotlightLineIds,
  spotlightDiscoId = null,
  onSelectStation,
  onSelectLine,
  onZoomStation,
  onTraceStation,
  onToggleVoltage,
  onSetVoltages,
  onToggleDiscos,
  onToggleTowers,
  onTogglePulses,
  pendingLayerKeys,
  recentLegendKey = null,
  onPulseLayerKey,
  onNotify,
}: NigeriaGeoMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [currentZoom, setCurrentZoom] = useState(DEFAULT_ZOOM);
  const [basemap, setBasemap] = useState<BasemapMode>('terrain');
  const [loadingBasemapLabel, setLoadingBasemapLabel] = useState<string | null>(null);
  const basemapTimerRef = useRef<number | null>(null);
  const [is3D, setIs3D] = useState(false);
  const [showTopo, setShowTopo] = useState(true);
  const isLightBasemap = basemap === 'terrain' || basemap === 'map';
  const activePendingKeys = pendingLayerKeys ?? new Set<string>();

  useEffect(() => {
    return () => {
      if (basemapTimerRef.current !== null) {
        window.clearTimeout(basemapTimerRef.current);
      }
    };
  }, []);

  const [hoveredStation, setHoveredStation] = useState<SubstationNode | null>(null);
  const [hoverScreenPos, setHoverScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [hoveredTower, setHoveredTower] = useState<TowerHoverInfo | null>(null);
  const [hoverTowerScreenPos, setHoverTowerScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [hoveredDiscoId, setHoveredDiscoId] = useState<string | null>(null);
  const [hoverDiscoScreenPos, setHoverDiscoScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [selectedDiscoId, setSelectedDiscoId] = useState<string | null>(null);
  const [selectedDiscoAnchor, setSelectedDiscoAnchor] = useState<[number, number] | null>(null);
  const [selectedDiscoScreenPos, setSelectedDiscoScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [discoLegendOpen, setDiscoLegendOpen] = useState(true);
  const [selectedScreenPos, setSelectedScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [mapRect, setMapRect] = useState<{ left: number; top: number; w: number; h: number }>({
    left: 0,
    top: 82,
    w: 900,
    h: 600,
  });

  // Refs for smooth 60fps animation loop without recreating listeners
  const telemetryRef = useRef(telemetry);
  const isPlayingRef = useRef(isPlaying);
  const simSpeedRef = useRef(simSpeed);
  const showPulsesRef = useRef(showPulses);
  const showDiscosRef = useRef(showDiscos);
  const visibleVoltagesRef = useRef(visibleVoltages);
  const selectedStationRef = useRef(selectedStation);
  const isLightBasemapRef = useRef(isLightBasemap);
  const is3DRef = useRef(is3D);

  useEffect(() => {
    telemetryRef.current = telemetry;
  }, [telemetry]);
  useEffect(() => {
    isLightBasemapRef.current = isLightBasemap;
  }, [isLightBasemap]);
  useEffect(() => {
    is3DRef.current = is3D;
  }, [is3D]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    simSpeedRef.current = simSpeed;
  }, [simSpeed]);
  useEffect(() => {
    showPulsesRef.current = showPulses;
  }, [showPulses]);
  useEffect(() => {
    showDiscosRef.current = showDiscos;
  }, [showDiscos]);
  useEffect(() => {
    visibleVoltagesRef.current = visibleVoltages;
  }, [visibleVoltages]);
  useEffect(() => {
    selectedStationRef.current = selectedStation;
  }, [selectedStation]);

  // Precomputed vector topographic relief & contour GeoJSON layers
  const topoGeo = useMemo(() => buildTopographicContoursGeoJSON(), []);

  // Precomputed static geopolitical GeoJSON layers
  const staticGeo = useMemo(() => {
    const borderFeature: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [NIGERIA_GRID.borderCoords],
          },
        },
      ],
    };

    const statesGeo: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: NIGERIA_GRID.states
        .filter((s) => Array.isArray(s.polygon) && s.polygon.length >= 3)
        .map((s) => ({
          type: 'Feature',
          properties: { name: s.name },
          geometry: {
            type: 'Polygon',
            coordinates: [s.polygon!],
          },
        })),
    };

    const stateLabelsGeo: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: NIGERIA_GRID.states.map((s) => ({
        type: 'Feature',
        properties: { name: s.name.toUpperCase() },
        geometry: {
          type: 'Point',
          coordinates: s.coordinates,
        },
      })),
    };

    const riversGeo: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: NIGERIA_GRID.rivers.map((r) => ({
        type: 'Feature',
        properties: { name: r.name },
        geometry: {
          type: 'LineString',
          coordinates: r.coordinates,
        },
      })),
    };

    return { borderFeature, statesGeo, stateLabelsGeo, riversGeo };
  }, []);

  // Precompute smoothed geographic transmission corridor paths once
  const geoPathsById = useMemo(() => {
    const out = new Map<string, [number, number][]>();
    for (const line of NIGERIA_GRID.powerLines) {
      out.set(line.id, buildGeographicLinePath(line));
    }
    return out;
  }, []);

  const lineCounts = useMemo<Record<VoltageKv, number>>(() => {
    const counts: Record<VoltageKv, number> = { 330: 0, 132: 0, 33: 0 };
    for (const l of NIGERIA_GRID.powerLines) {
      counts[l.voltageKv] = (counts[l.voltageKv] ?? 0) + 1;
    }
    return counts;
  }, []);

  // Separate GeoJSON FeatureCollections per voltage tier (33 / 132 / 330 kV)
  const linesByVoltage = useMemo<Record<VoltageKv, GeoJSON.FeatureCollection>>(() => {
    const buckets: Record<VoltageKv, GeoJSON.Feature[]> = {
      330: [],
      132: [],
      33: [],
    };

    const activeTiers = ([330, 132, 33] as VoltageKv[]).filter((kv) => visibleVoltages[kv]);
    const isolatedKv = activeTiers.length === 1 ? activeTiers[0] : null;

    for (const line of NIGERIA_GRID.powerLines) {
      const live = telemetry.lines[line.id];
      const loadingPct = live?.loadingPct ?? 50;
      const flowMw = live?.flowMw ?? 0;
      const flowFactor = computeFlowFactor(line.voltageKv, loadingPct, flowMw);
      const level = getAlertLevel(loadingPct);
      const isSelected = selectedLine?.id === line.id;
      const isIsolated = isolatedKv === line.voltageKv;
      const baseWidth =
        line.voltageKv >= 330
          ? isIsolated
            ? 4.0
            : 3.1
          : line.voltageKv >= 132
            ? isIsolated
              ? 2.8
              : 2.0
            : isIsolated
              ? 1.8
              : 1.1;

      const flowMultiplier =
        line.voltageKv >= 330
          ? 0.56 + flowFactor * 0.88
          : line.voltageKv >= 132
            ? 0.58 + flowFactor * 0.82
            : 0.64 + flowFactor * 0.72;
      const dynamicWidth = Number((baseWidth * flowMultiplier).toFixed(2));
      const casingPad = line.voltageKv >= 330 ? 3.0 : 2.0;

      const currentA = live?.currentA ?? line.currentA ?? 0;
      const showCableLabel =
        isSelected ||
        line.voltageKv >= 330 ||
        isolatedKv === line.voltageKv ||
        (line.voltageKv === 132 && currentZoom >= 6.4) ||
        (line.voltageKv === 33 && currentZoom >= 7.6);
      const loadLabel = showCableLabel
        ? detailMode === 'technical'
          ? line.voltageKv >= 132
            ? `${Math.round(Math.abs(flowMw))} MW · ${currentA} A · ${loadingPct}%`
            : `${Math.round(Math.abs(flowMw))} MW · ${loadingPct}%`
          : line.voltageKv >= 132
            ? `${describeLoadNarrative(loadingPct).label} · ${loadingPct}%`
            : `${loadingPct}%`
        : '';
      const labelSortKey = isSelected
        ? 0
        : level === 'alert'
          ? 1
          : level === 'elevated'
            ? 2
            : line.voltageKv >= 330
              ? 3
              : line.voltageKv >= 132
                ? 4
                : 5;

      buckets[line.voltageKv].push({
        type: 'Feature',
        properties: {
          id: line.id,
          name: line.name,
          voltageKv: line.voltageKv,
          circuits: line.circuits,
          loadingPct,
          flowMw: Math.abs(flowMw),
          flowFactor: Number(flowFactor.toFixed(2)),
          level,
          isSelected: isSelected ? 1 : 0,
          color: isSelected
            ? isLightBasemap
              ? '#0f172a'
              : '#f8fafc'
            : colorForLevel(line.voltageKv, level, isLightBasemap),
          loadLabel,
          labelSortKey,
          width: isSelected ? Math.max(5.4, dynamicWidth + 1.2) : dynamicWidth,
          casingWidth: isSelected
            ? Math.max(8.6, dynamicWidth + casingPad + 1.6)
            : Number((dynamicWidth + casingPad).toFixed(2)),
        },
        geometry: {
          type: 'LineString',
          coordinates: geoPathsById.get(line.id) ?? line.coordinates,
        },
      });
    }

    return {
      330: { type: 'FeatureCollection', features: buckets[330] },
      132: { type: 'FeatureCollection', features: buckets[132] },
      33: { type: 'FeatureCollection', features: buckets[33] },
    };
  }, [telemetry, selectedLine, geoPathsById, visibleVoltages, currentZoom, isLightBasemap, detailMode]);

  // Quantized zoom bucket & inverse scale so 3D extrusions stay proportional across all zoom tiers
  const zoomBucket = Math.round(currentZoom * 2) / 2;
  const zoomScale =
    zoomBucket <= 5.8
      ? 1
      : Math.max(0.05, Math.pow(2, (5.8 - zoomBucket) * 0.85));

  // Build 3D extruded facility marker footprints + crisp 2D dot markers & live voltage overlay points
  const { facilities3DGeo, voltageOverlayGeo } = useMemo(() => {
    const visibleStations = NIGERIA_GRID.substations.filter(
      (s) => visibleVoltages[s.voltageKv]
    );
    const metaById: Record<string, FacilityExtrusionMeta> = {};
    const labelFeatures: GeoJSON.Feature[] = [];
    const isZoomedIn = currentZoom >= 6.5;

    for (const st of visibleStations) {
      const live = telemetry.stations[st.id];
      const loadPct = live?.loadPct ?? 55;
      const busVoltageKv = live?.busVoltageKv ?? st.voltageKv;
      const level = getAlertLevel(loadPct);
      const isSelected = selectedStation?.id === st.id;
      const baseColor = stationMarkerColor(st, level, isLightBasemap);

      metaById[st.id] = {
        id: st.id,
        baseColor,
        loadPct,
        busVoltageKv,
        level,
        isSelected,
      };

      const showLabel =
        isSelected ||
        (annotationMode === 'all'
          ? true
          : annotationMode === '330'
            ? st.voltageKv === 330 && (isZoomedIn || MACRO_LABEL_IDS.has(st.id))
            : annotationMode === 'key'
              ? isZoomedIn
                ? KEY_HUB_IDS.has(st.id) || st.isScadaMaster || level === 'alert'
                : MACRO_LABEL_IDS.has(st.id)
              : false);

      // Sort priority: SCADA Master & selected & alert & 330kV first so important voltages win collision checks
      const sortKey = isSelected
        ? 0
        : st.isScadaMaster
          ? 1
          : level === 'alert'
            ? 2
            : st.voltageKv >= 330
              ? 3
              : st.voltageKv >= 132
                ? 4
                : 5;

      const baseRadius =
        st.category === 'generation' || st.voltageKv >= 330
          ? 6.5
          : st.voltageKv >= 132
            ? 5.2
            : 4.2;

      const shortStationLabel = st.name.replace(
        /\s+(Substation|Generating Station|Power Station|Hydro|Thermal|Injection).*$/i,
        ''
      );
      const puStr = (busVoltageKv / st.voltageKv).toFixed(2);

      labelFeatures.push({
        type: 'Feature',
        properties: {
          id: st.id,
          code: st.code,
          voltageKv: st.voltageKv,
          level,
          color: baseColor,
          dotColor: baseColor,
          dotRadius: isSelected ? baseRadius + 2.2 : baseRadius,
          labelColor: isLightBasemap ? '#0f172a' : baseColor,
          sortKey,
          labelText: showLabel
            ? detailMode === 'technical'
              ? `${st.code} · ${st.voltageKv}kV\n${busVoltageKv.toFixed(1)}kV (${puStr}pu) · ${loadPct}%`
              : `${shortStationLabel}\n${describeLoadNarrative(loadPct).label} (${loadPct}%)`
            : '',
        },
        geometry: {
          type: 'Point',
          coordinates: st.coordinates,
        },
      });
    }

    return {
      facilities3DGeo: build3DFacilityMarkersGeoJSON(visibleStations, metaById, zoomScale),
      voltageOverlayGeo: {
        type: 'FeatureCollection',
        features: labelFeatures,
      } as GeoJSON.FeatureCollection,
    };
  }, [visibleVoltages, telemetry, selectedStation, annotationMode, currentZoom, isLightBasemap, detailMode, zoomScale]);

  // Multi-tier geodesic transmission towers aligned to true WGS84 corridors
  const towersGeo = useMemo(
    () =>
      buildTransmissionTowersGeoJSON({
        lines: NIGERIA_GRID.powerLines,
        geoPathsById,
        visibleVoltages,
        telemetry,
        isLightBasemap,
        selectedLineId: selectedLine?.id ?? null,
      }),
    [geoPathsById, visibleVoltages, telemetry, isLightBasemap, selectedLine]
  );

  // Zoom-adaptive 3D extruded tower footprints for pitched 3D view
  const towers3DGeo = useMemo(
    () =>
      is3D && showTowers
        ? build3DTowersGeoJSON(towersGeo, zoomBucket, zoomScale)
        : EMPTY_FC,
    [is3D, showTowers, towersGeo, zoomBucket, zoomScale]
  );

  // Derive active DisCo states from showDiscos to avoid synchronous setState inside effects
  const activeHoveredDiscoId = showDiscos ? hoveredDiscoId : null;
  const activeSelectedDiscoId = showDiscos ? selectedDiscoId : null;
  const effectiveHighlightDiscoId = showDiscos
    ? activeSelectedDiscoId ?? spotlightDiscoId
    : null;

  // Dynamic color-coded DisCo franchise zone fills & persistent labels
  const discoGeo = useMemo(
    () =>
      buildDiscoZonesGeoJSON({
        hoveredDiscoId: activeHoveredDiscoId,
        selectedDiscoId: effectiveHighlightDiscoId,
        totalGenerationMw: telemetry.totalGenerationMw,
        isLightBasemap,
        currentZoom: zoomBucket,
        detailMode,
      }),
    [
      activeHoveredDiscoId,
      effectiveHighlightDiscoId,
      telemetry.totalGenerationMw,
      isLightBasemap,
      zoomBucket,
      detailMode,
    ]
  );

  // Active lesson spotlight GeoJSON for focused corridors & substations
  const { spotlightLinesGeo, spotlightStationsGeo } = useMemo(() => {
    const lineIdSet = new Set(spotlightLineIds ?? []);
    if (selectedLine) lineIdSet.add(selectedLine.id);

    const lineFeatures: GeoJSON.Feature[] = [];
    for (const line of NIGERIA_GRID.powerLines) {
      if (!lineIdSet.has(line.id)) continue;
      lineFeatures.push({
        type: 'Feature',
        properties: { id: line.id, voltageKv: line.voltageKv },
        geometry: {
          type: 'LineString',
          coordinates: geoPathsById.get(line.id) ?? line.coordinates,
        },
      });
    }

    const stIdSet = new Set(spotlightStationIds ?? []);
    if (selectedStation) stIdSet.add(selectedStation.id);

    const stationFeatures: GeoJSON.Feature[] = [];
    for (const st of NIGERIA_GRID.substations) {
      if (!stIdSet.has(st.id)) continue;
      stationFeatures.push({
        type: 'Feature',
        properties: { id: st.id, voltageKv: st.voltageKv },
        geometry: {
          type: 'Point',
          coordinates: st.coordinates,
        },
      });
    }

    return {
      spotlightLinesGeo: { type: 'FeatureCollection', features: lineFeatures } as GeoJSON.FeatureCollection,
      spotlightStationsGeo: { type: 'FeatureCollection', features: stationFeatures } as GeoJSON.FeatureCollection,
    };
  }, [spotlightLineIds, spotlightStationIds, selectedLine, selectedStation, geoPathsById]);

  // Live refs so map.on('load') seeds real GeoJSON immediately with zero empty-frame gap
  const linesByVoltageRef = useRef(linesByVoltage);
  const towersGeoRef = useRef(towersGeo);
  const towers3DGeoRef = useRef(towers3DGeo);
  const discoPolygonsGeoRef = useRef(discoGeo.polygonsGeo);
  const discoLabelsGeoRef = useRef(discoGeo.labelsGeo);
  const facilities3DGeoRef = useRef(facilities3DGeo);
  const voltageOverlayGeoRef = useRef(voltageOverlayGeo);
  const spotlightLinesGeoRef = useRef(spotlightLinesGeo);
  const spotlightStationsGeoRef = useRef(spotlightStationsGeo);
  const showTowersRef = useRef(showTowers);

  useEffect(() => {
    linesByVoltageRef.current = linesByVoltage;
  }, [linesByVoltage]);
  useEffect(() => {
    towersGeoRef.current = towersGeo;
  }, [towersGeo]);
  useEffect(() => {
    towers3DGeoRef.current = towers3DGeo;
  }, [towers3DGeo]);
  useEffect(() => {
    discoPolygonsGeoRef.current = discoGeo.polygonsGeo;
    discoLabelsGeoRef.current = discoGeo.labelsGeo;
  }, [discoGeo]);
  useEffect(() => {
    spotlightLinesGeoRef.current = spotlightLinesGeo;
    spotlightStationsGeoRef.current = spotlightStationsGeo;
  }, [spotlightLinesGeo, spotlightStationsGeo]);
  useEffect(() => {
    facilities3DGeoRef.current = facilities3DGeo;
  }, [facilities3DGeo]);
  useEffect(() => {
    voltageOverlayGeoRef.current = voltageOverlayGeo;
  }, [voltageOverlayGeo]);
  useEffect(() => {
    showTowersRef.current = showTowers;
  }, [showTowers]);

  // Initialize MapLibre topographic map once (defaults to crisp 2D OpenTopoMap view)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: TOPO_DARK_STYLE,
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      pitch: 0,
      bearing: 0,
      minZoom: 4.2,
      maxZoom: 16,
      maxPitch: 68,
      attributionControl: false,
    });

    map.fitBounds(NIGERIA_FIT_BOUNDS, {
      padding: FIT_PADDING,
      pitch: 0,
      bearing: 0,
      duration: 0,
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: true, showZoom: false }),
      'bottom-left'
    );
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

    map.on('load', () => {
      // Register synchronous canvas lattice pylon sprites before any tower symbol layer mounts
      registerTowerSprites(map);
      map.on('styleimagemissing', (e) => {
        ensureTowerSprite(map, e.id);
      });

      // Subtle 2-degree WGS84 dark control room graticule
      const gratFeatures: GeoJSON.Feature[] = [];
      for (let lon = -2; lon <= 20; lon += 2) {
        gratFeatures.push({
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: [[lon, 0], [lon, 18]] },
        });
      }
      for (let lat = 0; lat <= 18; lat += 2) {
        gratFeatures.push({
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: [[-2, lat], [20, lat]] },
        });
      }

      map.addSource('ng-graticule', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: gratFeatures },
      });
      map.addLayer({
        id: 'ng-graticule-line',
        type: 'line',
        source: 'ng-graticule',
        layout: { visibility: 'none' },
        paint: {
          'line-color': '#18283e',
          'line-width': 0.8,
          'line-opacity': 0.52,
        },
      });

      // Sources (seeded immediately from live refs to prevent blank initial frames)
      map.addSource('ng-border', { type: 'geojson', data: staticGeo.borderFeature });
      map.addSource('ng-topo-fills', { type: 'geojson', data: topoGeo.fills });
      map.addSource('ng-topo-lines', { type: 'geojson', data: topoGeo.lines });
      map.addSource('ng-topo-labels', { type: 'geojson', data: topoGeo.labels });
      map.addSource('ng-states', { type: 'geojson', data: staticGeo.statesGeo });
      map.addSource('ng-state-labels', { type: 'geojson', data: staticGeo.stateLabelsGeo });
      map.addSource('ng-rivers', { type: 'geojson', data: staticGeo.riversGeo });
      map.addSource('ng-discos', { type: 'geojson', data: discoPolygonsGeoRef.current });
      map.addSource('ng-disco-labels', { type: 'geojson', data: discoLabelsGeoRef.current });
      map.addSource('ng-lines-33', { type: 'geojson', data: linesByVoltageRef.current[33] });
      map.addSource('ng-lines-132', { type: 'geojson', data: linesByVoltageRef.current[132] });
      map.addSource('ng-lines-330', { type: 'geojson', data: linesByVoltageRef.current[330] });
      map.addSource('ng-towers', { type: 'geojson', data: towersGeoRef.current });
      map.addSource('ng-towers-3d', { type: 'geojson', data: towers3DGeoRef.current });
      map.addSource('ng-pulses', { type: 'geojson', data: EMPTY_FC });
      map.addSource('ng-facilities-3d', { type: 'geojson', data: facilities3DGeoRef.current });
      map.addSource('ng-voltage-labels', { type: 'geojson', data: voltageOverlayGeoRef.current });
      map.addSource('ng-spotlight-lines', { type: 'geojson', data: spotlightLinesGeoRef.current });
      map.addSource('ng-spotlight-stations', { type: 'geojson', data: spotlightStationsGeoRef.current });

      // Nigeria base landmass fill (used only in Dark vector mode)
      map.addLayer({
        id: 'ng-border-fill',
        type: 'fill',
        source: 'ng-border',
        layout: { visibility: 'none' },
        paint: {
          'fill-color': '#0b1422',
          'fill-opacity': 0.98,
        },
      });

      // Vector Topographic Relief Bands + Contour Lines + Elevation Labels (Dark vector mode)
      map.addLayer({
        id: 'ng-topo-fills-layer',
        type: 'fill',
        source: 'ng-topo-fills',
        layout: { visibility: 'none' },
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': 0.65,
        },
      });
      map.addLayer({
        id: 'ng-topo-lines-layer',
        type: 'line',
        source: 'ng-topo-lines',
        layout: { visibility: 'none' },
        paint: {
          'line-color': ['get', 'stroke'],
          'line-width': ['case', ['==', ['get', 'major'], 1], 1.15, 0.65],
          'line-opacity': ['case', ['==', ['get', 'major'], 1], 0.72, 0.42],
        },
      });
      map.addLayer({
        id: 'ng-topo-labels-layer',
        type: 'symbol',
        source: 'ng-topo-labels',
        layout: {
          visibility: 'none',
          'text-field': ['get', 'label'],
          'text-size': 8.5,
          'text-letter-spacing': 0.08,
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': '#6f9eb2',
          'text-halo-color': '#060c14',
          'text-halo-width': 1.2,
          'text-opacity': 0.78,
        },
      });

      // State borders & Nigeria national ridge outline
      map.addLayer({
        id: 'ng-states-outline',
        type: 'line',
        source: 'ng-states',
        paint: {
          'line-color': '#2f4b66',
          'line-width': 0.85,
          'line-opacity': 0.48,
        },
      });
      map.addLayer({
        id: 'ng-border-outline',
        type: 'line',
        source: 'ng-border',
        paint: {
          'line-color': '#6488a8',
          'line-width': 2.0,
          'line-opacity': 0.86,
        },
      });

      // DisCo franchise zones — 5-layer color-coded translucent stack with persistent labels
      const discoInitVis = showDiscosRef.current ? 'visible' : 'none';
      map.addLayer({
        id: 'ng-discos-fill',
        type: 'fill',
        source: 'ng-discos',
        layout: { visibility: discoInitVis },
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': ['get', 'fillOpacity'],
        },
      });
      map.addLayer({
        id: 'ng-discos-glow',
        type: 'line',
        source: 'ng-discos',
        layout: { visibility: discoInitVis, 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': [
            'case',
            ['==', ['get', 'isSelected'], 1],
            6.5,
            ['==', ['get', 'isHovered'], 1],
            4.8,
            3.0,
          ],
          'line-blur': 2.2,
          'line-opacity': [
            'case',
            ['==', ['get', 'isSelected'], 1],
            0.55,
            ['==', ['get', 'isHovered'], 1],
            0.42,
            0.24,
          ],
        },
      });
      map.addLayer({
        id: 'ng-discos-line',
        type: 'line',
        source: 'ng-discos',
        layout: { visibility: discoInitVis, 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['case', ['==', ['get', 'isHovered'], 1], 2.2, 1.5],
          'line-dasharray': [4, 2],
          'line-opacity': 0.78,
        },
      });
      map.addLayer({
        id: 'ng-discos-selected-outline',
        type: 'line',
        source: 'ng-discos',
        filter: ['==', ['get', 'isSelected'], 1],
        layout: { visibility: discoInitVis, 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#f8fafc',
          'line-width': 2.8,
          'line-opacity': 0.96,
        },
      });
      map.addLayer({
        id: 'ng-discos-labels',
        type: 'symbol',
        source: 'ng-disco-labels',
        layout: {
          visibility: discoInitVis,
          'text-field': ['get', 'labelText'],
          'text-anchor': ['get', 'textAnchor'],
          'text-size': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4.2, 9.5,
            6.4, 11.2,
            9.0, 13.0,
          ],
          'text-line-height': 1.18,
          'text-letter-spacing': 0.06,
          'text-allow-overlap': true,
          'text-ignore-placement': true,
          'symbol-sort-key': ['get', 'sortKey'],
        },
        paint: {
          'text-color': ['get', 'labelColor'],
          'text-halo-color': '#ffffff',
          'text-halo-width': 2.2,
          'text-opacity': 0.96,
        },
      });

      // River Niger & Benue hydrography
      map.addLayer({
        id: 'ng-rivers-glow',
        type: 'line',
        source: 'ng-rivers',
        paint: {
          'line-color': '#0ea5e9',
          'line-width': 4,
          'line-blur': 2.2,
          'line-opacity': 0.2,
        },
      });
      map.addLayer({
        id: 'ng-rivers-line',
        type: 'line',
        source: 'ng-rivers',
        paint: {
          'line-color': '#38bdf8',
          'line-width': 1.4,
          'line-opacity': 0.65,
        },
      });

      // State labels (toggleable)
      map.addLayer({
        id: 'ng-state-labels-layer',
        type: 'symbol',
        source: 'ng-state-labels',
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 9,
          'text-letter-spacing': 0.14,
          visibility: 'none',
        },
        paint: {
          'text-color': '#6e8aa6',
          'text-halo-color': '#060c14',
          'text-halo-width': 1.2,
        },
      });

      // Distinct transmission line layers per voltage tier (33 → 132 → 330 kV draw order)
      const voltageOrder: VoltageKv[] = [33, 132, 330];
      const coreLayerIds: string[] = [];

      for (const kv of voltageOrder) {
        const sourceId = `ng-lines-${kv}`;
        const glowId = `ng-lines-${kv}-glow`;
        const casingId = `ng-lines-${kv}-casing`;
        const coreId = `ng-lines-${kv}-core`;
        const doubleId = `ng-lines-${kv}-double`;
        coreLayerIds.push(coreId);

        map.addLayer({
          id: glowId,
          type: 'line',
          source: sourceId,
          layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'visible' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': ['*', ['get', 'width'], kv === 330 ? 3.8 : kv === 132 ? 2.6 : 1.8],
            'line-blur': kv === 330 ? 3.4 : kv === 132 ? 2.0 : 1.2,
            'line-opacity': kv === 330 ? 0.3 : kv === 132 ? 0.24 : 0.14,
          },
        });

        // High-contrast dark right-of-way casing so 330 kV & 132 kV corridors pop cleanly over terrain
        if (kv >= 132) {
          map.addLayer({
            id: casingId,
            type: 'line',
            source: sourceId,
            layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'visible' },
            paint: {
              'line-color': '#040810',
              'line-width': ['get', 'casingWidth'],
              'line-opacity': kv === 330 ? 0.88 : 0.72,
            },
          });
        }

        const corePaint: maplibregl.LineLayerSpecification['paint'] = {
          'line-color': ['get', 'color'],
          'line-width': ['get', 'width'],
          'line-opacity': kv === 33 ? 0.78 : 0.98,
        };
        if (kv === 132) {
          // Segmented long-dash pattern clearly separates 132 kV sub-transmission from solid 330 kV backbone
          corePaint['line-dasharray'] = [5, 2.2];
        } else if (kv === 33) {
          // Fine dotted feeder pattern separates 33 kV distribution lines
          corePaint['line-dasharray'] = [1.4, 2.0];
        }

        map.addLayer({
          id: coreId,
          type: 'line',
          source: sourceId,
          layout: {
            'line-cap': kv === 330 ? 'round' : 'butt',
            'line-join': 'round',
            visibility: 'visible',
          },
          paint: corePaint,
        });

        if (kv >= 132) {
          const doublePaint: maplibregl.LineLayerSpecification['paint'] = {
            'line-color': ['get', 'color'],
            'line-width': kv === 330 ? 1.15 : 0.9,
            'line-offset': kv === 330 ? 3.8 : 2.8,
            'line-opacity': kv === 330 ? 0.62 : 0.48,
          };
          if (kv === 132) {
            doublePaint['line-dasharray'] = [2.2, 2.0];
          }
          map.addLayer({
            id: doubleId,
            type: 'line',
            source: sourceId,
            filter: ['>=', ['get', 'circuits'], 2],
            layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'visible' },
            paint: doublePaint,
          });
        }

        // Live power-flow & loading % displayed directly along each cable
        map.addLayer({
          id: `ng-lines-${kv}-labels`,
          type: 'symbol',
          source: sourceId,
          layout: {
            visibility: 'visible',
            'symbol-placement': 'line-center',
            'text-field': ['get', 'loadLabel'],
            'text-size': kv === 330 ? 9.5 : kv === 132 ? 8.5 : 8,
            'text-letter-spacing': 0.04,
            'text-rotation-alignment': 'map',
            'text-keep-upright': true,
            'text-max-angle': 45,
            'text-padding': 6,
            'text-allow-overlap': false,
            'symbol-sort-key': ['get', 'labelSortKey'],
          },
          paint: {
            'text-color': ['get', 'color'],
            'text-halo-color': '#040810',
            'text-halo-width': 2.2,
            'text-opacity': kv === 33 ? 0.85 : 0.96,
          },
        });
      }

      // === TRANSMISSION TOWERS (multi-tier lattice pylons aligned to WGS84 corridors) ===
      const towerInitVis = showTowersRef.current ? 'visible' : 'none';
      map.addLayer({
        id: 'ng-towers-pad',
        type: 'circle',
        source: 'ng-towers',
        minzoom: 6.0,
        layout: { visibility: towerInitVis },
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            6.0, ['*', ['get', 'scale'], 2.2],
            9.0, ['*', ['get', 'scale'], 3.2],
            12.0, ['*', ['get', 'scale'], 4.2],
          ],
          'circle-color': ['get', 'padColor'],
          'circle-opacity': 0.28,
          'circle-stroke-color': ['get', 'padColor'],
          'circle-stroke-width': 0.9,
          'circle-stroke-opacity': 0.65,
        },
      });

      map.addLayer({
        id: 'ng-towers-3d',
        type: 'fill-extrusion',
        source: 'ng-towers-3d',
        layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-base': 0,
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-opacity': 0.9,
          'fill-extrusion-vertical-gradient': true,
        },
      });

      const towerTierConfigs: Array<{ id: string; tier: 1 | 2 | 3; minzoom?: number }> = [
        { id: 'ng-towers-tier-1', tier: 1 },
        { id: 'ng-towers-tier-2', tier: 2, minzoom: 5.8 },
        { id: 'ng-towers-tier-3', tier: 3, minzoom: 7.2 },
      ];
      for (const cfg of towerTierConfigs) {
        const layerSpec: maplibregl.SymbolLayerSpecification = {
          id: cfg.id,
          type: 'symbol',
          source: 'ng-towers',
          filter: ['==', ['get', 'tier'], cfg.tier],
          layout: {
            visibility: towerInitVis,
            'icon-image': ['get', 'icon'],
            'icon-size': [
              'interpolate',
              ['linear'],
              ['zoom'],
              4.2, ['*', ['get', 'scale'], 0.42],
              5.8, ['*', ['get', 'scale'], 0.56],
              7.2, ['*', ['get', 'scale'], 0.72],
              9.0, ['*', ['get', 'scale'], 0.88],
              12.0, ['*', ['get', 'scale'], 1.12],
            ],
            'icon-anchor': 'bottom',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
          paint: {
            'icon-opacity': 0.96,
          },
        };
        if (cfg.minzoom !== undefined) {
          layerSpec.minzoom = cfg.minzoom;
        }
        map.addLayer(layerSpec);
      }

      map.addLayer({
        id: 'ng-towers-labels',
        type: 'symbol',
        source: 'ng-towers',
        minzoom: 8.5,
        layout: {
          visibility: towerInitVis,
          'text-field': ['get', 'towerCode'],
          'text-size': 8.5,
          'text-letter-spacing': 0.04,
          'text-offset': [0, 1.35],
          'text-anchor': 'top',
          'text-allow-overlap': false,
          'text-padding': 4,
        },
        paint: {
          'text-color': '#1e293b',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.8,
        },
      });

      // Animated geographic power-flow pulses along real corridors
      map.addLayer({
        id: 'ng-pulses-halo',
        type: 'circle',
        source: 'ng-pulses',
        paint: {
          'circle-radius': ['get', 'haloRadius'],
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.34,
          'circle-blur': 0.7,
        },
      });
      map.addLayer({
        id: 'ng-pulses-dot',
        type: 'circle',
        source: 'ng-pulses',
        paint: {
          'circle-radius': ['get', 'radius'],
          'circle-color': '#f8fafc',
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': 1.4,
        },
      });

      // === ACTIVE LESSON SPOTLIGHT (glowing beam on focused corridors & halo on focused stations) ===
      map.addLayer({
        id: 'ng-spotlight-lines-glow',
        type: 'line',
        source: 'ng-spotlight-lines',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#38bdf8',
          'line-width': 13,
          'line-blur': 4.5,
          'line-opacity': 0.58,
        },
      });
      map.addLayer({
        id: 'ng-spotlight-lines-core',
        type: 'line',
        source: 'ng-spotlight-lines',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#f8fafc',
          'line-width': 2.6,
          'line-dasharray': [2.4, 1.8],
          'line-opacity': 0.94,
        },
      });
      map.addLayer({
        id: 'ng-spotlight-stations-outer',
        type: 'circle',
        source: 'ng-spotlight-stations',
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4.2, 16,
            7.0, 22,
            10.5, 29,
          ],
          'circle-color': '#38bdf8',
          'circle-opacity': 0.24,
          'circle-blur': 0.45,
        },
      });
      map.addLayer({
        id: 'ng-spotlight-stations-ring',
        type: 'circle',
        source: 'ng-spotlight-stations',
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4.2, 10,
            7.0, 14,
            10.5, 19,
          ],
          'circle-color': 'transparent',
          'circle-stroke-color': '#f8fafc',
          'circle-stroke-width': 2.2,
          'circle-stroke-opacity': 0.95,
        },
      });

      // === CRISP 2D TOPOGRAPHIC CIRCULAR MARKERS (orange GenCos, red 330kV, blue 132kV, teal 33kV) ===
      map.addLayer({
        id: 'ng-facilities-dots',
        type: 'circle',
        source: 'ng-voltage-labels',
        layout: { visibility: 'visible' },
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            4.2, ['*', ['get', 'dotRadius'], 0.82],
            6.0, ['get', 'dotRadius'],
            9.5, ['*', ['get', 'dotRadius'], 1.32],
            13.0, ['*', ['get', 'dotRadius'], 1.68],
          ],
          'circle-color': ['get', 'dotColor'],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2.0,
          'circle-opacity': 0.98,
        },
      });

      // === 3D EXTRUDED FACILITY MARKERS AT EXACT WGS84 COORDINATES (visible in 3D mode) ===
      map.addLayer({
        id: 'ng-facilities-3d',
        type: 'fill-extrusion',
        source: 'ng-facilities-3d',
        layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-base': ['get', 'baseHeight'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-opacity': 0.94,
          'fill-extrusion-vertical-gradient': true,
        },
      });

      // Live Voltage & Load Data Overlaid Directly Above Every Marker
      map.addLayer({
        id: 'ng-facilities-voltage-labels',
        type: 'symbol',
        source: 'ng-voltage-labels',
        layout: {
          'text-field': ['get', 'labelText'],
          'text-size': 9.5,
          'text-line-height': 1.15,
          'text-offset': [0, -1.1],
          'text-anchor': 'bottom',
          'text-allow-overlap': false,
          'symbol-sort-key': ['get', 'sortKey'],
          'text-padding': 4,
        },
        paint: {
          'text-color': ['get', 'labelColor'],
          'text-halo-color': '#ffffff',
          'text-halo-width': 2.4,
        },
      });

      // Interactions for both 2D dot markers & 3D extruded facilities
      const facilityLayerIds = ['ng-facilities-dots', 'ng-facilities-3d'];
      for (const layerId of facilityLayerIds) {
        map.on('mousemove', layerId, (e) => {
          const feat = e.features?.[0];
          const id = feat?.properties?.id as string | undefined;
          const st = NIGERIA_GRID.substations.find((s) => s.id === id) ?? null;
          map.getCanvas().style.cursor = 'pointer';
          if (st && st.id !== selectedStationRef.current?.id) {
            const p = map.project(st.coordinates);
            setHoveredStation(st);
            setHoverScreenPos({ x: p.x, y: p.y - 18 });
          } else {
            setHoveredStation(null);
            setHoverScreenPos(null);
          }
        });

        map.on('mouseleave', layerId, () => {
          map.getCanvas().style.cursor = '';
          setHoveredStation(null);
          setHoverScreenPos(null);
        });

        map.on('click', layerId, (e) => {
          const feat = e.features?.[0];
          const id = feat?.properties?.id as string | undefined;
          const st = NIGERIA_GRID.substations.find((s) => s.id === id);
          if (st) {
            onSelectLine(null);
            onSelectStation(st);
            setSelectedDiscoId(null);
            setSelectedDiscoAnchor(null);
            setHoveredDiscoId(null);
            setHoverDiscoScreenPos(null);
            setHoveredStation(null);
            setHoverScreenPos(null);
          }
        });
      }

      // Interactions for transmission towers (defer to station markers if overlapping)
      const towerLayerIds = ['ng-towers-tier-1', 'ng-towers-tier-2', 'ng-towers-tier-3', 'ng-towers-3d'];
      for (const layerId of towerLayerIds) {
        map.on('mousemove', layerId, (e) => {
          const activeFacLayers = facilityLayerIds.filter((id) => Boolean(map.getLayer(id)));
          const facHit =
            activeFacLayers.length > 0
              ? map.queryRenderedFeatures(e.point, { layers: activeFacLayers })
              : [];
          if (facHit.length > 0) {
            setHoveredTower(null);
            setHoverTowerScreenPos(null);
            return;
          }
          const feat = e.features?.[0];
          const props = feat?.properties;
          if (!props) return;
          map.getCanvas().style.cursor = 'pointer';
          const lngLat = e.lngLat;
          const coords: [number, number] =
            feat.geometry.type === 'Point'
              ? (feat.geometry.coordinates as [number, number])
              : [lngLat.lng, lngLat.lat];
          const p = map.project(coords);
          setHoveredStation(null);
          setHoverScreenPos(null);
          setHoveredDiscoId(null);
          setHoverDiscoScreenPos(null);
          setHoveredTower({
            id: String(props.id ?? ''),
            towerCode: String(props.towerCode ?? ''),
            towerType: String(props.towerType ?? 'Transmission Tower'),
            lineId: String(props.lineId ?? ''),
            lineName: String(props.lineName ?? ''),
            voltageKv: (Number(props.voltageKv) || 132) as VoltageKv,
            circuits: Number(props.circuits ?? 1),
            conductor: String(props.conductor ?? 'ACSR'),
            loadingPct: Number(props.loadingPct ?? 0),
            flowMw: Number(props.flowMw ?? 0),
            coordinates: coords,
          });
          setHoverTowerScreenPos({ x: p.x, y: p.y - 16 });
        });

        map.on('mouseleave', layerId, () => {
          map.getCanvas().style.cursor = '';
          setHoveredTower(null);
          setHoverTowerScreenPos(null);
        });

        map.on('click', layerId, (e) => {
          const activeFacLayers = facilityLayerIds.filter((id) => Boolean(map.getLayer(id)));
          const facHit =
            activeFacLayers.length > 0
              ? map.queryRenderedFeatures(e.point, { layers: activeFacLayers })
              : [];
          if (facHit.length > 0) return;
          const feat = e.features?.[0];
          const lineId = feat?.properties?.lineId as string | undefined;
          const line = NIGERIA_GRID.powerLines.find((l) => l.id === lineId);
          if (line) {
            onSelectStation(null);
            onSelectLine(line);
            setSelectedDiscoId(null);
            setSelectedDiscoAnchor(null);
            setHoveredDiscoId(null);
            setHoverDiscoScreenPos(null);
            setHoveredTower(null);
            setHoverTowerScreenPos(null);
          }
        });
      }

      // Interactions for transmission corridors
      for (const coreId of coreLayerIds) {
        map.on('mousemove', coreId, () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', coreId, () => {
          map.getCanvas().style.cursor = '';
        });
        map.on('click', coreId, (e) => {
          const activeFacLayers = facilityLayerIds.filter((id) => Boolean(map.getLayer(id)));
          const facHit =
            activeFacLayers.length > 0
              ? map.queryRenderedFeatures(e.point, { layers: activeFacLayers })
              : [];
          if (facHit.length > 0) return;
          const feat = e.features?.[0];
          const id = feat?.properties?.id as string | undefined;
          const line = NIGERIA_GRID.powerLines.find((l) => l.id === id);
          if (line) {
            onSelectStation(null);
            onSelectLine(line);
            setSelectedDiscoId(null);
            setSelectedDiscoAnchor(null);
            setHoveredDiscoId(null);
            setHoverDiscoScreenPos(null);
          }
        });
      }

      // Priority-aware interactions for DisCo franchise zones (defer to stations, towers & lines)
      const discoLayerIds = ['ng-discos-fill', 'ng-discos-labels'];
      const higherPriorityLayers = [...facilityLayerIds, ...towerLayerIds, ...coreLayerIds];
      for (const layerId of discoLayerIds) {
        map.on('mousemove', layerId, (e) => {
          const activeHigher = higherPriorityLayers.filter((id) => Boolean(map.getLayer(id)));
          const higherHit =
            activeHigher.length > 0
              ? map.queryRenderedFeatures(e.point, { layers: activeHigher })
              : [];
          if (higherHit.length > 0) {
            setHoveredDiscoId(null);
            setHoverDiscoScreenPos(null);
            return;
          }
          const feat = e.features?.[0];
          const discoId = feat?.properties?.id as string | undefined;
          if (!discoId || !DISCO_PROFILE_BY_ID[discoId]) return;
          map.getCanvas().style.cursor = 'pointer';
          setHoveredDiscoId(discoId);
          setHoverDiscoScreenPos({ x: e.point.x, y: e.point.y - 12 });
        });

        map.on('mouseleave', layerId, () => {
          map.getCanvas().style.cursor = '';
          setHoveredDiscoId(null);
          setHoverDiscoScreenPos(null);
        });

        map.on('click', layerId, (e) => {
          const activeHigher = higherPriorityLayers.filter((id) => Boolean(map.getLayer(id)));
          const higherHit =
            activeHigher.length > 0
              ? map.queryRenderedFeatures(e.point, { layers: activeHigher })
              : [];
          if (higherHit.length > 0) return;
          const feat = e.features?.[0];
          const discoId = feat?.properties?.id as string | undefined;
          if (!discoId || !DISCO_PROFILE_BY_ID[discoId]) return;
          onSelectStation(null);
          onSelectLine(null);
          setHoveredStation(null);
          setHoverScreenPos(null);
          setHoveredTower(null);
          setHoverTowerScreenPos(null);
          setHoveredDiscoId(null);
          setHoverDiscoScreenPos(null);
          setSelectedDiscoId(discoId);
          setSelectedDiscoAnchor([e.lngLat.lng, e.lngLat.lat]);
        });
      }

      // Click empty map to clear selection
      map.on('click', (e) => {
        const queryLayers = [
          ...facilityLayerIds,
          ...towerLayerIds,
          ...coreLayerIds,
          ...discoLayerIds,
        ].filter((id) => Boolean(map.getLayer(id)));
        const hits =
          queryLayers.length > 0 ? map.queryRenderedFeatures(e.point, { layers: queryLayers }) : [];
        if (hits.length === 0) {
          onSelectStation(null);
          onSelectLine(null);
          setSelectedDiscoId(null);
          setSelectedDiscoAnchor(null);
        }
      });

      const syncZoomExact = () => {
        setCurrentZoom(map.getZoom());
      };
      const syncZoomThrottled = () => {
        const z = map.getZoom();
        setCurrentZoom((prev) => (Math.abs(prev - z) >= 0.12 ? z : prev));
      };
      syncZoomExact();
      map.on('zoom', syncZoomThrottled);
      map.on('zoomend', syncZoomExact);
      map.on('resize', syncZoomExact);

      setMapReady(true);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staticGeo, topoGeo]);

  // Sync per-voltage line GeoJSON sources
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    ([33, 132, 330] as VoltageKv[]).forEach((kv) => {
      const src = map.getSource(`ng-lines-${kv}`) as maplibregl.GeoJSONSource | undefined;
      src?.setData(linesByVoltage[kv]);
    });
  }, [mapReady, linesByVoltage]);

  // Sync multi-tier transmission tower & 3D tower extrusion sources
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const towerSrc = map.getSource('ng-towers') as maplibregl.GeoJSONSource | undefined;
    towerSrc?.setData(towersGeo);
    const tower3DSrc = map.getSource('ng-towers-3d') as maplibregl.GeoJSONSource | undefined;
    tower3DSrc?.setData(towers3DGeo);
  }, [mapReady, towersGeo, towers3DGeo]);

  // Sync dynamic DisCo franchise zone fills & persistent labels
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const discoSrc = map.getSource('ng-discos') as maplibregl.GeoJSONSource | undefined;
    discoSrc?.setData(discoGeo.polygonsGeo);
    const discoLblSrc = map.getSource('ng-disco-labels') as maplibregl.GeoJSONSource | undefined;
    discoLblSrc?.setData(discoGeo.labelsGeo);
  }, [mapReady, discoGeo]);

  // Sync active lesson spotlight corridors & substations
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const spLinesSrc = map.getSource('ng-spotlight-lines') as maplibregl.GeoJSONSource | undefined;
    spLinesSrc?.setData(spotlightLinesGeo);
    const spStationsSrc = map.getSource('ng-spotlight-stations') as maplibregl.GeoJSONSource | undefined;
    spStationsSrc?.setData(spotlightStationsGeo);
  }, [mapReady, spotlightLinesGeo, spotlightStationsGeo]);

  // Dismiss open DisCo coverage popup on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedDiscoId(null);
        setSelectedDiscoAnchor(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync 3D extruded facility markers & live voltage overlay labels
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const facSrc = map.getSource('ng-facilities-3d') as maplibregl.GeoJSONSource | undefined;
    facSrc?.setData(facilities3DGeo);
    const lblSrc = map.getSource('ng-voltage-labels') as maplibregl.GeoJSONSource | undefined;
    lblSrc?.setData(voltageOverlayGeo);
  }, [mapReady, facilities3DGeo, voltageOverlayGeo]);

  // Toggle visibility of each voltage layer stack independently on GPU & boost isolated tier emphasis
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const activeTiers = ([33, 132, 330] as VoltageKv[]).filter((kv) => visibleVoltages[kv]);
    const isolatedKv = activeTiers.length === 1 ? activeTiers[0] : null;
    ([33, 132, 330] as VoltageKv[]).forEach((kv) => {
      const vis = visibleVoltages[kv] ? 'visible' : 'none';
      const ids = [
        `ng-lines-${kv}-glow`,
        `ng-lines-${kv}-casing`,
        `ng-lines-${kv}-core`,
        `ng-lines-${kv}-double`,
        `ng-lines-${kv}-labels`,
      ];
      for (const id of ids) {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, 'visibility', vis);
        }
      }
      if (map.getLayer(`ng-lines-${kv}-glow`)) {
        const baseGlow = kv === 330 ? 0.3 : kv === 132 ? 0.24 : 0.14;
        map.setPaintProperty(
          `ng-lines-${kv}-glow`,
          'line-opacity',
          isolatedKv === kv ? Math.min(0.55, baseGlow * 1.7) : baseGlow
        );
      }
      if (map.getLayer(`ng-lines-${kv}-casing`)) {
        const baseCasing = kv === 330 ? 0.88 : 0.72;
        map.setPaintProperty(
          `ng-lines-${kv}-casing`,
          'line-opacity',
          isolatedKv === kv ? 0.95 : baseCasing
        );
      }
    });
  }, [mapReady, visibleVoltages]);

  // Sync basemap tiles (Terrain/OpenTopoMap, Map/OSM, Satellite/Esri, Dark/Vector), overlays & 2D/3D mode
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const isDarkMode = basemap === 'dark';
    const isLight = basemap === 'terrain' || basemap === 'map';

    // Raster basemap visibility
    if (map.getLayer('basemap-terrain-layer')) {
      map.setLayoutProperty('basemap-terrain-layer', 'visibility', basemap === 'terrain' ? 'visible' : 'none');
    }
    if (map.getLayer('basemap-map-layer')) {
      map.setLayoutProperty('basemap-map-layer', 'visibility', basemap === 'map' ? 'visible' : 'none');
    }
    if (map.getLayer('basemap-satellite-layer')) {
      map.setLayoutProperty('basemap-satellite-layer', 'visibility', basemap === 'satellite' ? 'visible' : 'none');
    }
    if (map.getLayer('bg')) {
      map.setPaintProperty('bg', 'background-color', isDarkMode ? '#060c14' : '#e8ecef');
    }

    // Synthetic dark-mode terrain, landmass & graticule only show in Dark vector mode
    const darkOnlyVis = isDarkMode ? 'visible' : 'none';
    if (map.getLayer('ng-border-fill')) map.setLayoutProperty('ng-border-fill', 'visibility', darkOnlyVis);
    if (map.getLayer('ng-graticule-line')) map.setLayoutProperty('ng-graticule-line', 'visibility', darkOnlyVis);
    const vectorTopoVis = isDarkMode && showTopo ? 'visible' : 'none';
    if (map.getLayer('ng-topo-fills-layer')) map.setLayoutProperty('ng-topo-fills-layer', 'visibility', vectorTopoVis);
    if (map.getLayer('ng-topo-lines-layer')) map.setLayoutProperty('ng-topo-lines-layer', 'visibility', vectorTopoVis);
    if (map.getLayer('ng-topo-labels-layer')) map.setLayoutProperty('ng-topo-labels-layer', 'visibility', vectorTopoVis);

    // Real OpenTopoMap / OSM already include rivers — only emphasize rivers on Dark / Satellite
    const riverVis = isLight ? 'none' : 'visible';
    if (map.getLayer('ng-rivers-glow')) map.setLayoutProperty('ng-rivers-glow', 'visibility', riverVis);
    if (map.getLayer('ng-rivers-line')) map.setLayoutProperty('ng-rivers-line', 'visibility', riverVis);

    // Subtle national & state borders tailored to light vs dark basemaps
    if (map.getLayer('ng-border-outline')) {
      map.setPaintProperty('ng-border-outline', 'line-color', isLight ? '#475569' : '#6488a8');
      map.setPaintProperty('ng-border-outline', 'line-opacity', isLight ? 0.62 : 0.86);
      map.setPaintProperty('ng-border-outline', 'line-width', isLight ? 1.5 : 2.0);
    }
    if (map.getLayer('ng-states-outline')) {
      map.setPaintProperty('ng-states-outline', 'line-color', isLight ? '#64748b' : '#2f4b66');
      map.setPaintProperty('ng-states-outline', 'line-opacity', isLight ? 0.34 : 0.48);
    }

    // DisCo franchise zones (5-layer stack with data-driven translucent shading & persistent labels)
    const discoVis = showDiscos ? 'visible' : 'none';
    for (const id of [
      'ng-discos-fill',
      'ng-discos-glow',
      'ng-discos-line',
      'ng-discos-selected-outline',
      'ng-discos-labels',
    ]) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', discoVis);
      }
    }
    if (map.getLayer('ng-discos-selected-outline')) {
      map.setPaintProperty(
        'ng-discos-selected-outline',
        'line-color',
        isLight ? '#0f172a' : '#f8fafc'
      );
    }
    if (map.getLayer('ng-discos-labels')) {
      map.setPaintProperty(
        'ng-discos-labels',
        'text-halo-color',
        isLight ? 'rgba(255, 255, 255, 0.96)' : 'rgba(4, 8, 16, 0.94)'
      );
    }

    // State labels
    if (map.getLayer('ng-state-labels-layer')) {
      map.setLayoutProperty('ng-state-labels-layer', 'visibility', showStateLabels ? 'visible' : 'none');
      map.setPaintProperty('ng-state-labels-layer', 'text-color', isLight ? '#334155' : '#6e8aa6');
      map.setPaintProperty('ng-state-labels-layer', 'text-halo-color', isLight ? '#ffffff' : '#060c14');
    }

    // Adapt line casing & halo colors for crisp legibility on light vs dark basemaps
    const casingColor = isLight ? '#ffffff' : '#040810';
    const labelHalo = isLight ? '#ffffff' : '#040810';
    ([33, 132, 330] as VoltageKv[]).forEach((kv) => {
      if (map.getLayer(`ng-lines-${kv}-casing`)) {
        map.setPaintProperty(`ng-lines-${kv}-casing`, 'line-color', casingColor);
      }
      if (map.getLayer(`ng-lines-${kv}-glow`)) {
        map.setPaintProperty(`ng-lines-${kv}-glow`, 'line-opacity', isLight ? 0.14 : kv === 330 ? 0.3 : kv === 132 ? 0.24 : 0.14);
      }
      if (map.getLayer(`ng-lines-${kv}-labels`)) {
        map.setPaintProperty(`ng-lines-${kv}-labels`, 'text-halo-color', labelHalo);
      }
    });

    // Adapt facility label halo
    if (map.getLayer('ng-facilities-voltage-labels')) {
      map.setPaintProperty('ng-facilities-voltage-labels', 'text-halo-color', labelHalo);
    }

    // Adapt active lesson spotlight beam & halo contrast for light vs dark basemaps
    if (map.getLayer('ng-spotlight-lines-glow')) {
      map.setPaintProperty('ng-spotlight-lines-glow', 'line-color', isLight ? '#0284c7' : '#38bdf8');
      map.setPaintProperty('ng-spotlight-lines-glow', 'line-opacity', isLight ? 0.42 : 0.58);
    }
    if (map.getLayer('ng-spotlight-lines-core')) {
      map.setPaintProperty('ng-spotlight-lines-core', 'line-color', isLight ? '#0f172a' : '#f8fafc');
    }
    if (map.getLayer('ng-spotlight-stations-outer')) {
      map.setPaintProperty('ng-spotlight-stations-outer', 'circle-color', isLight ? '#0284c7' : '#38bdf8');
      map.setPaintProperty('ng-spotlight-stations-outer', 'circle-opacity', isLight ? 0.26 : 0.24);
    }
    if (map.getLayer('ng-spotlight-stations-ring')) {
      map.setPaintProperty('ng-spotlight-stations-ring', 'circle-stroke-color', isLight ? '#0f172a' : '#f8fafc');
    }

    // Toggle crisp 2D circular markers vs 3D extruded facilities
    if (map.getLayer('ng-facilities-dots')) {
      map.setLayoutProperty('ng-facilities-dots', 'visibility', is3D ? 'none' : 'visible');
    }
    if (map.getLayer('ng-facilities-3d')) {
      map.setLayoutProperty('ng-facilities-3d', 'visibility', is3D ? 'visible' : 'none');
    }

    // Toggle multi-tier transmission tower markers & adapt tower label colors
    const towerVis = showTowers ? 'visible' : 'none';
    for (const id of [
      'ng-towers-pad',
      'ng-towers-tier-1',
      'ng-towers-tier-2',
      'ng-towers-tier-3',
      'ng-towers-labels',
    ]) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', towerVis);
      }
    }
    if (map.getLayer('ng-towers-3d')) {
      map.setLayoutProperty('ng-towers-3d', 'visibility', showTowers && is3D ? 'visible' : 'none');
    }
    if (map.getLayer('ng-towers-labels')) {
      map.setPaintProperty('ng-towers-labels', 'text-color', isLight ? '#1e293b' : '#cbd5e1');
      map.setPaintProperty('ng-towers-labels', 'text-halo-color', labelHalo);
    }
  }, [mapReady, basemap, showDiscos, showTopo, showStateLabels, is3D, showTowers]);

  // Track map container viewport rect for portaled pop-up positioning & crisp canvas resizing
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let rafId = 0;
    const syncSize = () => {
      const r = el.getBoundingClientRect();
      setMapRect({
        left: r.left,
        top: r.top,
        w: r.width || 900,
        h: r.height || 600,
      });
      mapRef.current?.resize();
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        const next = el.getBoundingClientRect();
        setMapRect({
          left: next.left,
          top: next.top,
          w: next.width || 900,
          h: next.height || 600,
        });
        mapRef.current?.resize();
      });
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(el);
    window.addEventListener('resize', syncSize);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', syncSize);
    };
  }, []);

  // Keep selected node pop-up screen coordinates synced with map pan/zoom/pitch
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !selectedStation) {
      setSelectedScreenPos(null);
      return;
    }
    const updatePos = () => {
      const p = map.project(selectedStation.coordinates);
      setSelectedScreenPos({ x: p.x, y: p.y });
    };
    updatePos();
    map.on('move', updatePos);
    map.on('zoom', updatePos);
    map.on('pitch', updatePos);
    map.on('rotate', updatePos);
    map.on('resize', updatePos);
    return () => {
      map.off('move', updatePos);
      map.off('zoom', updatePos);
      map.off('pitch', updatePos);
      map.off('rotate', updatePos);
      map.off('resize', updatePos);
    };
  }, [mapReady, selectedStation]);

  // Keep selected DisCo coverage popup screen coordinates synced with map pan/zoom/pitch
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !activeSelectedDiscoId || !selectedDiscoAnchor) {
      setSelectedDiscoScreenPos(null);
      return;
    }
    const updatePos = () => {
      const p = map.project(selectedDiscoAnchor);
      setSelectedDiscoScreenPos({ x: p.x, y: p.y });
    };
    updatePos();
    map.on('move', updatePos);
    map.on('zoom', updatePos);
    map.on('pitch', updatePos);
    map.on('rotate', updatePos);
    map.on('resize', updatePos);
    return () => {
      map.off('move', updatePos);
      map.off('zoom', updatePos);
      map.off('pitch', updatePos);
      map.off('rotate', updatePos);
      map.off('resize', updatePos);
    };
  }, [mapReady, activeSelectedDiscoId, selectedDiscoAnchor]);

  // Smooth camera flyTo on station focus
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || focusSignal === 0 || !focusTarget) return;
    map.flyTo({
      center: focusTarget,
      zoom: focusZoom,
      pitch: is3DRef.current ? 56 : 0,
      bearing: is3DRef.current ? -14 : 0,
      duration: 900,
      essential: true,
    });
  }, [mapReady, focusSignal, focusTarget, focusZoom]);

  // Smooth camera fitBounds for active lesson corridors & multi-station zones
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || boundsSignal === 0 || !focusBounds) return;
    map.fitBounds(focusBounds, {
      padding: 84,
      maxZoom: 10.6,
      pitch: is3DRef.current ? 36 : 0,
      bearing: is3DRef.current ? -10 : 0,
      duration: 900,
      essential: true,
    });
  }, [mapReady, boundsSignal, focusBounds]);

  // Smooth camera reset to full Nigeria extent
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || resetSignal === 0) return;
    map.fitBounds(NIGERIA_FIT_BOUNDS, {
      padding: FIT_PADDING,
      pitch: is3DRef.current ? DEFAULT_PITCH_3D : 0,
      bearing: is3DRef.current ? DEFAULT_BEARING_3D : 0,
      duration: 750,
      essential: true,
    });
  }, [mapReady, resetSignal]);

  // Animate geographic power-flow pulses along smoothed corridors (phase accumulated smoothly per line)
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const lineMeta = NIGERIA_GRID.powerLines.map((line) => {
      const path = geoPathsById.get(line.id) ?? line.coordinates;
      return {
        line,
        path,
        len: getGeoPathLength(path),
        count: line.voltageKv >= 330 ? 3 : line.voltageKv >= 132 ? 2 : 1,
        phase: 0,
      };
    });

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const src = map.getSource('ng-pulses') as maplibregl.GeoJSONSource | undefined;
      if (src) {
        if (!showPulsesRef.current) {
          src.setData({ type: 'FeatureCollection', features: [] });
        } else {
          const snap = telemetryRef.current;
          const vis = visibleVoltagesRef.current;
          const features: GeoJSON.Feature[] = [];

          for (const item of lineMeta) {
            const lLive = snap.lines[item.line.id];
            const loadPct = lLive?.loadingPct ?? 55;
            const flowMw = lLive?.flowMw ?? 0;
            const flowFactor = computeFlowFactor(item.line.voltageKv, loadPct, flowMw);
            const level = getAlertLevel(loadPct);
            const dir = lLive?.direction ?? 1;

            // Speed scales proportionally with real-time MW flow & loading %
            const speed = 0.08 + flowFactor * 0.56;
            const cycleRate = speed / Math.sqrt(item.len);
            if (isPlayingRef.current) {
              item.phase = (item.phase + dt * simSpeedRef.current * cycleRate * dir) % 1;
            }

            if (!vis[item.line.voltageKv]) continue;

            const color = colorForLevel(
              item.line.voltageKv,
              level,
              isLightBasemapRef.current
            );
            const baseRadius =
              item.line.voltageKv >= 330 ? 2.8 : item.line.voltageKv >= 132 ? 2.1 : 1.5;
            const radius = baseRadius * (0.78 + flowFactor * 0.42);

            for (let k = 0; k < item.count; k++) {
              const rawU = (k / item.count + item.phase) % 1;
              const u = rawU < 0 ? rawU + 1 : rawU;
              const coord = interpolateGeoPath(item.path, u);
              features.push({
                type: 'Feature',
                properties: {
                  color,
                  radius: level === 'alert' ? radius + 0.8 : radius,
                  haloRadius: level === 'alert' ? radius * 3.3 : radius * 2.5,
                },
                geometry: {
                  type: 'Point',
                  coordinates: coord,
                },
              });
            }
          }

          src.setData({ type: 'FeatureCollection', features });
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [mapReady, geoPathsById]);

  const handleBasemapChange = (nextMode: BasemapMode, label: string) => {
    if (nextMode === basemap) return;
    setBasemap(nextMode);
    onPulseLayerKey?.(`bm-${nextMode}`, 600);
    setLoadingBasemapLabel(`Loading ${label} tiles…`);
    onNotify?.(
      `Basemap: ${label}`,
      nextMode === 'dark' ? 'Offline vector relief active' : 'Fetching map tiles…',
      nextMode === 'dark' ? 'info' : 'loading',
      nextMode === 'dark' ? 2000 : 1800
    );

    if (basemapTimerRef.current !== null) {
      window.clearTimeout(basemapTimerRef.current);
    }
    const clearLoading = () => {
      setLoadingBasemapLabel(null);
      if (basemapTimerRef.current !== null) {
        window.clearTimeout(basemapTimerRef.current);
        basemapTimerRef.current = null;
      }
    };
    const map = mapRef.current;
    if (map && nextMode !== 'dark') {
      map.once('idle', clearLoading);
      basemapTimerRef.current = window.setTimeout(clearLoading, 2200);
    } else {
      basemapTimerRef.current = window.setTimeout(clearLoading, 360);
    }
  };

  const handleToggleTopo = () => {
    const next = !showTopo;
    setShowTopo(next);
    onPulseLayerKey?.('topo');
    onNotify?.(
      `Topo contours ${next ? 'shown' : 'hidden'}`,
      next ? 'Elevation bands & contour lines active' : 'Contour lines hidden',
      next ? 'on' : 'off'
    );
  };

  const toggle3DMode = () => {
    const next = !is3D;
    setIs3D(next);
    onPulseLayerKey?.('mode-3d', 550);
    onNotify?.(
      next ? '3D view enabled' : '2D view enabled',
      next ? 'Extruded stations & pylons tilted' : 'Flat topographic map view',
      'info'
    );
    mapRef.current?.easeTo({
      pitch: next ? DEFAULT_PITCH_3D : 0,
      bearing: next ? DEFAULT_BEARING_3D : 0,
      duration: 600,
    });
  };

  const hoveredLive = hoveredStation ? telemetry.stations[hoveredStation.id] : null;
  const hoveredLevel = hoveredLive ? getAlertLevel(hoveredLive.loadPct) : 'normal';
  const selectedLive = selectedStation ? telemetry.stations[selectedStation.id] : null;
  const selectedLevel = selectedLive ? getAlertLevel(selectedLive.loadPct) : 'normal';

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  const isHoverInMap =
    hoverScreenPos &&
    hoverScreenPos.x >= -24 &&
    hoverScreenPos.x <= mapRect.w + 24 &&
    hoverScreenPos.y >= -24 &&
    hoverScreenPos.y <= mapRect.h + 24;

  const clampHover =
    hoverScreenPos && isHoverInMap
      ? {
          x: Math.max(130, Math.min(Math.max(130, vw - 130), mapRect.left + hoverScreenPos.x)),
          y: Math.max(96, Math.min(Math.max(96, vh - 16), mapRect.top + hoverScreenPos.y - 14)),
        }
      : null;

  const hoveredTowerLevel = hoveredTower ? getAlertLevel(hoveredTower.loadingPct) : 'normal';
  const isTowerHoverInMap =
    hoverTowerScreenPos &&
    hoverTowerScreenPos.x >= -24 &&
    hoverTowerScreenPos.x <= mapRect.w + 24 &&
    hoverTowerScreenPos.y >= -24 &&
    hoverTowerScreenPos.y <= mapRect.h + 24;
  const clampTowerHover =
    hoverTowerScreenPos && isTowerHoverInMap
      ? {
          x: Math.max(130, Math.min(Math.max(130, vw - 130), mapRect.left + hoverTowerScreenPos.x)),
          y: Math.max(96, Math.min(Math.max(96, vh - 16), mapRect.top + hoverTowerScreenPos.y - 12)),
        }
      : null;

  const isSelectedInMap =
    selectedScreenPos &&
    selectedScreenPos.x >= -60 &&
    selectedScreenPos.x <= mapRect.w + 60 &&
    selectedScreenPos.y >= -60 &&
    selectedScreenPos.y <= mapRect.h + 60;

  const clampSelected =
    selectedScreenPos && isSelectedInMap
      ? {
          x: Math.max(148, Math.min(Math.max(148, vw - 148), mapRect.left + selectedScreenPos.x)),
          y: Math.max(250, Math.min(Math.max(250, vh - 16), mapRect.top + selectedScreenPos.y - 24)),
        }
      : null;

  const hoveredDisco = activeHoveredDiscoId ? DISCO_PROFILE_BY_ID[activeHoveredDiscoId] ?? null : null;
  const hoveredDiscoAllocatedMw = hoveredDisco
    ? Math.round((telemetry.totalGenerationMw * hoveredDisco.mytoSharePct) / 100)
    : 0;
  const isDiscoHoverInMap =
    hoverDiscoScreenPos &&
    hoverDiscoScreenPos.x >= -24 &&
    hoverDiscoScreenPos.x <= mapRect.w + 24 &&
    hoverDiscoScreenPos.y >= -24 &&
    hoverDiscoScreenPos.y <= mapRect.h + 24;
  const clampDiscoHover =
    hoverDiscoScreenPos && isDiscoHoverInMap
      ? {
          x: Math.max(134, Math.min(Math.max(134, vw - 134), mapRect.left + hoverDiscoScreenPos.x)),
          y: Math.max(96, Math.min(Math.max(96, vh - 16), mapRect.top + hoverDiscoScreenPos.y - 10)),
        }
      : null;

  const selectedDisco = activeSelectedDiscoId ? DISCO_PROFILE_BY_ID[activeSelectedDiscoId] ?? null : null;
  const selectedDiscoAllocatedMw = selectedDisco
    ? Math.round((telemetry.totalGenerationMw * selectedDisco.mytoSharePct) / 100)
    : 0;
  const selectedDiscoFulfillmentPct = selectedDisco
    ? Math.min(
        100,
        Math.round((selectedDiscoAllocatedMw / Math.max(1, selectedDisco.peakDemandMw)) * 100)
      )
    : 0;
  const selectedDiscoSubstations = selectedDisco
    ? getDiscoSubstations(selectedDisco.id)
    : { injectionStations: [], tcnStations: [], generationStations: [] };
  const isDiscoSelectedInMap =
    selectedDiscoScreenPos &&
    selectedDiscoScreenPos.x >= -80 &&
    selectedDiscoScreenPos.x <= mapRect.w + 80 &&
    selectedDiscoScreenPos.y >= -80 &&
    selectedDiscoScreenPos.y <= mapRect.h + 80;
  const clampDiscoSelected =
    selectedDiscoScreenPos && isDiscoSelectedInMap
      ? {
          x: Math.max(166, Math.min(Math.max(166, vw - 166), mapRect.left + selectedDiscoScreenPos.x)),
          y: Math.max(330, Math.min(Math.max(330, vh - 24), mapRect.top + selectedDiscoScreenPos.y - 16)),
        }
      : null;

  const handleSelectDiscoFromLegend = (discoId: string) => {
    const profile = DISCO_PROFILE_BY_ID[discoId];
    if (!profile) return;
    if (activeSelectedDiscoId === discoId) {
      setSelectedDiscoId(null);
      setSelectedDiscoAnchor(null);
      return;
    }
    onSelectStation(null);
    onSelectLine(null);
    setHoveredStation(null);
    setHoverScreenPos(null);
    setHoveredTower(null);
    setHoverTowerScreenPos(null);
    setHoveredDiscoId(null);
    setHoverDiscoScreenPos(null);
    setSelectedDiscoId(discoId);
    setSelectedDiscoAnchor(profile.labelAnchor);
  };

  const handleZoomToDisco = (discoId: string) => {
    const profile = DISCO_PROFILE_BY_ID[discoId];
    const map = mapRef.current;
    if (!profile || !map) return;
    map.fitBounds(getDiscoBounds(profile), {
      padding: 64,
      pitch: is3D ? 42 : 0,
      duration: 750,
    });
  };

  const allVisible = visibleVoltages[330] && visibleVoltages[132] && visibleVoltages[33];
  const only330 = visibleVoltages[330] && !visibleVoltages[132] && !visibleVoltages[33];
  const only132 = !visibleVoltages[330] && visibleVoltages[132] && !visibleVoltages[33];

  return (
    <div className="geo-map-wrapper">
      <div ref={containerRef} className="geo-map-canvas" />

      {/* On-map Voltage Layer Toggle, Isolation & 3D Topo Bar */}
      <div className="map-voltage-bar" role="group" aria-label="Voltage Layer & 3D Controls">
        <span className="mvb-label">Layers</span>
        {([330, 132, 33] as VoltageKv[]).map((kv) => {
          const isPending = activePendingKeys.has(`kv-${kv}`);
          return (
            <button
              key={kv}
              id={`map-layer-${kv}kv-btn`}
              type="button"
              className={`mvb-btn kv-${kv} ${visibleVoltages[kv] ? 'is-on' : ''} ${isPending ? 'is-busy' : ''}`}
              aria-pressed={visibleVoltages[kv]}
              aria-busy={isPending}
              onClick={() => onToggleVoltage?.(kv)}
              title={
                kv === 330
                  ? 'Toggle 330 kV backbone (solid amber cased lines)'
                  : kv === 132
                    ? 'Toggle 132 kV sub-transmission (dashed cyan lines)'
                    : 'Toggle 33 kV feeders (dotted slate lines)'
              }
            >
              {isPending ? (
                <span className="inline-spinner" aria-hidden="true" />
              ) : (
                <i className={`mvb-swatch swatch-kv-${kv}`} aria-hidden="true" />
              )}
              <span>{kv} kV</span>
              <span className="mvb-count mono">{lineCounts[kv]}</span>
            </button>
          );
        })}
        {onSetVoltages && (
          <>
            <span className="mvb-sep" aria-hidden="true" />
            <button
              id="map-isolate-all-btn"
              type="button"
              className={`mvb-iso ${allVisible ? 'is-active' : ''} ${activePendingKeys.has('iso-all') ? 'is-busy' : ''}`}
              aria-busy={activePendingKeys.has('iso-all')}
              onClick={() => onSetVoltages({ 330: true, 132: true, 33: true })}
            >
              {activePendingKeys.has('iso-all') && (
                <span className="inline-spinner" aria-hidden="true" />
              )}
              <span>All</span>
            </button>
            <button
              id="map-isolate-330-btn"
              type="button"
              className={`mvb-iso iso-330 ${only330 ? 'is-active' : ''} ${activePendingKeys.has('iso-330') ? 'is-busy' : ''}`}
              aria-busy={activePendingKeys.has('iso-330')}
              onClick={() => onSetVoltages({ 330: true, 132: false, 33: false })}
              title="Isolate 330 kV supergrid backbone"
            >
              {activePendingKeys.has('iso-330') && (
                <span className="inline-spinner" aria-hidden="true" />
              )}
              <span>330 Only</span>
            </button>
            <button
              id="map-isolate-132-btn"
              type="button"
              className={`mvb-iso iso-132 ${only132 ? 'is-active' : ''} ${activePendingKeys.has('iso-132') ? 'is-busy' : ''}`}
              aria-busy={activePendingKeys.has('iso-132')}
              onClick={() => onSetVoltages({ 330: false, 132: true, 33: false })}
              title="Isolate 132 kV sub-transmission network"
            >
              {activePendingKeys.has('iso-132') && (
                <span className="inline-spinner" aria-hidden="true" />
              )}
              <span>132 Only</span>
            </button>
          </>
        )}
        <span className="mvb-sep" aria-hidden="true" />
        {([
          { id: 'terrain', label: 'Terrain' },
          { id: 'map', label: 'Map' },
          { id: 'satellite', label: 'Satellite' },
          { id: 'dark', label: 'Dark' },
        ] as Array<{ id: BasemapMode; label: string }>).map((bm) => {
          const isPending = activePendingKeys.has(`bm-${bm.id}`);
          return (
            <button
              key={bm.id}
              id={`map-basemap-${bm.id}-btn`}
              type="button"
              className={`mvb-iso ${basemap === bm.id ? 'is-active' : ''} ${isPending ? 'is-busy' : ''}`}
              aria-pressed={basemap === bm.id}
              aria-busy={isPending}
              onClick={() => handleBasemapChange(bm.id, bm.label)}
              title={`Switch basemap to ${bm.label}`}
            >
              {isPending && <span className="inline-spinner" aria-hidden="true" />}
              <span>{bm.label}</span>
            </button>
          );
        })}
        {basemap === 'dark' && (
          <button
            id="map-toggle-topo-btn"
            type="button"
            className={`mvb-iso ${showTopo ? 'is-active' : ''} ${activePendingKeys.has('topo') ? 'is-busy' : ''}`}
            aria-pressed={showTopo}
            aria-busy={activePendingKeys.has('topo')}
            onClick={handleToggleTopo}
            title="Toggle vector topographic contour layer"
          >
            {activePendingKeys.has('topo') && (
              <span className="inline-spinner" aria-hidden="true" />
            )}
            <span>Topo</span>
          </button>
        )}
        {onToggleDiscos && (
          <button
            id="map-toggle-discos-btn"
            type="button"
            className={`mvb-iso iso-discos ${showDiscos ? 'is-active' : ''} ${activePendingKeys.has('discos') ? 'is-busy' : ''}`}
            aria-pressed={showDiscos}
            aria-busy={activePendingKeys.has('discos')}
            onClick={onToggleDiscos}
            title="Toggle color-coded 11 DisCo franchise zones, labels, and coverage profiles"
          >
            {activePendingKeys.has('discos') && (
              <span className="inline-spinner" aria-hidden="true" />
            )}
            <span>DisCos</span>
          </button>
        )}
        {onToggleTowers && (
          <button
            id="map-toggle-towers-btn"
            type="button"
            className={`mvb-iso ${showTowers ? 'is-active' : ''} ${activePendingKeys.has('towers') ? 'is-busy' : ''}`}
            aria-pressed={showTowers}
            aria-busy={activePendingKeys.has('towers')}
            onClick={onToggleTowers}
            title="Toggle transmission tower pylon markers across all zoom tiers"
          >
            {activePendingKeys.has('towers') && (
              <span className="inline-spinner" aria-hidden="true" />
            )}
            <span>Towers</span>
          </button>
        )}
        <button
          id="map-toggle-3d-btn"
          type="button"
          className={`mvb-iso ${is3D ? 'is-active' : ''} ${activePendingKeys.has('mode-3d') ? 'is-busy' : ''}`}
          aria-pressed={is3D}
          aria-busy={activePendingKeys.has('mode-3d')}
          onClick={toggle3DMode}
          title="Switch between 2D topographic view and 3D extruded marker view"
        >
          {activePendingKeys.has('mode-3d') && (
            <span className="inline-spinner" aria-hidden="true" />
          )}
          <span>{is3D ? '3D' : '2D'}</span>
        </button>
      </div>

      {/* Real Map & Basemap Tile Loading Spinner Pill */}
      {(!mapReady || loadingBasemapLabel) && (
        <div id="map-loading-pill" className="map-loading-pill mono" role="status" aria-live="polite">
          <span className="pill-spinner" aria-hidden="true" />
          <span>{loadingBasemapLabel ?? 'Loading map & grid layers…'}</span>
        </div>
      )}

      {/* Dynamic Unified Legend updating live on every layer toggle */}
      <UnifiedMapLegend
        visibleVoltages={visibleVoltages}
        lineCounts={lineCounts}
        showTowers={showTowers}
        showPulses={showPulses}
        showDiscos={showDiscos}
        showStateLabels={showStateLabels}
        isLightBasemap={isLightBasemap}
        isOpen={discoLegendOpen}
        pendingKeys={activePendingKeys}
        recentKey={recentLegendKey}
        activeDiscoSelectedId={activeSelectedDiscoId}
        activeDiscoHoveredId={activeHoveredDiscoId}
        onToggleOpen={() => setDiscoLegendOpen((v) => !v)}
        onToggleVoltage={onToggleVoltage}
        onToggleTowers={onToggleTowers}
        onToggleDiscos={onToggleDiscos}
        onTogglePulses={onTogglePulses}
        onHoverDisco={(id) => {
          setHoveredDiscoId(id);
          if (id) setHoverDiscoScreenPos(null);
        }}
        onSelectDisco={handleSelectDiscoFromLegend}
      />

      {/* Compact tile attribution badge */}
      <div className="map-attribution-pill mono" aria-label="Map data attribution">
        {basemap === 'terrain'
          ? '© OpenTopoMap · OSM (CC-BY-SA)'
          : basemap === 'map'
            ? '© OpenStreetMap contributors'
            : basemap === 'satellite'
              ? '© Esri · Maxar · Earthstar'
              : 'Offline Dark Vector'}
      </div>

      {/* Portaled Hover Tooltip — floats freely above side panels & never clips */}
      {typeof document !== 'undefined' &&
        hoveredStation &&
        clampHover &&
        !selectedStation &&
        createPortal(
          <div
            className={`hover-tooltip is-portaled kv-${hoveredStation.voltageKv} ${hoveredLevel === 'alert' ? 'is-warning' : hoveredLevel === 'elevated' ? 'is-elevated' : ''}`}
            style={{
              position: 'fixed',
              left: clampHover.x,
              top: clampHover.y,
              transform: 'translate(-50%, -100%)',
              zIndex: 1200,
            }}
          >
            <div className="hover-tooltip-head">
              {detailMode === 'technical' ? (
                <>
                  <span className="mono">
                    {hoveredStation.code} · {hoveredStation.asdu || `RTU-${hoveredStation.voltageKv}`}
                  </span>
                  <span className="hover-tooltip-kv">{hoveredStation.voltageKv} kV</span>
                </>
              ) : (
                <>
                  <span>{friendlyTierName(hoveredStation.voltageKv, hoveredStation.category)}</span>
                  <span className="hover-tooltip-kv">
                    {describeLoadNarrative(hoveredLive?.loadPct ?? 0).label}
                  </span>
                </>
              )}
            </div>
            <div className="hover-tooltip-name">{hoveredStation.name}</div>
            <div className="hover-tooltip-meta mono">
              {detailMode === 'technical'
                ? `P ${(hoveredLive?.loadMw ?? 0).toFixed(1)} MW (${hoveredLive?.loadPct ?? 0}%) · V ${(hoveredLive?.busVoltageKv ?? hoveredStation.voltageKv).toFixed(1)} kV (${((hoveredLive?.busVoltageKv ?? hoveredStation.voltageKv) / hoveredStation.voltageKv).toFixed(3)} p.u.)`
                : `${hoveredLive?.loadPct ?? 0}% capacity used · Click to explore`}
            </div>
          </div>,
          document.body
        )}

      {/* Portaled Tower Pylon Hover Tooltip */}
      {typeof document !== 'undefined' &&
        hoveredTower &&
        clampTowerHover &&
        !hoveredStation &&
        !selectedStation &&
        createPortal(
          <div
            className={`hover-tooltip is-portaled kv-${hoveredTower.voltageKv} ${hoveredTowerLevel === 'alert' ? 'is-warning' : hoveredTowerLevel === 'elevated' ? 'is-elevated' : ''}`}
            style={{
              position: 'fixed',
              left: clampTowerHover.x,
              top: clampTowerHover.y,
              transform: 'translate(-50%, -100%)',
              zIndex: 1190,
            }}
          >
            <div className="hover-tooltip-head">
              {detailMode === 'technical' ? (
                <>
                  <span className="mono">{hoveredTower.towerCode}</span>
                  <span className="hover-tooltip-kv">{hoveredTower.voltageKv} kV</span>
                </>
              ) : (
                <>
                  <span>Power Pylon</span>
                  <span className="hover-tooltip-kv">
                    {describeLoadNarrative(hoveredTower.loadingPct).label}
                  </span>
                </>
              )}
            </div>
            <div className="hover-tooltip-name">{hoveredTower.towerType}</div>
            <div className="hover-tooltip-meta mono">
              {detailMode === 'technical'
                ? `${hoveredTower.lineName} · ${hoveredTower.loadingPct}% · ${hoveredTower.flowMw.toFixed(1)} MW`
                : `${hoveredTower.lineName} · ${hoveredTower.loadingPct}% load · Click for line`}
            </div>
          </div>,
          document.body
        )}

      {/* Portaled Click-to-Inspect Technical Pop-Up — floats freely above side panels & never clips */}
      {typeof document !== 'undefined' &&
        selectedStation &&
        clampSelected &&
        createPortal(
          <div
            className={`node-popup is-map-popup is-portaled kv-${selectedStation.voltageKv} ${selectedLevel === 'alert' ? 'is-warning' : selectedLevel === 'elevated' ? 'is-elevated' : ''}`}
            role="dialog"
            aria-label={`${selectedStation.name} ${detailMode === 'technical' ? 'technical specifications' : 'overview'}`}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: clampSelected.x,
              top: clampSelected.y,
              transform: 'translate(-50%, -100%)',
              zIndex: 1300,
            }}
          >
            <div className="node-popup-head">
              <div>
                <div className="node-popup-eyebrow">
                  {detailMode === 'technical' ? (
                    <>
                      <span className="mono">{selectedStation.code}</span>
                      <span>· {selectedStation.voltageKv} kV</span>
                      <span>· {selectedStation.asdu || `RTU-${selectedStation.code.split('-')[0]}`}</span>
                      <span className={`status-tag status-${selectedLive?.status ?? selectedStation.status}`}>
                        {(selectedLive?.status ?? selectedStation.status).toUpperCase()}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>{friendlyTierName(selectedStation.voltageKv, selectedStation.category)}</span>
                      <span className={`status-tag status-${selectedLive?.status ?? selectedStation.status}`}>
                        {describeLoadNarrative(selectedLive?.loadPct ?? 0).label.toUpperCase()}
                      </span>
                    </>
                  )}
                </div>
                <h3 className="node-popup-title">{selectedStation.name}</h3>
                <p className="node-popup-sub">
                  {selectedStation.state} · {selectedStation.operator}
                </p>
                {detailMode === 'beginner' && (
                  <p className="node-popup-narrative">
                    {describeFacilityRoleBeginner(selectedStation)}
                  </p>
                )}
              </div>
              <button
                type="button"
                className="icon-close-btn"
                aria-label="Close pop-up"
                onClick={() => onSelectStation(null)}
              >
                ×
              </button>
            </div>

            <div className="node-popup-meter">
              <div className="meter-label-row">
                <span>{detailMode === 'technical' ? 'Active / Apparent Load' : 'Station Effort'}</span>
                <span className="mono">
                  {detailMode === 'technical'
                    ? `${(selectedLive?.loadMw ?? 0).toFixed(1)} MW · ${computeApparentMva(selectedLive?.loadMw ?? 0).toFixed(1)} MVA (${selectedLive?.loadPct ?? 0}%)`
                    : `${describeLoadNarrative(selectedLive?.loadPct ?? 0).label} (${selectedLive?.loadPct ?? 0}%) · ${estimateHomesPowered(selectedLive?.loadMw ?? 0)}`}
                </span>
              </div>
              <div className="meter-track">
                <div
                  className={`meter-fill ${selectedLevel === 'alert' ? 'is-warning' : selectedLevel === 'elevated' ? 'is-elevated' : ''}`}
                  style={{
                    width: `${Math.min(100, Math.max(4, selectedLive?.loadPct ?? 0))}%`,
                    backgroundColor: colorForLevel(selectedStation.voltageKv, selectedLevel),
                  }}
                />
              </div>
            </div>

            {detailMode === 'beginner' ? (
              <dl className="node-popup-grid">
                <div>
                  <dt>State / Region</dt>
                  <dd>{selectedStation.state}</dd>
                </div>
                <div>
                  <dt>Grid Tier</dt>
                  <dd>{friendlyTierName(selectedStation.voltageKv, selectedStation.category)}</dd>
                </div>
                <div>
                  <dt>Line Pressure</dt>
                  <dd>
                    {describeVoltageNarrative(
                      selectedLive?.busVoltageKv ?? selectedStation.voltageKv,
                      selectedStation.voltageKv
                    ).label}
                  </dd>
                </div>
                <div>
                  <dt>Grid Heartbeat</dt>
                  <dd>{describeFrequencyNarrative(selectedLive?.frequencyHz ?? 50).headline}</dd>
                </div>
              </dl>
            ) : (
              <dl className="node-popup-grid">
                <div>
                  <dt>Bus Voltage (V)</dt>
                  <dd className="mono">
                    {(selectedLive?.busVoltageKv ?? selectedStation.voltageKv).toFixed(2)} kV (
                    {((selectedLive?.busVoltageKv ?? selectedStation.voltageKv) / selectedStation.voltageKv).toFixed(3)}{' '}
                    p.u.)
                  </dd>
                </div>
                <div>
                  <dt>Sync Freq (f)</dt>
                  <dd className="mono">
                    {(selectedLive?.frequencyHz ?? 50).toFixed(2)} Hz (
                    {describeFrequencyNarrative(selectedLive?.frequencyHz ?? 50).deltaMhz >= 0 ? '+' : ''}
                    {describeFrequencyNarrative(selectedLive?.frequencyHz ?? 50).deltaMhz} mHz)
                  </dd>
                </div>
                <div>
                  <dt>Reactive Est. (Q)</dt>
                  <dd className="mono">
                    {computeReactiveMvar(selectedLive?.loadMw ?? 0).toFixed(1)} MVAr @ 0.92pf
                  </dd>
                </div>
                <div>
                  <dt>Nameplate / Equip</dt>
                  <dd className="mono">
                    {selectedStation.installedCapacityMw != null
                      ? `${selectedStation.installedCapacityMw} MW`
                      : `${selectedStation.transformerCount} Tx`}
                    {selectedStation.generatorCount > 0 ? ` · ${selectedStation.generatorCount} Gen` : ''}
                  </dd>
                </div>
                <div className="span-2">
                  <dt>WGS84 &amp; Operator</dt>
                  <dd className="mono">
                    {formatCoordPair(selectedStation.coordinates)} · {selectedStation.operator}
                  </dd>
                </div>
              </dl>
            )}

            <div className="node-popup-actions">
              <button
                type="button"
                className="chip-btn is-active"
                onClick={() => onZoomStation(selectedStation)}
              >
                Fly To Facility
              </button>
              <button
                type="button"
                className="chip-btn"
                onClick={() => onTraceStation(selectedStation)}
              >
                Trace Path
              </button>
            </div>
            <span className="node-popup-stem" aria-hidden="true" />
          </div>,
          document.body
        )}

      {/* Portaled DisCo Zone Hover Tooltip */}
      {typeof document !== 'undefined' &&
        hoveredDisco &&
        clampDiscoHover &&
        !hoveredStation &&
        !hoveredTower &&
        !selectedStation &&
        !selectedDisco &&
        createPortal(
          <div
            className="hover-tooltip is-portaled is-disco-tooltip"
            style={
              {
                position: 'fixed',
                left: clampDiscoHover.x,
                top: clampDiscoHover.y,
                transform: 'translate(-50%, -100%)',
                zIndex: 1180,
                '--disco-accent': hoveredDisco.color,
              } as CSSProperties
            }
          >
            <div className="hover-tooltip-head">
              <span className="mono" style={{ color: hoveredDisco.darkLabelColor }}>
                {hoveredDisco.shortName} · {hoveredDisco.regionTag}
              </span>
              <span className="hover-tooltip-kv">{hoveredDisco.mytoSharePct.toFixed(1)}%</span>
            </div>
            <div className="hover-tooltip-name">{hoveredDisco.name}</div>
            <div className="hover-tooltip-meta mono">
              {hoveredDisco.coveredStates.join(', ')} ·{' '}
              {detailMode === 'technical'
                ? `${hoveredDiscoAllocatedMw} MW alloc.`
                : estimateHomesPowered(hoveredDiscoAllocatedMw)}
            </div>
          </div>,
          document.body
        )}

      {/* Portaled Interactive DisCo Coverage Profile Popup */}
      {typeof document !== 'undefined' &&
        selectedDisco &&
        clampDiscoSelected &&
        !selectedStation &&
        createPortal(
          <div
            id="disco-coverage-popup"
            className="node-popup is-map-popup is-portaled is-disco-popup"
            role="dialog"
            aria-label={`${selectedDisco.name} coverage profile`}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            style={
              {
                position: 'fixed',
                left: clampDiscoSelected.x,
                top: clampDiscoSelected.y,
                transform: 'translate(-50%, -100%)',
                zIndex: 1290,
                '--disco-accent': selectedDisco.color,
              } as CSSProperties
            }
          >
            <div className="node-popup-head">
              <div>
                <div className="node-popup-eyebrow">
                  <span className="disco-badge-swatch" aria-hidden="true" />
                  <span className="mono">{selectedDisco.shortName}</span>
                  <span>· NERC Franchise</span>
                  <span className="disco-myto-pill mono">
                    MYTO {selectedDisco.mytoSharePct.toFixed(1)}%
                  </span>
                </div>
                <h3 className="node-popup-title">{selectedDisco.name}</h3>
                <p className="node-popup-sub">
                  HQ: {selectedDisco.hqCity} · {selectedDisco.regionTag}
                </p>
                <p className="node-popup-narrative">
                  {detailMode === 'beginner'
                    ? selectedDisco.beginnerSummary
                    : selectedDisco.technicalNotes}
                </p>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                aria-label="Close DisCo coverage profile"
                onClick={() => {
                  setSelectedDiscoId(null);
                  setSelectedDiscoAnchor(null);
                }}
              >
                ×
              </button>
            </div>

            {/* Covered States & Urban Centers */}
            <div className="disco-coverage-section">
              <div className="disco-section-label mono">
                Covered States ({selectedDisco.coveredStates.length})
              </div>
              <div className="disco-state-pills">
                {selectedDisco.coveredStates.map((stName) => (
                  <span key={stName} className="disco-state-pill">
                    {stName}
                  </span>
                ))}
              </div>
              <div className="disco-urban-note">
                Key hubs: {selectedDisco.keyUrbanCenters.slice(0, 5).join(', ')}
              </div>
            </div>

            {/* Live Supply vs. Unconstrained Peak Demand Meter */}
            <div className="node-popup-meter">
              <div className="meter-label-row">
                <span>
                  {detailMode === 'technical'
                    ? 'Live MYTO Allocation / Peak'
                    : 'Current Power Share vs Need'}
                </span>
                <span className="mono">
                  {detailMode === 'technical'
                    ? `${selectedDiscoAllocatedMw} / ${selectedDisco.peakDemandMw} MW (${selectedDiscoFulfillmentPct}%)`
                    : `${estimateHomesPowered(selectedDiscoAllocatedMw)} · ${selectedDiscoFulfillmentPct}% met`}
                </span>
              </div>
              <div className="meter-track">
                <div
                  className="meter-fill"
                  style={{
                    width: `${Math.min(100, Math.max(4, selectedDiscoFulfillmentPct))}%`,
                    backgroundColor: selectedDisco.color,
                  }}
                />
              </div>
            </div>

            {/* 4-Card Coverage Profile Grid */}
            {detailMode === 'beginner' ? (
              <dl className="node-popup-grid">
                <div>
                  <dt>Customer Base</dt>
                  <dd className="mono">{selectedDisco.customerCountM.toFixed(2)}M accounts</dd>
                </div>
                <div>
                  <dt>National Share</dt>
                  <dd className="mono">{selectedDisco.mytoSharePct.toFixed(1)}% of grid</dd>
                </div>
                <div>
                  <dt>Metered Homes</dt>
                  <dd className="mono">{selectedDisco.meteringPct}% metered</dd>
                </div>
                <div>
                  <dt>Band A (20+ hr)</dt>
                  <dd className="mono">{selectedDisco.bandASharePct}% of feeders</dd>
                </div>
              </dl>
            ) : (
              <dl className="node-popup-grid">
                <div>
                  <dt>MYTO / Off-Take</dt>
                  <dd className="mono">
                    {selectedDisco.mytoSharePct.toFixed(1)}% · {selectedDiscoAllocatedMw} MW
                  </dd>
                </div>
                <div>
                  <dt>Grid Interfaces</dt>
                  <dd className="mono">
                    {selectedDiscoSubstations.tcnStations.length} BSP ·{' '}
                    {selectedDiscoSubstations.injectionStations.length} Inj
                  </dd>
                </div>
                <div>
                  <dt>33 kV Network</dt>
                  <dd className="mono">
                    {selectedDisco.feeder33KvCount} fdrs ·{' '}
                    {selectedDisco.networkLengthKm.toLocaleString()} km
                  </dd>
                </div>
                <div>
                  <dt>Metering / Band A</dt>
                  <dd className="mono">
                    {selectedDisco.meteringPct}% · {selectedDisco.bandASharePct}% A
                  </dd>
                </div>
              </dl>
            )}

            {/* Interactive Served Substations */}
            {(selectedDiscoSubstations.injectionStations.length > 0 ||
              selectedDiscoSubstations.tcnStations.length > 0) && (
              <div className="disco-coverage-section">
                <div className="disco-section-label mono">
                  Key Substations Inside Zone (click to inspect)
                </div>
                <div className="disco-stations-row">
                  {[
                    ...selectedDiscoSubstations.injectionStations,
                    ...selectedDiscoSubstations.tcnStations.slice(0, 3),
                  ]
                    .slice(0, 5)
                    .map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        className={`disco-station-chip mono kv-${st.voltageKv}`}
                        onClick={() => {
                          setSelectedDiscoId(null);
                          setSelectedDiscoAnchor(null);
                          onSelectLine(null);
                          onSelectStation(st);
                        }}
                        title={`Inspect ${st.name} (${st.voltageKv} kV)`}
                      >
                        {st.code}
                      </button>
                    ))}
                </div>
              </div>
            )}

            <div className="node-popup-actions">
              <button
                type="button"
                className="chip-btn is-active"
                onClick={() => handleZoomToDisco(selectedDisco.id)}
              >
                Zoom to Zone
              </button>
              {onSetVoltages && (
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => {
                    const is33Only =
                      !visibleVoltages[330] && !visibleVoltages[132] && visibleVoltages[33];
                    onSetVoltages(
                      is33Only
                        ? { 330: true, 132: true, 33: true }
                        : { 330: false, 132: false, 33: true }
                    );
                  }}
                >
                  {!visibleVoltages[330] && !visibleVoltages[132] && visibleVoltages[33]
                    ? 'Show All Tiers'
                    : 'Isolate 33 kV'}
                </button>
              )}
            </div>
            <span className="node-popup-stem" aria-hidden="true" />
          </div>,
          document.body
        )}
    </div>
  );
}
