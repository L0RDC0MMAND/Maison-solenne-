import {
  THRESHOLD_ALERT_PCT,
  THRESHOLD_ELEVATED_PCT,
  type GridTelemetrySnapshot,
} from '../data/telemetryEngine';

export interface MapMetricsOverlayProps {
  telemetry: GridTelemetrySnapshot;
  isPlaying: boolean;
}

export function MapMetricsOverlay({
  telemetry,
  isPlaying,
}: MapMetricsOverlayProps) {
  const alertTotal = telemetry.warningStations + telemetry.warningLines;
  const elevatedTotal = telemetry.elevatedStations + telemetry.elevatedLines;
  const voltPct = Math.round((telemetry.avgBusVoltage330Kv / 330) * 1000) / 10;

  return (
    <section className="map-metrics-hud" aria-label="Live Grid Simulation Metrics">
      {/* Live Voltage & Frequency */}
      <div className="metric-block">
        <span className="metric-kicker">
          <i className={`tele-dot ${isPlaying ? 'is-live' : ''}`} />
          330 kV Bus Avg
        </span>
        <div className="metric-value-row">
          <span className="metric-val mono">{telemetry.avgBusVoltage330Kv.toFixed(1)} kV</span>
          <span className="metric-sub mono">({voltPct.toFixed(1)}%)</span>
        </div>
        <div className="metric-sub mono">Freq: {telemetry.frequencyHz.toFixed(2)} Hz</div>
      </div>

      <span className="metric-divider" />

      {/* Live Load Capacity */}
      <div className="metric-block metric-capacity">
        <div className="metric-kicker-row">
          <span className="metric-kicker">Load Capacity</span>
          <span className="metric-pct mono">{telemetry.loadCapacityPct}%</span>
        </div>
        <div className="metric-val-sm mono">
          {telemetry.totalGenerationMw.toLocaleString()} /{' '}
          {telemetry.totalCapacityMw.toLocaleString()} MW
        </div>
        <div className="metric-bar-track">
          <div
            className={`metric-bar-fill ${
              telemetry.loadCapacityPct >= THRESHOLD_ALERT_PCT
                ? 'is-alert'
                : telemetry.loadCapacityPct >= THRESHOLD_ELEVATED_PCT
                  ? 'is-elevated'
                  : ''
            }`}
            style={{ width: `${Math.min(100, telemetry.loadCapacityPct)}%` }}
          />
          <i
            className="threshold-tick"
            style={{ left: `${THRESHOLD_ELEVATED_PCT}%` }}
            title={`Elevated threshold (${THRESHOLD_ELEVATED_PCT}%)`}
          />
          <i
            className="threshold-tick is-alert-tick"
            style={{ left: `${THRESHOLD_ALERT_PCT}%` }}
            title={`Alert threshold (${THRESHOLD_ALERT_PCT}%)`}
          />
        </div>
      </div>

      <span className="metric-divider" />

      {/* Alert Threshold Legend & Live Counts */}
      <div className="metric-thresholds">
        <span className="threshold-chip is-normal">
          <i className="th-dot level-normal" />
          &lt;{THRESHOLD_ELEVATED_PCT}% Normal
        </span>
        <span className={`threshold-chip is-elevated ${elevatedTotal > 0 ? 'is-active' : ''}`}>
          <i className="th-dot level-elevated" />
          {THRESHOLD_ELEVATED_PCT}–84%: <strong className="mono">{elevatedTotal}</strong>
        </span>
        <span className={`threshold-chip is-alert ${alertTotal > 0 ? 'is-active' : ''}`}>
          <i className="th-dot level-alert" />
          ≥{THRESHOLD_ALERT_PCT}%: <strong className="mono">{alertTotal}</strong>
        </span>
      </div>
    </section>
  );
}
