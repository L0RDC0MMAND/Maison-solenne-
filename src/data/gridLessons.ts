import type { VoltageKv } from './nigeriaGrid';
import type { TelemetryScenario } from './telemetryEngine';
import type { AnnotationMode } from '../components/SubstationModel';
import type { DrawerTab } from '../components/EducationDrawer';

export type LessonActionType =
  | 'show-all'
  | 'isolate-330'
  | 'isolate-132'
  | 'set-normal'
  | 'set-peak'
  | 'set-stress'
  | 'open-controls'
  | 'open-scenario'
  | 'open-overlays'
  | 'open-circuit'
  | 'open-corridor-dist'
  | 'open-path-tracer'
  | 'open-maths'
  | 'open-maths-stream'
  | 'open-components'
  | 'focus-station';

export interface LessonStep {
  id: string;
  title: string;
  prompt: string;
  actionLabel?: string;
  actionType?: LessonActionType;
}

export interface LessonCheck {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface GridLesson {
  id: string;
  chapter: number;
  chapterTitle: string;
  indexInChapter: number;
  scaleLabel: string;
  title: string;
  shortTitle: string;
  summary: string;
  /** Exact visible map markers, lines, labels, and 3D assets shown in this module */
  onMap: string;
  /** Real electrical, hydraulic, or thermal physical dynamic driving what is shown */
  physicalDynamic: string;
  /** Direct impact on Nigeria's national power supply, reliability, or blackouts */
  whyItMatters: string;
  tryPrompt: string;
  keyTakeaway: string;
  /** Interactive step-by-step visual prompts for guided learning */
  steps: LessonStep[];
  /** Quick active-learning check to confirm understanding before advancing */
  checkQuestion: LessonCheck;
  visibleVoltages: Record<VoltageKv, boolean>;
  showDiscos: boolean;
  showTowers: boolean;
  showPulses: boolean;
  /** Whether state name labels should be shown automatically for this lesson */
  showStateLabels?: boolean;
  annotationMode: AnnotationMode;
  /**
   * Optional telemetry operating scenario preset.
   * Live/simulated telemetry is optional — all modules work with static GIS specs when omitted or paused.
   */
  scenario?: TelemetryScenario;
  preferredTab?: DrawerTab;
  focusStationId?: string;
  /** Custom zoom level when focusing a single facility */
  focusZoom?: number;
  highlightLineId?: string;
  /** Optional DisCo franchise zone ID to highlight alongside this lesson */
  focusDiscoId?: string;
  /** Substation IDs highlighted with a dedicated spotlight halo while this lesson is active */
  spotlightStationIds?: string[];
  /** Transmission line IDs highlighted with a glowing spotlight casing & auto-framed via fitBounds */
  spotlightLineIds?: string[];
  /** Auto-open Component Inspector in the right drawer when entering this lesson */
  autoOpenInspector?: boolean;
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
      'Every Nigerian light bulb runs off one synchronized national machine spanning 76 substations and 85 corridors.',
    onMap:
      'Over the OpenTopoMap terrain you see orange GenCo dots, solid red 330 kV trunk cables, dashed blue 132 kV regional lines, and dotted green 33 kV feeders. Moving pulses trace live power flow, and cable thickness grows with MW load.',
    physicalDynamic:
      'All connected generators spin in electrical lockstep at 50.00 Hz. The instant demand plus line losses exceed generation, rotating shafts slow slightly and frequency drops below 50 Hz.',
    whyItMatters:
      'Because there is little grid-scale storage, generation and load must balance every second. A big drop in one region pulls down frequency across the whole country — risking a nationwide blackout.',
    tryPrompt:
      'Use the top-left map Layers bar (All, 330 Only, 132 Only) or the Voltage quick bar right below the Controls tabs, and watch the 5 live cards along the bottom strip.',
    keyTakeaway:
      '76 substations and 85 corridors share one 50.00 Hz heartbeat — supply must equal demand plus losses every instant.',
    steps: [
      {
        id: 'fg-1',
        title: 'Spot the 3 voltage tiers',
        prompt: 'Notice red 330 kV, dashed blue 132 kV, and dotted green 33 kV lines across Nigeria.',
        actionLabel: 'Show All Layers',
        actionType: 'show-all',
      },
      {
        id: 'fg-2',
        title: 'Isolate the 330 kV spine',
        prompt: 'Use 330 Only (top-left Layers bar or Voltage quick bar) to isolate the bulk backbone.',
        actionLabel: '330 kV Only',
        actionType: 'isolate-330',
      },
      {
        id: 'fg-3',
        title: 'Watch the 50 Hz heartbeat',
        prompt: 'Check the bottom Power Supply / Active Gen & Heartbeat / Sync Freq cards, or open Live Load Breakdown in Overview.',
        actionLabel: 'Open Controls',
        actionType: 'open-controls',
      },
    ],
    checkQuestion: {
      prompt: 'What happens immediately when national demand exceeds generation?',
      options: [
        'Grid frequency dips below 50.00 Hz',
        '330 kV lines automatically switch to DC',
        'Line losses drop to zero',
      ],
      correctIndex: 0,
      explanation: 'Rotating generators slow slightly as load pulls extra torque, lowering frequency below 50 Hz.',
    },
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
      'When demand plus line losses outpace generation, frequency dips below 50.00 Hz until governors add power or relays shed load.',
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
      'Power flows strictly downward through four connected tiers from remote fuel sources to city streets.',
    onMap:
      'Follow the color hierarchy from orange GenCo dots (13 plants) to red 330 kV hubs (22 nodes), blue 132 kV substations (26 nodes), and green 33/11 kV DisCo injection pads (15 nodes). The Circuit tab maps all 85 links with zero orphan edges.',
    physicalDynamic:
      'Transformers magnetically step voltage up at generators (16 kV → 330 kV) for low-loss cross-country travel, then step it back down (330 → 132 → 33 → 11 kV → 230 V) for safe local delivery.',
    whyItMatters:
      'A clean four-tier chain lets operators isolate faults without shutting down entire regions and ensures high-voltage transmission energy is safely stepped down before entering homes.',
    tryPrompt:
      'Inspect the 4-tier diagram on the Circuit tab, then expand Corridor Distribution to compare links across tiers.',
    keyTakeaway:
      'Four ordered tiers move bulk megawatts safely from giant turbines to household sockets with traceable loss accounting.',
    steps: [
      {
        id: 'ft-1',
        title: 'View the 4-tier flow diagram',
        prompt: 'Open the Circuit tab to see how GenCos feed 330 kV, 132 kV, and 33 kV tiers.',
        actionLabel: 'Open Circuit',
        actionType: 'open-circuit',
      },
      {
        id: 'ft-2',
        title: 'Compare corridor proportions',
        prompt: 'Expand Corridor Distribution in the Circuit tab to see how many lines connect each tier.',
        actionLabel: 'Corridor Distribution',
        actionType: 'open-corridor-dist',
      },
      {
        id: 'ft-3',
        title: 'Inspect a 330 kV hub',
        prompt: 'Click any red 330 kV dot (then expand Connected Lines & Hops in Inspector) or browse the Grid Catalog.',
        actionLabel: 'Open Catalog',
        actionType: 'open-components',
      },
    ],
    checkQuestion: {
      prompt: 'Why does electricity step UP to 330 kV right after leaving a generator?',
      options: [
        'To lower current and slash resistive heat loss over long distances',
        'To make cables physically thinner than phone wires',
        'To avoid needing transformers in cities',
      ],
      correctIndex: 0,
      explanation: 'Higher voltage lowers current for the same MW, reducing I²R heat losses across long transmission spans.',
    },
    visibleVoltages: { 330: true, 132: true, 33: true },
    showDiscos: false,
    showTowers: false,
    showPulses: true,
    showStateLabels: false,
    annotationMode: '330',
    scenario: 'normal',
    preferredTab: 'circuit',
    spotlightStationIds: ['gen-egbin', 'ts-ikeja-west', 'ts-osogbo', 'ts-katampe'],
    mathTitle: 'Transformer Step Ratio',
    mathFormula: 'V_2 / V_1 = N_2 / N_1',
    mathExplanation:
      'More turns on the secondary coil step voltage up for transmission; fewer turns step it down near cities.',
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
      'The solid red 330 kV network is Nigeria’s high-voltage highway linking coastal gas plants and northern hydro dams.',
    onMap:
      'With 132 kV and 33 kV isolated off, only the 40 solid red 330 kV corridors remain, each showing live MW flow and % loading directly on the cable alongside red hub markers and orange GenCos.',
    physicalDynamic:
      'Sending bulk power at 330 kV slashes electric current (I = P / √3V). Because resistive heat loss grows with current squared (I²R), doubling voltage cuts wasted heat to one quarter.',
    whyItMatters:
      'Without the 330 kV spine, Lagos and Niger Delta gas power could never reach Kaduna, Kano, Jos, or Maiduguri — losses would swallow most of the electricity before it arrived.',
    tryPrompt:
      'Use Voltage → 330 Only right below the Controls tabs (or on the top-left map Layers bar) and compare cable thickness between southern and northern lines.',
    keyTakeaway:
      'Ultra-high 330 kV voltage keeps current low, making long-distance north–south energy transfer physically viable.',
    steps: [
      {
        id: 'bb-1',
        title: 'Isolate the 330 kV highway',
        prompt: 'Hide lower voltage lines via Voltage → 330 Only so the national super-grid stands out.',
        actionLabel: '330 kV Only',
        actionType: 'isolate-330',
      },
      {
        id: 'bb-2',
        title: 'Read on-cable MW & % labels',
        prompt: 'Spot the busiest corridors — thicker red cables carry more live megawatts.',
      },
      {
        id: 'bb-3',
        title: 'Check the I²R loss formula',
        prompt: 'Jump to Maths and expand Live Line & Power Balance to inspect a live 330 kV line.',
        actionLabel: 'Open Live Balance',
        actionType: 'open-maths-stream',
      },
    ],
    checkQuestion: {
      prompt: 'If you double transmission voltage for the same MW, what happens to I²R line losses?',
      options: [
        'Losses drop to one quarter (1/4)',
        'Losses double (2×)',
        'Losses stay unchanged',
      ],
      correctIndex: 0,
      explanation: 'Doubling voltage halves current I, and since losses scale with I², (1/2)² = 1/4.',
    },
    visibleVoltages: { 330: true, 132: false, 33: false },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    showStateLabels: false,
    annotationMode: '330',
    scenario: 'normal',
    preferredTab: 'overview',
    spotlightStationIds: ['gen-egbin', 'gen-kainji', 'ts-ikeja-west', 'ts-osogbo', 'ts-katampe', 'ts-benin'],
    mathTitle: 'Ohmic Line Losses',
    mathFormula: 'P_loss = 3 × I² × R_line',
    mathExplanation:
      'Because losses scale with current squared, transporting bulk megawatts at 330 kV saves hundreds of MW of wasted heat.',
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
      'Where the 330 kV highway ends, 132 kV loops and 33/11 kV feeders deliver electricity into Nigeria’s 11 DisCo territories.',
    onMap:
      'Dashed blue 132 kV sub-transmission lines fan out from state capitals into dotted green 33 kV feeders. Translucent territory outlines mark the 11 DisCo franchise zones spanning the terrain map.',
    physicalDynamic:
      'At lower voltages, the exact same megawatt demand requires far higher current (a 33 kV line carries 10× the current of a 330 kV line at equal power), raising conductor heating and voltage sag.',
    whyItMatters:
      'TCN delivers bulk power on the 330/132 kV grid, but customer reliability depends on DisCo 33/11 kV feeders. Weak regional feeders cause brownouts even when national generation is healthy.',
    tryPrompt:
      'Use Overlays → DisCos (below the Controls tabs or top-left map Layers bar) and zoom past 6.5× to reveal live MW & % labels on dashed blue 132 kV cables.',
    keyTakeaway:
      'High-voltage highways get power to states; regional 132 kV and 33 kV feeders decide whether neighborhoods stay lit.',
    steps: [
      {
        id: 'rd-1',
        title: 'Isolate 132 kV regional loops',
        prompt: 'Switch to 132 Only (top-left Layers bar or Voltage quick bar) to isolate state sub-transmission.',
        actionLabel: '132 kV Only',
        actionType: 'isolate-132',
      },
      {
        id: 'rd-2',
        title: 'Compare current ratio',
        prompt: 'Jump to Maths and expand Live Line & Power Balance to compare 33 kV vs 330 kV current per MW.',
        actionLabel: 'Open Live Balance',
        actionType: 'open-maths-stream',
      },
      {
        id: 'rd-3',
        title: 'Restore all voltage tiers',
        prompt: 'Use Voltage → All to see how regional loops tie into the 330 kV spine.',
        actionLabel: 'Show All Layers',
        actionType: 'show-all',
      },
    ],
    checkQuestion: {
      prompt: 'For the same MW flow, how does current on a 33 kV feeder compare to a 330 kV line?',
      options: [
        '10× higher current',
        '10× lower current',
        'Identical current',
      ],
      correctIndex: 0,
      explanation: 'Since I = P / (√3·V·cosφ), reducing voltage by 10× raises current by 10×.',
    },
    visibleVoltages: { 330: false, 132: true, 33: true },
    showDiscos: true,
    showTowers: true,
    showPulses: true,
    showStateLabels: true,
    annotationMode: 'all',
    scenario: 'normal',
    preferredTab: 'overview',
    mathTitle: 'Three-Phase Current',
    mathFormula: 'I = P / (√3 × V × cos φ)',
    mathExplanation:
      'Dropping voltage from 330 kV to 33 kV multiplies line current by 10× for the same MW load.',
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
      'When homes, businesses, and cooling loads turn on together at dusk, power flow jumps roughly 18% nationwide.',
    onMap:
      'Cables visibly thicken and flow pulses accelerate across every region. On-cable load labels climb toward the 75% amber threshold while the bottom Line Pressure / 330kV Bus (V) card dips slightly below nominal.',
    physicalDynamic:
      'Higher evening current multiplies inductive and resistive voltage drop along long radial lines (ΔV ≈ I·Z), pulling receiving-end voltages down farthest from power plants.',
    whyItMatters:
      'Low evening voltage forces appliances and motors to draw even more current, increasing heat, dimming lights, and pushing northern and eastern feeders closer to under-voltage trips.',
    tryPrompt:
      'Use the Scenario quick bar (Normal / Peak / Stress) right below the Controls tabs to watch bus voltage and cable thickness respond.',
    keyTakeaway:
      'Evening peak drives higher current, thicker flows, and steeper voltage sag along long distance corridors.',
    steps: [
      {
        id: 'pd-1',
        title: 'Switch grid to Peak (+18%)',
        prompt: 'Activate Peak (via the Scenario quick bar below the tabs) and watch cable thickness jump.',
        actionLabel: 'Activate Peak',
        actionType: 'set-peak',
      },
      {
        id: 'pd-2',
        title: 'Check voltage sag',
        prompt: 'Read the bottom Line Pressure / 330kV Bus (V) card to observe receiving-end voltage droop.',
      },
      {
        id: 'pd-3',
        title: 'Inspect the loss impact',
        prompt: 'Open Maths and expand Live Line & Power Balance to check efficiency and thermal loading.',
        actionLabel: 'Open Live Balance',
        actionType: 'open-maths-stream',
      },
    ],
    checkQuestion: {
      prompt: 'Why does voltage sag more strongly on distant feeders during evening peak?',
      options: [
        'Higher current increases voltage drop ΔV = I·Z along the line',
        'Dams run out of gravity at sunset',
        'Frequency jumps to 60 Hz automatically',
      ],
      correctIndex: 0,
      explanation: 'Long lines have significant resistance and reactance, so rising current I creates larger ΔV drop.',
    },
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
      'Rising current during peak hours drags down voltage at the far end of long transmission spans.',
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
      'Under heavy stress (+32% load), bottleneck corridors cross 85% thermal capacity and trigger live alert warnings.',
    onMap:
      'Overloaded lines shift to dark crimson with larger, faster pulses and bold high-% cable labels. The bottom Trouble Spots / Alarms card lights up red to count every node and corridor at or above 85% load.',
    physicalDynamic:
      'Excess current heats steel-cored aluminum conductors until they expand and sag dangerously toward trees or ground, while heat losses jump ~74% for a 32% rise in power flow.',
    whyItMatters:
      'Protection relays automatically trip severely overloaded lines to prevent permanent damage — which instantly dumps their load onto neighboring lines and can trigger a cascading grid collapse.',
    tryPrompt:
      'Click any alerted red line or station to open the Inspector; switch to Technical mode and expand Unfiltered Engineering Specs for oil temp & current (A).',
    keyTakeaway:
      'Thermal limits are hard physical ceilings; exceeding 85% leaves zero margin if a parallel line trips.',
    steps: [
      {
        id: 'gs-1',
        title: 'Push grid into Stress (+32%)',
        prompt: 'Use Activate Stress (or Scenario → Stress below the tabs) to expose ≥85% alerts.',
        actionLabel: 'Activate Stress',
        actionType: 'set-stress',
      },
      {
        id: 'gs-2',
        title: 'Count active alerts',
        prompt: 'Read the red Trouble Spots / Alarms card on the bottom strip to track thermal exceedances.',
      },
      {
        id: 'gs-3',
        title: 'Return to Normal operation',
        prompt: 'Reset Scenario back to Normal and watch heat alerts clear across corridors.',
        actionLabel: 'Reset Normal',
        actionType: 'set-normal',
      },
    ],
    checkQuestion: {
      prompt: 'What happens if a corridor stays heavily overloaded past its thermal limit?',
      options: [
        'It sags dangerously and protective relays trip it offline',
        'It cools down as current increases',
        'Its resistance disappears completely',
      ],
      correctIndex: 0,
      explanation: 'I²R heating expands conductors, risking ground faults and relay trips that can cascade across the grid.',
    },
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
      'Pushing 32% more power through the same cable multiplies wasted resistive heat by roughly 74%.',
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
      'This twin-circuit 330 kV corridor carries bulk gas-fired generation from Lagos’s largest plant straight into Nigeria’s busiest substation.',
    onMap:
      'The map zooms to Lagos where thick parallel red double-circuit lines connect orange Egbin Power Station directly into red Ikeja West 330 kV Hub along their true WGS84 path, showing live MW flow right on the cable.',
    physicalDynamic:
      'Twin parallel circuits split total megawatts in half. Each circuit handles half the current, keeping resistive loss and conductor heating safely inside thermal limits during normal operation.',
    whyItMatters:
      'Ikeja West feeds millions of Lagos residents and heavy industry. Redundant double circuits enforce N−1 security: if one line faults, the second keeps power flowing without blacking out the city.',
    tryPrompt:
      'Inspect Ikeja West in the Inspector (expand Connected Lines & Hops for outgoing corridors), or click Egbin → Ikeja West directly on the map.',
    keyTakeaway:
      'Parallel 330 kV circuits double capacity and give Lagos critical backup protection against single-line faults.',
    steps: [
      {
        id: 'ei-1',
        title: 'Fly to Ikeja West Hub',
        prompt: 'Zoom into Lagos to see the parallel 330 kV lines arriving from Egbin.',
        actionLabel: 'Focus Ikeja West',
        actionType: 'focus-station',
      },
      {
        id: 'ei-2',
        title: 'Trace connected feeders',
        prompt: 'Open Circuit and expand Path Tracer to walk upstream and downstream from Ikeja West.',
        actionLabel: 'Open Path Tracer',
        actionType: 'open-path-tracer',
      },
      {
        id: 'ei-3',
        title: 'Inspect the live margin',
        prompt: 'Open Maths and expand Live Line & Power Balance to verify loading stays below 85%.',
        actionLabel: 'Open Live Balance',
        actionType: 'open-maths-stream',
      },
    ],
    checkQuestion: {
      prompt: 'Why do operators target below 80–85% loading on a double-circuit 330 kV corridor?',
      options: [
        'So the remaining line can absorb the load if one circuit trips (N−1)',
        'Because lines cannot carry more than 50% by law',
        'To reduce the physical weight of the steel towers',
      ],
      correctIndex: 0,
      explanation: 'Keeping headroom guarantees the healthy parallel line survives a single-circuit outage.',
    },
    visibleVoltages: { 330: true, 132: true, 33: false },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    showStateLabels: false,
    annotationMode: 'key',
    scenario: 'normal',
    preferredTab: 'circuit',
    focusStationId: 'ts-ikeja-west',
    highlightLineId: 'ln-egb-ikw',
    spotlightStationIds: ['gen-egbin', 'ts-ikeja-west'],
    spotlightLineIds: ['ln-egb-ikw'],
    autoOpenInspector: true,
    mathTitle: 'Corridor Loading %',
    mathFormula: 'Loading % = (Flow MW / Rating MW) × 100',
    mathExplanation:
      'Operators target below 80–85% on twin circuits so one line can safely carry the load if its twin trips.',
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
      'Two hydroelectric dams share the same River Niger flow and feed bulk 330 kV power both north and south.',
    onMap:
      'Along the blue River Niger corridor on the terrain map, two orange hydro markers (Kainji and Jebba) link via thick solid red 330 kV lines running north toward Birnin Kebbi/Kano and south toward Osogbo.',
    physicalDynamic:
      'Water discharged from Kainji’s turbines flows directly downstream into Jebba’s reservoir. Electrical output rises directly with river flow rate (Q) and dam head height (H).',
    whyItMatters:
      'Seasonal rainfall changes hydro output sharply between wet and dry months. Strong 330 kV north–south ties let coastal gas plants cover dry-season shortfalls up north and let hydro stabilize the grid during gas disruptions.',
    tryPrompt:
      'Click Jebba or Kainji to open its 3D dam, reservoir, and turbine hall inside the Component Inspector.',
    keyTakeaway:
      'Paired hydro dams turn river flow into dispatchable 330 kV power that balances the entire north–south grid.',
    steps: [
      {
        id: 'hs-1',
        title: 'Focus Jebba hydro plant',
        prompt: 'Zoom to the River Niger where Kainji and Jebba tie into the 330 kV spine.',
        actionLabel: 'Focus Jebba',
        actionType: 'focus-station',
      },
      {
        id: 'hs-2',
        title: 'Isolate 330 kV links',
        prompt: 'Use Voltage → 330 Only (below the tabs or top-left Layers bar) to trace the hydro spine.',
        actionLabel: '330 kV Only',
        actionType: 'isolate-330',
      },
      {
        id: 'hs-3',
        title: 'View upstream/downstream ties',
        prompt: 'Open Circuit and expand Path Tracer to trace links feeding Osogbo and Birnin Kebbi.',
        actionLabel: 'Open Path Tracer',
        actionType: 'open-path-tracer',
      },
    ],
    checkQuestion: {
      prompt: 'Which two physical variables directly drive hydroelectric power output?',
      options: [
        'Water flow rate (Q) and dam head height (H)',
        'Cable color and ambient wind speed',
        'Number of nearby DisCo offices',
      ],
      correctIndex: 0,
      explanation: 'P_hydro = η · ρ · g · Q · H increases proportionally with both water flow and elevation drop.',
    },
    visibleVoltages: { 330: true, 132: false, 33: false },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    showStateLabels: false,
    annotationMode: '330',
    scenario: 'normal',
    preferredTab: 'circuit',
    focusStationId: 'gen-jebba',
    highlightLineId: 'ln-knj-jeb',
    spotlightStationIds: ['gen-kainji', 'gen-jebba'],
    spotlightLineIds: ['ln-knj-jeb'],
    autoOpenInspector: true,
    mathTitle: 'Hydro Transfer Power',
    mathFormula: 'P_hydro = η × ρ × g × Q × H',
    mathExplanation:
      'Power grows linearly with turbine water flow (Q) and elevation drop (H) across the dam wall.',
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
      'Every cable on the map has a hard thermal ampacity limit set by its metal cross-section and ambient heat.',
    onMap:
      'Watch the live MW and % load labels directly on each cable while line width and pulse speed respond in real time. Clicking any line opens its Delivery vs. I²R Loss split bar in the Inspector.',
    physicalDynamic:
      'Every megawatt pushed through a corridor converts into amperes heating the steel-cored aluminium conductor. Higher ambient temperatures in northern Nigeria reduce how much extra heat a wire can safely shed.',
    whyItMatters:
      'Energy lost as heat in transmission lines never reaches paying customers — it wastes scarce gas fuel and forces operators to generate extra megawatts just to keep the grid balanced.',
    tryPrompt:
      'Switch Scenario (Normal / Peak / Stress) right below the Controls tabs, then expand Live Line & Power Balance on the Maths tab.',
    keyTakeaway:
      'Thicker bundled conductors reduce resistance R, cutting wasted heat and expanding safe national transfer capacity.',
    steps: [
      {
        id: 'cl-1',
        title: 'Inspect the live split bar',
        prompt: 'Open Maths and expand Live Line & Power Balance for Delivered MW vs. I²R Loss.',
        actionLabel: 'Open Live Balance',
        actionType: 'open-maths-stream',
      },
      {
        id: 'cl-2',
        title: 'Raise load to Peak',
        prompt: 'Use Scenario → Peak below the tabs to watch line current (A) and losses (MW) climb.',
        actionLabel: 'Activate Peak',
        actionType: 'set-peak',
      },
      {
        id: 'cl-3',
        title: 'Return to Normal',
        prompt: 'Switch Scenario back to Normal to compare efficiency recovery.',
        actionLabel: 'Reset Normal',
        actionType: 'set-normal',
      },
    ],
    checkQuestion: {
      prompt: 'How do engineers physically increase a transmission line’s safe current rating?',
      options: [
        'Using thicker bundled conductors to lower resistance R',
        'Painting the steel towers brighter colors',
        'Lowering the transmission voltage to 33 kV',
      ],
      correctIndex: 0,
      explanation: 'Thicker bundled conductors reduce electrical resistance and dissipate heat more effectively.',
    },
    visibleVoltages: { 330: true, 132: true, 33: false },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    showStateLabels: false,
    annotationMode: 'key',
    scenario: 'peak',
    preferredTab: 'maths',
    highlightLineId: 'ln-egb-ikw',
    spotlightStationIds: ['gen-egbin', 'ts-ikeja-west'],
    spotlightLineIds: ['ln-egb-ikw'],
    autoOpenInspector: true,
    mathTitle: 'Live Three-Phase Ampacity',
    mathFormula: 'I = (P × 1000) / (√3 × V_kV × 0.92)',
    mathExplanation:
      'Every megawatt of flow converts directly into current (A) heating the overhead conductor.',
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
      'Kainji converts River Niger headwater directly into 50 Hz electricity and steps it up to 330 kV.',
    onMap:
      'Clicking the orange Kainji marker opens the live 3D facility inside the Inspector: concrete dam wall and reservoir (DAM), turbine bays (HG-1..n), step-up transformers (T1..n), tubular 330 kV BUS A/B, and the control house.',
    physicalDynamic:
      'Opening wicket gates sends pressurized water spinning heavy turbine rotors within seconds. Step-up transformers then boost ~16 kV generator output 20.6× up to 330 kV.',
    whyItMatters:
      'Hydro stations respond far faster than steam boilers and provide black-start power — meaning Kainji can restart dead lines to rebuild the entire Nigerian grid after a system collapse.',
    tryPrompt:
      'In the Inspector’s 3D viewer, click DAM, HG-1, or Bus A/B chips — or toggle Night and Expand for a close-up.',
    keyTakeaway:
      'Fast-ramping hydro dams give Nigeria instant frequency stabilization and emergency grid restart capability.',
    steps: [
      {
        id: 'sk-1',
        title: 'Open Kainji in 3D Inspector',
        prompt: 'Focus Kainji to launch the interactive 3D dam, reservoir, and turbine hall.',
        actionLabel: 'Inspect Kainji',
        actionType: 'focus-station',
      },
      {
        id: 'sk-2',
        title: 'Click DAM & HG-1 chips',
        prompt: 'Orbit inside the 3D view and click component chips to inspect individual assets.',
      },
      {
        id: 'sk-3',
        title: 'Check the catalog entry',
        prompt: 'Browse hydro generation assets inside the searchable Grid Catalog.',
        actionLabel: 'Open Catalog',
        actionType: 'open-components',
      },
    ],
    checkQuestion: {
      prompt: 'Why is Kainji critical after a nationwide grid collapse?',
      options: [
        'It can black-start dead lines without needing external grid power',
        'It burns imported diesel fuel faster than gas plants',
        'It operates disconnected from the 330 kV backbone',
      ],
      correctIndex: 0,
      explanation: 'Hydro units start rapidly using stored water head, allowing operators to re-energize transmission corridors.',
    },
    visibleVoltages: { 330: true, 132: true, 33: true },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    showStateLabels: false,
    annotationMode: 'key',
    scenario: 'normal',
    preferredTab: 'components',
    focusStationId: 'gen-kainji',
    focusZoom: 9.6,
    spotlightStationIds: ['gen-kainji'],
    spotlightLineIds: ['ln-knj-jeb', 'ln-knj-bkb'],
    autoOpenInspector: true,
    mathTitle: 'Generator Step-Up',
    mathFormula: '16 kV → 330 kV (20.6×)',
    mathExplanation:
      'Step-up transformers beside the powerhouse boost voltage so hydro megawatts travel efficiently across regions.',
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
      'Egbin is Nigeria’s flagship coastal gas/steam power station anchored directly beside gas pipelines and Lagos load.',
    onMap:
      'Clicking the orange Egbin marker opens its 3D yard in the Inspector: turbine hall, exhaust stacks (GT-1..n), generator step-up transformers, 330 kV steel gantries, CT/CVT metering bays, and SF6 breakers.',
    physicalDynamic:
      'Combusted natural gas boils water into high-pressure steam spinning turbine-generators continuously. Waste heat and cooling water losses cap how much fuel energy becomes electricity.',
    whyItMatters:
      'Thermal gas plants supply the bulk of Nigeria’s baseload megawatts. Any gas pipeline disruption or unit outage at Egbin immediately reduces national MW and puts southern lines under strain.',
    tryPrompt:
      'Orbit the 3D thermal plant; switch to Technical mode and expand Unfiltered Engineering Specs to inspect live load and oil temperature.',
    keyTakeaway:
      'Coastal gas-fired generation anchors Nigeria’s baseload capacity, making fuel supply critical to grid stability.',
    steps: [
      {
        id: 'se-1',
        title: 'Open Egbin 3D thermal yard',
        prompt: 'Inspect the turbine hall, exhaust stacks, and step-up transformer yard.',
        actionLabel: 'Inspect Egbin',
        actionType: 'focus-station',
      },
      {
        id: 'se-2',
        title: 'Test Peak output',
        prompt: 'Activate Peak (via the Scenario quick bar below the tabs) and watch Egbin’s load climb.',
        actionLabel: 'Activate Peak',
        actionType: 'set-peak',
      },
      {
        id: 'se-3',
        title: 'Check thermal efficiency',
        prompt: 'Review how fuel energy turns into electrical MW in the Maths tab.',
        actionLabel: 'Open Maths',
        actionType: 'open-maths',
      },
    ],
    checkQuestion: {
      prompt: 'What is the biggest operational risk to gas-fired thermal baseload plants like Egbin?',
      options: [
        'Gas pipeline disruptions or unit outages cutting national MW immediately',
        'Excess river water overflowing the spillway',
        'Low solar irradiance at night',
      ],
      correctIndex: 0,
      explanation: 'Because gas thermal plants supply most baseload MW, fuel supply interruptions immediately reduce grid output.',
    },
    visibleVoltages: { 330: true, 132: true, 33: true },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    showStateLabels: false,
    annotationMode: 'key',
    scenario: 'normal',
    preferredTab: 'components',
    focusStationId: 'gen-egbin',
    focusZoom: 9.8,
    spotlightStationIds: ['gen-egbin'],
    spotlightLineIds: ['ln-egb-ikw', 'ln-egb-ajh'],
    autoOpenInspector: true,
    mathTitle: 'Thermal Efficiency',
    mathFormula: 'η_th = P_elec / Q_fuel',
    mathExplanation:
      'Capturing exhaust heat in combined-cycle units converts far more gas energy into useful megawatts.',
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
      'Osogbo 330/132 kV houses Nigeria’s National Control Centre (NCC) — the brain monitoring frequency and flow nationwide.',
    onMap:
      'Located at the geographic crossroads of southwest Nigeria, Osogbo connects multiple red 330 kV corridors. Its 3D Inspector model features auto-transformers, twin tubular BUS A/B, CT/CVT metering, and the RTU control building.',
    physicalDynamic:
      'Remote terminal units (RTUs) stream bus voltage, MW flow, and frequency readings back to Osogbo so turbine governors and operators can respond automatically to frequency drift around 50.00 Hz.',
    whyItMatters:
      'Real-time visibility turns 76 separate stations into one coordinated system. Fast operator action at Osogbo keeps regional faults from escalating into nationwide outages.',
    tryPrompt:
      'Click CTL inside the 3D view and switch Scenario (Normal / Peak / Stress) below the Controls tabs while watching Heartbeat / Sync Freq and Trouble Spots / Alarms at the bottom.',
    keyTakeaway:
      'SCADA telemetry and frequency control at Osogbo keep Nigeria’s entire interconnected grid synchronized.',
    steps: [
      {
        id: 'so-1',
        title: 'Inspect Osogbo NCC in 3D',
        prompt: 'Focus Osogbo to view its control building, auto-transformers, and BUS A/B.',
        actionLabel: 'Inspect Osogbo',
        actionType: 'focus-station',
      },
      {
        id: 'so-2',
        title: 'Simulate a Stress event',
        prompt: 'Click Activate Stress (or Scenario → Stress below the tabs) to watch frequency and alerts shift.',
        actionLabel: 'Activate Stress',
        actionType: 'set-stress',
      },
      {
        id: 'so-3',
        title: 'Stabilize back to Normal',
        prompt: 'Switch Scenario back to Normal once you inspect the alert counts.',
        actionLabel: 'Reset Normal',
        actionType: 'set-normal',
      },
    ],
    checkQuestion: {
      prompt: 'How do Remote Terminal Units (RTUs) help Osogbo NCC protect the grid?',
      options: [
        'By streaming live voltage, MW, and Hz data for rapid coordinated action',
        'By generating electricity directly from cell towers',
        'By replacing all 330 kV transformers nationwide',
      ],
      correctIndex: 0,
      explanation: 'Real-time SCADA telemetry lets NCC operators spot congestion and stabilize 50 Hz frequency before faults spread.',
    },
    visibleVoltages: { 330: true, 132: true, 33: false },
    showDiscos: false,
    showTowers: true,
    showPulses: true,
    showStateLabels: false,
    annotationMode: 'key',
    scenario: 'normal',
    preferredTab: 'overview',
    focusStationId: 'ts-osogbo',
    focusZoom: 9.2,
    spotlightStationIds: ['ts-osogbo'],
    spotlightLineIds: ['ln-ayd-osg', 'ln-ben-osg', 'ln-jeb-osg'],
    autoOpenInspector: true,
    mathTitle: 'Frequency Droop Control',
    mathFormula: 'Δf / f_0 ≈ −R × (ΔP / P_rated)',
    mathExplanation:
      'Small frequency dips trigger automatic governor responses that inject extra mechanical torque into generators.',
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
      'The final national grid tier steps regional 33 kV feeders down to 11 kV lines supplying local neighborhoods.',
    onMap:
      'Teal circular markers along dotted green 33 kV feeders mark urban DisCo injection pads. Opening one in the Inspector displays its compact concrete pad, distribution transformer, MV switchgear cabinet, and perimeter fence.',
    physicalDynamic:
      'Inside the substation, voltage drops from 33 kV to 11 kV; pole-mounted street transformers then perform the final step down to 415 V / 230 V for homes, shops, and equipment.',
    whyItMatters:
      'This is where grid quality becomes real to everyday Nigerians. Overloaded injection transformers cause localized outages and low voltage even when the 330 kV backbone is running smoothly.',
    tryPrompt:
      'Click Schema in the Inspector (then expand Path Tracer inside Circuit) to trace the unbroken 4-tier path back up to a 330 kV generation station.',
    keyTakeaway:
      'Every tier — from giant hydro dams to this compact neighborhood pad — must stay healthy to keep lights on.',
    steps: [
      {
        id: 'sd-1',
        title: 'Inspect the injection pad',
        prompt: 'Zoom into the Victoria Island 33/11 kV DisCo injection substation in 3D.',
        actionLabel: 'Inspect Pad',
        actionType: 'focus-station',
      },
      {
        id: 'sd-2',
        title: 'Trace back to 330 kV',
        prompt: 'Open Circuit and expand Path Tracer to walk upward through 132 kV and 330 kV sources.',
        actionLabel: 'Open Path Tracer',
        actionType: 'open-path-tracer',
      },
      {
        id: 'sd-3',
        title: 'View the full national grid',
        prompt: 'Use Voltage → All to zoom back out and connect the whole journey.',
        actionLabel: 'Show All Layers',
        actionType: 'show-all',
      },
    ],
    checkQuestion: {
      prompt: 'What voltage do street pole transformers deliver after stepping down 11 kV feeders?',
      options: [
        '415 V / 230 V for homes and small businesses',
        '330 kV directly into wall outlets',
        '132 kV for kitchen appliances',
      ],
      correctIndex: 0,
      explanation: 'Local distribution transformers perform the final step-down from 11 kV to safe household voltage.',
    },
    visibleVoltages: { 330: true, 132: true, 33: true },
    showDiscos: true,
    showTowers: true,
    showPulses: true,
    showStateLabels: false,
    annotationMode: 'all',
    scenario: 'normal',
    preferredTab: 'circuit',
    focusStationId: 'dist-vi-ekedc',
    focusZoom: 11.0,
    focusDiscoId: 'disco-ekedc',
    spotlightStationIds: ['dist-vi-ekedc', 'ts132-alagbon'],
    spotlightLineIds: ['ln33-alg-vi'],
    autoOpenInspector: true,
    mathTitle: 'Final Step-Down',
    mathFormula: '33 kV → 11 kV → 415 V / 230 V',
    mathExplanation:
      'Street-level transformers complete the drop from 11 kV feeders down to safe household voltage.',
  },
];
