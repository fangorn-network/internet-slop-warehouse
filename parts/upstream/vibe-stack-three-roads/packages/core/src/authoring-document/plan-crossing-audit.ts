import type { Point2 } from '../model.ts'
import {
  findReferenceLineIntersections,
  referenceLinePlanBounds,
  type ReferenceLineIntersectionOptions,
} from '../geometry/reference-line-intersections.ts'
import { referenceLineLength } from '../geometry/reference-line.ts'
import type {
  GradeSeparationIntent,
  JunctionIntent,
  JunctionPort,
  RoadAuthoringDocument,
  RoadStroke,
} from './document.ts'
import { junctionPortId, maneuverPortId } from './junction-ports.ts'

const DEFAULT_STATION_TOLERANCE = 1e-5
const CROSSING_GRID_CELL_SIZE = 128
const CROSSING_BOUNDS_PADDING = 8

export type PlanCrossingClassification =
  | 'topology-covered'
  | 'grade-separation-covered'
  | 'missing'
  | 'multiply-covered'

export interface PlanCrossingAuditOptions {
  /** Applied independently to both road stations when matching authored coverage. */
  stationTolerance?: number
  intersectionOptions?: ReferenceLineIntersectionOptions
}

export interface PlanCrossingAuditEntry {
  leftRoadId: string
  rightRoadId: string
  leftS: number
  rightS: number
  point: Point2
  classification: PlanCrossingClassification
  topologyJunctionIds: string[]
  gradeSeparationIds: string[]
}

export interface PlanCrossingAuditResult {
  ok: boolean
  crossings: PlanCrossingAuditEntry[]
}

/** Audits every transverse plan crossing between authored road strokes. */
export function auditPlanCrossings(
  document: RoadAuthoringDocument,
  options: PlanCrossingAuditOptions = {},
): PlanCrossingAuditResult {
  const stationTolerance = options.stationTolerance ?? DEFAULT_STATION_TOLERANCE
  if (!Number.isFinite(stationTolerance) || stationTolerance < 0) {
    throw new RangeError('stationTolerance must be a non-negative finite number')
  }

  const strokes = [...document.strokes].sort((left, right) => compareText(left.id, right.id))
  const strokeLengths = new Map(strokes.map((stroke) => [
    stroke.id,
    referenceLineLength({ geometry: stroke.geometry }),
  ]))
  const junctionsByRoad = ownersByRoad(
    document.junctions,
    (junction) => junction.ports.map(({ roadId }) => roadId),
  )
  const separationsByRoad = ownersByRoad(
    document.gradeSeparations ?? [],
    (separation) => [
      separation.upperRoad.roadId,
      separation.lowerRoad.roadId,
    ],
  )
  const crossings: PlanCrossingAuditEntry[] = []

  for (const [leftIndex, rightIndex] of candidateStrokePairs(strokes)) {
      const left = strokes[leftIndex]
      const right = strokes[rightIndex]
      for (const intersection of findReferenceLineIntersections(
        { geometry: left.geometry },
        { geometry: right.geometry },
        options.intersectionOptions,
      )) {
        const topologyJunctionIds = sharedOwners(
          junctionsByRoad.get(left.id),
          junctionsByRoad.get(right.id),
        )
          .filter((junction) => junctionCoversCrossing(
            junction,
            left,
            right,
            intersection.leftS,
            intersection.rightS,
            strokeLengths,
            stationTolerance,
          ))
          .map((junction) => junction.id)
          .sort(compareText)
        const gradeSeparationIds = sharedOwners(
          separationsByRoad.get(left.id),
          separationsByRoad.get(right.id),
        )
          .filter((intent) => gradeSeparationCoversCrossing(
            intent,
            left.id,
            right.id,
            intersection.leftS,
            intersection.rightS,
            stationTolerance,
          ))
          .map((intent) => intent.id)
          .sort(compareText)

        crossings.push({
          leftRoadId: left.id,
          rightRoadId: right.id,
          leftS: intersection.leftS,
          rightS: intersection.rightS,
          point: intersection.point,
          classification: classify(topologyJunctionIds.length, gradeSeparationIds.length),
          topologyJunctionIds,
          gradeSeparationIds,
        })
      }
  }

  crossings.sort(compareCrossings)
  return {
    ok: crossings.every((crossing) => crossing.classification !== 'missing'
      && crossing.classification !== 'multiply-covered'),
    crossings,
  }
}

function ownersByRoad<T extends { id: string }>(
  owners: readonly T[],
  roadIds: (owner: T) => readonly string[],
): Map<string, T[]> {
  const index = new Map<string, T[]>()
  for (const owner of owners) {
    for (const roadId of new Set(roadIds(owner))) {
      const values = index.get(roadId)
      if (values) values.push(owner)
      else index.set(roadId, [owner])
    }
  }
  return index
}

function sharedOwners<T extends { id: string }>(
  left: readonly T[] | undefined,
  right: readonly T[] | undefined,
): T[] {
  if (!left || !right) return []
  const rightIds = new Set(right.map(({ id }) => id))
  return left.filter(({ id }) => rightIds.has(id))
}

function candidateStrokePairs(strokes: readonly RoadStroke[]): Array<[number, number]> {
  const cells = new Map<string, number[]>()
  strokes.forEach((stroke, index) => {
    const bounds = referenceLinePlanBounds({ geometry: stroke.geometry })
    const minX = Math.floor((bounds.minX - CROSSING_BOUNDS_PADDING) / CROSSING_GRID_CELL_SIZE)
    const maxX = Math.floor((bounds.maxX + CROSSING_BOUNDS_PADDING) / CROSSING_GRID_CELL_SIZE)
    const minY = Math.floor((bounds.minY - CROSSING_BOUNDS_PADDING) / CROSSING_GRID_CELL_SIZE)
    const maxY = Math.floor((bounds.maxY + CROSSING_BOUNDS_PADDING) / CROSSING_GRID_CELL_SIZE)
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        const key = `${x}:${y}`
        const values = cells.get(key)
        if (values) values.push(index)
        else cells.set(key, [index])
      }
    }
  })
  const keys = new Set<string>()
  for (const indexes of cells.values()) {
    for (let left = 0; left < indexes.length; left++) {
      for (let right = left + 1; right < indexes.length; right++) {
        const a = Math.min(indexes[left]!, indexes[right]!)
        const b = Math.max(indexes[left]!, indexes[right]!)
        if (a !== b) keys.add(`${a}:${b}`)
      }
    }
  }
  return [...keys]
    .map((key): [number, number] => {
      const separator = key.indexOf(':')
      return [Number(key.slice(0, separator)), Number(key.slice(separator + 1))]
    })
    .sort((left, right) => left[0] - right[0] || left[1] - right[1])
}

function junctionCoversCrossing(
  junction: JunctionIntent,
  left: RoadStroke,
  right: RoadStroke,
  leftS: number,
  rightS: number,
  strokeLengths: Map<string, number>,
  tolerance: number,
): boolean {
  const leftPorts = matchingPorts(junction, left.id, leftS, strokeLengths, tolerance)
  const rightPorts = matchingPorts(junction, right.id, rightS, strokeLengths, tolerance)
  if (leftPorts.length === 0 || rightPorts.length === 0) return false

  // Crossing junctions model continuous streams at their ports and may have no turning maneuvers.
  if (junction.kind === 'crossing') return true

  const leftPortIds = new Set(leftPorts.map(junctionPortId))
  const rightPortIds = new Set(rightPorts.map(junctionPortId))
  return junction.maneuvers.some((maneuver) => {
    if (maneuver.fromRoadId === left.id && maneuver.toRoadId === right.id) {
      return maneuverUsesPorts(
        junction,
        maneuver.fromRoadId,
        maneuver.fromPortId,
        leftPortIds,
        maneuver.toRoadId,
        maneuver.toPortId,
        rightPortIds,
      )
    }
    if (maneuver.fromRoadId === right.id && maneuver.toRoadId === left.id) {
      return maneuverUsesPorts(
        junction,
        maneuver.fromRoadId,
        maneuver.fromPortId,
        rightPortIds,
        maneuver.toRoadId,
        maneuver.toPortId,
        leftPortIds,
      )
    }
    return false
  })
}

function matchingPorts(
  junction: JunctionIntent,
  roadId: string,
  crossingS: number,
  strokeLengths: Map<string, number>,
  tolerance: number,
): JunctionPort[] {
  const roadLength = strokeLengths.get(roadId)
  if (roadLength === undefined) return []
  return junction.ports.filter((port) => port.roadId === roadId
    && Math.abs(portStation(port, roadLength) - crossingS) <= tolerance)
}

function portStation(port: JunctionPort, roadLength: number): number {
  return port.s ?? (port.contactPoint === 'start' ? 0 : roadLength)
}

function maneuverUsesPorts(
  junction: JunctionIntent,
  fromRoadId: string,
  fromPortId: string | undefined,
  matchingFromPortIds: Set<string>,
  toRoadId: string,
  toPortId: string | undefined,
  matchingToPortIds: Set<string>,
): boolean {
  const resolvedFromPortId = maneuverPortId(junction, fromRoadId, fromPortId)
  const resolvedToPortId = maneuverPortId(junction, toRoadId, toPortId)
  return resolvedFromPortId !== undefined
    && resolvedToPortId !== undefined
    && matchingFromPortIds.has(resolvedFromPortId)
    && matchingToPortIds.has(resolvedToPortId)
}

function gradeSeparationCoversCrossing(
  intent: GradeSeparationIntent,
  leftRoadId: string,
  rightRoadId: string,
  leftS: number,
  rightS: number,
  tolerance: number,
): boolean {
  if (intent.upperRoad.roadId === leftRoadId && intent.lowerRoad.roadId === rightRoadId) {
    return stationsMatch(intent.upperRoad.s, leftS, intent.lowerRoad.s, rightS, tolerance)
  }
  if (intent.upperRoad.roadId === rightRoadId && intent.lowerRoad.roadId === leftRoadId) {
    return stationsMatch(intent.upperRoad.s, rightS, intent.lowerRoad.s, leftS, tolerance)
  }
  return false
}

function stationsMatch(
  firstIntentS: number,
  firstCrossingS: number,
  secondIntentS: number,
  secondCrossingS: number,
  tolerance: number,
): boolean {
  return Math.abs(firstIntentS - firstCrossingS) <= tolerance
    && Math.abs(secondIntentS - secondCrossingS) <= tolerance
}

function classify(
  topologyCount: number,
  gradeSeparationCount: number,
): PlanCrossingClassification {
  const coverageCount = topologyCount + gradeSeparationCount
  if (coverageCount === 0) return 'missing'
  if (coverageCount > 1) return 'multiply-covered'
  return topologyCount === 1 ? 'topology-covered' : 'grade-separation-covered'
}

function compareCrossings(left: PlanCrossingAuditEntry, right: PlanCrossingAuditEntry): number {
  return compareText(left.leftRoadId, right.leftRoadId)
    || compareText(left.rightRoadId, right.rightRoadId)
    || left.leftS - right.leftS
    || left.rightS - right.rightS
    || left.point.x - right.point.x
    || left.point.y - right.point.y
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}
