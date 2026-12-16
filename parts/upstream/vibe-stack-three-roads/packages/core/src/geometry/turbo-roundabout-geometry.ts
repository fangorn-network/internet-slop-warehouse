import type { ArcSegment, LineSegment, Point2, ReferenceLine } from '../model.ts'
import type { TurboBlock, TurboBlockArc } from './turbo-block.ts'
import {
  assertNonOverlappingCorridorBands,
  assertSimpleCorridorBand,
} from './corridor-band-validation.ts'
import { distance } from './math.ts'
import { evaluateGeometrySegment, makeArcSegment, makeLineSegment } from './reference-line.ts'

export type TurboBlockSectorIndex = 0 | 1 | 2 | 3

export interface TurboRoundaboutLaneSpec {
  id: string
  spiralIndex: number
  /** Consecutive turbo-block sectors in increasing travel order. */
  sectors: readonly TurboBlockSectorIndex[]
  /** Offset from the selected spiral, positive to the left of travel. */
  lateralOffset?: number
  width: number
}

export interface TurboRoundaboutCorridorBand {
  leftBoundary: ReferenceLine
  rightBoundary: ReferenceLine
  startEdge: LineSegment
  endEdge: LineSegment
  /** Closed analytic line/arc perimeter with continuous stations. */
  perimeter: ReferenceLine
}

export interface TurboRoundaboutLaneGeometry {
  id: string
  spiralIndex: number
  sectors: TurboBlockSectorIndex[]
  lateralOffset: number
  width: number
  path: ReferenceLine
  corridor: TurboRoundaboutCorridorBand
}

export interface TurboRoundaboutGeometry {
  lanes: TurboRoundaboutLaneGeometry[]
}

/**
 * Builds exact lane paths and offset corridor bands from selected turbo-block sectors.
 * All path and side-boundary joins retain the source block's G1 continuity.
 */
export function buildTurboRoundaboutGeometry(
  block: TurboBlock,
  laneSpecs: readonly TurboRoundaboutLaneSpec[],
): TurboRoundaboutGeometry {
  const ids = new Set<string>()
  const lanes = laneSpecs.map((spec) => {
    if (ids.has(spec.id)) throw new Error(`Duplicate turbo roundabout lane id ${spec.id}`)
    ids.add(spec.id)
    return buildTurboRoundaboutLaneGeometry(block, spec)
  })
  assertNonOverlappingCorridorBands(lanes.map((lane) => ({
    id: lane.id,
    perimeter: lane.corridor.perimeter,
  })))
  return { lanes }
}

export function buildTurboRoundaboutLaneGeometry(
  block: TurboBlock,
  spec: TurboRoundaboutLaneSpec,
): TurboRoundaboutLaneGeometry {
  const sourceArcs = selectedArcs(block, spec)
  const lateralOffset = spec.lateralOffset ?? 0
  validateLaneSpec(spec, lateralOffset)

  const path = offsetReferenceLine(sourceArcs, lateralOffset, spec.id)
  const leftBoundary = offsetReferenceLine(sourceArcs, lateralOffset + spec.width / 2, spec.id)
  const rightBoundary = offsetReferenceLine(sourceArcs, lateralOffset - spec.width / 2, spec.id)
  const startEdge = edgeBetween(referenceStart(leftBoundary), referenceStart(rightBoundary), 0)
  const endEdge = edgeBetween(referenceEnd(leftBoundary), referenceEnd(rightBoundary), 0)
  const perimeter = buildPerimeter(leftBoundary, rightBoundary)
  const corridor = { leftBoundary, rightBoundary, startEdge, endEdge, perimeter }
  assertSimpleCorridorBand({ id: spec.id, perimeter })

  return {
    id: spec.id,
    spiralIndex: spec.spiralIndex,
    sectors: [...spec.sectors],
    lateralOffset,
    width: spec.width,
    path,
    corridor,
  }
}

function selectedArcs(block: TurboBlock, spec: TurboRoundaboutLaneSpec): TurboBlockArc[] {
  if (!Number.isInteger(spec.spiralIndex) || spec.spiralIndex < 0 || spec.spiralIndex >= block.spirals.length) {
    throw new Error(`Turbo roundabout lane ${spec.id} has an invalid spiral index`)
  }
  if (spec.sectors.length === 0) {
    throw new Error(`Turbo roundabout lane ${spec.id} needs at least one sector`)
  }
  for (let index = 0; index < spec.sectors.length; index++) {
    const sector = spec.sectors[index]
    if (!Number.isInteger(sector) || sector < 0 || sector > 3) {
      throw new Error(`Turbo roundabout lane ${spec.id} has an invalid sector index`)
    }
    if (index > 0 && sector !== spec.sectors[index - 1] + 1) {
      throw new Error(`Turbo roundabout lane ${spec.id} sectors must be consecutive and increasing`)
    }
  }
  return spec.sectors.map((sector) => block.spirals[spec.spiralIndex].arcs[sector])
}

function validateLaneSpec(spec: TurboRoundaboutLaneSpec, lateralOffset: number): void {
  if (spec.id.length === 0) throw new Error('Turbo roundabout lane id must not be empty')
  if (!Number.isFinite(spec.width) || spec.width <= 0) {
    throw new Error(`Turbo roundabout lane ${spec.id} width must be positive`)
  }
  if (!Number.isFinite(lateralOffset)) {
    throw new Error(`Turbo roundabout lane ${spec.id} lateral offset must be finite`)
  }
}

function offsetReferenceLine(
  sourceArcs: readonly TurboBlockArc[],
  offset: number,
  laneId: string,
): ReferenceLine {
  let station = 0
  const geometry = sourceArcs.map((source): ArcSegment => {
    const radius = source.radius - offset
    if (radius <= 0) {
      throw new Error(`Turbo roundabout corridor ${laneId} is self-intersecting: offset reaches an arc center`)
    }
    const start = radialPoint(source.center, radius, source.startAngle)
    const sweep = source.endAngle - source.startAngle
    const segment = makeArcSegment(
      station,
      start.x,
      start.y,
      source.startAngle + Math.PI / 2,
      radius * sweep,
      1 / radius,
    )
    station += segment.length
    return segment
  })
  return { geometry }
}

function buildPerimeter(left: ReferenceLine, right: ReferenceLine): ReferenceLine {
  const geometry: Array<ArcSegment | LineSegment> = []
  let station = appendForward(geometry, left.geometry as ArcSegment[], 0)
  station = appendEdge(geometry, referenceEnd(left), referenceEnd(right), station)
  station = appendReverse(geometry, right.geometry as ArcSegment[], station)
  appendEdge(geometry, referenceStart(right), referenceStart(left), station)
  return { geometry }
}

function appendForward(
  output: Array<ArcSegment | LineSegment>,
  segments: readonly ArcSegment[],
  station: number,
): number {
  for (const segment of segments) {
    output.push({ ...segment, s: station })
    station += segment.length
  }
  return station
}

function appendReverse(
  output: Array<ArcSegment | LineSegment>,
  segments: readonly ArcSegment[],
  station: number,
): number {
  for (const segment of [...segments].reverse()) {
    const end = evaluateGeometrySegment(segment, segment.length)
    output.push(makeArcSegment(
      station,
      end.x,
      end.y,
      end.heading + Math.PI,
      segment.length,
      -segment.curvature,
    ))
    station += segment.length
  }
  return station
}

function appendEdge(
  output: Array<ArcSegment | LineSegment>,
  start: Point2,
  end: Point2,
  station: number,
): number {
  const edge = edgeBetween(start, end, station)
  output.push(edge)
  return station + edge.length
}

function edgeBetween(start: Point2, end: Point2, station: number): LineSegment {
  return makeLineSegment(
    station,
    start.x,
    start.y,
    Math.atan2(end.y - start.y, end.x - start.x),
    distance(start, end),
  )
}

function referenceStart(referenceLine: ReferenceLine): Point2 {
  const first = referenceLine.geometry[0]
  return { x: first.x, y: first.y }
}

function referenceEnd(referenceLine: ReferenceLine): Point2 {
  const last = referenceLine.geometry.at(-1)
  if (!last) throw new Error('Turbo roundabout reference line has no geometry')
  return evaluateGeometrySegment(last, last.length)
}

function radialPoint(center: Point2, radius: number, angle: number): Point2 {
  return {
    x: center.x + Math.cos(angle) * radius,
    y: center.y + Math.sin(angle) * radius,
  }
}
