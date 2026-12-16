import type {
  LaneOperationIntent,
  LaneObjectIntent,
  RoadStroke,
  RoadSurfaceElevationIntent,
  WeavingSectionIntent,
} from './document.ts'
import { referenceLineLength } from '../geometry/reference-line.ts'
import {
  objectStationRange,
  remapObjectAfterTrim,
  remapRangeAfterTrim,
  remapStationAfterTrim,
  type StationRange,
  type TrimmedRoadStationFrame,
} from './road-station-remap.ts'

const EPSILON = 1e-7

export type AutomaticSplitSide = 'first' | 'second'

export interface AutomaticSplitFrame {
  splitStation: number
  sourceLength: number
}

export interface AutomaticSplitRangeResult<T> {
  side: AutomaticSplitSide
  value: T
}

/**
 * Places one source range onto a generated split child. Intact physical length
 * wins whenever either child can own it. Only callers that know their source
 * is semantically fragmentable opt into two generated parts.
 */
export function fitRangeForAutomaticSplit<T extends StationRange>(
  value: T,
  split: AutomaticSplitFrame,
  options: { fragmentWhenNecessary?: boolean; forcedSide?: AutomaticSplitSide } = {},
): AutomaticSplitRangeResult<T>[] {
  if (options.forcedSide) {
    return [{
      side: options.forcedSide,
      value: remapRangeAfterTrim(value, stationFrame(split, options.forcedSide)),
    }]
  }
  if (value.sEnd <= split.splitStation + EPSILON) return [{ side: 'first', value }]
  if (value.sStart >= split.splitStation - EPSILON) {
    return [{
      side: 'second',
      value: remapRangeAfterTrim(value, stationFrame(split, 'second')),
    }]
  }

  const physicalLength = Math.max(0, value.sEnd - value.sStart)
  const firstLength = split.splitStation
  const secondLength = split.sourceLength - split.splitStation
  const fittingSides = (['first', 'second'] as const).filter((side) =>
    physicalLength <= childLength(split, side) + EPSILON)
  if (fittingSides.length > 0) {
    const side = greatestOverlapSide(value, split, fittingSides)
    return [{ side, value: remapRangeAfterTrim(value, stationFrame(split, side)) }]
  }

  if (options.fragmentWhenNecessary) {
    const firstEnd = Math.min(value.sEnd, split.splitStation)
    const secondStart = Math.max(value.sStart, split.splitStation)
    const parts: AutomaticSplitRangeResult<T>[] = []
    if (firstEnd > value.sStart + EPSILON) {
      parts.push({ side: 'first', value: { ...value, sEnd: firstEnd } })
    }
    if (value.sEnd > secondStart + EPSILON) {
      parts.push({
        side: 'second',
        value: {
          ...value,
          sStart: secondStart - split.splitStation,
          sEnd: value.sEnd - split.splitStation,
        },
      })
    }
    if (parts.length > 0) return parts
  }

  const side = greatestOverlapSide(value, split, ['first', 'second'])
  return [{ side, value: remapRangeAfterTrim(value, stationFrame(split, side)) }]
}

export function fitObjectForAutomaticSplit(
  object: LaneObjectIntent,
  split: AutomaticSplitFrame,
  forcedSide?: AutomaticSplitSide,
): AutomaticSplitRangeResult<LaneObjectIntent> {
  const [placement] = fitRangeForAutomaticSplit(objectStationRange(object), split, { forcedSide })
  const side = placement?.side ?? 'first'
  return {
    side,
    value: remapObjectAfterTrim(object, stationFrame(split, side)),
  }
}

export function remapStationForAutomaticSplit(
  station: number,
  split: AutomaticSplitFrame,
  forcedSide?: AutomaticSplitSide,
): { side: AutomaticSplitSide; station: number } {
  const side = forcedSide ?? (station <= split.splitStation + EPSILON ? 'first' : 'second')
  return {
    side,
    station: remapStationAfterTrim(station, stationFrame(split, side)),
  }
}

export function fitSurfaceElevationAfterAutomaticSplit(
  elevation: RoadSurfaceElevationIntent,
  split: AutomaticSplitFrame,
  forcedSide?: AutomaticSplitSide,
): AutomaticSplitRangeResult<RoadSurfaceElevationIntent> {
  const [placement] = fitRangeForAutomaticSplit(elevation, split, { forcedSide })
  return {
    side: placement!.side,
    value: fitSurfaceElevationSpan(placement!.value),
  }
}

export function fitSurfaceElevationAfterTrim(
  elevation: RoadSurfaceElevationIntent,
  frame: TrimmedRoadStationFrame,
): RoadSurfaceElevationIntent {
  return fitSurfaceElevationSpan(remapRangeAfterTrim(elevation, frame))
}

export function fitWeavingAfterAutomaticSplit(
  weaving: WeavingSectionIntent,
  split: AutomaticSplitFrame,
): AutomaticSplitRangeResult<WeavingSectionIntent> {
  const [placement] = fitRangeForAutomaticSplit(weaving, split)
  return {
    side: placement!.side,
    value: fitWeavingSpan(placement!.value),
  }
}

export function fitWeavingAfterTrim(
  weaving: WeavingSectionIntent,
  frame: TrimmedRoadStationFrame,
): WeavingSectionIntent {
  return fitWeavingSpan(remapRangeAfterTrim(weaving, frame))
}

/** Lane operations must land exactly on compiled lane-section boundaries. */
export function alignLaneOperationToStroke(
  operation: LaneOperationIntent,
  stroke: RoadStroke,
): LaneOperationIntent {
  const roadLength = referenceLineLength({ geometry: stroke.geometry })
  const boundaries = [...new Set([
    0,
    roadLength,
    ...stroke.templateSpans.flatMap((span) => [span.s, span.s + (span.transitionLength ?? 0)]),
  ].filter((station) => station >= 0 && station <= roadLength))]
    .sort((left, right) => left - right)
  const candidates = boundaries.flatMap((sStart, startIndex) =>
    boundaries.slice(startIndex + 1).map((sEnd) => ({
      sStart,
      sEnd,
      cost: Math.abs(sStart - operation.sStart) + Math.abs(sEnd - operation.sEnd),
      overlap: Math.max(0, Math.min(sEnd, operation.sEnd) - Math.max(sStart, operation.sStart)),
    })))
  const best = candidates.sort((left, right) =>
    Number(right.overlap > EPSILON) - Number(left.overlap > EPSILON)
      || left.cost - right.cost
      || Math.abs((left.sEnd - left.sStart) - (operation.sEnd - operation.sStart))
      || left.sStart - right.sStart)[0]
  return best
    ? { ...operation, sStart: best.sStart, sEnd: best.sEnd }
    : { ...operation, sStart: 0, sEnd: roadLength }
}

export function stationFrame(
  split: AutomaticSplitFrame,
  side: AutomaticSplitSide,
): TrimmedRoadStationFrame {
  return side === 'first'
    ? { start: 0, length: split.splitStation }
    : { start: split.splitStation, length: split.sourceLength - split.splitStation }
}

function childLength(split: AutomaticSplitFrame, side: AutomaticSplitSide): number {
  return side === 'first' ? split.splitStation : split.sourceLength - split.splitStation
}

function fitSurfaceElevationSpan(
  value: RoadSurfaceElevationIntent,
): RoadSurfaceElevationIntent {
  return {
    ...value,
    rampLength: Math.min(value.rampLength, Math.max(EPSILON, (value.sEnd - value.sStart) * 0.5)),
  }
}

function fitWeavingSpan(value: WeavingSectionIntent): WeavingSectionIntent {
  const length = value.sEnd - value.sStart
  return {
    ...value,
    ...(value.minimumLength === undefined ? {} : { minimumLength: Math.min(value.minimumLength, length) }),
  }
}

function greatestOverlapSide(
  value: StationRange,
  split: AutomaticSplitFrame,
  candidates: readonly AutomaticSplitSide[],
): AutomaticSplitSide {
  const overlap = (side: AutomaticSplitSide): number => side === 'first'
    ? Math.max(0, Math.min(value.sEnd, split.splitStation) - Math.max(0, value.sStart))
    : Math.max(0, Math.min(value.sEnd, split.sourceLength) - Math.max(split.splitStation, value.sStart))
  const first = candidates[0] ?? 'first'
  return candidates.reduce((best, side) => {
    const difference = overlap(side) - overlap(best)
    if (difference > EPSILON) return side
    if (Math.abs(difference) <= EPSILON) {
      const center = (value.sStart + value.sEnd) * 0.5
      return center <= split.splitStation ? 'first' : 'second'
    }
    return best
  }, first)
}
