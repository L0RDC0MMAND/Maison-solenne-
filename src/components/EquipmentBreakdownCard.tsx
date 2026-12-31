import type { SubstationNode } from '../data/nigeriaGrid';
import type { StationTelemetry } from '../data/telemetryEngine';
import type { DetailMode } from '../data/detailMode';
import {
  buildEquipmentSpecs,
  getEquipmentEducation,
  type SelectedEquipmentAsset,
} from '../data/equipmentEducation';

export interface EquipmentBreakdownCardProps {
  asset: SelectedEquipmentAsset;
  station: SubstationNode;
  live?: StationTelemetry | null;
  detailMode: DetailMode;
  compact?: boolean;
  onDismiss: () => void;
}

/**
 * Detailed educational breakdown card opened in the Component Inspector
 * (and inside the expanded 3D modal) when a learner clicks any switchyard tag or machine.
 */
export function EquipmentBreakdownCard({
  asset,
  station,
  live,
  detailMode,
  compact = false,
  onDismiss,
}: EquipmentBreakdownCardProps) {
  const profile = getEquipmentEducation(asset.kind);
  const specs = buildEquipmentSpecs(asset, station, live);
  const isTech = detailMode === 'technical';

  return (
    <section
      id={compact ? 'modal-equipment-breakdown' : 'inspector-equipment-breakdown'}
      className={`equip-breakdown-card ${compact ? 'is-modal-card' : ''}`}
      aria-label={`${profile.equipmentType} educational breakdown`}
    >
      <div className="ebc-head">
        <div>
          <div className="ebc-eyebrow">
            <span className="domain-tag is-learning">Hardware</span>
            <span className="ebc-role-pill mono">{profile.roleBadge}</span>
            <span className="mono kv-pill" data-kv={station.voltageKv}>
              {asset.shortTag}
            </span>
          </div>
          <h3 className="ebc-title">{profile.equipmentType}</h3>
          <p className="ebc-sub">{asset.label} · {asset.detail}</p>
        </div>
        <button
          id={compact ? 'close-modal-breakdown-btn' : 'close-equipment-breakdown-btn'}
          type="button"
          className="icon-close-btn"
          aria-label="Close hardware breakdown"
          onClick={onDismiss}
        >
          ×
        </button>
      </div>

      <div className="ebc-specs-row">
        {specs.map((spec) => (
          <div key={spec.label} className="ebc-spec-box">
            <span>{spec.label}</span>
            <strong className="mono">{spec.value}</strong>
          </div>
        ))}
      </div>

      <p className="ebc-plain">{profile.plainEnglish}</p>

      <div>
        <span className="ebc-block-label" style={{ color: '#c7d2fe' }}>
          How It Works
        </span>
        <ol className="ebc-steps">
          {profile.howItWorks.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </div>

      <div className="ebc-block">
        <span className="ebc-block-label">Why It Matters on Nigeria’s Grid</span>
        {profile.whyItMatters}
      </div>

      <div className="ebc-block is-safety">
        <span className="ebc-block-label">Protection &amp; Limits</span>
        {profile.safetyAndLimits}
      </div>

      {isTech && (
        <div className="ebc-formula mono">
          <strong>{profile.technicalFormula}</strong>
          <span>{profile.technicalNote}</span>
        </div>
      )}
    </section>
  );
}
