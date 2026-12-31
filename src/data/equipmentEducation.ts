import type { SubstationNode } from './nigeriaGrid';
import type { StationTelemetry } from './telemetryEngine';

export type EquipmentKind =
  | 'tx'
  | 'bus'
  | 'ct'
  | 'cb'
  | 'ctl'
  | 'gen'
  | 'dam'
  | 'stack'
  | 'fence'
  | 'swg';

export interface SelectedEquipmentAsset {
  id: string;
  shortTag: string;
  label: string;
  detail: string;
  status: 'normal' | 'elevated' | 'alert';
  kind: EquipmentKind;
}

export interface EquipmentEducationProfile {
  kind: EquipmentKind;
  equipmentType: string;
  roleBadge: string;
  plainEnglish: string;
  howItWorks: string[];
  whyItMatters: string;
  safetyAndLimits: string;
  technicalFormula: string;
  technicalNote: string;
}

const PROFILES: Record<EquipmentKind, EquipmentEducationProfile> = {
  dam: {
    kind: 'dam',
    equipmentType: 'Concrete Dam & Spillway',
    roleBadge: 'HYDRAULIC HEAD',
    plainEnglish:
      'Holds back River Niger water to build elevation pressure (head) and channels controlled flow down penstock tunnels to the hydro turbines below.',
    howItWorks: [
      'Stores seasonal river inflow in an elevated reservoir to create gravitational potential energy.',
      'Intake gates regulate exact water flow rate (Q) feeding the turbine spiral casings.',
      'Spillway gates release excess wet-season floodwater safely without overtopping the wall.',
    ],
    whyItMatters:
      'Reservoir storage lets Nigerian hydro plants adjust output within seconds and cover sudden demand spikes or black-start dead corridors after a grid collapse.',
    safetyAndLimits:
      'Safe operation depends on reservoir elevation bounds between minimum operating level and maximum flood spillway level.',
    technicalFormula: 'P_hydro = η · ρ · g · Q · H',
    technicalNote:
      'ρ = 1,000 kg/m³, g = 9.81 m/s²; net power rises linearly with flow Q (m³/s) and effective head H (m).',
  },
  gen: {
    kind: 'gen',
    equipmentType: 'Hydroelectric Turbine & Generator',
    roleBadge: 'ROTATING GENCO',
    plainEnglish:
      'Converts pressurized water flow into spinning mechanical torque, turning a synchronous rotor that pushes 50 Hz AC electricity into the step-up yard.',
    howItWorks: [
      'Wicket gates open to spin submerged turbine blades connected directly to the generator shaft.',
      'A DC-excited rotor sweeps a magnetic field past stator coils, inducing 3-phase AC at ~16 kV.',
      'Governor controls automatically add or trim water torque to hold grid frequency at 50.00 Hz.',
    ],
    whyItMatters:
      'Hydro units carry heavy spinning inertia that resists sudden frequency drops and can energize dead 330 kV lines without needing external fuel or grid supply.',
    safetyAndLimits:
      'Turbine cavitation limits low-head operation; generator windings are protected by differential and overspeed relays.',
    technicalFormula: 'f = (N · P_poles) / 120',
    technicalNote:
      'Synchronous lockstep fixes rotor speed N to 50.00 Hz across every connected Nigerian generating plant.',
  },
  stack: {
    kind: 'stack',
    equipmentType: 'Gas / Steam Turbine Unit',
    roleBadge: 'THERMAL GENCO',
    plainEnglish:
      'Burns natural gas to spin high-speed turbines coupled to synchronous generators — forming the backbone of Nigeria’s continuous baseload electricity supply.',
    howItWorks: [
      'Combusted natural gas drives hot expanding gases through turbine blades (or boils steam in HRSG/boiler loops).',
      'The spinning shaft turns a 3-phase alternator producing bulk power at ~11–16 kV.',
      'Tall exhaust stacks safely vent combustion flue gases and disperse waste heat skyward.',
    ],
    whyItMatters:
      'Thermal plants generate the majority of Nigeria’s megawatts. Any gas pipeline disruption or unit trip immediately reduces national capacity and pulls grid frequency down.',
    safetyAndLimits:
      'Exhaust gas temperature, vibration monitors, and cooling water limits cap continuous megawatt output and ramp speed.',
    technicalFormula: 'η_th = P_elec / Q_fuel',
    technicalNote:
      'Open-cycle gas units run ~32–38% thermal efficiency; combined-cycle steam recovery boosts output past 50%.',
  },
  tx: {
    kind: 'tx',
    equipmentType: 'Power / Auto-Transformer',
    roleBadge: 'VOLTAGE CONVERTER',
    plainEnglish:
      'Uses coupled copper coils wrapped around a steel core to magnetically step voltage up for cross-country travel or down for safe regional and city delivery.',
    howItWorks: [
      'Alternating current in the primary winding creates a fluctuating magnetic flux inside the laminated iron core.',
      'That flux induces a proportionally higher or lower voltage in the secondary winding based on turns ratio.',
      'Radiator cooling fins circulate insulating mineral oil to pull heat away from windings and prevent insulation failure.',
    ],
    whyItMatters:
      'Without step-up transformers, cables would lose most of Nigeria’s generation to I²R heat; without step-down banks, 330 kV energy could never safely enter neighborhoods.',
    safetyAndLimits:
      'Oil temperature ceiling (~85 °C alarm / 95 °C trip), Buchholz gas relay protection, and tap-changer limits guard against overload.',
    technicalFormula: 'V₂ / V₁ = N₂ / N₁ = I₁ / I₂',
    technicalNote:
      'Apparent power S = √3 · V · I stays roughly conserved across the ideal magnetic link (neglecting core/copper losses).',
  },
  bus: {
    kind: 'bus',
    equipmentType: 'Twin Tubular Busbar (BUS A / B)',
    roleBadge: 'CENTRAL JUNCTION',
    plainEnglish:
      'Heavy rigid aluminium pipes acting as the substation’s main power rail — collecting incoming generation and distributing it cleanly to outgoing lines and transformers.',
    howItWorks: [
      'Incoming lines and generator step-up bays terminate onto Main (BUS A) or Reserve (BUS B) via isolator switches.',
      'A bus-coupler breaker links both rails so operators can transfer circuits during maintenance without dropping power.',
      'Thick hollow aluminium tubing handles thousands of amperes with low resistance and corona losses.',
    ],
    whyItMatters:
      'Dual Main & Reserve busbars keep Nigeria’s busiest hubs alive during bay inspections or single-busbar faults — preventing an entire region from going dark.',
    safetyAndLimits:
      'Busbar differential protection relays trip all connected breakers instantaneously if an internal bus fault occurs.',
    technicalFormula: 'P_loss = 3 · I² · R_bus',
    technicalNote:
      'Voltage deviation is tracked in per-unit (V_bus / V_nom), targeting 0.95–1.05 p.u. for healthy system voltage.',
  },
  ct: {
    kind: 'ct',
    equipmentType: 'CT / CVT Metering & Sensing Bay',
    roleBadge: 'SCADA SENSING',
    plainEnglish:
      'Precision instrument transformers that safely scale massive switchyard currents and kilovolts down into tiny readable signals for protection relays and control-room screens.',
    howItWorks: [
      'Current Transformers (CT) wrap around the main conductor to step thousands of amperes down to 1 A or 5 A.',
      'Capacitive Voltage Transformers (CVT) divide 330/132 kV down to a standard 110 V measurement signal.',
      'Protection relays and SCADA RTUs read those scaled signals continuously to detect faults and bill energy.',
    ],
    whyItMatters:
      'Operators cannot measure 330,000 volts directly with a meter. Accurate CT/CVT bays give Osogbo NCC real-time visibility and trigger fault trips within milliseconds.',
    safetyAndLimits:
      'Never open-circuit a live CT secondary winding — extreme induced voltage can destroy insulation and injure personnel.',
    technicalFormula: 'I_sec = I_pri / Ratio_CT',
    technicalNote:
      'Also provides carrier-wave coupling for high-voltage power-line protection communications between distant hubs.',
  },
  cb: {
    kind: 'cb',
    equipmentType: 'SF₆ Live-Tank Circuit Breaker',
    roleBadge: 'FAULT PROTECTION',
    plainEnglish:
      'A massive high-speed switch filled with pressurized sulfur hexafluoride (SF₆) gas that can snap open and extinguish a blinding electrical arc in a fraction of a second.',
    howItWorks: [
      'During normal flow, heavy internal copper contacts stay tightly closed inside the pressurized ceramic interrupter.',
      'When a relay detects a lightning strike or short-circuit, a spring mechanism blasts the contacts apart.',
      'Pressurized SF₆ gas absorbs free electrons and quenches the hot plasma arc at the next AC current zero-crossing.',
    ],
    whyItMatters:
      'Fast breakers isolate a single faulted line before the disturbance ripples across the entire national backbone — stopping local line faults from triggering nationwide collapses.',
    safetyAndLimits:
      'Monitored by SF₆ gas-density alarms; breakers must interrupt full fault current within ~40–60 milliseconds.',
    technicalFormula: 'I_fault = V_ph / Z_th',
    technicalNote:
      'Operated in tandem with visible air-break isolators used only when current is already zero for safe maintenance.',
  },
  swg: {
    kind: 'swg',
    equipmentType: '33/11 kV MV Switchgear Lineup',
    roleBadge: 'FEEDER CONTROL',
    plainEnglish:
      'Metal-enclosed indoor cabinets housing vacuum circuit breakers, meters, and protection relays that switch local 11 kV neighborhood feeders safely on and off.',
    howItWorks: [
      'Receives stepped-down 11 kV power from the outdoor distribution transformer bank via shielded cables.',
      'Splits supply across multiple outgoing street feeders, each protected by its own vacuum interrupter.',
      'Lets DisCo crews shed or restore individual feeders cleanly during faults or load management.',
    ],
    whyItMatters:
      'Every household feeder passes through switchgear like this — keeping it well maintained determines whether faults trip one street or an entire district.',
    safetyAndLimits:
      'Arc-flash interlocks prevent opening live MV compartments; vacuum bottles require minimal maintenance versus oil gear.',
    technicalFormula: 'I_feeder = P / (√3 · 11 kV · cos φ)',
    technicalNote:
      'At 11 kV, carrying just 10 MW requires ~570 A — roughly 30× more current than carrying 10 MW at 330 kV.',
  },
  ctl: {
    kind: 'ctl',
    equipmentType: 'Control & Relay Building (RTU)',
    roleBadge: 'SCADA BRAIN',
    plainEnglish:
      'The air-conditioned command house containing protection relay panels, backup DC batteries, and the Remote Terminal Unit (RTU) linking the station to Osogbo NCC.',
    howItWorks: [
      'Collects live voltage, current, megawatt, breaker-status, and oil-temperature readings from every outdoor bay.',
      'Houses microprocessor protection relays that issue instant trip signals when abnormalities exceed thresholds.',
      'Transmits real-time SCADA telemetry via microwave/fiber mast to the National Control Centre.',
    ],
    whyItMatters:
      'Backup DC battery banks keep relays and radio links powered even during total blackouts, allowing operators to safely diagnose faults and rebuild the grid.',
    safetyAndLimits:
      'Redundant 110 V DC chargers and HVAC temperature control are essential to avoid blind relay failure.',
    technicalFormula: 'Δf / f₀ ≈ −R · (ΔP / P_rated)',
    technicalNote:
      'NCC dispatchers rely on continuous RTU polls to coordinate spinning reserves and maintain 50.00 Hz stability.',
  },
  fence: {
    kind: 'fence',
    equipmentType: 'Perimeter Security & Ground Grid',
    roleBadge: 'SITE SAFETY',
    plainEnglish:
      'Grounded steel fencing and crushed gravel surface that protect the public and prevent dangerous step-voltage shocks near energized switchyard equipment.',
    howItWorks: [
      'Buried copper earthing grid ties every steel frame and fence post to a low-impedance ground plane.',
      'Insulating crushed stone adds high surface resistance underfoot during rare fault currents.',
    ],
    whyItMatters:
      'Maintains safe electrical clearances and physical security around lethal high-voltage equipment inside populated Nigerian cities.',
    safetyAndLimits:
      'Earthing resistance is tested periodically to keep touch and step potentials inside safe IEEE/IEC limits.',
    technicalFormula: 'V_step = I_g · R_ground',
    technicalNote:
      'High-resistivity gravel layers dramatically reduce current flow through personnel standing during a fault.',
  },
};

export function getEquipmentEducation(kind: EquipmentKind): EquipmentEducationProfile {
  return PROFILES[kind];
}

export function buildEquipmentSpecs(
  asset: SelectedEquipmentAsset,
  station: SubstationNode,
  live?: StationTelemetry | null
): Array<{ label: string; value: string }> {
  const busV = live?.busVoltageKv ?? station.busVoltageKv ?? station.voltageKv;
  const freq = live?.frequencyHz ?? station.frequencyHz ?? 50;
  const loadPct = live?.loadPct ?? null;

  switch (asset.kind) {
    case 'dam':
      return [
        { label: 'Plant Cap.', value: station.installedCapacityMw ? `${station.installedCapacityMw} MW` : '—' },
        { label: 'Energy Source', value: 'River headwater' },
      ];
    case 'gen':
    case 'stack': {
      const units = Math.max(1, station.generatorCount || 1);
      const perUnit = station.installedCapacityMw
        ? Math.round(station.installedCapacityMw / units)
        : null;
      return [
        { label: 'Unit Rating', value: perUnit ? `~${perUnit} MW` : '—' },
        { label: 'Sync Speed', value: `${freq.toFixed(2)} Hz` },
      ];
    }
    case 'tx': {
      const is330 = station.voltageKv >= 330;
      const is33 = station.category === 'distribution-33';
      const ratio = is330 ? '330 / 132 kV' : is33 ? '33 / 11 kV' : '132 / 33 kV';
      return [
        { label: 'Ratio', value: ratio },
        {
          label: 'Oil Temp',
          value: loadPct != null ? `${(42 + loadPct * 0.37).toFixed(1)} °C` : '≤ 85 °C rated',
        },
      ];
    }
    case 'bus':
      return [
        { label: 'Live Bus V', value: `${busV.toFixed(1)} kV` },
        { label: 'Per-Unit', value: `${(busV / station.voltageKv).toFixed(3)} p.u.` },
      ];
    case 'ct':
      return [
        { label: 'Primary Tier', value: `${station.voltageKv} kV AC` },
        { label: 'Output Signal', value: '1–5 A / 110 V' },
      ];
    case 'cb':
      return [
        { label: 'Arc Medium', value: 'Pressurized SF₆' },
        { label: 'Trip Time', value: '~40–60 ms' },
      ];
    case 'swg':
      return [
        { label: 'Feeder Voltage', value: '11 kV AC' },
        { label: 'Breaker Type', value: 'Vacuum VCB' },
      ];
    case 'ctl':
      return [
        { label: 'RTU Address', value: station.asdu || `RTU-${station.code.split('-')[0]}` },
        { label: 'Control Role', value: station.isScadaMaster ? 'NCC Master' : 'Substation RTU' },
      ];
    default:
      return [
        { label: 'Nominal Tier', value: `${station.voltageKv} kV` },
        { label: 'Operator', value: station.operator },
      ];
  }
}
