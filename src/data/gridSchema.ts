import {
  NIGERIA_GRID,
  type PowerLine,
  type StationCategory,
  type SubstationNode,
  type VoltageKv,
} from './nigeriaGrid';

export type GridTransitionType =
  | 'gen-evacuation'
  | 'backbone-330'
  | 'step-down-132'
  | 'sub-transmission-132'
  | 'step-down-33'
  | 'feeder-33';

export interface GridNodeSchema {
  id: string;
  code: string;
  name: string;
  tier: StationCategory;
  voltageKv: VoltageKv;
  state: string;
  operator: string;
  subType: string;
  coordinates: [number, number];
  installedCapacityMw: number | null;
  availableCapacityMw: number | null;
  busVoltageKv: number | null;
  transformerCount: number;
  generatorCount: number;
  isHydro: boolean;
  isScadaMaster: boolean;
  /** Edges leaving this node (fromId === id) */
  outgoingEdgeIds: string[];
  /** Edges entering this node (toId === id) */
  incomingEdgeIds: string[];
  /** Neighbor IDs reachable downstream */
  downstreamNodeIds: string[];
  /** Neighbor IDs feeding upstream */
  upstreamNodeIds: string[];
}

export interface GridEdgeSchema {
  id: string;
  scadaTag: string;
  name: string;
  fromNodeId: string;
  toNodeId: string;
  fromTier: StationCategory | null;
  toTier: StationCategory | null;
  voltageKv: VoltageKv;
  circuits: number;
  conductor: string;
  thermalRatingMw: number;
  lengthKm: number | null;
  baselineFlowMw: number;
  transitionType: GridTransitionType;
}

export interface GridTierSummary {
  tier: StationCategory;
  label: string;
  shortLabel: string;
  nominalVoltage: string;
  nodeCount: number;
  installedMw: number;
  availableMw: number;
}

export interface GridSchemaStats {
  totalNodes: number;
  totalEdges: number;
  validEdges: number;
  orphanEdges: string[];
  totalInstalledMw: number;
  totalAvailableMw: number;
  totalLineLengthKm: number;
  totalThermalMw: number;
  edgesByTransition: Record<GridTransitionType, number>;
}

export interface NigeriaGridSchema {
  nodes: GridNodeSchema[];
  edges: GridEdgeSchema[];
  nodesById: Record<string, GridNodeSchema>;
  edgesById: Record<string, GridEdgeSchema>;
  tiers: GridTierSummary[];
  stats: GridSchemaStats;
}

function classifyTransition(
  line: PowerLine,
  fromTier: StationCategory | null,
  toTier: StationCategory | null
): GridTransitionType {
  if (fromTier === 'generation') return 'gen-evacuation';
  if (line.voltageKv >= 330) return 'backbone-330';
  if (fromTier === 'transmission-330' && toTier === 'transmission-132') {
    return 'step-down-132';
  }
  if (line.voltageKv === 132) return 'sub-transmission-132';
  if (fromTier === 'transmission-132' && toTier === 'distribution-33') {
    return 'step-down-33';
  }
  return 'feeder-33';
}

function fallbackRating(line: PowerLine): number {
  if (line.thermalRatingMw && line.thermalRatingMw > 0) return line.thermalRatingMw;
  if (line.voltageKv >= 330) return 560 * Math.max(1, line.circuits);
  if (line.voltageKv >= 132) return 140 * Math.max(1, line.circuits);
  return 28;
}

const TIER_ORDER: StationCategory[] = [
  'generation',
  'transmission-330',
  'transmission-132',
  'distribution-33',
];

const TIER_META: Record<
  StationCategory,
  { label: string; shortLabel: string; nominalVoltage: string }
> = {
  generation: {
    label: 'Generation Stations (GenCos)',
    shortLabel: 'GenCos',
    nominalVoltage: '11–24 kV → 330 kV',
  },
  'transmission-330': {
    label: '330 kV Transmission Backbone (TCN)',
    shortLabel: '330 kV Hubs',
    nominalVoltage: '330 / 132 kV',
  },
  'transmission-132': {
    label: '132 kV Sub-Transmission (TCN)',
    shortLabel: '132 kV Subs',
    nominalVoltage: '132 / 33 kV',
  },
  'distribution-33': {
    label: '33 / 11 kV Distribution (DisCos)',
    shortLabel: '33/11 kV DisCo',
    nominalVoltage: '33 / 11 kV',
  },
};

function buildNode(s: SubstationNode): GridNodeSchema {
  return {
    id: s.id,
    code: s.code,
    name: s.name,
    tier: s.category,
    voltageKv: s.voltageKv,
    state: s.state,
    operator: s.operator,
    subType: s.subType,
    coordinates: s.coordinates,
    installedCapacityMw: s.installedCapacityMw,
    availableCapacityMw: s.availableCapacityMw,
    busVoltageKv: s.busVoltageKv,
    transformerCount: s.transformerCount,
    generatorCount: s.generatorCount,
    isHydro: s.isHydro,
    isScadaMaster: s.isScadaMaster,
    outgoingEdgeIds: [],
    incomingEdgeIds: [],
    downstreamNodeIds: [],
    upstreamNodeIds: [],
  };
}

/**
 * Compiles the Nigerian national grid dataset into a validated directed
 * relational schema mapping GenCos → 330kV → 132kV → 33/11kV DisCo nodes.
 */
export function buildNigeriaGridSchema(): NigeriaGridSchema {
  const nodes: GridNodeSchema[] = NIGERIA_GRID.substations.map(buildNode);
  const nodesById: Record<string, GridNodeSchema> = {};
  for (const n of nodes) {
    nodesById[n.id] = n;
  }

  const edges: GridEdgeSchema[] = [];
  const edgesById: Record<string, GridEdgeSchema> = {};
  const orphanEdges: string[] = [];

  const edgesByTransition: Record<GridTransitionType, number> = {
    'gen-evacuation': 0,
    'backbone-330': 0,
    'step-down-132': 0,
    'sub-transmission-132': 0,
    'step-down-33': 0,
    'feeder-33': 0,
  };

  let totalLineLengthKm = 0;
  let totalThermalMw = 0;

  for (const line of NIGERIA_GRID.powerLines) {
    const fromNode = nodesById[line.fromId];
    const toNode = nodesById[line.toId];
    if (!fromNode || !toNode) {
      orphanEdges.push(line.id);
    }

    const fromTier = fromNode?.tier ?? null;
    const toTier = toNode?.tier ?? null;
    const transitionType = classifyTransition(line, fromTier, toTier);
    const thermalRatingMw = fallbackRating(line);
    const baselineFlowMw = Math.abs(
      line.flowMw ?? thermalRatingMw * (line.voltageKv >= 330 ? 0.58 : 0.5)
    );

    const edge: GridEdgeSchema = {
      id: line.id,
      scadaTag: line.scadaTag,
      name: line.name,
      fromNodeId: line.fromId,
      toNodeId: line.toId,
      fromTier,
      toTier,
      voltageKv: line.voltageKv,
      circuits: line.circuits,
      conductor: line.conductor,
      thermalRatingMw,
      lengthKm: line.lengthKm,
      baselineFlowMw,
      transitionType,
    };

    edges.push(edge);
    edgesById[edge.id] = edge;
    edgesByTransition[transitionType]++;
    totalLineLengthKm += line.lengthKm ?? 0;
    totalThermalMw += thermalRatingMw;

    if (fromNode) {
      fromNode.outgoingEdgeIds.push(edge.id);
      if (toNode && !fromNode.downstreamNodeIds.includes(toNode.id)) {
        fromNode.downstreamNodeIds.push(toNode.id);
      }
    }
    if (toNode) {
      toNode.incomingEdgeIds.push(edge.id);
      if (fromNode && !toNode.upstreamNodeIds.includes(fromNode.id)) {
        toNode.upstreamNodeIds.push(fromNode.id);
      }
    }
  }

  let totalInstalledMw = 0;
  let totalAvailableMw = 0;

  const tiers: GridTierSummary[] = TIER_ORDER.map((tier) => {
    const tierNodes = nodes.filter((n) => n.tier === tier);
    const installedMw = tierNodes.reduce((acc, n) => acc + (n.installedCapacityMw ?? 0), 0);
    const availableMw = tierNodes.reduce((acc, n) => acc + (n.availableCapacityMw ?? 0), 0);
    totalInstalledMw += installedMw;
    totalAvailableMw += availableMw;

    return {
      tier,
      label: TIER_META[tier].label,
      shortLabel: TIER_META[tier].shortLabel,
      nominalVoltage: TIER_META[tier].nominalVoltage,
      nodeCount: tierNodes.length,
      installedMw: Math.round(installedMw),
      availableMw: Math.round(availableMw),
    };
  });

  return {
    nodes,
    edges,
    nodesById,
    edgesById,
    tiers,
    stats: {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      validEdges: edges.length - orphanEdges.length,
      orphanEdges,
      totalInstalledMw: Math.round(totalInstalledMw),
      totalAvailableMw: Math.round(totalAvailableMw),
      totalLineLengthKm: Math.round(totalLineLengthKm),
      totalThermalMw: Math.round(totalThermalMw),
      edgesByTransition,
    },
  };
}

export const NIGERIA_GRID_SCHEMA = buildNigeriaGridSchema();

export interface ConnectedSubgraph {
  nodeIds: Set<string>;
  edgeIds: Set<string>;
  upstreamNodes: GridNodeSchema[];
  downstreamNodes: GridNodeSchema[];
}

/**
 * Traverses the directed schema BFS up to `maxDepth` hops from a starting node
 * (both upstream to generators and downstream toward DisCos) to highlight exact
 * power-flow corridors in 3D and inside the Circuit Schema tab.
 */
export function traceConnectedPowerFlow(
  rootNodeId: string,
  maxDepth = 3
): ConnectedSubgraph {
  const { nodesById, edgesById } = NIGERIA_GRID_SCHEMA;
  const root = nodesById[rootNodeId];
  const nodeIds = new Set<string>();
  const edgeIds = new Set<string>();
  const upstreamSet = new Set<string>();
  const downstreamSet = new Set<string>();

  if (!root) {
    return { nodeIds, edgeIds, upstreamNodes: [], downstreamNodes: [] };
  }

  nodeIds.add(root.id);

  // Downstream BFS
  const downQueue: Array<{ id: string; depth: number }> = [{ id: root.id, depth: 0 }];
  while (downQueue.length > 0) {
    const curr = downQueue.shift()!;
    if (curr.depth >= maxDepth) continue;
    const node = nodesById[curr.id];
    if (!node) continue;
    for (const eid of node.outgoingEdgeIds) {
      const edge = edgesById[eid];
      if (!edge) continue;
      edgeIds.add(eid);
      if (!nodeIds.has(edge.toNodeId)) {
        nodeIds.add(edge.toNodeId);
        downstreamSet.add(edge.toNodeId);
        downQueue.push({ id: edge.toNodeId, depth: curr.depth + 1 });
      }
    }
  }

  // Upstream BFS
  const upQueue: Array<{ id: string; depth: number }> = [{ id: root.id, depth: 0 }];
  while (upQueue.length > 0) {
    const curr = upQueue.shift()!;
    if (curr.depth >= maxDepth) continue;
    const node = nodesById[curr.id];
    if (!node) continue;
    for (const eid of node.incomingEdgeIds) {
      const edge = edgesById[eid];
      if (!edge) continue;
      edgeIds.add(eid);
      if (!nodeIds.has(edge.fromNodeId)) {
        nodeIds.add(edge.fromNodeId);
        upstreamSet.add(edge.fromNodeId);
        upQueue.push({ id: edge.fromNodeId, depth: curr.depth + 1 });
      }
    }
  }

  return {
    nodeIds,
    edgeIds,
    upstreamNodes: Array.from(upstreamSet)
      .map((id) => nodesById[id])
      .filter(Boolean),
    downstreamNodes: Array.from(downstreamSet)
      .map((id) => nodesById[id])
      .filter(Boolean),
  };
}
