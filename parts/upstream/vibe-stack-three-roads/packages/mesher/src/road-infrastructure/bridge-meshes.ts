import {
  findLaneSection,
  laneOffsetsAt,
  roadLateralExtentAt,
  type Road,
  type RoadNetwork,
  type RoadPhysicalTopology,
  type RoadStructure,
} from '@three-roads/core'
import { appendAlignmentPrism } from './alignment-sweep.ts'
import { InfrastructureInstanceCollector } from './instance-batches.ts'
import { roadPoint, roadSample, roadTransform, stations } from './road-sampling.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import { appendSweptProfile, type SweptProfilePoint } from './swept-profile.ts'
import type { InfrastructurePoint, InfrastructureStructuralMesh, RoadInfrastructureBuildOptions } from './types.ts'

const DECK_TOP_DROP = 0.04
const SOFFIT_HALF_RATIO = 0.34
const CANTILEVER_HALF_RATIO = 0.62
const PIER_SPACING = 32
const PIER_END_CLEARANCE = 10
const MINIMUM_PIER_HEIGHT = 2.2
const PIER_ROAD_CLEARANCE = 2.25
const PIER_PROTECTED_LANE_TYPES = new Set([
  'driving', 'shoulder', 'biking', 'parking', 'tram', 'rail', 'restricted',
  'entry', 'exit', 'on-ramp', 'off-ramp', 'shared', 'bus', 'stop',
])

export function buildBridgeInfrastructure(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  collector: InfrastructureInstanceCollector,
  options: Required<RoadInfrastructureBuildOptions>,
  continuingEnds: ReadonlySet<string> = new Set(),
): InfrastructureStructuralMesh[] {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  return physicalTopology.roadStructures.flatMap((structure) => {
    if (structure.kind !== 'bridge') return []
    const road = roads.get(structure.roadId)
    if (!road) throw new Error(`Bridge structure ${structure.id} has no road`)
    addBridgeInstances(structure, road, collector)
    return buildBridgeMeshes(structure, road, roads, options, continuingEnds)
  })
}

function buildBridgeMeshes(
  structure: RoadStructure,
  road: Road,
  roads: Map<string, Road>,
  options: Required<RoadInfrastructureBuildOptions>,
  continuingEnds: ReadonlySet<string>,
): InfrastructureStructuralMesh[] {
  const result: InfrastructureStructuralMesh[] = []
  const stationValues = stations(structure.sStart, structure.sEnd, Math.min(5, options.structuralSampleLength), true)
  const deck = buildDeck(structure, road, stationValues)
  if (deck) result.push(deck)
  for (const side of ['left', 'right'] as const) {
    result.push(...buildParapet(structure, road, side, stationValues, options))
  }
  result.push(...buildPiers(structure, road, roads, options))
  for (const end of ['start', 'end'] as const) {
    // A bridge run that continues into an adjoining structure or a structural
    // junction has no free end there, so no abutment or wing walls.
    if (continuingEnds.has(`${structure.id}|${end}`)) continue
    result.push(buildAbutment(structure, road, end, options))
  }
  return result
}

/** Haunched single-cell box-girder cross-section swept over the structure interval. */
export function buildDeck(
  structure: RoadStructure,
  road: Road,
  stationValues: number[],
): InfrastructureStructuralMesh | undefined {
  const builder = new InfrastructureStructuralMeshBuilder()
  appendSweptProfile(builder, {
    road,
    stationValues,
    capEnds: true,
    profileAt: (s) => deckProfile(structure, road, s),
  })
  return builder.build(`${structure.id}|deck`, 'bridge-deck', 'bridge-concrete', {
    sourceId: structure.id, ownerId: structure.id, roadId: road.id, structureId: structure.id,
    rule: 'authored-bridge-deck',
  })
}

function deckProfile(structure: RoadStructure, road: Road, s: number): SweptProfilePoint[] {
  const bounds = structureBoundsAt(structure, road, s)
  const center = (bounds.tA + bounds.tB) / 2
  const halfWidth = Math.max(0.5, (bounds.tB - bounds.tA) / 2)
  const depth = deckDepth(structure)
  const dripDepth = Math.min(0.34, depth * 0.42)
  const cantileverDepth = Math.min(0.58, depth * 0.72)
  const top = -DECK_TOP_DROP
  return [
    { t: center - halfWidth * SOFFIT_HALF_RATIO, h: top - depth },
    { t: center - halfWidth * CANTILEVER_HALF_RATIO, h: top - cantileverDepth },
    { t: center - halfWidth, h: top - dripDepth },
    { t: center - halfWidth, h: top },
    { t: center + halfWidth, h: top },
    { t: center + halfWidth, h: top - dripDepth },
    { t: center + halfWidth * CANTILEVER_HALF_RATIO, h: top - cantileverDepth },
    { t: center + halfWidth * SOFFIT_HALF_RATIO, h: top - depth },
  ]
}

export function deckDepth(structure: RoadStructure): number {
  return Math.max(0.7, structure.structuralThickness)
}

/** German-style bridge cap: edge beam and upstand in concrete, handrail and posts in steel. */
export function buildParapet(
  structure: RoadStructure,
  road: Road,
  side: 'left' | 'right',
  stationValues: number[],
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const inward = side === 'left' ? -1 : 1
  const edgeAt = (s: number): number => {
    const bounds = structureBoundsAt(structure, road, s)
    return side === 'left' ? bounds.tB : bounds.tA
  }
  const concrete = new InfrastructureStructuralMeshBuilder()
  appendAlignmentPrism(concrete, {
    road, stationValues, width: 0.5,
    lateralAt: (s) => edgeAt(s) + inward * 0.19,
    bottomHeight: -DECK_TOP_DROP - Math.min(0.34, deckDepth(structure) * 0.42),
    topHeight: 0.1,
  })
  appendAlignmentPrism(concrete, {
    road, stationValues, width: 0.22,
    lateralAt: (s) => edgeAt(s) + inward * 0.15,
    bottomHeight: 0.06,
    topHeight: 0.58,
  })
  const steel = new InfrastructureStructuralMeshBuilder()
  for (const [bottom, top] of [[1.04, 1.12], [0.78, 0.84]] as const) {
    appendAlignmentPrism(steel, {
      road, stationValues, width: 0.07,
      lateralAt: (s) => edgeAt(s) + inward * 0.15,
      bottomHeight: bottom,
      topHeight: top,
    })
  }
  for (const s of stations(structure.sStart + 1.25, structure.sEnd - 1.25, 2.5, true)) {
    appendAlignmentPrism(steel, {
      road, stationValues: [s - 0.035, s + 0.035], width: 0.07,
      lateralAt: (station) => edgeAt(station) + inward * 0.15,
      bottomHeight: 0.55,
      topHeight: 1.06,
    })
  }
  const provenance = {
    sourceId: structure.id, ownerId: structure.id, roadId: road.id, structureId: structure.id,
    rule: 'bridge-edge-parapet',
  }
  return [
    concrete.build(`${structure.id}|parapet|${side}`, 'bridge-parapet', 'parapet-concrete', provenance)!,
    steel.build(`${structure.id}|parapet-railing|${side}`, 'bridge-parapet', 'railing-steel', provenance)!,
  ]
}

interface PierPlan {
  s: number
  groundZ: number
  sourceId: string
  ownerId: string
  rule: string
}

function buildPiers(
  structure: RoadStructure,
  road: Road,
  roads: Map<string, Road>,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const plans = pierPlans(structure, road, roads, options)
  return plans.flatMap((plan) => {
    const mesh = buildPier(structure, road, plan)
    return mesh ? [mesh] : []
  })
}

/** Regular viaduct spans, shifted away from every protected road surface. */
function pierPlans(
  structure: RoadStructure,
  road: Road,
  roads: Map<string, Road>,
  options: Required<RoadInfrastructureBuildOptions>,
): PierPlan[] {
  const length = structure.sEnd - structure.sStart
  const spanCount = length >= PIER_END_CLEARANCE * 2 + 10
    ? Math.max(2, Math.ceil(length / PIER_SPACING))
    : 1
  const spaced: PierPlan[] = []
  for (let index = 1; index < spanCount; index++) {
    const idealS = structure.sStart + (length * index) / spanCount
    if (idealS < structure.sStart + PIER_END_CLEARANCE || idealS > structure.sEnd - PIER_END_CLEARANCE) continue
    const s = nearestClearPierStation(structure, road, idealS, roads)
    if (s === undefined || spaced.some((candidate) => Math.abs(candidate.s - s) < 6)) continue
    spaced.push({
      s, groundZ: options.terrainElevation, sourceId: structure.id, ownerId: structure.id,
      rule: 'viaduct-span-pier',
    })
  }
  return spaced.sort((left, right) => left.s - right.s)
}

function nearestClearPierStation(
  structure: RoadStructure,
  road: Road,
  idealS: number,
  roads: Map<string, Road>,
): number | undefined {
  const candidates = stations(
    structure.sStart + PIER_END_CLEARANCE,
    structure.sEnd - PIER_END_CLEARANCE,
    1,
    true,
  ).sort((left, right) => Math.abs(left - idealS) - Math.abs(right - idealS))
  for (const station of candidates) {
    if (pierFootprintIsClear(structure, road, station, roads)) return station
  }
  return undefined
}

function pierFootprintIsClear(
  structure: RoadStructure,
  road: Road,
  station: number,
  roads: Map<string, Road>,
): boolean {
  const bounds = structureBoundsAt(structure, road, station)
  const centerT = (bounds.tA + bounds.tB) / 2
  const center = roadPoint(road, station, centerT)
  const soffitZ = center.z - DECK_TOP_DROP - deckDepth(structure)
  for (const otherRoad of roads.values()) {
    if (otherRoad.id === road.id) continue
    const values = stations(0, otherRoad.length, 4, true)
    for (let index = 0; index < values.length - 1; index++) {
      const s0 = values[index]!
      const s1 = values[index + 1]!
      const p0 = roadPoint(otherRoad, s0, 0)
      const p1 = roadPoint(otherRoad, s1, 0)
      if (Math.max(p0.z, p1.z) >= soffitZ - 0.2) continue
      const nearest = nearestSegmentParameter(center.x, center.y, p0.x, p0.y, p1.x, p1.y)
      const lowerS = s0 + (s1 - s0) * nearest
      const lowerCenter = roadPoint(otherRoad, lowerS, 0)
      const maximumExtent = roadLateralExtentAt(otherRoad, lowerS)
      const centerlineDistance = Math.hypot(center.x - lowerCenter.x, center.y - lowerCenter.y)
      if (centerlineDistance > Math.max(
        Math.abs(maximumExtent.minimumT),
        Math.abs(maximumExtent.maximumT),
      ) + PIER_ROAD_CLEARANCE) continue
      const section = findLaneSection(otherRoad, lowerS)
      for (const lane of section.lanes) {
        if (!PIER_PROTECTED_LANE_TYPES.has(lane.type)) continue
        const offsets = laneOffsetsAt(section, lane.id, lowerS - section.s)
        const inner = roadPoint(otherRoad, lowerS, offsets.inner)
        const outer = roadPoint(otherRoad, lowerS, offsets.outer)
        if (pointSegmentDistanceSquared(
          center.x, center.y,
          inner.x, inner.y,
          outer.x, outer.y,
        ) <= PIER_ROAD_CLEARANCE ** 2) return false
      }
    }
  }
  return true
}

function nearestSegmentParameter(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax
  const dy = by - ay
  const lengthSquared = dx * dx + dy * dy
  return lengthSquared === 0
    ? 0
    : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
}

function pointSegmentDistanceSquared(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax
  const dy = by - ay
  const t = nearestSegmentParameter(px, py, ax, ay, bx, by)
  const x = ax + dx * t
  const y = ay + dy * t
  return (px - x) ** 2 + (py - y) ** 2
}

/** Tapered elliptical stem with a hammerhead cap and a ground plinth. */
function buildPier(
  structure: RoadStructure,
  road: Road,
  plan: PierPlan,
): InfrastructureStructuralMesh | undefined {
  const bounds = structureBoundsAt(structure, road, plan.s)
  const center = (bounds.tA + bounds.tB) / 2
  const halfWidth = Math.max(0.5, (bounds.tB - bounds.tA) / 2)
  const surface = roadPoint(road, plan.s, center)
  const soffitZ = surface.z - DECK_TOP_DROP - deckDepth(structure)
  const height = soffitZ - plan.groundZ
  if (height < MINIMUM_PIER_HEIGHT) return undefined

  const sample = roadSample(road, plan.s)
  const forward = { x: Math.cos(sample.heading), y: Math.sin(sample.heading) }
  const left = { x: -forward.y, y: forward.x }
  const at = (along: number, lateral: number, z: number): InfrastructurePoint => ({
    x: surface.x + forward.x * along + left.x * lateral,
    y: surface.y + forward.y * along + left.y * lateral,
    z,
  })

  const builder = new InfrastructureStructuralMeshBuilder()
  const capHeight = Math.min(1.1, Math.max(0.6, height * 0.22))
  const shaftTopZ = soffitZ - capHeight
  const lateralSemi = Math.min(1.3, Math.max(0.8, halfWidth * 0.4))
  const alongSemi = Math.min(1, Math.max(0.6, deckDepth(structure) * 0.7))
  const taper = Math.min(1.25, 1 + height * 0.018)
  appendEllipticShaft(builder, at, {
    baseZ: plan.groundZ - 0.4,
    topZ: shaftTopZ,
    topLateralSemi: lateralSemi,
    topAlongSemi: alongSemi,
    baseScale: taper,
  })
  appendLoftedBox(builder, at, {
    bottom: { alongHalf: alongSemi + 0.2, lateralHalf: lateralSemi + 0.3, z: shaftTopZ },
    top: {
      alongHalf: alongSemi + 0.2,
      lateralHalf: Math.max(lateralSemi + 0.3, halfWidth * SOFFIT_HALF_RATIO * 0.95),
      z: soffitZ - 0.02,
    },
  })
  appendLoftedBox(builder, at, {
    bottom: { alongHalf: alongSemi + 0.45, lateralHalf: lateralSemi * taper + 0.3, z: plan.groundZ - 0.45 },
    top: { alongHalf: alongSemi + 0.45, lateralHalf: lateralSemi * taper + 0.3, z: plan.groundZ + 0.12 },
  })
  const mesh = builder.build(
    `${structure.id}|pier|${plan.s.toFixed(1)}`, 'bridge-pier', 'bridge-concrete',
    {
      sourceId: plan.sourceId, ownerId: plan.ownerId, roadId: road.id, structureId: structure.id,
      station: plan.s, rule: plan.rule,
    },
  )
  return mesh
}

interface EllipticShaftSpec {
  baseZ: number
  topZ: number
  topLateralSemi: number
  topAlongSemi: number
  baseScale: number
}

function appendEllipticShaft(
  builder: InfrastructureStructuralMeshBuilder,
  at: (along: number, lateral: number, z: number) => InfrastructurePoint,
  spec: EllipticShaftSpec,
): void {
  const segments = 12
  const ring = (z: number, scale: number): number[] =>
    Array.from({ length: segments }, (_, index) => {
      const angle = (index / segments) * Math.PI * 2
      return builder.addVertex(
        at(Math.cos(angle) * spec.topAlongSemi * scale, Math.sin(angle) * spec.topLateralSemi * scale, z),
        z, index / segments,
      )
    })
  const bottom = ring(spec.baseZ, spec.baseScale)
  const top = ring(spec.topZ, 1)
  for (let index = 0; index < segments; index++) {
    const next = (index + 1) % segments
    builder.addQuad(bottom[index]!, bottom[next]!, top[next]!, top[index]!)
  }
}

interface LoftedRect {
  alongHalf: number
  lateralHalf: number
  z: number
}

function appendLoftedBox(
  builder: InfrastructureStructuralMeshBuilder,
  at: (along: number, lateral: number, z: number) => InfrastructurePoint,
  spec: { bottom: LoftedRect; top: LoftedRect },
): void {
  const corners = (rect: LoftedRect): number[] => [
    builder.addVertex(at(-rect.alongHalf, -rect.lateralHalf, rect.z)),
    builder.addVertex(at(rect.alongHalf, -rect.lateralHalf, rect.z)),
    builder.addVertex(at(rect.alongHalf, rect.lateralHalf, rect.z)),
    builder.addVertex(at(-rect.alongHalf, rect.lateralHalf, rect.z)),
  ]
  const bottom = corners(spec.bottom)
  const top = corners(spec.top)
  builder.addQuad(bottom[0]!, bottom[3]!, bottom[2]!, bottom[1]!)
  builder.addQuad(top[0]!, top[1]!, top[2]!, top[3]!)
  for (let index = 0; index < 4; index++) {
    const next = (index + 1) % 4
    builder.addQuad(bottom[index]!, bottom[next]!, top[next]!, top[index]!)
  }
}

/** Compact vertical end wall contained by the authored road envelope. */
function buildAbutment(
  structure: RoadStructure,
  road: Road,
  end: 'start' | 'end',
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh {
  const s = end === 'start' ? structure.sStart : structure.sEnd
  const bounds = structureBoundsAt(structure, road, s)
  const center = (bounds.tA + bounds.tB) / 2
  const width = bounds.tB - bounds.tA
  const surface = roadPoint(road, s, center)
  const soffitZ = surface.z - DECK_TOP_DROP - deckDepth(structure)
  const groundZ = options.terrainElevation
  const wallTopZ = Math.max(groundZ + 0.1, soffitZ - 0.05)

  const sample = roadSample(road, s)
  const forward = { x: Math.cos(sample.heading), y: Math.sin(sample.heading) }
  const left = { x: -forward.y, y: forward.x }
  const backward = end === 'start'
    ? { x: -forward.x, y: -forward.y }
    : forward
  const at = (along: number, lateral: number, z: number): InfrastructurePoint => ({
    x: surface.x + backward.x * along + left.x * lateral,
    y: surface.y + backward.y * along + left.y * lateral,
    z,
  })

  const builder = new InfrastructureStructuralMeshBuilder()
  appendLoftedBox(builder, at, {
    bottom: { alongHalf: 0.6, lateralHalf: width / 2 + 0.4, z: groundZ - 0.4 },
    top: { alongHalf: 0.6, lateralHalf: width / 2 + 0.4, z: wallTopZ },
  })
  return builder.build(
    `${structure.id}|abutment|${end}`, 'bridge-abutment', 'bridge-concrete',
    {
      sourceId: structure.id, ownerId: structure.id, roadId: road.id, structureId: structure.id,
      station: s, rule: 'terrain-to-deck-bridge-abutment',
    },
  )!
}

function addBridgeInstances(
  structure: RoadStructure,
  road: Road,
  collector: InfrastructureInstanceCollector,
): void {
  for (const s of [structure.sStart, structure.sEnd]) {
    const bounds = structureBoundsAt(structure, road, s)
    collector.add('expansion-joint', 'expansion-joint-steel', {
      id: `${structure.id}|expansion-joint|${s.toFixed(3)}`,
      transform: roadTransform(road, s, (bounds.tA + bounds.tB) / 2, {
        x: 0.5, y: bounds.tB - bounds.tA, z: 0.025,
      }, 0.0125),
      provenance: { sourceId: structure.id, ownerId: structure.id, roadId: road.id, structureId: structure.id, station: s, rule: 'bridge-deck-end' },
    })
  }
}

interface LateralBounds {
  tA: number
  tB: number
}

function structureBoundsAt(structure: RoadStructure, road: Road, s: number): LateralBounds {
  if (structure.lateralExtentMode !== 'road-surface') {
    return { tA: structure.deckTMin, tB: structure.deckTMax }
  }
  const extent = roadLateralExtentAt(road, s)
  return {
    tA: extent.minimumT - structure.minimumLateralClearance,
    tB: extent.maximumT + structure.minimumLateralClearance,
  }
}
