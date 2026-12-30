import type { SubstationNode } from './nigeriaGrid';

/**
 * Global interface detail mode:
 * - `beginner`: simple narrative metrics, household equivalents, plain-English explanations
 * - `technical`: unfiltered engineering telemetry (MW, MVA, MVAr, A RMS, p.u., mHz, I²R, RTU/ASDU)
 */
export type DetailMode = 'beginner' | 'technical';

const STORAGE_KEY = 'ng-grid-detail-mode';

export function loadInitialDetailMode(): DetailMode {
  if (typeof window === 'undefined') return 'beginner';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'technical' ? 'technical' : 'beginner';
  } catch {
    return 'beginner';
  }
}

export function saveDetailMode(mode: DetailMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors (private mode / quota restrictions)
  }
}

/** Rough residential equivalent assuming ~1 kW average household draw (1 MW ≈ 1,000 homes). */
export function estimateHomesPowered(mw: number): string {
  const absMw = Math.abs(mw);
  if (absMw >= 1000) return `~${(absMw / 1000).toFixed(1)}M homes`;
  if (absMw >= 1) return `~${Math.round(absMw).toLocaleString()}k homes`;
  return '<1k homes';
}

export function describeLoadNarrative(pct: number): { label: string; summary: string } {
  if (pct >= 85) {
    return { label: 'Strained', summary: 'Over 85% limit — cables running hot' };
  }
  if (pct >= 75) {
    return { label: 'Busy', summary: '75–84% caution zone — heavy flow' };
  }
  if (pct >= 50) {
    return { label: 'Healthy', summary: 'Comfortable operating flow' };
  }
  return { label: 'Light', summary: 'Plenty of spare capacity' };
}

export function describeFrequencyNarrative(hz: number): {
  headline: string;
  sub: string;
  deltaMhz: number;
} {
  const deltaMhz = Math.round((hz - 50) * 1000);
  if (Math.abs(hz - 50) <= 0.08) {
    return { headline: 'Steady 50 Hz', sub: 'Supply & demand in balance', deltaMhz };
  }
  if (hz < 49.92 && hz >= 49.75) {
    return { headline: 'Slight Dip', sub: 'Demand pulling turbines slower', deltaMhz };
  }
  if (hz < 49.75) {
    return { headline: 'Low Pulse!', sub: 'Grid strained below safe rhythm', deltaMhz };
  }
  return { headline: 'Fast Pulse', sub: 'Surplus supply above 50 Hz', deltaMhz };
}

export function describeVoltageNarrative(
  kv: number,
  nominalKv: number
): { label: string; sub: string; pu: string; deltaKv: string } {
  const ratio = nominalKv > 0 ? kv / nominalKv : 1;
  const pu = `${ratio.toFixed(3)} p.u.`;
  const diff = kv - nominalKv;
  const deltaKv = `${diff >= 0 ? '+' : ''}${diff.toFixed(1)} kV`;

  if (ratio >= 0.97) {
    return { label: 'Strong', sub: `${Math.round(ratio * 100)}% line pressure`, pu, deltaKv };
  }
  if (ratio >= 0.94) {
    return { label: 'Slight Sag', sub: `${Math.round(ratio * 100)}% line pressure`, pu, deltaKv };
  }
  return { label: 'Low Sag!', sub: `${Math.round(ratio * 100)}% — voltage drop`, pu, deltaKv };
}

/** Apparent power S = |P| / pf (MVA) assuming typical power factor 0.92 lag. */
export function computeApparentMva(activeMw: number, pf = 0.92): number {
  return Math.abs(activeMw) / pf;
}

/** Reactive power Q = |P| * tan(acos(pf)) (MVAr) assuming typical power factor 0.92 lag. */
export function computeReactiveMvar(activeMw: number, pf = 0.92): number {
  return Math.abs(activeMw) * Math.tan(Math.acos(pf));
}

export function describeFacilityRoleBeginner(station: SubstationNode): string {
  if (station.isScadaMaster) {
    return 'National Control Centre balancing Nigeria’s entire power grid in real time.';
  }
  if (station.category === 'generation' && station.isHydro) {
    return 'Water-powered hydroelectric dam spinning turbines to feed bulk power onto the grid.';
  }
  if (station.category === 'generation') {
    return 'Gas/thermal power plant burning fuel to generate bulk electricity for the nation.';
  }
  if (station.voltageKv >= 330) {
    return 'High-voltage highway junction moving massive power blocks between regions with minimal heat loss.';
  }
  if (station.voltageKv >= 132) {
    return 'Regional step-down substation lowering highway voltage to feed cities and industrial zones.';
  }
  return 'Local neighborhood injection station stepping power down for street distribution toward homes.';
}

export function friendlyTierName(voltageKv: number, category?: string): string {
  if (category === 'generation') return 'Power Plant';
  if (voltageKv >= 330) return '330 kV Superhighway';
  if (voltageKv >= 132) return '132 kV Regional Link';
  return '33 kV Local Feeder';
}
