import type { RoadTemplate, RoadTemplateLane } from "../authoring-document/document.ts"
import type { RoadPresetLaneChange } from "../road-presets/road-preset.ts"

type MutableLaneValues = Partial<Omit<RoadTemplateLane, "role" | "side" | "order">>

/** Produces an ordered lane edit script from a base template to a resolved recipe template. */
export function diffCrossSectionTemplate(
  baseTemplate: RoadTemplate,
  targetTemplate: RoadTemplate,
): RoadPresetLaneChange[] {
  targetTemplate = preserveSemanticLaneRoles(baseTemplate, targetTemplate)
  const baseByRole = new Map(baseTemplate.lanes.map((lane) => [lane.role, lane]))
  const targetByRole = new Map(targetTemplate.lanes.map((lane) => [lane.role, lane]))

  const removals = baseTemplate.lanes
    .filter(({ role }) => !targetByRole.has(role))
    .sort(compareLanePositionDescending)
    .map(({ role }) => ({ operation: "remove" as const, role }))

  const updates = targetTemplate.lanes.flatMap((targetLane) => {
    const baseLane = baseByRole.get(targetLane.role)
    if (!baseLane) return []
    if (baseLane.side !== targetLane.side) {
      throw new Error(`Cross-section role ${targetLane.role} cannot move between road sides`)
    }
    const values = changedLaneValues(baseLane, targetLane)
    return Object.keys(values).length > 0
      ? [{ operation: "update" as const, role: targetLane.role, values }]
      : []
  })

  const additions = targetTemplate.lanes
    .filter(({ role }) => !baseByRole.has(role))
    .sort(compareLanePosition)
    .map((lane) => ({ operation: "add" as const, lane: routableAddedTrafficLane(lane) }))

  return [...removals, ...updates, ...additions]
}

function routableAddedTrafficLane(lane: RoadTemplateLane): RoadTemplateLane {
  if (!isTrafficLane(lane)) return structuredClone(lane)
  const markings = structuredClone(lane.boundaryMarkings ?? [])
  const brokenInner = markings.findIndex((marking) =>
    marking.boundary === "inner" && marking.kind === "broken"
  )
  if (brokenInner >= 0) {
    markings[brokenInner] = { ...markings[brokenInner]!, laneChange: "both" }
  } else {
    const inner = markings.find((marking) => marking.boundary === "inner")
    markings.splice(0, markings.length,
      ...markings.filter((marking) => marking.boundary !== "inner"),
      {
        id: `${lane.role}-cross-section-separator`,
        kind: "broken",
        boundary: "inner",
        laneChange: "both",
        width: inner?.width ?? 0.12,
        ...(inner?.color ? { color: inner.color } : {}),
      },
    )
  }
  return { ...structuredClone(lane), boundaryMarkings: markings }
}

function isTrafficLane(lane: RoadTemplateLane): boolean {
  return lane.type === "driving"
    || lane.type === "entry"
    || lane.type === "exit"
    || lane.type === "on-ramp"
    || lane.type === "off-ramp"
    || lane.type === "shared"
    || lane.type === "bus"
}

/** Keeps source lineage when a recipe describes an existing physical lane under a canonical role. */
function preserveSemanticLaneRoles(
  baseTemplate: RoadTemplate,
  targetTemplate: RoadTemplate,
): RoadTemplate {
  const matchedBaseRoles = new Set<string>()
  const targetRoles = new Set(targetTemplate.lanes.map(({ role }) => role))
  const roleByTarget = new Map<string, string>()

  for (const target of targetTemplate.lanes) {
    const exact = baseTemplate.lanes.find(({ role }) => role === target.role)
    if (!exact) continue
    if (exact.side !== target.side) {
      throw new Error(`Cross-section role ${target.role} cannot move between road sides`)
    }
    matchedBaseRoles.add(exact.role)
    roleByTarget.set(target.role, exact.role)
  }

  for (const target of [...targetTemplate.lanes].sort(compareLanePosition)) {
    if (roleByTarget.has(target.role)) continue
    const match = semanticOrdinalMatch(baseTemplate.lanes, targetTemplate.lanes, target)
    if (!match || matchedBaseRoles.has(match.role) || targetRoles.has(match.role)) continue
    matchedBaseRoles.add(match.role)
    roleByTarget.set(target.role, match.role)
  }

  const inheritedTrafficDirection = new Map<RoadTemplateLane["side"], RoadTemplateLane["direction"]>()
  for (const target of targetTemplate.lanes) {
    if (!isTrafficLane(target)) continue
    const baseRole = roleByTarget.get(target.role)
    const baseLane = baseTemplate.lanes.find(({ role }) => role === baseRole)
    if (baseLane && isTrafficLane(baseLane) && !inheritedTrafficDirection.has(target.side)) {
      inheritedTrafficDirection.set(target.side, baseLane.direction)
    }
  }

  return {
    ...targetTemplate,
    lanes: targetTemplate.lanes.map((lane) => ({
      ...lane,
      role: roleByTarget.get(lane.role) ?? lane.role,
      ...(isTrafficLane(lane) && inheritedTrafficDirection.has(lane.side)
        ? { direction: inheritedTrafficDirection.get(lane.side) }
        : {}),
    })),
  }
}

function semanticOrdinalMatch(
  baseLanes: readonly RoadTemplateLane[],
  targetLanes: readonly RoadTemplateLane[],
  target: RoadTemplateLane,
): RoadTemplateLane | undefined {
  const semanticClass = lanePhysicalClass(target)
  const exactTypeOrdinal = laneOrdinal(targetLanes, target, (lane) => lanePhysicalClass(lane) === semanticClass)
  const exactTypeCandidates = orderedCandidates(baseLanes, target, (lane) => lanePhysicalClass(lane) === semanticClass)
  const exactType = exactTypeCandidates[exactTypeOrdinal]
  if (exactType) return exactType
  if (target.type === "border") return undefined

  const trafficClass = laneTrafficClass(target)
  const classOrdinal = laneOrdinal(targetLanes, target, (lane) => laneTrafficClass(lane) === trafficClass)
  return orderedCandidates(
    baseLanes,
    target,
    (lane) => laneTrafficClass(lane) === trafficClass,
  )[classOrdinal]
}

function lanePhysicalClass(lane: RoadTemplateLane): string {
  if (lane.type !== "border") return lane.type
  const changesHeight = lane.heights?.some(({ inner, outer }) => Math.abs(inner - outer) > 1e-7) ?? false
  return changesHeight ? "border-curb-ramp" : "border-flat-separator"
}

function orderedCandidates(
  lanes: readonly RoadTemplateLane[],
  target: RoadTemplateLane,
  compatible: (lane: RoadTemplateLane) => boolean,
): RoadTemplateLane[] {
  return lanes
    .filter((lane) => lane.side === target.side && compatible(lane) && directionsCompatible(lane, target))
    .sort(compareLanePosition)
}

function laneOrdinal(
  lanes: readonly RoadTemplateLane[],
  target: RoadTemplateLane,
  compatible: (lane: RoadTemplateLane) => boolean,
): number {
  return lanes
    .filter((lane) => lane.side === target.side && compatible(lane) && lane.order < target.order)
    .length
}

function directionsCompatible(left: RoadTemplateLane, right: RoadTemplateLane): boolean {
  return left.direction === undefined || right.direction === undefined || left.direction === right.direction
}

function laneTrafficClass(lane: RoadTemplateLane): string {
  switch (lane.type) {
    case "driving":
    case "entry":
    case "exit":
    case "on-ramp":
    case "off-ramp":
    case "tram":
    case "shared":
    case "bus":
      return "motorized-through"
    default:
      return lane.type
  }
}

function changedLaneValues(
  baseLane: RoadTemplateLane,
  targetLane: RoadTemplateLane,
): MutableLaneValues {
  const base = mutableValues(baseLane)
  const target = mutableValues(targetLane)
  const values: MutableLaneValues = {}
  const keys = [...new Set([...Object.keys(base), ...Object.keys(target)])].sort()
  for (const key of keys) {
    const laneKey = key as keyof MutableLaneValues
    if (JSON.stringify(base[laneKey]) === JSON.stringify(target[laneKey])) continue
    Object.assign(values, { [laneKey]: structuredClone(target[laneKey]) })
  }
  return values
}

function mutableValues(lane: RoadTemplateLane): MutableLaneValues {
  const { role: _role, side: _side, order: _order, ...values } = lane
  return values
}

function compareLanePosition(left: RoadTemplateLane, right: RoadTemplateLane): number {
  return left.side.localeCompare(right.side) || left.order - right.order || left.role.localeCompare(right.role)
}

function compareLanePositionDescending(left: RoadTemplateLane, right: RoadTemplateLane): number {
  return left.side.localeCompare(right.side) || right.order - left.order || left.role.localeCompare(right.role)
}
