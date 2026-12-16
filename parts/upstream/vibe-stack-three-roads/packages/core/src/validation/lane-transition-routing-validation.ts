import type { Lane, LaneSection, Road, RoadNetwork } from '../model.ts'
import { laneTravelSign } from '../lanes/lane-contact.ts'
import { laneSectionEndS, laneWidthUnclampedAt } from '../lanes/lane-geometry.ts'
import { buildLaneGraph } from '../topology/lane-graph.ts'
import type { ValidationDiagnostic } from './validation.ts'

const TRAFFIC_LANE_TYPES = new Set<Lane['type']>([
  'driving',
  'entry',
  'exit',
  'on-ramp',
  'off-ramp',
  'shared',
  'bus',
])

/** A traffic lane ending in its travel direction must offer a legal change into a continuing lane. */
export function validateDisappearingLaneEscapes(network: RoadNetwork): ValidationDiagnostic[] {
  const diagnostics: ValidationDiagnostic[] = []
  const laneChangeEdges = buildLaneGraph(network).edges.filter((edge) => edge.kind === 'lane-change')
  for (const road of network.roads) {
    if (road.kind === 'connector') continue
    const sections = [...road.laneSections].sort((left, right) => left.s - right.s)
    for (let index = 0; index < sections.length - 1; index++) {
      validateBoundaryDirection(road, sections[index], sections[index + 1], 1, laneChangeEdges, diagnostics)
      validateBoundaryDirection(road, sections[index + 1], sections[index], -1, laneChangeEdges, diagnostics)
      validateAppearingDirection(road, sections[index], sections[index + 1], 1, laneChangeEdges, diagnostics)
      validateAppearingDirection(road, sections[index + 1], sections[index], -1, laneChangeEdges, diagnostics)
    }
  }
  return diagnostics
}

function validateAppearingDirection(
  road: Road,
  source: LaneSection,
  target: LaneSection,
  travelSign: number,
  laneChangeEdges: ReturnType<typeof buildLaneGraph>['edges'],
  diagnostics: ValidationDiagnostic[],
): void {
  const sourceRoles = new Set(source.lanes
    .filter((lane) => lane.id !== 0 && TRAFFIC_LANE_TYPES.has(lane.type) && laneHasPositiveWidth(road, source, lane))
    .map((lane) => lane.sourceRole)
    .filter((role): role is string => role !== undefined))
  for (const lane of target.lanes) {
    if (lane.id === 0 || laneTravelSign(lane) !== travelSign || !TRAFFIC_LANE_TYPES.has(lane.type)
      || !laneHasPositiveWidth(road, target, lane) || !lane.sourceRole || sourceRoles.has(lane.sourceRole)) continue
    const existingLaneIds = new Set(target.lanes
      .filter((candidate) => candidate.sourceRole !== undefined && sourceRoles.has(candidate.sourceRole))
      .map(({ id }) => id))
    const hasEntry = laneChangePathExists(
      laneChangeEdges,
      road.id,
      target.id,
      existingLaneIds,
      (laneId) => laneId === lane.id,
    )
    if (hasEntry) continue
    diagnostics.push({
      severity: 'error',
      code: 'appearing-traffic-lane-no-entry',
      message: `Traffic lane ${lane.sourceRole} on road ${road.id} appears without a legal lane change from an existing lane`,
      roadId: road.id,
      sectionId: target.id,
      laneId: lane.id,
    })
  }
}

function validateBoundaryDirection(
  road: Road,
  source: LaneSection,
  target: LaneSection,
  travelSign: number,
  laneChangeEdges: ReturnType<typeof buildLaneGraph>['edges'],
  diagnostics: ValidationDiagnostic[],
): void {
  const continuingRoles = new Set(target.lanes
    .filter((lane) => lane.id !== 0 && TRAFFIC_LANE_TYPES.has(lane.type) && laneHasPositiveWidth(road, target, lane))
    .map((lane) => lane.sourceRole)
    .filter((role): role is string => role !== undefined))
  for (const lane of source.lanes) {
    if (lane.id === 0 || laneTravelSign(lane) !== travelSign || !TRAFFIC_LANE_TYPES.has(lane.type)
      || !laneHasPositiveWidth(road, source, lane) || !lane.sourceRole || continuingRoles.has(lane.sourceRole)) continue
    const continuingLaneIds = new Set(source.lanes
      .filter((candidate) => candidate.sourceRole !== undefined && continuingRoles.has(candidate.sourceRole))
      .map(({ id }) => id))
    const hasEscape = laneChangePathExists(
      laneChangeEdges,
      road.id,
      source.id,
      new Set([lane.id]),
      (laneId) => continuingLaneIds.has(laneId),
    )
    if (hasEscape) continue
    diagnostics.push({
      severity: 'error',
      code: 'disappearing-traffic-lane-no-escape',
      message: `Traffic lane ${lane.sourceRole} on road ${road.id} ends without a legal lane change into a continuing lane`,
      roadId: road.id,
      sectionId: source.id,
      laneId: lane.id,
    })
  }
}

/** Multiple lanes may taper in one operation; a legal chain to a continuing lane is sufficient. */
function laneChangePathExists(
  edges: ReturnType<typeof buildLaneGraph>['edges'],
  roadId: string,
  sectionId: string,
  starts: ReadonlySet<number>,
  target: (laneId: number) => boolean,
): boolean {
  const queue = [...starts]
  const visited = new Set(queue)
  while (queue.length > 0) {
    const laneId = queue.shift()!
    if (target(laneId)) return true
    for (const edge of edges) {
      if (edge.from.roadId !== roadId || edge.from.sectionId !== sectionId || edge.from.laneId !== laneId
        || edge.to.roadId !== roadId || edge.to.sectionId !== sectionId || visited.has(edge.to.laneId)) continue
      visited.add(edge.to.laneId)
      queue.push(edge.to.laneId)
    }
  }
  return false
}

function laneHasPositiveWidth(road: Road, section: LaneSection, lane: Lane): boolean {
  const sectionLength = laneSectionEndS(road, section) - section.s
  const candidates = new Set<number>([0, sectionLength])
  const widths = [...lane.widths].sort((left, right) => left.sOffset - right.sOffset)
  for (let index = 0; index < widths.length; index++) {
    const width = widths[index]
    const end = Math.min(sectionLength, widths[index + 1]?.sOffset ?? sectionLength)
    candidates.add(width.sOffset)
    candidates.add(end)
    candidates.add((width.sOffset + end) * 0.5)
    const derivativeRoots = quadraticRoots(3 * width.d, 2 * width.c, width.b)
    for (const root of derivativeRoots) {
      const localS = width.sOffset + root
      if (localS > width.sOffset && localS < end) candidates.add(localS)
    }
  }
  return [...candidates].some((localS) => laneWidthUnclampedAt(lane, localS) > 0.05)
}

function quadraticRoots(a: number, b: number, c: number): number[] {
  if (Math.abs(a) < 1e-12) return Math.abs(b) < 1e-12 ? [] : [-c / b]
  const discriminant = b * b - 4 * a * c
  if (discriminant < 0) return []
  const root = Math.sqrt(discriminant)
  return [(-b - root) / (2 * a), (-b + root) / (2 * a)]
}
