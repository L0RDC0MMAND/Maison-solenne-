import {
  computeApparentMva,
  computeReactiveMvar,
  describeFrequencyNarrative,
  describeLoadNarrative,
  describeVoltageNarrative,
  estimateHomesPowered,
  type DetailMode,
} from '../data/detailMode';
import {
  THRESHOLD_ALERT_PCT,
  THRESHOLD_ELEVATED_PCT,
  getAlertLevel,
  type GridTelemetrySnapshot,
} from '../data/telemetryEngine';

export interface BottomMetricCardsProps {
  telemetry: GridTelemetrySnapshot;
  isPlaying: boolean;
  detailMode?: DetailMode;
}

/**
 * Dedicated summary metric cards displayed in the bottom panel for
 * high-readability scanning of live grid health and capacity.
 */
export function BottomMetricCards({
  telemetry,
  isPlaying,
  detailMode = 'beginner',
}: BottomMetricCardsProps) {
  const alertTotal = telemetry.warningStations + telemetry.warningLines;
  const elevatedTotal = telemetry.elevatedStations + telemetry.elevatedLines;
  const loadLevel = getAlertLevel(telemetry.loadCapacityPct);
  const loadColor =
    loadLevel === 'alert'
      ? '#ef4444'
      : loadLevel === 'elevated'
        ? '#fbbf24'
        : '#10b981';
  const voltPct = Math.round((telemetry.avgBusVoltage330Kv / 330) * 1000) / 10;
  const freqDelta = telemetry.frequencyHz - 50;
  const freqOk = Math.abs(freqDelta) <= 0.25;
  const alertColor =
    alertTotal > 0 ? '#ef4444' : elevatedTotal > 0 ? '#fbbf24' : '#10b981';

  const loadNarrative = describeLoadNarrative(telemetry.loadCapacityPct);
  const freqNarrative = describeFrequencyNarrative(telemetry.frequencyHz);
  const voltNarrative = describeVoltageNarrative(telemetry.avgBusVoltage330Kv, 330);
  const isTech = detailMode === 'technical';

  return (
    <section
      className="bottom-metric-cards"
      aria-label={isTech ? 'Unfiltered SCADA Telemetry Strip' : 'Live Grid Health Summary'}
    >
      {/* 1. Active Generation / Power Supply */}
      <article className="bottom-metric-card">
        <div className="bmc-head">
          <span className="bmc-label">
            <i className={`tele-dot ${isPlaying ? 'is-live' : ''}`} />
            {isTech ? 'Active Gen (P)' : 'Power Supply'}
          </span>
          <span className="bmc-badge mono">{isTech ? '0.92 PF' : 'LIVE'}</span>
        </div>
        <div className="bmc-value mono">
          {isTech
            ? `${telemetry.totalGenerationMw.toLocaleString()} MW`
            : estimateHomesPowered(telemetry.totalGenerationMw)}
        </div>
        <div className="bmc-sub mono">
          {isTech
            ? `${computeApparentMva(telemetry.totalGenerationMw).toFixed(0)} MVA · Q ${computeReactiveMvar(telemetry.totalGenerationMw).toFixed(0)} MVAr`
            : `${telemetry.totalGenerationMw.toLocaleString()} MW active`}
        </div>
      </article>

      {/* 2. Load Capacity / Grid Effort */}
      <article
        className={`bottom-metric-card is-${loadLevel}`}
        style={{ borderTopColor: loadColor }}
      >
        <div className="bmc-head">
          <span className="bmc-label">{isTech ? 'Thermal Load' : 'Grid Effort'}</span>
          <span className="bmc-badge mono" style={{ color: loadColor }}>
            {isTech
              ? loadLevel === 'alert'
                ? 'ALERT'
                : loadLevel === 'elevated'
                  ? 'ELEV'
                  : 'NOM'
              : loadLevel === 'alert'
                ? 'HOT'
                : loadLevel === 'elevated'
                  ? 'BUSY'
                  : 'OK'}
          </span>
        </div>
        <div className="bmc-value mono" style={{ color: loadColor }}>
          {isTech
            ? `${telemetry.loadCapacityPct}% · ${(telemetry.totalFlowMw / 1000).toFixed(1)}GW`
            : `${loadNarrative.label} (${telemetry.loadCapacityPct}%)`}
        </div>
        <div className="bmc-bar-track" aria-hidden="true">
          <div
            className="bmc-bar-fill"
            style={{
              width: `${Math.min(100, Math.max(3, telemetry.loadCapacityPct))}%`,
              backgroundColor: loadColor,
            }}
          />
          <span
            className="bmc-tick is-elev"
            style={{ left: `${THRESHOLD_ELEVATED_PCT}%` }}
          />
          <span
            className="bmc-tick is-alert"
            style={{ left: `${THRESHOLD_ALERT_PCT}%` }}
          />
        </div>
      </article>

      {/* 3. 330 kV Bus Average / Line Pressure */}
      <article className="bottom-metric-card">
        <div className="bmc-head">
          <span className="bmc-label">{isTech ? '330kV Bus (V)' : 'Line Pressure'}</span>
          <span className="bmc-badge mono">{isTech ? 'p.u.' : `${Math.round(voltPct)}%`}</span>
        </div>
        <div className="bmc-value mono">
          {isTech
            ? `${telemetry.avgBusVoltage330Kv.toFixed(1)} kV (${voltNarrative.pu.replace(' ', '')})`
            : `${voltNarrative.label} (${Math.round(voltPct)}%)`}
        </div>
        <div className="bmc-sub mono">
          {isTech ? `${voltNarrative.deltaKv} vs 330 kV` : voltNarrative.sub}
        </div>
      </article>

      {/* 4. Grid Frequency / Heartbeat */}
      <article className="bottom-metric-card">
        <div className="bmc-head">
          <span className="bmc-label">{isTech ? 'Sync Freq (f)' : 'Heartbeat'}</span>
          <span className="bmc-badge mono">Hz</span>
        </div>
        <div className="bmc-value mono">
          {isTech
            ? `${telemetry.frequencyHz.toFixed(2)} Hz (${freqNarrative.deltaMhz >= 0 ? '+' : ''}${freqNarrative.deltaMhz}mHz)`
            : freqNarrative.headline}
        </div>
        <div className={`bmc-sub mono ${freqOk ? 'is-ok' : 'is-warn'}`}>
          {isTech
            ? `${freqDelta >= 0 ? '+' : ''}${freqDelta.toFixed(2)} vs 50.00 Hz`
            : freqNarrative.sub}
        </div>
      </article>

      {/* 5. Active Alerts / Trouble Spots */}
      <article
        className={`bottom-metric-card ${alertTotal > 0 ? 'is-alert' : elevatedTotal > 0 ? 'is-elevated' : ''}`}
        style={{ borderTopColor: alertColor }}
      >
        <div className="bmc-head">
          <span className="bmc-label">{isTech ? 'Alarms / I²R' : 'Trouble Spots'}</span>
          <span className="bmc-badge mono" style={{ color: alertColor }}>
            ≥{THRESHOLD_ALERT_PCT}%
          </span>
        </div>
        <div className="bmc-value mono" style={{ color: alertColor }}>
          {isTech
            ? `${alertTotal} ALM · ${telemetry.totalLossesMw.toFixed(0)} MW loss`
            : alertTotal === 0 && elevatedTotal === 0
              ? 'All Clear'
              : alertTotal > 0
                ? `${alertTotal} Hot`
                : `${elevatedTotal} Busy`}
        </div>
        <div className="bmc-sub mono">
          {isTech ? `${elevatedTotal} WRN (75–84%)` : `${elevatedTotal} busy corridors`}
        </div>
      </article>
    </section>
  );
}
