import {
  computeApparentMva,
  computeReactiveMvar,
  describeFrequencyNarrative,
  describeLoadNarrative,
  estimateHomesPowered,
  type DetailMode,
} from '../data/detailMode';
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
  detailMode?: DetailMode;
}

/**
 * Live national load gauge, KPI readout tiles, and per-voltage-tier
 * loading breakdown bars adapted to Beginner or Technical detail modes.
 */
export function GridLoadBreakdownChart({
  telemetry,
  visibleVoltages,
  detailMode = 'beginner',
}: GridLoadBreakdownChartProps) {
  const isTech = detailMode === 'technical';
  const loadPct = Math.max(0, Math.min(115, telemetry.loadCapacityPct));
  const fillPct = Math.min(100, loadPct);
  const loadColor = statusColor(telemetry.loadCapacityPct);
  const lossPct =
    telemetry.totalGenerationMw > 0
      ? (telemetry.totalLossesMw / telemetry.totalGenerationMw) * 100
      : 0;
  const freqNarrative = describeFrequencyNarrative(telemetry.frequencyHz);
  const loadNarrative = describeLoadNarrative(telemetry.loadCapacityPct);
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
      label: isTech
        ? kv === 330
          ? '330 kV EHV Backbone'
          : kv === 132
            ? '132 kV HV Sub-Trans'
            : '33 kV MV Feeders'
        : kv === 330
          ? '330 kV Superhighways'
          : kv === 132
            ? '132 kV Regional Branches'
            : '33 kV Local Feeders',
      count: lines.length,
      avgLoad,
      sumFlow,
      alerts,
      elevated,
      visible: visibleVoltages[kv],
    };
  });

  const totalAlerts = telemetry.warningStations + telemetry.warningLines;
  const totalElevated = telemetry.elevatedStations + telemetry.elevatedLines;

  return (
    <section
      className="domain-section is-telemetry chart-block"
      aria-label={isTech ? 'Unfiltered SCADA Readout' : 'Grid Health Summary'}
    >
      <div className="domain-section-head">
        <div className="domain-head-left">
          <span className="domain-tag is-telemetry">{isTech ? 'Telemetry' : 'Summary'}</span>
          <span className="domain-section-title">
            {isTech ? 'Unfiltered SCADA Readout' : 'Grid Health Summary'}
          </span>
        </div>
        <span
          className="chart-legend-pill"
          style={{ color: loadColor, borderColor: `${loadColor}55` }}
        >
          {isTech
            ? totalAlerts > 0
              ? `${totalAlerts} ALERT${totalAlerts > 1 ? 'S' : ''}`
              : telemetry.loadCapacityPct >= THRESHOLD_ALERT_PCT
                ? 'HIGH LOAD ALERT'
                : telemetry.loadCapacityPct >= THRESHOLD_ELEVATED_PCT
                  ? 'ELEVATED LOAD'
                  : 'NOMINAL'
            : loadNarrative.label.toUpperCase()}
        </span>
      </div>

      <div className="domain-section-body">
        {/* Beginner: 3 Narrative KPI Tiles | Technical: 6 Unfiltered Engineering Tiles */}
        {!isTech ? (
          <div className="panel-kpi-grid">
            <div className="panel-kpi-card">
              <span className="kpi-label">Homes Powered</span>
              <span className="kpi-value mono">
                {estimateHomesPowered(telemetry.totalGenerationMw)}
              </span>
              <span className="kpi-sub">Active national supply</span>
            </div>
            <div className="panel-kpi-card">
              <span className="kpi-label">Grid Heartbeat</span>
              <span className="kpi-value mono">{freqNarrative.headline}</span>
              <span className={`kpi-sub ${freqOk ? 'is-ok' : 'is-warn'}`}>
                {freqNarrative.sub}
              </span>
            </div>
            <div className="panel-kpi-card">
              <span className="kpi-label">Wire Heat Loss</span>
              <span className="kpi-value mono">{lossPct.toFixed(1)}%</span>
              <span className="kpi-sub">Lost warming long cables</span>
            </div>
          </div>
        ) : (
          <div className="panel-kpi-grid is-tech-6">
            <div className="panel-kpi-card">
              <span className="kpi-label">Sync Freq (f)</span>
              <span className="kpi-value mono">{telemetry.frequencyHz.toFixed(2)} Hz</span>
              <span className={`kpi-sub ${freqOk ? 'is-ok' : 'is-warn'}`}>
                Δf {freqNarrative.deltaMhz >= 0 ? '+' : ''}
                {freqNarrative.deltaMhz} mHz
              </span>
            </div>
            <div className="panel-kpi-card">
              <span className="kpi-label">Active Gen (P)</span>
              <span className="kpi-value mono">
                {(telemetry.totalGenerationMw / 1000).toFixed(2)} GW
              </span>
              <span className="kpi-sub">
                of {(telemetry.totalCapacityMw / 1000).toFixed(1)} GW inst.
              </span>
            </div>
            <div className="panel-kpi-card">
              <span className="kpi-label">Apparent / Q</span>
              <span className="kpi-value mono">
                {(computeApparentMva(telemetry.totalGenerationMw) / 1000).toFixed(2)} GVA
              </span>
              <span className="kpi-sub">
                Q {(computeReactiveMvar(telemetry.totalGenerationMw) / 1000).toFixed(2)} GVAr
              </span>
            </div>
            <div className="panel-kpi-card">
              <span className="kpi-label">330kV Bus (V)</span>
              <span className="kpi-value mono">{telemetry.avgBusVoltage330Kv.toFixed(1)} kV</span>
              <span className="kpi-sub">
                {(telemetry.avgBusVoltage330Kv / 330).toFixed(3)} p.u.
              </span>
            </div>
            <div className="panel-kpi-card">
              <span className="kpi-label">Σ I²R Losses</span>
              <span className="kpi-value mono">{telemetry.totalLossesMw.toFixed(1)} MW</span>
              <span className="kpi-sub">{lossPct.toFixed(2)}% thermal loss</span>
            </div>
            <div className="panel-kpi-card">
              <span className="kpi-label">SCADA Alarms</span>
              <span className="kpi-value mono" style={{ color: totalAlerts > 0 ? '#fca5a5' : '#6ee7b7' }}>
                {totalAlerts} ALM
              </span>
              <span className="kpi-sub">{totalElevated} WRN (75–84%)</span>
            </div>
          </div>
        )}

        {/* National Load Capacity Bar with 75% / 85% Threshold Ticks */}
        <div className="load-gauge-card">
          <div className="load-gauge-head">
            <span>{isTech ? 'System Thermal Capacity (ΣP / Cap)' : 'How Hard the Grid Is Working'}</span>
            <span className="mono" style={{ color: loadColor, fontWeight: 700 }}>
              {isTech
                ? `${telemetry.loadCapacityPct}% · Σ|P| ${Math.round(telemetry.totalFlowMw).toLocaleString()} MW`
                : `${loadNarrative.label} · ${telemetry.loadCapacityPct}%`}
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
            {isTech ? (
              <>
                <span>0%</span>
                <span className="lbl-elev">75% Warn</span>
                <span className="lbl-alert">85% Alert</span>
                <span>100%</span>
              </>
            ) : (
              <>
                <span>0% Easy</span>
                <span className="lbl-elev">75% Busy</span>
                <span className="lbl-alert">85% Hot</span>
                <span>100% Max</span>
              </>
            )}
          </div>
        </div>

        {/* Per-Voltage-Tier Corridor Breakdown */}
        <div className="tier-breakdown-list">
          <div className="breakdown-title-row">
            <span>{isTech ? 'Avg. Corridor Loading by Tier' : 'Power Highways by Voltage'}</span>
            <span className="mono">{isTech ? 'MW / MVAr / %' : 'Homes / Effort'}</span>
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
                    {isTech ? (
                      <>
                        {Math.round(t.sumFlow).toLocaleString()} MW ·{' '}
                        {computeReactiveMvar(t.sumFlow).toFixed(0)} MVAr ·{' '}
                        <strong style={{ color: barColor }}>{t.avgLoad}%</strong>
                      </>
                    ) : (
                      <>
                        {estimateHomesPowered(t.sumFlow)} ·{' '}
                        <strong style={{ color: barColor }}>
                          {describeLoadNarrative(t.avgLoad).label} ({t.avgLoad}%)
                        </strong>
                      </>
                    )}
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
                            {isTech ? `${t.alerts} alert (≥85%)` : `${t.alerts} strained line${t.alerts > 1 ? 's' : ''}`}
                          </span>
                        )}
                        {t.elevated > 0 && (
                          <span className="mini-pill is-elevated">
                            {isTech ? `${t.elevated} elevated (75–84%)` : `${t.elevated} busy line${t.elevated > 1 ? 's' : ''}`}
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

export interface TierArchitectureChartProps {
  detailMode?: DetailMode;
}

/**
 * Enhanced 4-tier architecture flow diagram with clear subtitles adapted
 * to Beginner or Technical detail modes.
 */
export function TierArchitectureChart({ detailMode = 'beginner' }: TierArchitectureChartProps) {
  const isTech = detailMode === 'technical';
  const tierMeta: Record<
    string,
    { subtitle: string; accent: string; bg: string }
  > = isTech
    ? {
        generation: {
          subtitle: '11–16 kV Gen → GSU Step-Up; synchronous 50 Hz',
          accent: '#f97316',
          bg: 'rgba(249, 115, 22, 0.12)',
        },
        'transmission-330': {
          subtitle: 'EHV ACSR Backbone · SIL ~380 MW/cct',
          accent: '#f59e0b',
          bg: 'rgba(245, 158, 11, 0.11)',
        },
        'transmission-132': {
          subtitle: 'HV Auto-Tx Step-Down · Regional Loops',
          accent: '#38bdf8',
          bg: 'rgba(56, 189, 248, 0.11)',
        },
        'distribution-33': {
          subtitle: 'MV 33/11 kV DisCo Primary Feeders',
          accent: '#94a3b8',
          bg: 'rgba(148, 163, 184, 0.11)',
        },
      }
    : {
        generation: {
          subtitle: 'Power stations making electricity',
          accent: '#f97316',
          bg: 'rgba(249, 115, 22, 0.12)',
        },
        'transmission-330': {
          subtitle: 'National long-distance power highways',
          accent: '#f59e0b',
          bg: 'rgba(245, 158, 11, 0.11)',
        },
        'transmission-132': {
          subtitle: 'Regional power branches serving cities',
          accent: '#38bdf8',
          bg: 'rgba(56, 189, 248, 0.11)',
        },
        'distribution-33': {
          subtitle: 'Local neighborhood feeders toward homes',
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
                    ? isTech
                      ? `${(tier.installedMw / 1000).toFixed(1)} GW`
                      : estimateHomesPowered(tier.installedMw)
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

export interface EdgeDistributionBarsProps {
  detailMode?: DetailMode;
}

/**
 * Horizontal proportional bar chart explaining every edge transition type
 * with plain-English or technical transformation labels.
 */
export function EdgeDistributionBars({ detailMode = 'beginner' }: EdgeDistributionBarsProps) {
  const isTech = detailMode === 'technical';
  const totalEdges = Math.max(1, NIGERIA_GRID_SCHEMA.stats.totalEdges);
  const rows = [
    {
      key: 'gen-evacuation',
      label: isTech ? 'GSU Step-Up Evacuation' : 'Plant → Grid Evacuation',
      desc: isTech
        ? '11–16 kV generator bus → 330/132 kV switchyard'
        : 'Power leaving dams & gas stations',
      count: NIGERIA_GRID_SCHEMA.stats.edgesByTransition['gen-evacuation'],
      color: '#f97316',
    },
    {
      key: 'backbone-330',
      label: isTech ? '330 kV EHV Inter-Bus Ties' : '330 kV Backbone Ties',
      desc: isTech
        ? 'Twin-bundle ACSR trunk lines w/ distance relays'
        : 'Bulk inter-regional trunk lines',
      count: NIGERIA_GRID_SCHEMA.stats.edgesByTransition['backbone-330'],
      color: '#f59e0b',
    },
    {
      key: 'step-down-132',
      label: isTech ? '330/132 kV Auto-Tx Ties' : '330 → 132 kV Step-Down',
      desc: isTech
        ? '150 MVA OLTC auto-transformer coupling bays'
        : 'Bulk supply into state rings',
      count: NIGERIA_GRID_SCHEMA.stats.edgesByTransition['step-down-132'],
      color: '#0ea5e9',
    },
    {
      key: 'sub-transmission-132',
      label: isTech ? '132 kV HV Sub-Trans' : '132 kV Sub-Transmission',
      desc: isTech
        ? 'Single/double circuit overhead urban rings'
        : 'City & industrial feeder corridors',
      count: NIGERIA_GRID_SCHEMA.stats.edgesByTransition['sub-transmission-132'],
      color: '#38bdf8',
    },
    {
      key: 'step-down-33',
      label: isTech ? '132/33 kV MV Injection' : '132 → 33 kV Injection',
      desc: isTech
        ? '60 MVA power Tx → DisCo 33/11 kV feeder bus'
        : 'Local DisCo distribution links',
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
  detailMode?: DetailMode;
}

/**
 * Live worked-example physics visualization showing plain-English household
 * delivery in Beginner mode or unfiltered 3-phase telemetry in Technical mode.
 */
export function LinePhysicsGaugeChart({
  line,
  live,
  ratingMw,
  gridFrequencyHz,
  isSelected,
  detailMode = 'beginner',
}: LinePhysicsGaugeChartProps) {
  const isTech = detailMode === 'technical';
  const loadColor = statusColor(live.loadingPct);
  const deliveredMw = Math.max(0, live.flowMw - live.lossesMw);
  const efficiencyPct = live.flowMw > 0 ? (deliveredMw / live.flowMw) * 100 : 100;
  const deliveredShare = Math.min(100, Math.max(0, efficiencyPct));
  const lossShare = Math.max(0, 100 - deliveredShare);
  const cleanName = line.name.split(' 330kV')[0].split(' 132kV')[0];
  const apparentMva = computeApparentMva(live.flowMw);
  const reactiveMvar = computeReactiveMvar(live.flowMw);
  const kwPerKm = line.lengthKm && line.lengthKm > 0 ? (live.lossesMw * 1000) / line.lengthKm : null;

  return (
    <div className="telemetry-subcard physics-card">
      <div className="chart-header-row">
        <span className="section-label" style={{ margin: 0 }}>
          {isTech ? 'Unfiltered 3-Phase Corridor Telemetry' : 'Real Line Example (Plain View)'}
        </span>
        <span className="mini-pill is-info">
          {isSelected ? 'Selected Line' : 'Default Backbone'}
        </span>
      </div>

      <div className="physics-line-title">
        <strong>{cleanName}</strong>
        <span className="mono" style={{ color: tierColor(line.voltageKv) }}>
          {isTech
            ? `${line.voltageKv} kV · ${ratingMw.toLocaleString()} MW thermal · ${line.conductor || 'ACSR'}`
            : `${line.voltageKv} kV power highway · supplies ${estimateHomesPowered(deliveredMw)}`}
        </span>
      </div>

      {/* Thermal Loading Gauge */}
      <div className="load-gauge-card" style={{ marginTop: 8 }}>
        <div className="load-gauge-head">
          <span>{isTech ? 'Thermal Loading (P / SIL_thermal)' : 'Cable Effort'}</span>
          <span className="mono" style={{ color: loadColor, fontWeight: 700 }}>
            {isTech
              ? `${live.loadingPct}% (${live.flowMw.toFixed(1)} MW)`
              : `${describeLoadNarrative(live.loadingPct).label} · ${live.loadingPct}%`}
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
          {isTech ? (
            <>
              <span>0%</span>
              <span className="lbl-elev">75% Warn</span>
              <span className="lbl-alert">85% Alert</span>
              <span>100%</span>
            </>
          ) : (
            <>
              <span>0% Easy</span>
              <span className="lbl-elev">75% Busy</span>
              <span className="lbl-alert">85% Hot</span>
              <span>100% Max</span>
            </>
          )}
        </div>
      </div>

      {/* Delivered Power vs Line Losses Split Bar */}
      <div className="efficiency-block">
        <div className="load-gauge-head">
          <span>{isTech ? 'Active Power Delivery vs. I²R Loss' : 'Useful Power vs. Heat Lost'}</span>
          <span className="mono" style={{ color: '#6ee7b7', fontWeight: 600 }}>
            {efficiencyPct.toFixed(1)}% {isTech ? 'eff.' : 'reaches destination'}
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
            <i className="legend-dot is-del" />{' '}
            {isTech
              ? `Delivered: ${deliveredMw.toFixed(1)} MW`
              : `Useful: ${estimateHomesPowered(deliveredMw)}`}
          </span>
          <span>
            <i className="legend-dot is-loss" />{' '}
            {isTech
              ? `I²R Loss: ${live.lossesMw.toFixed(2)} MW`
              : `Heat lost: ${lossShare.toFixed(1)}%`}
          </span>
        </div>
      </div>

      {/* Core Electrical Metrics */}
      {!isTech ? (
        <div className="panel-kpi-grid" style={{ marginTop: 10 }}>
          <div className="panel-kpi-card">
            <span className="kpi-label">Homes Supplied</span>
            <span className="kpi-value mono">{estimateHomesPowered(deliveredMw)}</span>
            <span className="kpi-sub">Along this line</span>
          </div>
          <div className="panel-kpi-card">
            <span className="kpi-label">Highway Level</span>
            <span className="kpi-value mono">{line.voltageKv} kV</span>
            <span className="kpi-sub">
              {line.circuits > 1 ? 'Twin parallel lines' : 'Single line'}
            </span>
          </div>
          <div className="panel-kpi-card">
            <span className="kpi-label">Heartbeat</span>
            <span className="kpi-value mono">{describeFrequencyNarrative(gridFrequencyHz).headline}</span>
            <span className="kpi-sub">Synchronized nationwide</span>
          </div>
        </div>
      ) : (
        <div className="panel-kpi-grid is-tech-6" style={{ marginTop: 10 }}>
          <div className="panel-kpi-card">
            <span className="kpi-label">Line Voltage V_LL</span>
            <span className="kpi-value mono">{line.voltageKv} kV</span>
            <span className="kpi-sub">{line.circuits} cct</span>
          </div>
          <div className="panel-kpi-card">
            <span className="kpi-label">RMS Current I_L</span>
            <span className="kpi-value mono">{live.currentA.toLocaleString()} A</span>
            <span className="kpi-sub">P / (√3·V·0.92)</span>
          </div>
          <div className="panel-kpi-card">
            <span className="kpi-label">Apparent S (MVA)</span>
            <span className="kpi-value mono">{apparentMva.toFixed(1)} MVA</span>
            <span className="kpi-sub">cos φ = 0.92 lag</span>
          </div>
          <div className="panel-kpi-card">
            <span className="kpi-label">Reactive Q (MVAr)</span>
            <span className="kpi-value mono">{reactiveMvar.toFixed(1)} MVAr</span>
            <span className="kpi-sub">tan φ = 0.426</span>
          </div>
          <div className="panel-kpi-card">
            <span className="kpi-label">Specific I²R Loss</span>
            <span className="kpi-value mono">
              {kwPerKm != null ? `${kwPerKm.toFixed(1)} kW/km` : `${live.lossesMw.toFixed(2)} MW`}
            </span>
            <span className="kpi-sub">
              {line.lengthKm != null ? `${line.lengthKm} km span` : 'Total loss'}
            </span>
          </div>
          <div className="panel-kpi-card">
            <span className="kpi-label">Sync Freq (Hz)</span>
            <span className="kpi-value mono">{gridFrequencyHz.toFixed(2)} Hz</span>
            <span className="kpi-sub">f₀ = 50.00 Hz</span>
          </div>
        </div>
      )}
    </div>
  );
}
