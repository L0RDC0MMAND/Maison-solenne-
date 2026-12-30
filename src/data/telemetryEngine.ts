import { NIGERIA_GRID, type PowerLine, type SubstationNode } from './nigeriaGrid';

/**
 * Optional simulated SCADA telemetry engine.
 *
 * The educational GIS interface and all 13 learning modules do NOT require a
 * live telemetry stream to run. They can operate entirely against static WGS84
 * specifications from `nigeriaGridDataset.json` with the feed paused or omitted.
 */

export type TelemetryScenario = 'normal' | 'peak' | 'stress';

export type AlertLevel = 'normal' | 'elevated' | 'alert';

/** Shared thresholds across map nodes, lines, pulses, and HUD */
export const THRESHOLD_ELEVATED_PCT = 75;
export const THRESHOLD_ALERT_PCT = 85;

export function getAlertLevel(loadPct: number): AlertLevel {
  if (loadPct >= THRESHOLD_ALERT_PCT) return 'alert';
  if (loadPct >= THRESHOLD_ELEVATED_PCT) return 'elevated';
  return 'normal';
}

/**
 * Computes a smooth normalized power-flow factor (~0.15–1.45) combining
 * corridor loading percentage and absolute real-time MW flow relative to its voltage tier.
 */
export function computeFlowFactor(
  voltageKv: number,
  loadingPct: number,
  flowMw: number
): number {
  const tierRefMw = voltageKv >= 330 ? 700 : voltageKv >= 132 ? 160 : 30;
  const loadRatio = Math.max(0.1, Math.min(1.35, loadingPct / 100));
  const mwRatio = Math.max(0.05, Math.min(1.5, Math.abs(flowMw) / tierRefMw));
  return Math.max(0.15, Math.min(1.45, loadRatio * 0.65 + mwRatio * 0.35));
}

export interface LineTelemetry {
  id: string;
  flowMw: number;
  currentA: number;
  loadingPct: number;
  lossesMw: number;
  status: 'online' | 'warning';
  /** Signed direction: +1 from→to, -1 to→from */
  direction: 1 | -1;
}

export interface StationTelemetry {
  id: string;
  loadMw: number;
  loadPct: number;
  busVoltageKv: number;
  frequencyHz: number;
  status: 'online' | 'warning';
}

export interface GridTelemetrySnapshot {
  timestamp: number;
  tick: number;
  scenario: TelemetryScenario;
  frequencyHz: number;
  totalGenerationMw: number;
  totalCapacityMw: number;
  loadCapacityPct: number;
  avgBusVoltage330Kv: number;
  totalFlowMw: number;
  totalLossesMw: number;
  elevatedStations: number;
  elevatedLines: number;
  warningStations: number;
  warningLines: number;
  lines: Record<string, LineTelemetry>;
  stations: Record<string, StationTelemetry>;
}

const SCENARIO_MULTIPLIERS: Record<TelemetryScenario, { load: number; jitter: number; voltSag: number }> = {
  normal: { load: 1.0, jitter: 0.06, voltSag: 0.0 },
  peak: { load: 1.18, jitter: 0.09, voltSag: 0.018 },
  stress: { load: 1.32, jitter: 0.14, voltSag: 0.038 },
};

function pseudoNoise(seed: number, t: number): number {
  return (
    Math.sin(t * 0.7 + seed * 12.9898) * 0.55 +
    Math.sin(t * 1.9 + seed * 78.233) * 0.3 +
    Math.cos(t * 0.31 + seed * 41.123) * 0.15
  );
}

function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h % 997) / 997;
}

function baseLineRating(line: PowerLine): number {
  if (line.thermalRatingMw && line.thermalRatingMw > 0) return line.thermalRatingMw;
  if (line.voltageKv >= 330) return 560 * Math.max(1, line.circuits);
  if (line.voltageKv >= 132) return 140 * Math.max(1, line.circuits);
  return 28;
}

function baseStationCapacity(station: SubstationNode): number {
  if (station.installedCapacityMw && station.installedCapacityMw > 0) {
    return station.installedCapacityMw;
  }
  if (station.voltageKv >= 330) return 600;
  if (station.voltageKv >= 132) return 180;
  return 45;
}

/**
 * Generates a realistic snapshot of Nigerian grid power flows, bus voltages,
 * line loadings, and station loads from the GIS baseline dataset.
 */
export function computeTelemetrySnapshot(
  tick: number,
  scenario: TelemetryScenario = 'normal',
  prev?: GridTelemetrySnapshot
): GridTelemetrySnapshot {
  const cfg = SCENARIO_MULTIPLIERS[scenario];
  const t = tick * 0.45;

  // Grid-wide 50 Hz frequency swings slightly lower during peak/stress load
  const freqDrift =
    scenario === 'stress' ? -0.14 : scenario === 'peak' ? -0.06 : 0.0;
  const frequencyHz = Number(
    (50.0 + freqDrift + Math.sin(t * 0.35) * 0.07 + Math.cos(t * 1.1) * 0.03).toFixed(2)
  );

  const lines: Record<string, LineTelemetry> = {};
  const stationInflow: Record<string, number> = {};
  const stationOutflow: Record<string, number> = {};

  let totalFlowMw = 0;
  let totalLossesMw = 0;
  let elevatedLines = 0;
  let warningLines = 0;

  for (const line of NIGERIA_GRID.powerLines) {
    const seed = hashId(line.id);
    const rating = baseLineRating(line);
    const baselineFlow = Math.abs(
      line.flowMw ?? rating * (line.voltageKv >= 330 ? 0.58 : 0.52)
    );
    const wave = pseudoNoise(seed, t) * cfg.jitter;
    const rawTarget = Math.max(rating * 0.08, baselineFlow * (cfg.load + wave));
    const prevFlow = prev?.lines[line.id]?.flowMw;
    // Smooth low-pass filter so numbers animate naturally
    const flowMw = Number(
      (prevFlow !== undefined ? prevFlow * 0.55 + rawTarget * 0.45 : rawTarget).toFixed(1)
    );

    const loadingPct = Math.min(125, Math.round((flowMw / rating) * 100));
    const vFactor = Math.sqrt(3) * line.voltageKv * 0.92; // power factor 0.92
    const currentA = Math.round((flowMw * 1000) / vFactor);
    const baseLossPct = line.voltageKv >= 330 ? 0.012 : line.voltageKv >= 132 ? 0.022 : 0.038;
    const lossesMw = Number((flowMw * baseLossPct * (0.7 + loadingPct / 200)).toFixed(2));
    const status: 'online' | 'warning' = loadingPct >= THRESHOLD_ALERT_PCT ? 'warning' : 'online';
    const direction: 1 | -1 = (line.flowMw ?? 1) >= 0 ? 1 : -1;

    lines[line.id] = {
      id: line.id,
      flowMw,
      currentA,
      loadingPct,
      lossesMw,
      status,
      direction,
    };

    if (status === 'warning') warningLines++;
    else if (loadingPct >= THRESHOLD_ELEVATED_PCT) elevatedLines++;
    totalFlowMw += flowMw;
    totalLossesMw += lossesMw;

    stationOutflow[line.fromId] = (stationOutflow[line.fromId] ?? 0) + flowMw;
    stationInflow[line.toId] = (stationInflow[line.toId] ?? 0) + flowMw;
  }

  const stations: Record<string, StationTelemetry> = {};
  let totalGenerationMw = 0;
  let totalCapacityMw = 0;
  let voltage330Sum = 0;
  let voltage330Count = 0;
  let elevatedStations = 0;
  let warningStations = 0;

  for (const station of NIGERIA_GRID.substations) {
    const seed = hashId(station.id);
    const cap = baseStationCapacity(station);
    const baselineAvail =
      station.availableCapacityMw && station.availableCapacityMw > 0
        ? station.availableCapacityMw
        : cap * 0.68;

    const netFlow = Math.max(
      stationInflow[station.id] ?? 0,
      stationOutflow[station.id] ?? 0
    );

    const wave = pseudoNoise(seed + 0.37, t) * cfg.jitter;
    const rawLoad =
      station.category === 'generation'
        ? Math.max(cap * 0.2, baselineAvail * (cfg.load * 0.94 + wave))
        : Math.max(
            cap * 0.18,
            (netFlow > 0 ? netFlow * 0.55 + cap * 0.25 : baselineAvail * 0.72) *
              (cfg.load + wave * 0.65)
          );

    const prevLoad = prev?.stations[station.id]?.loadMw;
    const loadMw = Number(
      (prevLoad !== undefined ? prevLoad * 0.55 + rawLoad * 0.45 : rawLoad).toFixed(1)
    );
    const loadPct = Math.min(120, Math.round((loadMw / cap) * 100));

    const nominalV = station.busVoltageKv ?? station.voltageKv;
    const voltNoise = pseudoNoise(seed + 0.71, t * 0.8) * 0.012;
    const busVoltageKv = Number(
      (nominalV * (1 - cfg.voltSag + voltNoise - (loadPct >= THRESHOLD_ALERT_PCT ? 0.015 : 0))).toFixed(1)
    );

    const status: 'online' | 'warning' =
      loadPct >= THRESHOLD_ALERT_PCT || (station.status === 'warning' && scenario !== 'normal')
        ? 'warning'
        : 'online';

    stations[station.id] = {
      id: station.id,
      loadMw,
      loadPct,
      busVoltageKv,
      frequencyHz: Number((frequencyHz + pseudoNoise(seed, t * 1.3) * 0.02).toFixed(2)),
      status,
    };

    if (station.category === 'generation') {
      totalGenerationMw += loadMw;
      totalCapacityMw += cap;
    }
    if (station.voltageKv >= 330) {
      voltage330Sum += busVoltageKv;
      voltage330Count++;
    }
    if (status === 'warning') warningStations++;
    else if (loadPct >= THRESHOLD_ELEVATED_PCT) elevatedStations++;
  }

  const loadCapacityPct =
    totalCapacityMw > 0 ? Math.min(100, Math.round((totalGenerationMw / totalCapacityMw) * 100)) : 0;
  const avgBusVoltage330Kv =
    voltage330Count > 0 ? Number((voltage330Sum / voltage330Count).toFixed(1)) : 330;

  return {
    timestamp: Date.now(),
    tick,
    scenario,
    frequencyHz,
    totalGenerationMw: Math.round(totalGenerationMw),
    totalCapacityMw: Math.round(totalCapacityMw),
    loadCapacityPct,
    avgBusVoltage330Kv,
    totalFlowMw: Math.round(totalFlowMw),
    totalLossesMw: Number(totalLossesMw.toFixed(1)),
    elevatedStations,
    elevatedLines,
    warningStations,
    warningLines,
    lines,
    stations,
  };
}
