import { useEffect, useMemo, useRef, useState } from 'react';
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
  computeFlowFactor,
  getAlertLevel,
  type GridTelemetrySnapshot,
} from '../data/telemetryEngine';
import type { AnnotationMode } from './SubstationModel';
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

// Bundle the MapLibre Web Worker properly under Vite so vector GeoJSON layers always render
maplibregl.setWorkerUrl(workerUrl);

export interface NigeriaGeoMapProps {
  visibleVoltages: Record<VoltageKv, boolean>;
  showDiscos: boolean;
  showPulses: boolean;
  showStateLabels: boolean;
  annotationMode: AnnotationMode;
  isPlaying: boolean;
  simSpeed: number;
  telemetry: GridTelemetrySnapshot;
  selectedStation: SubstationNode | null;
  selectedLine: PowerLine | null;
  focusTarget: [number, number] | null;
  focusSignal: number;
  resetSignal: number;
  onSelectStation: (station: SubstationNode | null) => void;
  onSelectLine: (line: PowerLine | null) => void;
  onZoomStation: (station: SubstationNode) => void;
  onTraceStation: (station: SubstationNode) => void;
  onToggleVoltage?: (kv: VoltageKv) => void;
  onSetVoltages?: (next: Record<VoltageKv, boolean>) => void;
}

const TOPO_DARK_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  name: 'Nigeria Grid 3D Vector Topographic',
  sources: {},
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
        'background-color': '#060c14',
      },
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

function colorForLevel(voltageKv: number, level: 'normal' | 'elevated' | 'alert'): string {
  if (level === 'alert') return '#ef4444';
  if (level === 'elevated') return '#fbbf24';
  if (voltageKv >= 330) return '#f59e0b';
  if (voltageKv >= 132) return '#38bdf8';
  return '#94a3b8';
}

export function NigeriaGeoMap({
  visibleVoltages,
  showDiscos,
  showPulses,
  showStateLabels,
  annotationMode,
  isPlaying,
  simSpeed,
  telemetry,
  selectedStation,
  selectedLine,
  focusTarget,
  focusSignal,
  resetSignal,
  onSelectStation,
  onSelectLine,
  onZoomStation,
  onTraceStation,
  onToggleVoltage,
  onSetVoltages,
}: NigeriaGeoMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [currentZoom, setCurrentZoom] = useState(DEFAULT_ZOOM);
  const [is3D, setIs3D] = useState(true);
  const [showTopo, setShowTopo] = useState(true);

  const [hoveredStation, setHoveredStation] = useState<SubstationNode | null>(null);
  const [hoverScreenPos, setHoverScreenPos] = useState<{ x: number; y: number } | null>(null);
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
  const visibleVoltagesRef = useRef(visibleVoltages);
  const selectedStationRef = useRef(selectedStation);

  useEffect(() => {
    telemetryRef.current = telemetry;
  }, [telemetry]);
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

    const discosGeo: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: NIGERIA_GRID.discos.map((d) => ({
        type: 'Feature',
        properties: { id: d.id, name: d.shortName, color: d.color },
        geometry: {
          type: 'Polygon',
          coordinates: [d.polygon],
        },
      })),
    };

    return { borderFeature, statesGeo, stateLabelsGeo, riversGeo, discosGeo };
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

      const showCableLabel =
        isSelected ||
        line.voltageKv >= 330 ||
        isolatedKv === line.voltageKv ||
        (line.voltageKv === 132 && currentZoom >= 6.4) ||
        (line.voltageKv === 33 && currentZoom >= 7.6);
      const loadLabel = showCableLabel
        ? line.voltageKv >= 132
          ? `${Math.round(Math.abs(flowMw))} MW · ${loadingPct}%`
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
          color: isSelected ? '#f8fafc' : colorForLevel(line.voltageKv, level),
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
  }, [telemetry, selectedLine, geoPathsById, visibleVoltages, currentZoom]);

  // Build 3D extruded facility marker footprints + live voltage overlay points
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
      const baseColor = st.isScadaMaster
        ? '#fde047'
        : colorForLevel(st.voltageKv, level);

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

      labelFeatures.push({
        type: 'Feature',
        properties: {
          id: st.id,
          code: st.code,
          voltageKv: st.voltageKv,
          level,
          color: baseColor,
          sortKey,
          labelText: showLabel
            ? `${st.code}\n${busVoltageKv.toFixed(1)} kV · ${loadPct}%`
            : '',
        },
        geometry: {
          type: 'Point',
          coordinates: st.coordinates,
        },
      });
    }

    return {
      facilities3DGeo: build3DFacilityMarkersGeoJSON(visibleStations, metaById),
      voltageOverlayGeo: {
        type: 'FeatureCollection',
        features: labelFeatures,
      } as GeoJSON.FeatureCollection,
    };
  }, [visibleVoltages, telemetry, selectedStation, annotationMode, currentZoom]);

  // Initialize MapLibre 3D vector topographic map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: TOPO_DARK_STYLE,
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      pitch: DEFAULT_PITCH_3D,
      bearing: DEFAULT_BEARING_3D,
      minZoom: 4.2,
      maxZoom: 15,
      maxPitch: 68,
      attributionControl: false,
    });

    map.fitBounds(NIGERIA_FIT_BOUNDS, {
      padding: FIT_PADDING,
      pitch: DEFAULT_PITCH_3D,
      bearing: DEFAULT_BEARING_3D,
      duration: 0,
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: true, showZoom: false }),
      'bottom-left'
    );
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

    map.on('load', () => {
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
        paint: {
          'line-color': '#18283e',
          'line-width': 0.8,
          'line-opacity': 0.52,
        },
      });

      // Sources
      map.addSource('ng-border', { type: 'geojson', data: staticGeo.borderFeature });
      map.addSource('ng-topo-fills', { type: 'geojson', data: topoGeo.fills });
      map.addSource('ng-topo-lines', { type: 'geojson', data: topoGeo.lines });
      map.addSource('ng-topo-labels', { type: 'geojson', data: topoGeo.labels });
      map.addSource('ng-states', { type: 'geojson', data: staticGeo.statesGeo });
      map.addSource('ng-state-labels', { type: 'geojson', data: staticGeo.stateLabelsGeo });
      map.addSource('ng-rivers', { type: 'geojson', data: staticGeo.riversGeo });
      map.addSource('ng-discos', { type: 'geojson', data: staticGeo.discosGeo });
      map.addSource('ng-lines-33', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addSource('ng-lines-132', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addSource('ng-lines-330', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addSource('ng-pulses', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addSource('ng-facilities-3d', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addSource('ng-voltage-labels', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });

      // Nigeria base landmass fill
      map.addLayer({
        id: 'ng-border-fill',
        type: 'fill',
        source: 'ng-border',
        paint: {
          'fill-color': '#0b1422',
          'fill-opacity': 0.98,
        },
      });

      // Vector Topographic Relief Bands + Contour Lines + Elevation Labels
      map.addLayer({
        id: 'ng-topo-fills-layer',
        type: 'fill',
        source: 'ng-topo-fills',
        layout: { visibility: 'visible' },
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': 0.65,
        },
      });
      map.addLayer({
        id: 'ng-topo-lines-layer',
        type: 'line',
        source: 'ng-topo-lines',
        layout: { visibility: 'visible' },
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
          visibility: 'visible',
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

      // DisCo franchise zones (toggleable)
      map.addLayer({
        id: 'ng-discos-fill',
        type: 'fill',
        source: 'ng-discos',
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': 0.07,
        },
      });
      map.addLayer({
        id: 'ng-discos-line',
        type: 'line',
        source: 'ng-discos',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 1,
          'line-dasharray': [3, 2],
          'line-opacity': 0.35,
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

      // === 3D EXTRUDED FACILITY MARKERS AT EXACT WGS84 COORDINATES ===
      map.addLayer({
        id: 'ng-facilities-3d',
        type: 'fill-extrusion',
        source: 'ng-facilities-3d',
        paint: {
          'fill-extrusion-color': ['get', 'color'],
          'fill-extrusion-base': ['get', 'baseHeight'],
          'fill-extrusion-height': ['get', 'height'],
          'fill-extrusion-opacity': 0.94,
          'fill-extrusion-vertical-gradient': true,
        },
      });

      // Live Voltage & Load Data Overlaid Directly Above Every 3D Marker
      map.addLayer({
        id: 'ng-facilities-voltage-labels',
        type: 'symbol',
        source: 'ng-voltage-labels',
        layout: {
          'text-field': ['get', 'labelText'],
          'text-size': 9.5,
          'text-line-height': 1.15,
          'text-offset': [0, -1.35],
          'text-anchor': 'bottom',
          'text-allow-overlap': false,
          'symbol-sort-key': ['get', 'sortKey'],
          'text-padding': 4,
        },
        paint: {
          'text-color': ['get', 'color'],
          'text-halo-color': '#050a12',
          'text-halo-width': 2.0,
        },
      });

      // Interactions for 3D extruded facilities
      map.on('mousemove', 'ng-facilities-3d', (e) => {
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

      map.on('mouseleave', 'ng-facilities-3d', () => {
        map.getCanvas().style.cursor = '';
        setHoveredStation(null);
        setHoverScreenPos(null);
      });

      map.on('click', 'ng-facilities-3d', (e) => {
        const feat = e.features?.[0];
        const id = feat?.properties?.id as string | undefined;
        const st = NIGERIA_GRID.substations.find((s) => s.id === id);
        if (st) {
          onSelectLine(null);
          onSelectStation(st);
          setHoveredStation(null);
          setHoverScreenPos(null);
        }
      });

      // Interactions for transmission corridors
      for (const coreId of coreLayerIds) {
        map.on('mousemove', coreId, () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', coreId, () => {
          map.getCanvas().style.cursor = '';
        });
        map.on('click', coreId, (e) => {
          const facHit = map.queryRenderedFeatures(e.point, {
            layers: ['ng-facilities-3d'],
          });
          if (facHit.length > 0) return;
          const feat = e.features?.[0];
          const id = feat?.properties?.id as string | undefined;
          const line = NIGERIA_GRID.powerLines.find((l) => l.id === id);
          if (line) {
            onSelectStation(null);
            onSelectLine(line);
          }
        });
      }

      // Click empty map to clear selection
      map.on('click', (e) => {
        const hits = map.queryRenderedFeatures(e.point, {
          layers: ['ng-facilities-3d', ...coreLayerIds],
        });
        if (hits.length === 0) {
          onSelectStation(null);
          onSelectLine(null);
        }
      });

      setCurrentZoom(map.getZoom());
      map.on('zoomend', () => {
        setCurrentZoom(map.getZoom());
      });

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

  // Toggle DisCo zones, topographic contours & state labels
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const discoVis = showDiscos ? 'visible' : 'none';
    if (map.getLayer('ng-discos-fill')) map.setLayoutProperty('ng-discos-fill', 'visibility', discoVis);
    if (map.getLayer('ng-discos-line')) map.setLayoutProperty('ng-discos-line', 'visibility', discoVis);
    const topoVis = showTopo ? 'visible' : 'none';
    if (map.getLayer('ng-topo-fills-layer')) map.setLayoutProperty('ng-topo-fills-layer', 'visibility', topoVis);
    if (map.getLayer('ng-topo-lines-layer')) map.setLayoutProperty('ng-topo-lines-layer', 'visibility', topoVis);
    if (map.getLayer('ng-topo-labels-layer')) map.setLayoutProperty('ng-topo-labels-layer', 'visibility', topoVis);
    if (map.getLayer('ng-state-labels-layer')) {
      map.setLayoutProperty('ng-state-labels-layer', 'visibility', showStateLabels ? 'visible' : 'none');
    }
  }, [mapReady, showDiscos, showTopo, showStateLabels]);

  // Track map container viewport rect for portaled pop-up positioning & crisp canvas resizing
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const syncSize = () => {
      const r = el.getBoundingClientRect();
      setMapRect({
        left: r.left,
        top: r.top,
        w: r.width || 900,
        h: r.height || 600,
      });
      mapRef.current?.resize();
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(el);
    window.addEventListener('resize', syncSize);
    return () => {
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

  // Smooth camera flyTo on station focus
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || focusSignal === 0 || !focusTarget) return;
    map.flyTo({
      center: focusTarget,
      zoom: 8.6,
      pitch: is3D ? 56 : 0,
      bearing: is3D ? -14 : 0,
      duration: 900,
      essential: true,
    });
  }, [mapReady, focusSignal, focusTarget, is3D]);

  // Smooth camera reset to full Nigeria extent
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || resetSignal === 0) return;
    map.fitBounds(NIGERIA_FIT_BOUNDS, {
      padding: FIT_PADDING,
      pitch: is3D ? DEFAULT_PITCH_3D : 0,
      bearing: is3D ? DEFAULT_BEARING_3D : 0,
      duration: 750,
      essential: true,
    });
  }, [mapReady, resetSignal, is3D]);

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

            const color = colorForLevel(item.line.voltageKv, level);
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

  const toggle3DMode = () => {
    const next = !is3D;
    setIs3D(next);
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

  const allVisible = visibleVoltages[330] && visibleVoltages[132] && visibleVoltages[33];
  const only330 = visibleVoltages[330] && !visibleVoltages[132] && !visibleVoltages[33];
  const only132 = !visibleVoltages[330] && visibleVoltages[132] && !visibleVoltages[33];

  return (
    <div className="geo-map-wrapper">
      <div ref={containerRef} className="geo-map-canvas" />

      {/* On-map Voltage Layer Toggle, Isolation & 3D Topo Bar */}
      <div className="map-voltage-bar" role="group" aria-label="Voltage Layer & 3D Controls">
        <span className="mvb-label">Layers</span>
        {([330, 132, 33] as VoltageKv[]).map((kv) => (
          <button
            key={kv}
            id={`map-layer-${kv}kv-btn`}
            type="button"
            className={`mvb-btn kv-${kv} ${visibleVoltages[kv] ? 'is-on' : ''}`}
            aria-pressed={visibleVoltages[kv]}
            onClick={() => onToggleVoltage?.(kv)}
            title={
              kv === 330
                ? 'Toggle 330 kV backbone (solid amber cased lines)'
                : kv === 132
                  ? 'Toggle 132 kV sub-transmission (dashed cyan lines)'
                  : 'Toggle 33 kV feeders (dotted slate lines)'
            }
          >
            <i className={`mvb-swatch swatch-kv-${kv}`} aria-hidden="true" />
            <span>{kv} kV</span>
            <span className="mvb-count mono">{lineCounts[kv]}</span>
          </button>
        ))}
        {onSetVoltages && (
          <>
            <span className="mvb-sep" aria-hidden="true" />
            <button
              id="map-isolate-all-btn"
              type="button"
              className={`mvb-iso ${allVisible ? 'is-active' : ''}`}
              onClick={() => onSetVoltages({ 330: true, 132: true, 33: true })}
            >
              All
            </button>
            <button
              id="map-isolate-330-btn"
              type="button"
              className={`mvb-iso iso-330 ${only330 ? 'is-active' : ''}`}
              onClick={() => onSetVoltages({ 330: true, 132: false, 33: false })}
              title="Isolate 330 kV supergrid backbone"
            >
              330 Only
            </button>
            <button
              id="map-isolate-132-btn"
              type="button"
              className={`mvb-iso iso-132 ${only132 ? 'is-active' : ''}`}
              onClick={() => onSetVoltages({ 330: false, 132: true, 33: false })}
              title="Isolate 132 kV sub-transmission network"
            >
              132 Only
            </button>
          </>
        )}
        <span className="mvb-sep" aria-hidden="true" />
        <button
          id="map-toggle-topo-btn"
          type="button"
          className={`mvb-iso ${showTopo ? 'is-active' : ''}`}
          onClick={() => setShowTopo((v) => !v)}
          title="Toggle vector topographic contour layer"
        >
          Topo
        </button>
        <button
          id="map-toggle-3d-btn"
          type="button"
          className={`mvb-iso ${is3D ? 'is-active' : ''}`}
          onClick={toggle3DMode}
          title="Switch between 3D tilted topographic view and 2D top-down view"
        >
          {is3D ? '3D' : '2D'}
        </button>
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
              <span className="mono">{hoveredStation.code}</span>
              <span className="hover-tooltip-kv">{hoveredStation.voltageKv} kV</span>
            </div>
            <div className="hover-tooltip-name">{hoveredStation.name}</div>
            <div className="hover-tooltip-meta mono">
              Load {hoveredLive?.loadPct ?? 0}% · {(hoveredLive?.busVoltageKv ?? hoveredStation.voltageKv).toFixed(1)} kV · Click to inspect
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
            aria-label={`${selectedStation.name} technical specifications`}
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
                  <span className="mono">{selectedStation.code}</span>
                  <span>· {selectedStation.voltageKv} kV</span>
                  <span className={`status-tag status-${selectedLive?.status ?? selectedStation.status}`}>
                    {(selectedLive?.status ?? selectedStation.status).toUpperCase()}
                  </span>
                </div>
                <h3 className="node-popup-title">{selectedStation.name}</h3>
                <p className="node-popup-sub">
                  {selectedStation.state} · {selectedStation.operator}
                </p>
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
                <span>Live Load</span>
                <span className="mono">
                  {(selectedLive?.loadMw ?? 0).toFixed(1)} MW ({selectedLive?.loadPct ?? 0}%)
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

            <dl className="node-popup-grid">
              <div>
                <dt>Bus Voltage</dt>
                <dd className="mono">
                  {(selectedLive?.busVoltageKv ?? selectedStation.voltageKv).toFixed(1)} kV
                </dd>
              </div>
              <div>
                <dt>Frequency</dt>
                <dd className="mono">
                  {(selectedLive?.frequencyHz ?? 50).toFixed(2)} Hz
                </dd>
              </div>
              <div>
                <dt>Installed Cap.</dt>
                <dd className="mono">
                  {selectedStation.installedCapacityMw != null
                    ? `${selectedStation.installedCapacityMw} MW`
                    : '—'}
                </dd>
              </div>
              <div>
                <dt>Equipment</dt>
                <dd className="mono">
                  {selectedStation.transformerCount > 0 ? `${selectedStation.transformerCount} Tx` : '—'}
                  {selectedStation.generatorCount > 0 ? ` · ${selectedStation.generatorCount} Gen` : ''}
                </dd>
              </div>
              <div className="span-2">
                <dt>WGS84 Coordinates</dt>
                <dd className="mono">{formatCoordPair(selectedStation.coordinates)}</dd>
              </div>
            </dl>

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
    </div>
  );
}
