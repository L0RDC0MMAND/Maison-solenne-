import { useEffect, useMemo, useRef, useState } from 'react';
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
import { getAlertLevel, type GridTelemetrySnapshot } from '../data/telemetryEngine';
import type { AnnotationMode } from './SubstationModel';
import {
  createSubstationMarkerElement,
  updateSubstationMarkerElement,
} from './substationMarkerEl';
import {
  buildGeographicLinePath,
  getGeoPathLength,
  interpolateGeoPath,
} from '../utils/geoPath';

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

const DARK_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  name: 'Nigeria Grid Dark Control Room',
  sources: {},
  layers: [
    {
      id: 'bg',
      type: 'background',
      paint: {
        'background-color': '#060a11',
      },
    },
  ],
};

const DEFAULT_CENTER: [number, number] = [8.6753, 9.082];
const DEFAULT_ZOOM = 5.4;
const NIGERIA_FIT_BOUNDS: [[number, number], [number, number]] = [
  [2.5, 4.05],
  [14.85, 14.08],
];
const FIT_PADDING = { top: 48, bottom: 52, left: 60, right: 60 };

/** Geographically spaced anchor hubs labeled at full-country macro zoom */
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
  const markersRef = useRef<Map<string, { marker: maplibregl.Marker; el: HTMLElement }>>(new Map());
  const [mapReady, setMapReady] = useState(false);
  const [currentZoom, setCurrentZoom] = useState(DEFAULT_ZOOM);

  const [hoveredStation, setHoveredStation] = useState<SubstationNode | null>(null);
  const [hoverScreenPos, setHoverScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [selectedScreenPos, setSelectedScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [mapSize, setMapSize] = useState<{ w: number; h: number }>({ w: 900, h: 600 });

  // Refs for smooth 60fps animation loop without re-creating listeners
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

  // Precomputed GeoJSON static layers (border, states, rivers, DisCos)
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

  // Per-tier corridor counts for toggle badges
  const lineCounts = useMemo<Record<VoltageKv, number>>(() => {
    const counts: Record<VoltageKv, number> = { 330: 0, 132: 0, 33: 0 };
    for (const l of NIGERIA_GRID.powerLines) {
      counts[l.voltageKv] = (counts[l.voltageKv] ?? 0) + 1;
    }
    return counts;
  }, []);

  // Separate GeoJSON FeatureCollections per voltage tier so 330kV, 132kV, and 33kV toggle independently
  const linesByVoltage = useMemo<Record<VoltageKv, GeoJSON.FeatureCollection>>(() => {
    const buckets: Record<VoltageKv, GeoJSON.Feature[]> = {
      330: [],
      132: [],
      33: [],
    };

    for (const line of NIGERIA_GRID.powerLines) {
      const live = telemetry.lines[line.id];
      const loadingPct = live?.loadingPct ?? 50;
      const level = getAlertLevel(loadingPct);
      const isSelected = selectedLine?.id === line.id;
      buckets[line.voltageKv].push({
        type: 'Feature',
        properties: {
          id: line.id,
          name: line.name,
          voltageKv: line.voltageKv,
          circuits: line.circuits,
          loadingPct,
          level,
          isSelected: isSelected ? 1 : 0,
          color: isSelected ? '#f8fafc' : colorForLevel(line.voltageKv, level),
          width: isSelected
            ? 4.6
            : line.voltageKv >= 330
              ? 2.8
              : line.voltageKv >= 132
                ? 1.9
                : 1.15,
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
  }, [telemetry, selectedLine, geoPathsById]);

  // Initialize MapLibre map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: DARK_STYLE,
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      minZoom: 4.2,
      maxZoom: 15,
      attributionControl: false,
      pitch: 0,
    });

    // Frame the full Nigeria grid cleanly inside the available map pane
    map.fitBounds(NIGERIA_FIT_BOUNDS, { padding: FIT_PADDING, duration: 0 });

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
          'line-color': '#1e2f47',
          'line-width': 0.8,
          'line-opacity': 0.55,
        },
      });

      // Crisp offline dark geopolitical vector layers
      map.addSource('ng-border', { type: 'geojson', data: staticGeo.borderFeature });
      map.addSource('ng-states', { type: 'geojson', data: staticGeo.statesGeo });
      map.addSource('ng-state-labels', { type: 'geojson', data: staticGeo.stateLabelsGeo });
      map.addSource('ng-rivers', { type: 'geojson', data: staticGeo.riversGeo });
      map.addSource('ng-discos', { type: 'geojson', data: staticGeo.discosGeo });
      map.addSource('ng-lines-33', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addSource('ng-lines-132', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addSource('ng-lines-330', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addSource('ng-pulses', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });

      // Nigeria dark plate fill & state boundaries
      map.addLayer({
        id: 'ng-border-fill',
        type: 'fill',
        source: 'ng-border',
        paint: {
          'fill-color': '#0e1726',
          'fill-opacity': 0.96,
        },
      });
      map.addLayer({
        id: 'ng-states-outline',
        type: 'line',
        source: 'ng-states',
        paint: {
          'line-color': '#334e68',
          'line-width': 0.9,
          'line-opacity': 0.48,
        },
      });
      map.addLayer({
        id: 'ng-border-outline',
        type: 'line',
        source: 'ng-border',
        paint: {
          'line-color': '#6488a8',
          'line-width': 1.8,
          'line-opacity': 0.8,
        },
      });

      // DisCo franchise zones (toggleable)
      map.addLayer({
        id: 'ng-discos-fill',
        type: 'fill',
        source: 'ng-discos',
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': 0.08,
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
          'line-opacity': 0.4,
        },
      });

      // River Niger & Benue hydrography
      map.addLayer({
        id: 'ng-rivers-glow',
        type: 'line',
        source: 'ng-rivers',
        paint: {
          'line-color': '#0ea5e9',
          'line-width': 3.5,
          'line-blur': 2,
          'line-opacity': 0.18,
        },
      });
      map.addLayer({
        id: 'ng-rivers-line',
        type: 'line',
        source: 'ng-rivers',
        paint: {
          'line-color': '#38bdf8',
          'line-width': 1.25,
          'line-opacity': 0.55,
        },
      });

      // State labels (toggleable)
      map.addLayer({
        id: 'ng-state-labels-layer',
        type: 'symbol',
        source: 'ng-state-labels',
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 9.5,
          'text-letter-spacing': 0.16,
          visibility: 'none',
        },
        paint: {
          'text-color': '#627d98',
          'text-halo-color': '#070b12',
          'text-halo-width': 1.2,
        },
      });

      // Distinct transmission line layers per voltage tier (33 → 132 → 330 kV draw order)
      const voltageOrder: VoltageKv[] = [33, 132, 330];
      const coreLayerIds: string[] = [];

      for (const kv of voltageOrder) {
        const sourceId = `ng-lines-${kv}`;
        const glowId = `ng-lines-${kv}-glow`;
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
            'line-width': ['*', ['get', 'width'], kv === 330 ? 3.4 : 2.8],
            'line-blur': kv === 330 ? 3.2 : 2.4,
            'line-opacity': kv === 330 ? 0.3 : 0.24,
          },
        });

        map.addLayer({
          id: coreId,
          type: 'line',
          source: sourceId,
          layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'visible' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': ['get', 'width'],
            'line-opacity': kv === 33 ? 0.8 : 0.96,
          },
        });

        if (kv >= 132) {
          map.addLayer({
            id: doubleId,
            type: 'line',
            source: sourceId,
            filter: ['>=', ['get', 'circuits'], 2],
            layout: { 'line-cap': 'round', 'line-join': 'round', visibility: 'visible' },
            paint: {
              'line-color': ['get', 'color'],
              'line-width': 0.9,
              'line-offset': kv === 330 ? 3.4 : 2.6,
              'line-opacity': 0.48,
              'line-dasharray': [2, 1.5],
            },
          });
        }
      }

      // Animated geographic power-flow pulses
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

      // Pointer interactions across all voltage tier line layers
      for (const coreId of coreLayerIds) {
        map.on('mousemove', coreId, () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', coreId, () => {
          map.getCanvas().style.cursor = '';
        });
        map.on('click', coreId, (e) => {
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
          layers: coreLayerIds,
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
    const markers = markersRef.current;

    return () => {
      markers.forEach(({ marker }) => marker.remove());
      markers.clear();
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staticGeo]);

  // Sync per-voltage GeoJSON sources independently
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    ([33, 132, 330] as VoltageKv[]).forEach((kv) => {
      const src = map.getSource(`ng-lines-${kv}`) as maplibregl.GeoJSONSource | undefined;
      src?.setData(linesByVoltage[kv]);
    });
  }, [mapReady, linesByVoltage]);

  // Toggle visibility of each voltage layer stack independently on the GPU
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    ([33, 132, 330] as VoltageKv[]).forEach((kv) => {
      const vis = visibleVoltages[kv] ? 'visible' : 'none';
      const ids = [`ng-lines-${kv}-glow`, `ng-lines-${kv}-core`, `ng-lines-${kv}-double`];
      for (const id of ids) {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, 'visibility', vis);
        }
      }
    });
  }, [mapReady, visibleVoltages]);

  // Mount real geolocated MapLibre Marker pins at exact WGS84 coordinates
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const currentMarkers = markersRef.current;
    const visibleStations = NIGERIA_GRID.substations.filter(
      (s) => visibleVoltages[s.voltageKv]
    );
    const visibleIds = new Set(visibleStations.map((s) => s.id));

    // Remove hidden markers
    for (const [id, entry] of currentMarkers.entries()) {
      if (!visibleIds.has(id)) {
        entry.marker.remove();
        currentMarkers.delete(id);
      }
    }

    // Add newly visible markers pinned at exact [lon, lat]
    for (const st of visibleStations) {
      if (currentMarkers.has(st.id)) continue;

      const el = createSubstationMarkerElement(st);

      el.addEventListener('mouseenter', () => {
        if (st.id !== selectedStationRef.current?.id) {
          const p = map.project(st.coordinates);
          setHoveredStation(st);
          setHoverScreenPos({ x: p.x, y: p.y - 26 });
        }
      });
      el.addEventListener('mouseleave', () => {
        setHoveredStation((prev) => (prev?.id === st.id ? null : prev));
        setHoverScreenPos(null);
      });
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectLine(null);
        onSelectStation(st);
        setHoveredStation(null);
        setHoverScreenPos(null);
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectLine(null);
          onSelectStation(st);
        }
      });

      const marker = new maplibregl.Marker({
        element: el,
        anchor: 'bottom',
      })
        .setLngLat(st.coordinates)
        .addTo(map);

      currentMarkers.set(st.id, { marker, el });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, visibleVoltages]);

  // Update marker colors, alert states, selected highlight & labels in-place
  useEffect(() => {
    if (!mapReady) return;
    for (const st of NIGERIA_GRID.substations) {
      const entry = markersRef.current.get(st.id);
      if (!entry) continue;
      const live = telemetry.stations[st.id];
      const loadPct = live?.loadPct ?? 55;
      const busKv = live?.busVoltageKv ?? st.voltageKv;
      const level = getAlertLevel(loadPct);
      const isSelected = selectedStation?.id === st.id;
      const isZoomedIn = currentZoom >= 6.6;
      const showLabel =
        annotationMode === 'all'
          ? true
          : annotationMode === '330'
            ? st.voltageKv === 330 && (isZoomedIn || MACRO_LABEL_IDS.has(st.id))
            : annotationMode === 'key'
              ? isZoomedIn
                ? KEY_HUB_IDS.has(st.id) || st.isScadaMaster || level === 'alert'
                : MACRO_LABEL_IDS.has(st.id)
              : false;

      updateSubstationMarkerElement(entry.el, {
        color: st.isScadaMaster ? '#fde047' : colorForLevel(st.voltageKv, level),
        level,
        isSelected,
        labelText: showLabel ? `${st.code} · ${busKv.toFixed(0)}kV · ${loadPct}%` : '',
      });
    }
  }, [mapReady, telemetry, selectedStation, annotationMode, visibleVoltages, currentZoom]);

  // Toggle DisCo zones & state labels visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const discoVis = showDiscos ? 'visible' : 'none';
    if (map.getLayer('ng-discos-fill')) map.setLayoutProperty('ng-discos-fill', 'visibility', discoVis);
    if (map.getLayer('ng-discos-line')) map.setLayoutProperty('ng-discos-line', 'visibility', discoVis);
    if (map.getLayer('ng-state-labels-layer')) {
      map.setLayoutProperty('ng-state-labels-layer', 'visibility', showStateLabels ? 'visible' : 'none');
    }
  }, [mapReady, showDiscos, showStateLabels]);

  // Track map container size for clamping pop-ups and keeping canvas crisp
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const syncSize = () => {
      setMapSize({ w: el.clientWidth || 900, h: el.clientHeight || 600 });
      mapRef.current?.resize();
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keep selected node pop-up screen coordinates synced with map pan/zoom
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
    map.on('resize', updatePos);
    return () => {
      map.off('move', updatePos);
      map.off('zoom', updatePos);
      map.off('resize', updatePos);
    };
  }, [mapReady, selectedStation]);

  // Smooth camera flyTo on station focus
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || focusSignal === 0 || !focusTarget) return;
    map.flyTo({
      center: focusTarget,
      zoom: 9.2,
      duration: 950,
      essential: true,
    });
  }, [mapReady, focusSignal, focusTarget]);

  // Smooth camera reset to full Nigeria extent
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || resetSignal === 0) return;
    map.fitBounds(NIGERIA_FIT_BOUNDS, {
      padding: FIT_PADDING,
      duration: 750,
      essential: true,
    });
  }, [mapReady, resetSignal]);

  // Animate geographic power-flow pulses & alert radar ring via requestAnimationFrame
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
      };
    });

    let rafId = 0;
    let simClock = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (isPlayingRef.current) {
        simClock += dt * simSpeedRef.current;
      }

      const src = map.getSource('ng-pulses') as maplibregl.GeoJSONSource | undefined;
      if (src) {
        if (!showPulsesRef.current) {
          src.setData({ type: 'FeatureCollection', features: [] });
        } else {
          const snap = telemetryRef.current;
          const vis = visibleVoltagesRef.current;
          const features: GeoJSON.Feature[] = [];

          for (const item of lineMeta) {
            if (!vis[item.line.voltageKv]) continue;
            const lLive = snap.lines[item.line.id];
            const loadPct = lLive?.loadingPct ?? 55;
            const level = getAlertLevel(loadPct);
            const dir = lLive?.direction ?? 1;
            const speed = (0.14 + (loadPct / 100) * 0.34) * (level === 'alert' ? 1.25 : 1);
            const cycleRate = speed / Math.sqrt(item.len);
            const color = colorForLevel(item.line.voltageKv, level);
            const radius =
              item.line.voltageKv >= 330 ? 3.2 : item.line.voltageKv >= 132 ? 2.4 : 1.7;

            for (let k = 0; k < item.count; k++) {
              const rawU = (k / item.count + simClock * cycleRate * dir) % 1;
              const u = rawU < 0 ? rawU + 1 : rawU;
              const coord = interpolateGeoPath(item.path, u);
              features.push({
                type: 'Feature',
                properties: {
                  color,
                  radius: level === 'alert' ? radius + 0.9 : radius,
                  haloRadius: level === 'alert' ? radius * 3.2 : radius * 2.5,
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

  const hoveredLive = hoveredStation ? telemetry.stations[hoveredStation.id] : null;
  const hoveredLevel = hoveredLive ? getAlertLevel(hoveredLive.loadPct) : 'normal';
  const selectedLive = selectedStation ? telemetry.stations[selectedStation.id] : null;
  const selectedLevel = selectedLive ? getAlertLevel(selectedLive.loadPct) : 'normal';

  const mapW = mapSize.w;
  const mapH = mapSize.h;

  const clampHover = hoverScreenPos
    ? {
        x: Math.max(125, Math.min(Math.max(125, mapW - 125), hoverScreenPos.x)),
        y: Math.max(96, Math.min(Math.max(96, mapH - 16), hoverScreenPos.y - 16)),
      }
    : null;

  const clampSelected = selectedScreenPos
    ? {
        x: Math.max(146, Math.min(Math.max(146, mapW - 146), selectedScreenPos.x)),
        y: Math.max(230, Math.min(Math.max(230, mapH - 16), selectedScreenPos.y - 22)),
      }
    : null;

  const allVisible = visibleVoltages[330] && visibleVoltages[132] && visibleVoltages[33];
  const only330 = visibleVoltages[330] && !visibleVoltages[132] && !visibleVoltages[33];
  const only132 = !visibleVoltages[330] && visibleVoltages[132] && !visibleVoltages[33];

  return (
    <div className="geo-map-wrapper">
      <div ref={containerRef} className="geo-map-canvas" />

      {/* On-map Voltage Layer Toggle & Isolation Bar */}
      {(onToggleVoltage || onSetVoltages) && (
        <div className="map-voltage-bar" role="group" aria-label="Voltage Layer Toggles">
          <span className="mvb-label">Layers</span>
          {([330, 132, 33] as VoltageKv[]).map((kv) => (
            <button
              key={kv}
              id={`map-layer-${kv}kv-btn`}
              type="button"
              className={`mvb-btn kv-${kv} ${visibleVoltages[kv] ? 'is-on' : ''}`}
              aria-pressed={visibleVoltages[kv]}
              onClick={() => onToggleVoltage?.(kv)}
              title={`Toggle ${kv} kV transmission layer`}
            >
              <i className="mvb-dot" />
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
                className={`mvb-iso ${only330 ? 'is-active' : ''}`}
                onClick={() => onSetVoltages({ 330: true, 132: false, 33: false })}
              >
                330 Only
              </button>
              <button
                id="map-isolate-132-btn"
                type="button"
                className={`mvb-iso ${only132 ? 'is-active' : ''}`}
                onClick={() => onSetVoltages({ 330: false, 132: true, 33: false })}
              >
                132 Only
              </button>
            </>
          )}
        </div>
      )}

      {/* Subtle Hover Tooltip synced & clamped inside map bounds */}
      {hoveredStation && clampHover && !selectedStation && (
        <div
          className={`hover-tooltip kv-${hoveredStation.voltageKv} ${hoveredLevel === 'alert' ? 'is-warning' : hoveredLevel === 'elevated' ? 'is-elevated' : ''}`}
          style={{
            position: 'absolute',
            left: clampHover.x,
            top: clampHover.y,
            transform: 'translate(-50%, -100%)',
            zIndex: 30,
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
        </div>
      )}

      {/* Anchored Click-to-Inspect Technical Pop-Up clamped inside map bounds */}
      {selectedStation && clampSelected && (
        <div
          className={`node-popup is-map-popup kv-${selectedStation.voltageKv} ${selectedLevel === 'alert' ? 'is-warning' : selectedLevel === 'elevated' ? 'is-elevated' : ''}`}
          role="dialog"
          aria-label={`${selectedStation.name} technical specifications`}
          style={{
            position: 'absolute',
            left: clampSelected.x,
            top: clampSelected.y,
            transform: 'translate(-50%, -100%)',
            zIndex: 40,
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
              Fly To Substation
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
        </div>
      )}
    </div>
  );
}
