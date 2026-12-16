import type { Lane, LaneMarking, Road } from '../model.ts'
import { laneBoundaryOffsetAt, laneSectionEndS } from '../lanes/lane-geometry.ts'
import { laneOffsetAt } from '../geometry/road-frame.ts'

const CONTACT_TOLERANCE = 1e-6

export interface PhysicalSurfaceOwner {
  kind: 'road' | 'junction'
  id: string
}

export interface CorridorBoundaryTopology {
  id: string
  ordinal: number
  positiveSideBandId?: string
  negativeSideBandId?: string
  markings: LaneMarking[]
}

export interface CorridorBandTopology {
  id: string
  roadId: string
  sectionId: string
  laneId: number
  laneType: Lane['type']
  surface?: Lane['surface']
  verticalEdges?: Lane['verticalEdges']
  sourceRole?: string
  direction: NonNullable<Lane['direction']>
  level: boolean
  access?: Lane['access']
  sStart: number
  sEnd: number
  leftBoundaryId: string
  rightBoundaryId: string
  surfaceOwner: PhysicalSurfaceOwner
  /** Junction surface owners whose domains are cut out of this road-owned band. */
  surfaceCutoutOwnerIds?: string[]
}

export interface CorridorContactNode {
  id: string
  t: number
  upstreamBoundaryIds: string[]
  downstreamBoundaryIds: string[]
}

export interface CorridorBandContact {
  id: string
  upstreamBandId: string
  downstreamBandId: string
  overlapMinT: number
  overlapMaxT: number
  kind: 'continuation' | 'merge' | 'diverge' | 'complex'
}

export interface CorridorSectionContact {
  id: string
  roadId: string
  s: number
  upstreamSectionId: string
  downstreamSectionId: string
  nodes: CorridorContactNode[]
  bandContacts: CorridorBandContact[]
}

export interface CorridorSectionTopology {
  id: string
  roadId: string
  sectionId: string
  sStart: number
  sEnd: number
  boundaries: CorridorBoundaryTopology[]
  bands: CorridorBandTopology[]
}

export interface RoadCorridorTopology {
  roadId: string
  roadKind: Road['kind']
  junctionId?: string
  sections: CorridorSectionTopology[]
  contacts: CorridorSectionContact[]
}

export function buildRoadCorridorTopology(road: Road): RoadCorridorTopology {
  const sections = road.laneSections.map((section) => {
    const sEnd = laneSectionEndS(road, section)
    const bands = section.lanes
      .filter((lane) => lane.id !== 0)
      .map((lane) => corridorBand(road, section.id, section.s, sEnd, lane))
    return {
      id: `${road.id}|${section.id}`,
      roadId: road.id,
      sectionId: section.id,
      sStart: section.s,
      sEnd,
      bands,
      boundaries: corridorBoundaries(road, section.id, section.lanes, bands),
    }
  })
  return {
    roadId: road.id,
    roadKind: road.kind,
    junctionId: road.junctionId,
    sections,
    contacts: corridorSectionContacts(road, sections),
  }
}

export function corridorBoundaryId(roadId: string, sectionId: string, ordinal: number): string {
  return `${roadId}|${sectionId}|boundary:${ordinal < 0 ? `m${-ordinal}` : ordinal}`
}

export function laneBoundaryOrdinal(laneId: number, side: 'inner' | 'outer' | 'center'): number {
  if (side === 'center' || laneId === 0) return 0
  return side === 'outer' ? laneId : Math.sign(laneId) * (Math.abs(laneId) - 1)
}

function corridorBand(
  road: Road,
  sectionId: string,
  sStart: number,
  sEnd: number,
  lane: Lane,
): CorridorBandTopology {
  const inner = corridorBoundaryId(road.id, sectionId, laneBoundaryOrdinal(lane.id, 'inner'))
  const outer = corridorBoundaryId(road.id, sectionId, laneBoundaryOrdinal(lane.id, 'outer'))
  return {
    id: `${road.id}|${sectionId}|lane:${lane.id}`,
    roadId: road.id,
    sectionId,
    laneId: lane.id,
    laneType: lane.type,
    surface: lane.surface,
    verticalEdges: lane.verticalEdges,
    sourceRole: lane.sourceRole,
    direction: lane.direction ?? 'standard',
    level: lane.level ?? false,
    access: structuredClone(lane.access),
    sStart,
    sEnd,
    leftBoundaryId: lane.id > 0 ? outer : inner,
    rightBoundaryId: lane.id > 0 ? inner : outer,
    surfaceOwner: road.kind === 'connector' && road.junctionId
      ? { kind: 'junction', id: road.junctionId }
      : { kind: 'road', id: road.id },
  }
}

function corridorSectionContacts(
  road: Road,
  sections: CorridorSectionTopology[],
): CorridorSectionContact[] {
  return sections.slice(0, -1).map((upstream, index) => {
    const downstream = sections[index + 1]
    const sourceUpstream = road.laneSections.find((section) => section.id === upstream.sectionId)
    const sourceDownstream = road.laneSections.find((section) => section.id === downstream.sectionId)
    if (!sourceUpstream || !sourceDownstream) {
      throw new Error(`Road ${road.id} has an unresolved physical lane-section contact`)
    }
    const s = downstream.sStart
    const contactId = `${road.id}|contact:${upstream.sectionId}:${downstream.sectionId}`
    const upstreamOffsets = boundaryOffsets(road, sourceUpstream, upstream, s)
    const downstreamOffsets = boundaryOffsets(road, sourceDownstream, downstream, s)
    const nodes = contactNodes(contactId, upstreamOffsets, downstreamOffsets)
    const bandContacts = contactBands(contactId, upstream, downstream, upstreamOffsets, downstreamOffsets)
    return {
      id: contactId,
      roadId: road.id,
      s,
      upstreamSectionId: upstream.sectionId,
      downstreamSectionId: downstream.sectionId,
      nodes,
      bandContacts,
    }
  })
}

function boundaryOffsets(
  road: Road,
  sourceSection: Road['laneSections'][number],
  topologySection: CorridorSectionTopology,
  s: number,
): Map<string, number> {
  const sectionLocalS = s - sourceSection.s
  const centerOffset = laneOffsetAt(road, s)
  return new Map(topologySection.boundaries.map((boundary) => [
    boundary.id,
    centerOffset + laneBoundaryOffsetAt(sourceSection, boundary.ordinal, sectionLocalS),
  ]))
}

function contactNodes(
  contactId: string,
  upstream: Map<string, number>,
  downstream: Map<string, number>,
): CorridorContactNode[] {
  const entries = [
    ...[...upstream].map(([boundaryId, t]) => ({ side: 'upstream' as const, boundaryId, t })),
    ...[...downstream].map(([boundaryId, t]) => ({ side: 'downstream' as const, boundaryId, t })),
  ].sort((left, right) => left.t - right.t || left.boundaryId.localeCompare(right.boundaryId))
  const groups: typeof entries[] = []
  for (const entry of entries) {
    const group = groups.at(-1)
    if (!group || Math.abs(group[0].t - entry.t) > CONTACT_TOLERANCE) groups.push([entry])
    else group.push(entry)
  }
  return groups.map((group, index) => ({
    id: `${contactId}|node:${index}`,
    t: group.reduce((sum, entry) => sum + entry.t, 0) / group.length,
    upstreamBoundaryIds: group.filter((entry) => entry.side === 'upstream').map((entry) => entry.boundaryId).sort(),
    downstreamBoundaryIds: group.filter((entry) => entry.side === 'downstream').map((entry) => entry.boundaryId).sort(),
  }))
}

function contactBands(
  contactId: string,
  upstream: CorridorSectionTopology,
  downstream: CorridorSectionTopology,
  upstreamOffsets: Map<string, number>,
  downstreamOffsets: Map<string, number>,
): CorridorBandContact[] {
  const candidates = upstream.bands.flatMap((source) => {
    const sourceInterval = bandInterval(source, upstreamOffsets)
    const matches = downstream.bands.flatMap((target) => {
      const roleMatch = sourceRoleMatch(source.sourceRole, target.sourceRole)
      if (roleMatch === 'incompatible') return []
      const targetInterval = bandInterval(target, downstreamOffsets)
      const overlapMinT = Math.max(sourceInterval.min, targetInterval.min)
      const overlapMaxT = Math.min(sourceInterval.max, targetInterval.max)
      if (overlapMaxT - overlapMinT <= CONTACT_TOLERANCE) return []
      return [{
        id: `${contactId}|band:${source.id}>${target.id}`,
        upstreamBandId: source.id,
        downstreamBandId: target.id,
        overlapMinT,
        overlapMaxT,
        roleMatch,
        kind: 'continuation' as CorridorBandContact['kind'],
      }]
    })
    const hasExactRole = matches.some((contact) => contact.roleMatch === 'exact')
    return matches
      .filter((contact) => !hasExactRole || contact.roleMatch === 'exact')
      .map(({ roleMatch: _roleMatch, ...contact }) => contact)
  })
  const upstreamCounts = countBy(candidates.map((contact) => contact.upstreamBandId))
  const downstreamCounts = countBy(candidates.map((contact) => contact.downstreamBandId))
  return candidates.map((contact) => {
    const diverges = (upstreamCounts.get(contact.upstreamBandId) ?? 0) > 1
    const merges = (downstreamCounts.get(contact.downstreamBandId) ?? 0) > 1
    return {
      ...contact,
      kind: diverges && merges ? 'complex' : diverges ? 'diverge' : merges ? 'merge' : 'continuation',
    }
  })
}

function sourceRoleMatch(
  sourceRole: string | undefined,
  targetRole: string | undefined,
): 'exact' | 'fallback' | 'incompatible' {
  if (sourceRole !== undefined && targetRole !== undefined) {
    return sourceRole === targetRole ? 'exact' : 'incompatible'
  }
  return 'fallback'
}

function bandInterval(
  band: CorridorBandTopology,
  offsets: Map<string, number>,
): { min: number; max: number } {
  const left = offsets.get(band.leftBoundaryId)
  const right = offsets.get(band.rightBoundaryId)
  if (left === undefined || right === undefined) {
    throw new Error(`Band ${band.id} has an unresolved boundary at its section contact`)
  }
  return { min: Math.min(left, right), max: Math.max(left, right) }
}

function countBy(values: string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return counts
}

function corridorBoundaries(
  road: Road,
  sectionId: string,
  lanes: Lane[],
  bands: CorridorBandTopology[],
): CorridorBoundaryTopology[] {
  const byId = new Map<string, CorridorBoundaryTopology>()
  const boundary = (ordinal: number) => {
    const id = corridorBoundaryId(road.id, sectionId, ordinal)
    const existing = byId.get(id)
    if (existing) return existing
    const created: CorridorBoundaryTopology = { id, ordinal, markings: [] }
    byId.set(id, created)
    return created
  }
  boundary(0)
  for (const band of bands) {
    boundaryById(byId, band.leftBoundaryId).negativeSideBandId = band.id
    boundaryById(byId, band.rightBoundaryId).positiveSideBandId = band.id
  }
  for (const lane of lanes) {
    for (const marking of lane.markings ?? []) {
      const target = boundary(laneBoundaryOrdinal(lane.id, marking.boundary ?? 'outer'))
      if (!target.markings.some((candidate) => sameMarking(candidate, marking))) {
        target.markings.push(structuredClone(marking))
      }
    }
  }
  return [...byId.values()].sort((a, b) => a.ordinal - b.ordinal)
}

function boundaryById(
  boundaries: Map<string, CorridorBoundaryTopology>,
  id: string,
): CorridorBoundaryTopology {
  const boundary = boundaries.get(id)
  if (!boundary) {
    const ordinal = Number(id.split(':').at(-1)?.replace('m', '-'))
    const created: CorridorBoundaryTopology = { id, ordinal, markings: [] }
    boundaries.set(id, created)
    return created
  }
  return boundary
}

function sameMarking(left: LaneMarking, right: LaneMarking): boolean {
  return left.kind === right.kind
    && left.color === right.color
    && left.width === right.width
    && left.sStart === right.sStart
    && left.sEnd === right.sEnd
}
