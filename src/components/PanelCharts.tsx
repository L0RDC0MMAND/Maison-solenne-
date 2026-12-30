import { NIGERIA_GRID, type PowerLine, type VoltageKv } from '../data/nigeriaGrid';
import { NIGERIA_GRID_SCHEMA } from '../data/gridSchema';
import {
  THRESHOLD_ALERT_PCT,
  THRESHOLD_ELEVATED_PCT,
  getAlertLevel,
  type GridTelemetrySnapshot,
  type LineTelemetry,
} from '../data/telemetryEngine';

function statusColor(pct: number): string {
  const level = getAlertLevel(pct);
  if (level === 'alert') return '#ef4444';
  if (level === 'elevated') return '#fbbf24';
  return '#10b981';
}

function tierColor(kv: VoltageKv): string {
  if (kv >= 330) return '#f59e0b';
  if (kv >= 132) return '#38bdf8';
  return '#94a3b8';
}

export interface GridLoadBreakdownChartProps {
  telemetry: GridTelemetrySnapshot;
  visibleVoltages: Record<VoltageKv, boolean>;
}

/**
 * Live national load gauge, 3-KPI readout tiles, and per-voltage-tier
 * loading breakdown bars with clear labels and alert thresholds.
 */
export function GridLoadBreakdownChart({
  telemetry,
  visibleVoltages,
}: GridLoadBreakdownChartProps) {
  const loadPct = Math.max(0, Math.min(115, telemetry.loadCapacityPct));
  const fillPct = Math.min(100, loadPct);
  const loadColor = statusColor(telemetry.loadCapacityPct);
  const lossPct =
    telemetry.totalGenerationMw > 0
      ? (telemetry.totalLossesMw / telemetry.totalGenerationMw) * 100
      : 0;
  const freqDelta = telemetry.frequencyHz - 50;
  const freqOk = Math.abs(freqDelta) <= 0.25;

  const tiers: VoltageKv[] = [330, 132, 33];
  const tierStats = tiers.map((kv) => {
    const lines = NIGERIA_GRID.powerLines.filter((l) => l.voltageKv === kv);
    let sumLoad = 0;
    let sumFlow = 0;
    let alerts = 0;
    let elevated = 0;
    for (const l of lines) {
      const live = telemetry.lines[l.id];
      const lp = live?.loadingPct ?? 0;
      sumLoad += lp;
      sumFlow += Math.abs(live?.flowMw ?? 0);
      const lvl = getAlertLevel(lp);
      if (lvl === 'alert') alerts += 1;
      else if (lvl === 'elevated') elevated += 1;
    }
    const avgLoad = lines.length > 0 ? Math.round(sumLoad / lines.length) : 0;
    return {
      kv,
      label:
        kv === 330
          ? '330 kV Backbone'
          : kv === 132
            ? '132 kV Sub-Trans'
            : '33 kV Feeders',
      count: lines.length,
      avgLoad,
      sumFlow,
      alerts,
      elevated,
      visible: visibleVoltages[kv],
    };
  });

  const totalAlerts = telemetry.warningStations + telemetry.warningLines;

  return (
    <section
      className="domain-section is-telemetry chart-block"
      aria-label="Live Grid Telemetry"
    >
      <div className="domain-section-head">
        <div className="domain-head-left">
          <span className="domain-tag is-telemetry">Telemetry</span>
          <span className="domain-section-title">Live Grid Readout</span>
        </div>
        <span
          className="chart-legend-pill"
          style={{ color: loadColor, borderColor: `${loadColor}55` }}
        >
          {totalAlerts > 0
            ? `${totalAlerts} ALERT${totalAlerts > 1 ? 'S' : ''}`
            : telemetry.loadCapacityPct >= THRESHOLD_ALERT_PCT
              ? 'HIGH LOAD ALERT'
              : telemetry.loadCapacityPct >= THRESHOLD_ELEVATED_PCT
                ? 'ELEVATED LOAD'
                : 'NOMINAL'}
        </span>
      </div>

      <div className="domain-section-body">
        {/* 3-KPI Tile Strip */}
        <div className="panel-kpi-grid">
          <div className="panel-kpi-card">
            <span className="kpi-label">Grid Frequency</span>
            <span className="kpi-value mono">{telemetry.frequencyHz.toFixed(2)} Hz</span>
            <span className={`kpi-sub ${freqOk ? 'is-ok' : 'is-warn'}`}>
              {freqDelta >= 0 ? '+' : ''}
              {freqDelta.toFixed(2)} vs 50 Hz
            </span>
          </div>
          <div className="panel-kpi-card">
            <span className="kpi-label">Active Generation</span>
            <span className="kpi-value mono">
              {(telemetry.totalGenerationMw / 1000).toFixed(2)} GW
            </span>
            <span className="kpi-sub">
              of {(telemetry.totalCapacityMw / 1000).toFixed(1)} GW rated
            </span>
          </div>
          <div className="panel-kpi-card">
            <span className="kpi-label">Est. Line Losses</span>
            <span className="kpi-value mono">{telemetry.totalLossesMw.toFixed(0)} MW</span>
            <span className="kpi-sub">{lossPct.toFixed(1)}% of output</span>
          </div>
        </div>

        {/* National Load Capacity Bar with 75% / 85% Threshold Ticks */}
        <div className="load-gauge-card">
          <div className="load-gauge-head">
            <span>System Load Capacity</span>
            <span className="mono" style={{ color: loadColor, fontWeight: 700 }}>
              {telemetry.loadCapacityPct}%
            </span>
          </div>
          <div className="threshold-bar-track" role="img" aria-label={`System load at ${telemetry.loadCapacityPct} percent`}>
            <div
              className="threshold-bar-fill"
              style={{ width: `${fillPct}%`, backgroundColor: loadColor }}
            />
            <span
              className="threshold-tick is-elevated"
              style={{ left: `${THRESHOLD_ELEVATED_PCT}%` }}
              title={`Elevated threshold (${THRESHOLD_ELEVATED_PCT}%)`}
            />
            <span
              className="threshold-tick is-alert"
              style={{ left: `${THRESHOLD_ALERT_PCT}%` }}
              title={`Alert threshold (${THRESHOLD_ALERT_PCT}%)`}
            />
          </div>
          <div className="threshold-scale-labels mono">
            <span>0%</span>
            <span className="lbl-elev">75% Warn</span>
            <span className="lbl-alert">85% Alert</span>
            <span>100%</span>
          </div>
        </div>

        {/* Per-Voltage-Tier Corridor Breakdown */}
        <div className="tier-breakdown-list">
          <div className="breakdown-title-row">
            <span>Avg. Corridor Loading by Tier</span>
            <span className="mono">Flow / Load</span>
          </div>
          {tierStats.map((t) => {
            const barColor = t.visible ? statusColor(t.avgLoad) : '#475569';
            const badgeColor = tierColor(t.kv);
            return (
              <div key={t.kv} className={`tier-bar-row ${t.visible ? '' : 'is-dimmed'}`}>
                <div className="tier-bar-top">
                  <span className="tier-bar-name">
                    <i className="tier-bar-dot" style={{ backgroundColor: badgeColor }} />
                    <strong>{t.label}</strong>
                    <span className="tier-count-tag">{t.count} lines</span>
                  </span>
                  <span className="tier-bar-val mono">
                    {Math.round(t.sumFlow).toLocaleString()} MW ·{' '}
                    <strong style={{ color: barColor }}>{t.avgLoad}%</strong>
                  </span>
                </div>
                <div className="tier-bar-track">
                  <div
                    className="tier-bar-fill"
                    style={{
                      width: `${Math.min(100, Math.max(3, t.avgLoad))}%`,
                      backgroundColor: barColor,
                    }}
                  />
                  <span
                    className="threshold-tick-mini"
                    style={{ left: `${THRESHOLD_ALERT_PCT}%` }}
                  />
                </div>
                {(t.alerts > 0 || t.elevated > 0 || !t.visible) && (
                  <div className="tier-bar-meta">
                    {!t.visible ? (
                      <span className="mini-pill is-muted">Layer hidden on map</span>
                    ) : (
                      <>
                        {t.alerts > 0 && (
                          <span className="mini-pill is-alert">
                            {t.alerts} alert (≥85%)
                          </span>
                        )}
                        {t.elevated > 0 && (
                          <span className="mini-pill is-elevated">
                            {t.elevated} elevated (75–84%)
                          </span>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/**
 * Enhanced 4-tier architecture flow diagram with clear plain-English subtitles,
 * node share percentages, MW capacity, and inter-tier corridor counts.
 */
export function TierArchitectureChart() {
  const tierMeta: Record<
    string,
    { subtitle: string; accent: string; bg: string }
  > = {
    generation: {
      subtitle: 'Hydro, Gas & Steam Plants',
      accent: '#f97316',
      bg: 'rgba(249, 115, 22, 0.12)',
    },
    'transmission-330': {
      subtitle: 'Extra-High Voltage Backbone',
      accent: '#f59e0b',
      bg: 'rgba(245, 158, 11, 0.11)',
    },
    'transmission-132': {
      subtitle: 'Regional Sub-Transmission Loops',
      accent: '#38bdf8',
      bg: 'rgba(56, 189, 248, 0.11)',
    },
    'distribution-33': {
      subtitle: 'DisCo Urban Injection Feeders',
      accent: '#94a3b8',
      bg: 'rgba(148, 163, 184, 0.11)',
    },
  };

  const connectorLabels = [
    `${NIGERIA_GRID_SCHEMA.stats.edgesByTransition['gen-evacuation']} evacuation corridors`,
    `${NIGERIA_GRID_SCHEMA.stats.edgesByTransition['step-down-132']} step-down ties`,
    `${NIGERIA_GRID_SCHEMA.stats.edgesByTransition['step-down-33']} injection feeders`,
  ];

  const totalNodes = Math.max(1, NIGERIA_GRID_SCHEMA.stats.totalNodes);

  return (
    <div className="schema-flow-wrap" role="img" aria-label="Nigerian National Grid 4-tier power-flow architecture">
      {NIGERIA_GRID_SCHEMA.tiers.map((tier, idx) => {
        const meta = tierMeta[tier.tier] ?? {
          subtitle: tier.nominalVoltage,
          accent: '#64748b',
          bg: 'rgba(100, 116, 139, 0.1)',
        };
        const sharePct = Math.round((tier.nodeCount / totalNodes) * 100);
        return (
          <div key={tier.tier} className="schema-flow-item">
            <div
              className="schema-tier-card"
              style={{
                background: meta.bg,
                borderLeftColor: meta.accent,
              }}
            >
              <div className="schema-tier-main">
                <div className="schema-tier-title-row">
                  <span className="schema-tier-title">{tier.shortLabel}</span>
                  <span className="schema-tier-kv mono">{tier.nominalVoltage}</span>
                </div>
                <div className="schema-tier-sub">{meta.subtitle}</div>
                <div className="schema-tier-bar">
                  <div
                    className="schema-tier-bar-fill"
                    style={{ width: `${sharePct}%`, backgroundColor: meta.accent }}
                  />
                </div>
              </div>
              <div className="schema-tier-metrics mono">
                <strong>
                  {tier.installedMw > 0
                    ? `${(tier.installedMw / 1000).toFixed(1)} GW`
                    : `${tier.nodeCount} nodes`}
                </strong>
                <span>
                  {tier.nodeCount} ({sharePct}%)
                </span>
              </div>
            </div>
            {idx < connectorLabels.length && (
              <div className="schema-flow-arrow">
                <span className="schema-arrow-line" />
                <span className="schema-arrow-label mono">↓ {connectorLabels[idx]}</span>
                <span className="schema-arrow-line" />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Horizontal proportional bar chart explaining every edge transition type
 * with plain-English labels, exact counts, and percentage shares.
 */
export function EdgeDistributionBars() {
  const totalEdges = Math.max(1, NIGERIA_GRID_SCHEMA.stats.totalEdges);
  const rows = [
    {
      key: 'gen-evacuation',
      label: 'Plant → Grid Evacuation',
      desc: 'Power leaving dams & gas stations',
      count: NIGERIA_GRID_SCHEMA.stats.edgesByTransition['gen-evacuation'],
      color: '#f97316',
    },
    {
      key: 'backbone-330',
      label: '330 kV Backbone Ties',
      desc: 'Bulk inter-regional trunk lines',
      count: NIGERIA_GRID_SCHEMA.stats.edgesByTransition['backbone-330'],
      color: '#f59e0b',
    },
    {
      key: 'step-down-132',
      label: '330 → 132 kV Step-Down',
      desc: 'Bulk supply into state rings',
      count: NIGERIA_GRID_SCHEMA.stats.edgesByTransition['step-down-132'],
      color: '#0ea5e9',
    },
    {
      key: 'sub-transmission-132',
      label: '132 kV Sub-Transmission',
      desc: 'City & industrial feeder corridors',
      count: NIGERIA_GRID_SCHEMA.stats.edgesByTransition['sub-transmission-132'],
      color: '#38bdf8',
    },
    {
      key: 'step-down-33',
      label: '132 → 33 kV Injection',
      desc: 'Local DisCo distribution links',
      count: NIGERIA_GRID_SCHEMA.stats.edgesByTransition['step-down-33'],
      color: '#94a3b8',
    },
  ];

  return (
    <div className="subsection-divider">
      <div className="chart-header-row">
        <span className="section-label" style={{ margin: 0 }}>
          Corridor Breakdown ({NIGERIA_GRID_SCHEMA.stats.totalEdges})
        </span>
        <span className="mono chart-meta-note">Share of total</span>
      </div>

      <div className="edge-bar-list">
        {rows.map((r) => {
          const pct = Math.round((r.count / totalEdges) * 100);
          return (
            <div key={r.key} className="edge-bar-row">
              <div className="edge-bar-head">
                <span className="edge-bar-label">{r.label}</span>
                <span className="edge-bar-val mono">
                  <strong>{r.count}</strong> ({pct}%)
                </span>
              </div>
              <div className="edge-bar-track">
                <div
                  className="edge-bar-fill"
                  style={{ width: `${Math.max(4, pct)}%`, backgroundColor: r.color }}
                />
              </div>
              <span className="edge-bar-desc">{r.desc}</span>
            </div>
          );
        })}
      </div>

      <div className="schema-summary-strip">
        <div>
          <span className="summary-label">Total Mapped Length</span>
          <strong className="mono">
            {NIGERIA_GRID_SCHEMA.stats.totalLineLengthKm.toLocaleString()} km
          </strong>
        </div>
        <div>
          <span className="summary-label">Orphan Edges</span>
          <strong className="mono" style={{ color: NIGERIA_GRID_SCHEMA.stats.orphanEdges.length === 0 ? '#10b981' : '#ef4444' }}>
            {NIGERIA_GRID_SCHEMA.stats.orphanEdges.length} (Valid)
          </strong>
        </div>
      </div>
    </div>
  );
}

export interface LinePhysicsGaugeChartProps {
  line: PowerLine;
  live: LineTelemetry;
  ratingMw: number;
  gridFrequencyHz: number;
  isSelected: boolean;
}

/**
 * Live worked-example physics visualization showing corridor thermal loading,
 * delivered power vs. I²R losses, efficiency %, and core electrical metrics.
 */
export function LinePhysicsGaugeChart({
  line,
  live,
  ratingMw,
  gridFrequencyHz,
  isSelected,
}: LinePhysicsGaugeChartProps) {
  const loadColor = statusColor(live.loadingPct);
  const deliveredMw = Math.max(0, live.flowMw - live.lossesMw);
  const efficiencyPct = live.flowMw > 0 ? (deliveredMw / live.flowMw) * 100 : 100;
  const deliveredShare = Math.min(100, Math.max(0, efficiencyPct));
  const lossShare = Math.max(0, 100 - deliveredShare);
  const cleanName = line.name.split(' 330kV')[0].split(' 132kV')[0];

  return (
    <div className="telemetry-subcard physics-card">
      <div className="chart-header-row">
        <span className="section-label" style={{ margin: 0 }}>
          Live Worked Example
        </span>
        <span className="mini-pill is-info">
          {isSelected ? 'Selected Line' : 'Default Backbone'}
        </span>
      </div>

      <div className="physics-line-title">
        <strong>{cleanName}</strong>
        <span className="mono" style={{ color: tierColor(line.voltageKv) }}>
          {line.voltageKv} kV · {ratingMw.toLocaleString()} MW rated
        </span>
      </div>

      {/* Thermal Loading Gauge */}
      <div className="load-gauge-card" style={{ marginTop: 8 }}>
        <div className="load-gauge-head">
          <span>Thermal Loading (P / Rating)</span>
          <span className="mono" style={{ color: loadColor, fontWeight: 700 }}>
            {live.loadingPct}% ({live.flowMw.toFixed(0)} MW)
          </span>
        </div>
        <div className="threshold-bar-track">
          <div
            className="threshold-bar-fill"
            style={{
              width: `${Math.min(100, Math.max(3, live.loadingPct))}%`,
              backgroundColor: loadColor,
            }}
          />
          <span
            className="threshold-tick is-elevated"
            style={{ left: `${THRESHOLD_ELEVATED_PCT}%` }}
          />
          <span
            className="threshold-tick is-alert"
            style={{ left: `${THRESHOLD_ALERT_PCT}%` }}
          />
        </div>
        <div className="threshold-scale-labels mono">
          <span>0%</span>
          <span className="lbl-elev">75% Warn</span>
          <span className="lbl-alert">85% Alert</span>
          <span>100%</span>
        </div>
      </div>

      {/* Delivered Power vs Line Losses Split Bar */}
      <div className="efficiency-block">
        <div className="load-gauge-head">
          <span>Power Delivery vs. Line Loss</span>
          <span className="mono" style={{ color: '#6ee7b7', fontWeight: 600 }}>
            {efficiencyPct.toFixed(1)}% efficient
          </span>
        </div>
        <div className="split-bar-track" role="img" aria-label={`${efficiencyPct.toFixed(1)} percent delivered, ${lossShare.toFixed(1)} percent lost`}>
          <div
            className="split-bar-delivered"
            style={{ width: `${deliveredShare}%` }}
          />
          <div
            className="split-bar-loss"
            style={{ width: `${Math.max(lossShare > 0 ? 2 : 0, lossShare)}%` }}
          />
        </div>
        <div className="split-bar-legend mono">
          <span>
            <i className="legend-dot is-del" /> Delivered: {deliveredMw.toFixed(1)} MW
          </span>
          <span>
            <i className="legend-dot is-loss" /> Loss: {live.lossesMw.toFixed(2)} MW
          </span>
        </div>
      </div>

      {/* Core Electrical Metrics Trio */}
      <div className="panel-kpi-grid" style={{ marginTop: 10 }}>
        <div className="panel-kpi-card">
          <span className="kpi-label">Line Voltage</span>
          <span className="kpi-value mono">{line.voltageKv} kV</span>
          <span className="kpi-sub">{line.circuits} circuit{line.circuits > 1 ? 's' : ''}</span>
        </div>
        <div className="panel-kpi-card">
          <span className="kpi-label">Line Current</span>
          <span className="kpi-value mono">{live.currentA.toLocaleString()} A</span>
          <span className="kpi-sub">P / (√3·V·0.92)</span>
        </div>
        <div className="panel-kpi-card">
          <span className="kpi-label">Frequency</span>
          <span className="kpi-value mono">{gridFrequencyHz.toFixed(2)} Hz</span>
          <span className="kpi-sub">Nominal 50 Hz</span>
        </div>
      </div>
    </div>
  );
}
