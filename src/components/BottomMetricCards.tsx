import {
  THRESHOLD_ALERT_PCT,
  THRESHOLD_ELEVATED_PCT,
  getAlertLevel,
  type GridTelemetrySnapshot,
} from '../data/telemetryEngine';

export interface BottomMetricCardsProps {
  telemetry: GridTelemetrySnapshot;
  isPlaying: boolean;
}

/**
 * Dedicated summary metric cards displayed in the bottom panel for
 * high-readability scanning of live grid health and capacity.
 */
export function BottomMetricCards({ telemetry, isPlaying }: BottomMetricCardsProps) {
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

  return (
    <section
      className="bottom-metric-cards"
      aria-label="Live Grid Summary Metric Cards"
    >
      {/* 1. Active Generation */}
      <article className="bottom-metric-card">
        <div className="bmc-head">
          <span className="bmc-label">
            <i className={`tele-dot ${isPlaying ? 'is-live' : ''}`} />
            Generation
          </span>
          <span className="bmc-badge mono">MW</span>
        </div>
        <div className="bmc-value mono">
          {telemetry.totalGenerationMw.toLocaleString()}
        </div>
        <div className="bmc-sub mono">
          of {telemetry.totalCapacityMw.toLocaleString()} MW rated
        </div>
      </article>

      {/* 2. Load Capacity + mini threshold bar */}
      <article
        className={`bottom-metric-card is-${loadLevel}`}
        style={{ borderTopColor: loadColor }}
      >
        <div className="bmc-head">
          <span className="bmc-label">Load Capacity</span>
          <span className="bmc-badge mono" style={{ color: loadColor }}>
            {loadLevel === 'alert'
              ? 'ALERT'
              : loadLevel === 'elevated'
                ? 'ELEV'
                : 'OK'}
          </span>
        </div>
        <div className="bmc-value mono" style={{ color: loadColor }}>
          {telemetry.loadCapacityPct}%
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

      {/* 3. 330 kV Bus Average */}
      <article className="bottom-metric-card">
        <div className="bmc-head">
          <span className="bmc-label">330 kV Bus Avg</span>
          <span className="bmc-badge mono">kV</span>
        </div>
        <div className="bmc-value mono">
          {telemetry.avgBusVoltage330Kv.toFixed(1)} kV
        </div>
        <div className="bmc-sub mono">{voltPct.toFixed(1)}% of nominal</div>
      </article>

      {/* 4. Grid Frequency */}
      <article className="bottom-metric-card">
        <div className="bmc-head">
          <span className="bmc-label">Frequency</span>
          <span className="bmc-badge mono">Hz</span>
        </div>
        <div className="bmc-value mono">
          {telemetry.frequencyHz.toFixed(2)} Hz
        </div>
        <div className={`bmc-sub mono ${freqOk ? 'is-ok' : 'is-warn'}`}>
          {freqDelta >= 0 ? '+' : ''}
          {freqDelta.toFixed(2)} vs 50.00 Hz
        </div>
      </article>

      {/* 5. Active Alerts & Elevated */}
      <article
        className={`bottom-metric-card ${alertTotal > 0 ? 'is-alert' : elevatedTotal > 0 ? 'is-elevated' : ''}`}
        style={{ borderTopColor: alertColor }}
      >
        <div className="bmc-head">
          <span className="bmc-label">Grid Alerts</span>
          <span className="bmc-badge mono" style={{ color: alertColor }}>
            ≥{THRESHOLD_ALERT_PCT}%
          </span>
        </div>
        <div className="bmc-value mono" style={{ color: alertColor }}>
          {alertTotal}
        </div>
        <div className="bmc-sub mono">
          {elevatedTotal} elevated (75–84%)
        </div>
      </article>
    </section>
  );
}
