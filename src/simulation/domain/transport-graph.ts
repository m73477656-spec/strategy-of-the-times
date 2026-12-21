import type { ProvinceId } from "./ids";

export type TransportEdgeType =
  | "road"
  | "rail"
  | "bridge"
  | "river-crossing"
  | "sea-lane"
  | "strait"
  | "tunnel"
  | "air-corridor";

export interface TransportEdgeDefinition {
  readonly id: string;
  readonly fromProvinceId: ProvinceId;
  readonly toProvinceId: ProvinceId;
  readonly edgeType: TransportEdgeType;
  readonly capacityPerDay: number;
  /** Explicitly records whether the current campaign actor has legal transit access. */
  readonly legalAccess: boolean;
  readonly distanceKm: number;
  /** Multiplier applied to baseline travel time; greater than one is slower. */
  readonly timeFactor: number;
  readonly bidirectional: boolean;
  readonly sourceLineageIds: readonly string[];
}

export interface TransportGraph {
  readonly provinceIds: readonly ProvinceId[];
  readonly edges: readonly TransportEdgeDefinition[];
}

export interface ProvinceConnectivity {
  readonly provinceId: ProvinceId;
  readonly status: "connected" | "isolated";
}

function asciiCompare(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

const EDGE_TYPES = new Set<TransportEdgeType>([
  "road",
  "rail",
  "bridge",
  "river-crossing",
  "sea-lane",
  "strait",
  "tunnel",
  "air-corridor"
]);

function requireNonEmpty(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${field} must be a non-empty string.`);
  }
}

/** Creates an immutable, validated transport graph from explicit edges. */
export function buildTransportGraph(
  provinceIds: readonly ProvinceId[],
  edgeDefinitions: readonly TransportEdgeDefinition[]
): TransportGraph {
  const nodes = [...provinceIds].sort(asciiCompare);
  const nodeSet = new Set<string>();

  for (const provinceId of nodes) {
    requireNonEmpty(provinceId, "provinceId");
    if (nodeSet.has(provinceId)) {
      throw new TypeError(`Duplicate province node: ${provinceId}.`);
    }
    nodeSet.add(provinceId);
  }

  const edgeIds = new Set<string>();
  const edges: TransportEdgeDefinition[] = [];

  for (const edge of edgeDefinitions) {
    requireNonEmpty(edge.id, "transport edge id");
    if (edgeIds.has(edge.id)) {
      throw new TypeError(`Duplicate transport edge ID: ${edge.id}.`);
    }
    edgeIds.add(edge.id);

    if (!nodeSet.has(edge.fromProvinceId) || !nodeSet.has(edge.toProvinceId)) {
      throw new TypeError(
        `Transport edge ${edge.id} references an unknown province node.`
      );
    }
    if (edge.fromProvinceId === edge.toProvinceId) {
      throw new TypeError(`Transport edge ${edge.id} cannot connect a province to itself.`);
    }
    if (!EDGE_TYPES.has(edge.edgeType)) {
      throw new TypeError(`Transport edge ${edge.id} has an unsupported edge type.`);
    }
    if (
      !Number.isSafeInteger(edge.capacityPerDay) ||
      edge.capacityPerDay <= 0
    ) {
      throw new RangeError(
        `Transport edge ${edge.id} capacity must be a positive safe integer.`
      );
    }
    if (typeof edge.legalAccess !== "boolean") {
      throw new TypeError(
        `Transport edge ${edge.id} must declare legal access explicitly.`
      );
    }
    if (!Number.isFinite(edge.distanceKm) || edge.distanceKm <= 0) {
      throw new RangeError(
        `Transport edge ${edge.id} distance must be positive and finite.`
      );
    }
    if (!Number.isFinite(edge.timeFactor) || edge.timeFactor <= 0) {
      throw new RangeError(
        `Transport edge ${edge.id} timeFactor must be positive and finite.`
      );
    }
    if (typeof edge.bidirectional !== "boolean") {
      throw new TypeError(
        `Transport edge ${edge.id} must declare bidirectional explicitly.`
      );
    }
    if (
      !Array.isArray(edge.sourceLineageIds) ||
      edge.sourceLineageIds.length === 0 ||
      !edge.sourceLineageIds.every(
        (lineageId) =>
          typeof lineageId === "string" && lineageId.trim().length > 0
      )
    ) {
      throw new TypeError(
        `Transport edge ${edge.id} requires source lineage IDs.`
      );
    }

    edges.push(
      Object.freeze({
        ...edge,
        sourceLineageIds: Object.freeze([...edge.sourceLineageIds])
      })
    );
  }

  edges.sort((left, right) => asciiCompare(left.id, right.id));

  return Object.freeze({
    provinceIds: Object.freeze(nodes),
    edges: Object.freeze(edges)
  });
}

export function isTransportEdgeTraversable(
  edge: TransportEdgeDefinition
): boolean {
  return edge.legalAccess && edge.capacityPerDay > 0;
}

/** BFS over legal, positive-capacity edges; inaccessible edges remain inspectable. */
export function classifyProvinceConnectivity(
  graph: TransportGraph,
  gatewayProvinceIds: readonly ProvinceId[]
): readonly ProvinceConnectivity[] {
  const nodeSet = new Set(graph.provinceIds);
  const reachable = new Set<ProvinceId>();
  const queue: ProvinceId[] = [];

  for (const gateway of gatewayProvinceIds) {
    if (!nodeSet.has(gateway)) {
      throw new TypeError(`Unknown transport gateway province: ${gateway}.`);
    }
    if (!reachable.has(gateway)) {
      reachable.add(gateway);
      queue.push(gateway);
    }
  }

  const outgoing = new Map<ProvinceId, ProvinceId[]>();
  for (const provinceId of graph.provinceIds) {
    outgoing.set(provinceId, []);
  }

  for (const edge of graph.edges) {
    if (!isTransportEdgeTraversable(edge)) continue;

    outgoing.get(edge.fromProvinceId)!.push(edge.toProvinceId);
    if (edge.bidirectional) {
      outgoing.get(edge.toProvinceId)!.push(edge.fromProvinceId);
    }
  }

  for (let index = 0; index < queue.length; index += 1) {
    const current = queue[index]!;
    const neighbors = (outgoing.get(current) ?? []).sort(asciiCompare);

    for (const neighbor of neighbors) {
      if (reachable.has(neighbor)) continue;
      reachable.add(neighbor);
      queue.push(neighbor);
    }
  }

  return Object.freeze(
    [...graph.provinceIds].sort(asciiCompare).map((provinceId) =>
      Object.freeze({
        provinceId,
        status: reachable.has(provinceId) ? "connected" as const : "isolated" as const
      })
    )
  );
}
