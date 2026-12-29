import type { VoltageKv } from './nigeriaGrid';
import type { TelemetryScenario } from './telemetryEngine';
import type { AnnotationMode } from '../components/SubstationModel';
import type { DrawerTab } from '../components/EducationDrawer';

export interface GridLesson {
  id: string;
  chapter: number;
  chapterTitle: string;
  indexInChapter: number;
  scaleLabel: string;
  title: string;
  shortTitle: string;
  summary: string;
  tryPrompt: string;
  keyTakeaway: string;
  visibleVoltages: Record<VoltageKv, boolean>;
  showDiscos: boolean;
  showTowers: boolean;
  showPulses: boolean;
  annotationMode: AnnotationMode;
  scenario?: TelemetryScenario;
  preferredTab?: DrawerTab;
  focusStationId?: string;
  highlightLineId?: string;
  mathTitle: string;
  mathFormula: string;
  mathExplanation: string;
}

export interface GridChapter {
  id: number;
  title: string;
  shortTitle: string;
  scale: string;
  count: number;
}

export const GRID_CHAPTERS: GridChapter[] = [
  { id: 1, title: 'National Grid', shortTitle: 'National', scale: 'Macro', count: 3 },
  { id: 2, title: 'Regions & Flow', shortTitle: 'Regions', scale: 'Regional', count: 3 },
  { id: 3, title: 'Transmission Lines', shortTitle: 'Corridors', scale: 'Point-to-Point', count: 3 },
  { id: 4, title: 'Individual Substations', shortTitle: 'Substations', scale: 'Facility', count: 4 },
];

export const GRID_LESSONS: GridLesson[] = [
  // ================= CHAPTER 1: NATIONAL GRID (MACRO) =================
  {
    id: 'full-grid',
    chapter: 1,
    chapterTitle: 'National Grid',
    indexInChapter: 1,
    scaleLabel: 'Module 1.1 · National Scale',
    title: 'Overview of the grid',
    shortTitle: 'Full grid map',
    summary:
      'Electricity reaches a Nigerian home through a single connected machine: generation stations push power up to 330 kV, transmission corridors move it across regions, and step-down substations deliver 132 kV and 33/11 kV to DisCos.',
    tryPrompt:
      'Start by toggling the 330 kV, 132 kV, and 33 kV switches to see how the three voltage layers stack together across the country.',
    keyTakeaway:
      '76 substations and 85 corridors stay synchronized at 50.00 Hz — generation must match demand plus losses every single instant.',
    visibleVoltages: { 330: true, 132: true, 33: true },
    showDiscos: true,
    showTowers: true,
    showPulses: true,
    annotationMode: 'key',
    scenario: 'normal',
    preferredTab: 'overview',
    mathTitle: 'System Power Balance',
    mathFormula: 'Σ P_gen = Σ P_load + Σ P_loss',
    mathExplanation:
      'When demand plus losses exceed generation, grid frequency dips below 50.00 Hz and spinning reserves or relays respond.',
  },
  {
    id: 'four-tier-schema',
    chapter: 1,
    chapterTitle: 'National Grid',
    indexInChapter: 2,
    scaleLabel: 'Module 1.2 · Architecture',
    title: 'The four-tier schema',
    shortTitle: '4-tier schema',
    summary:
      'Every facility belongs to one of four ordered tiers: 13 Generation Stations (GenCos) feed 22 hubs at 330 kV, which step down to 26 regional 132 kV substations, and finally 15 DisCo 33/11 kV injection substations.',
    tryPrompt:
      'Inspect the SVG architecture diagram on the Circuit tab to see how all 85 corridors connect with zero orphan edges.',
    keyTakeaway:
      'A clean four-tier hierarchy lets engineers isolate faults, meter losses, and step voltage down safely near cities.',
    visibleVoltages: { 330: true, 132: true, 33: true },
    showDiscos: false,
    showTowers: false,
    showPulses: true,
    annotationMode: '330',
    scenario: 'normal',
    preferredTab: 'circuit',
    mathTitle: 'Transformer Step Ratio',
    mathFormula: 'V_2 / V_1 = N_2 / N_1',
    mathExplanation:
      'Power steps up from ~11–24 kV at generators to 330 kV, then steps down through 132 kV and 33/11 kV to street level.',
  },
  {
    id: 'backbone-330',
    chapter: 1,
    chapterTitle: 'National Grid',
    indexInChapter: 3,
    scaleLabel: 'Module 1.3 · Super-Grid',
    title: 'The 330 kV backbone',
    shortTitle: '330 kV spine',
    summary:
      'The terracotta 330 kV super-grid links southern gas plants and northern hydro dams across hundreds of kilometres. Carrying bulk power at ultra-high voltage cuts current and dramatically lowers wasted heat.',
    tryPrompt:
      'Watch the gold pulses travel along the 330 kV corridors with lower layers switched off to appreciate the national spine.',
    keyTakeaway:
      'Doubling voltage halves current — which slashes resistive line losses (I²R) to a quarter.',
    visibleVoltages: { 330: true, 132: false, 33: false },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    annotationMode: '330',
    scenario: 'normal',
    preferredTab: 'overview',
    mathTitle: 'Ohmic Line Losses',
    mathFormula: 'P_loss = 3 × I² × R_line',
    mathExplanation:
      'Because losses scale with current squared (I²), transporting bulk megawatts at 330 kV saves huge amounts of energy.',
  },

  // ================= CHAPTER 2: REGIONS & POWER FLOW =================
  {
    id: 'regional-discos',
    chapter: 2,
    chapterTitle: 'Regions & Flow',
    indexInChapter: 1,
    scaleLabel: 'Module 2.1 · Regional Scale',
    title: '132 kV & DisCo zones',
    shortTitle: 'DisCo reach',
    summary:
      'Where the 330 kV backbone ends, TCN’s 132 kV sub-transmission grid distributes power across states and hands off at 33/11 kV injection substations inside Nigeria’s 11 regional Distribution Company (DisCo) franchises.',
    tryPrompt:
      'Toggle DisCos on and off to compare franchise boundaries against the 132 kV (slate) and 33 kV (sepia) networks.',
    keyTakeaway:
      'TCN manages the high-voltage highway (330 kV & 132 kV); the 11 DisCos operate the local delivery streets.',
    visibleVoltages: { 330: false, 132: true, 33: true },
    showDiscos: true,
    showTowers: true,
    showPulses: true,
    annotationMode: 'all',
    scenario: 'normal',
    preferredTab: 'overview',
    mathTitle: 'Three-Phase Current',
    mathFormula: 'I = P / (√3 × V × cos φ)',
    mathExplanation:
      'At the same MW flow and power factor (0.92), a 33 kV feeder carries 10× more current than a 330 kV corridor.',
  },
  {
    id: 'peak-demand',
    chapter: 2,
    chapterTitle: 'Regions & Flow',
    indexInChapter: 2,
    scaleLabel: 'Module 2.2 · Regional Load',
    title: 'Evening peak demand',
    shortTitle: 'Peak demand',
    summary:
      'As evening arrives, homes, markets, and cooling loads surge together. Simulated power flows climb ~18%, telemetry pulses speed up across all regions, and bus voltages droop slightly on distant feeders.',
    tryPrompt:
      'Check the live readout in the drawer: compare total generation MW and frequency as demand switches into Peak.',
    keyTakeaway:
      'Higher regional current increases voltage drop along long radial lines, making voltage control vital during peak hours.',
    visibleVoltages: { 330: true, 132: true, 33: true },
    showDiscos: true,
    showTowers: true,
    showPulses: true,
    annotationMode: 'key',
    scenario: 'peak',
    preferredTab: 'maths',
    mathTitle: 'Line Voltage Drop',
    mathFormula: 'ΔV ≈ I × (R cos φ + X sin φ)',
    mathExplanation:
      'Rising current during evening peak pulls receiving-end bus voltages below nominal values.',
  },
  {
    id: 'grid-stress',
    chapter: 2,
    chapterTitle: 'Regions & Flow',
    indexInChapter: 3,
    scaleLabel: 'Module 2.3 · Contingency',
    title: 'Stress & thermal alerts',
    shortTitle: 'Grid stress',
    summary:
      'Under heavy stress (+32% load), congested corridors pass 85% thermal loading and turn vermilion. Overloaded substations display red-terracotta hexagonal rings and tall vertical load gauges.',
    tryPrompt:
      'Click any vermilion line or ringed substation to inspect its live current (A), losses (MW), and loading margin.',
    keyTakeaway:
      'Protective relays disconnect severely overloaded lines to stop conductors from sagging or annealing.',
    visibleVoltages: { 330: true, 132: true, 33: true },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    annotationMode: 'key',
    scenario: 'stress',
    preferredTab: 'overview',
    mathTitle: 'Losses Under Stress',
    mathFormula: 'P_loss ∝ (Flow MW / V)²',
    mathExplanation:
      'A 32% rise in flow multiplies resistive heat losses by ~74% — shrinking usable capacity nationwide.',
  },

  // ================= CHAPTER 3: TRANSMISSION CORRIDORS =================
  {
    id: 'corridor-egbin-ikw',
    chapter: 3,
    chapterTitle: 'Transmission Lines',
    indexInChapter: 1,
    scaleLabel: 'Module 3.1 · Corridor Trace',
    title: 'Egbin → Ikeja West',
    shortTitle: 'Egbin → IKW',
    summary:
      'Follow real megawatts leaving Egbin Thermal Power Station along the twin-circuit 330 kV ACSR Bison corridor straight into Ikeja West — Lagos’s primary transmission hub.',
    tryPrompt:
      'Open the Circuit tab to walk upstream and downstream from Ikeja West hop-by-hop across connected lines.',
    keyTakeaway:
      'Double-circuit 330 kV lines double transfer capacity and keep Lagos supplied even if one circuit trips for maintenance.',
    visibleVoltages: { 330: true, 132: true, 33: false },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    annotationMode: 'key',
    scenario: 'normal',
    preferredTab: 'circuit',
    focusStationId: 'ts-ikeja-west',
    highlightLineId: 'ln-egb-ikw',
    mathTitle: 'Corridor Loading %',
    mathFormula: 'Loading % = (Flow MW / Rating MW) × 100',
    mathExplanation:
      'Operators keep twin-circuit corridors below 80–85% so the remaining line can absorb load during an N−1 fault.',
  },
  {
    id: 'corridor-hydro-spine',
    chapter: 3,
    chapterTitle: 'Transmission Lines',
    indexInChapter: 2,
    scaleLabel: 'Module 3.2 · River Niger',
    title: 'Kainji → Jebba hydro link',
    shortTitle: 'Hydro corridor',
    summary:
      'Along the River Niger, Kainji and Jebba work in tandem — water released from Kainji’s turbines flows downstream to drive Jebba’s generators, linked electrically by high-capacity 330 kV lines.',
    tryPrompt:
      'Use the Circuit tab tracer to see how northern hydro generation feeds south toward Osogbo and north toward Kaduna & Kano.',
    keyTakeaway:
      'Cascade hydro corridors pair river hydrology with high-voltage transmission ties to stabilize north–south power transfers.',
    visibleVoltages: { 330: true, 132: false, 33: false },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    annotationMode: '330',
    scenario: 'normal',
    preferredTab: 'circuit',
    focusStationId: 'gen-jebba',
    mathTitle: 'Hydro Transfer Power',
    mathFormula: 'P_hydro = η × ρ × g × Q × H',
    mathExplanation:
      'Power rises directly with flow rate (Q) and head height (H) behind the concrete dam wall.',
  },
  {
    id: 'corridor-losses',
    chapter: 3,
    chapterTitle: 'Transmission Lines',
    indexInChapter: 3,
    scaleLabel: 'Module 3.3 · Physics',
    title: 'Conductor rating & losses',
    shortTitle: 'Ratings & losses',
    summary:
      'Every transmission line has a physical thermal limit set by its conductor material, bundle count, and ambient temperature. Our model calculates live current (A) and ohmic loss (MW) from each corridor’s GIS spec.',
    tryPrompt:
      'Switch the scenario between Normal and Stress while viewing the Maths tab to watch current and loss climb live.',
    keyTakeaway:
      'Choosing thicker bundled conductors (like 2×400 mm² ACSR) lowers resistance R and boosts safe ampacity.',
    visibleVoltages: { 330: true, 132: true, 33: false },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    annotationMode: 'key',
    scenario: 'peak',
    preferredTab: 'maths',
    highlightLineId: 'ln-egb-ikw',
    mathTitle: 'Live Three-Phase Ampacity',
    mathFormula: 'I = (P × 1000) / (√3 × V_kV × 0.92)',
    mathExplanation:
      'Every MW pushed through a corridor translates straight into amperes heating the steel-cored aluminum cable.',
  },

  // ================= CHAPTER 4: INDIVIDUAL SUBSTATIONS =================
  {
    id: 'sub-kainji',
    chapter: 4,
    chapterTitle: 'Individual Substations',
    indexInChapter: 1,
    scaleLabel: 'Module 4.1 · Facility Close-Up',
    title: 'Kainji Hydro Plant',
    shortTitle: 'Kainji Dam',
    summary:
      'We are now zoomed directly onto Kainji Hydroelectric Station. Notice the stepped concrete dam wall, slate-blue spillway channel, twin intake towers, and the adjacent step-up transformer yard.',
    tryPrompt:
      'Rotate around the dam model with your mouse to inspect the crisp cel-shaded concrete faces and ink hatching.',
    keyTakeaway:
      'Hydro stations provide fast frequency control and black-start capability to restore the grid after a collapse.',
    visibleVoltages: { 330: true, 132: true, 33: true },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    annotationMode: 'key',
    scenario: 'normal',
    preferredTab: 'components',
    focusStationId: 'gen-kainji',
    mathTitle: 'Generator Step-Up',
    mathFormula: '16 kV → 330 kV (20.6×)',
    mathExplanation:
      'Step-up transformers beside the spillway boost generator voltage so power can travel efficiently nationwide.',
  },
  {
    id: 'sub-egbin',
    chapter: 4,
    chapterTitle: 'Individual Substations',
    indexInChapter: 2,
    scaleLabel: 'Module 4.2 · Facility Close-Up',
    title: 'Egbin Thermal Plant',
    shortTitle: 'Egbin Thermal',
    summary:
      'Zoomed onto Egbin Thermal Power Station on the Lagos coast. Its modular model features a large turbine hall, twin cylindrical exhaust stacks with terracotta aviation bands, and a heavy 330 kV step-up bay.',
    tryPrompt:
      'Click the vertical load gauge beside Egbin or toggle Peak mode to see its output bar rise in real time.',
    keyTakeaway:
      'Gas and steam thermal plants provide Nigeria’s largest installed generation capacity near coastal gas pipelines.',
    visibleVoltages: { 330: true, 132: true, 33: true },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    annotationMode: 'key',
    scenario: 'normal',
    preferredTab: 'components',
    focusStationId: 'gen-egbin',
    mathTitle: 'Thermal Efficiency',
    mathFormula: 'η_th = P_elec / Q_fuel',
    mathExplanation:
      'Combined-cycle gas turbines capture exhaust heat to raise efficiency well above simple open-cycle units.',
  },
  {
    id: 'sub-osogbo',
    chapter: 4,
    chapterTitle: 'Individual Substations',
    indexInChapter: 3,
    scaleLabel: 'Module 4.3 · Control Master',
    title: 'Osogbo NCC Substation',
    shortTitle: 'Osogbo NCC',
    summary:
      'The brass octahedron beacon marks Osogbo 330/132 kV Substation — home of Nigeria’s National Control Centre (NCC). Inside the switchyard stand three auto-transformers, ceramic bushings, steel H-frame gantries, and the control house.',
    tryPrompt:
      'Switch between Normal, Peak, and Stress to act like an NCC operator watching grid frequency and hub alerts.',
    keyTakeaway:
      'Real-time SCADA telemetry at Osogbo ties every remote plant and substation into one coordinated control loop.',
    visibleVoltages: { 330: true, 132: true, 33: false },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    annotationMode: 'key',
    scenario: 'normal',
    preferredTab: 'overview',
    focusStationId: 'ts-osogbo',
    mathTitle: 'Frequency Droop Control',
    mathFormula: 'Δf / f_0 ≈ −R × (ΔP / P_rated)',
    mathExplanation:
      'Turbine governors respond automatically to tiny Hz deviations around 50.00 Hz to stabilize the grid.',
  },
  {
    id: 'sub-disco-injection',
    chapter: 4,
    chapterTitle: 'Individual Substations',
    indexInChapter: 4,
    scaleLabel: 'Module 4.4 · Local Delivery',
    title: '33/11 kV DisCo injection',
    shortTitle: 'DisCo Injection',
    summary:
      'At the final step of the national grid sits the compact 33/11 kV injection substation: a concrete pad, a single distribution transformer block, and a switchgear cabinet feeding local streets.',
    tryPrompt:
      'Switch to the Circuit tab to trace how electricity stepped all the way down from a 330 kV generation station to reach this pad.',
    keyTakeaway:
      'From huge hydro dams to this tiny neighborhood pad, every tier in the schema works in unbroken sequence.',
    visibleVoltages: { 330: true, 132: true, 33: true },
    showDiscos: true,
    showTowers: true,
    showPulses: true,
    annotationMode: 'all',
    scenario: 'normal',
    preferredTab: 'circuit',
    focusStationId: 'dist-vi-ekedc',
    mathTitle: 'Final Step-Down',
    mathFormula: '33 kV → 11 kV → 415 V / 230 V',
    mathExplanation:
      'Local pole-mounted transformers make the final drop from 11 kV feeders down to standard household voltage.',
  },
];
