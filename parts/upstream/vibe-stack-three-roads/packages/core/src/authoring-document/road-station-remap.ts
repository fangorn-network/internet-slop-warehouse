import type { LaneObjectIntent } from './document.ts'

const EPSILON = 1e-7

export interface TrimmedRoadStationFrame {
  /** Station removed from the beginning of the source road. */
  start: number
  /** Length of the retained road after both endpoint trims. */
  length: number
}

export interface StationRange {
  sStart: number
  sEnd: number
}

/**
 * Reframes a road-owned range after an endpoint trim. Its physical length is
 * retained whenever it fits, while endpoint-anchored ranges remain anchored.
 */
export function remapRangeAfterTrim<T extends StationRange>(
  value: T,
  frame: TrimmedRoadStationFrame,
): T {
  if (!validRange(value) || !validFrame(frame)) {
    return { ...value, sStart: value.sStart - frame.start, sEnd: value.sEnd - frame.start }
  }
  const physicalLength = value.sEnd - value.sStart
  if (physicalLength >= frame.length - EPSILON) {
    return { ...value, sStart: 0, sEnd: frame.length }
  }
  const requestedStart = value.sStart - frame.start
  const sStart = clamp(requestedStart, 0, frame.length - physicalLength)
  return { ...value, sStart, sEnd: sStart + physicalLength }
}

/** Reframes and bounds one point station after an endpoint trim. */
export function remapStationAfterTrim(
  station: number,
  frame: TrimmedRoadStationFrame,
): number {
  if (!Number.isFinite(station) || !validFrame(frame)) return station - frame.start
  return clamp(station - frame.start, 0, frame.length)
}

/**
 * Reframes a lane object as one longitudinal footprint. Repeated objects keep
 * their spacing and total occupied length instead of clamping only the first
 * instance's center.
 */
export function remapObjectAfterTrim(
  object: LaneObjectIntent,
  frame: TrimmedRoadStationFrame,
): LaneObjectIntent {
  if (!validFrame(frame)) {
    return { ...object, s: object.s - frame.start }
  }
  const requestedLength = Math.max(0, object.length ?? 0)
  const objectLength = Math.min(requestedLength, frame.length)
  const usableRepeat = object.repeat
    && Number.isInteger(object.repeat.count)
    && object.repeat.count >= 1
    && Number.isFinite(object.repeat.spacing)
    && object.repeat.spacing > 0
  const maximumRepeatCount = usableRepeat
    ? Math.max(1, Math.floor(Math.max(0, frame.length - objectLength) / object.repeat!.spacing) + 1)
    : 1
  const repeatCount = usableRepeat
    ? Math.min(object.repeat!.count, maximumRepeatCount)
    : 1
  const repeat = usableRepeat
    ? {
        ...object.repeat!,
        count: repeatCount,
        lateralOffsets: object.repeat!.lateralOffsets?.slice(0, repeatCount),
      }
    : undefined
  const halfLength = objectLength * 0.5
  const repeatLength = Math.max(0, repeatCount - 1) * (repeat?.spacing ?? 0)
  const footprint = remapRangeAfterTrim(
    { sStart: object.s - halfLength, sEnd: object.s + repeatLength + halfLength },
    frame,
  )
  return {
    ...object,
    ...(object.length === undefined ? {} : { length: objectLength }),
    ...(repeat ? { repeat } : { repeat: undefined }),
    s: footprint.sStart + halfLength,
  }
}

export type SplitRangeResult<T> =
  | { side: 'first'; value: T }
  | { side: 'second'; value: T }

/**
 * Assigns a complete range to one side of a road split. Sources that actually
 * cross the cut must be edited or divided explicitly; silently clipping them
 * would change their semantic intent.
 */
export function remapRangeAfterSplit<T extends StationRange>(
  value: T,
  splitStation: number,
  description: string,
): SplitRangeResult<T> {
  if (value.sEnd <= splitStation + EPSILON) return { side: 'first', value }
  if (value.sStart >= splitStation - EPSILON) {
    return {
      side: 'second',
      value: { ...value, sStart: value.sStart - splitStation, sEnd: value.sEnd - splitStation },
    }
  }
  throw new Error(`${description} spans split s=${splitStation}; split or move it first`)
}

/** Assigns one station to its exact child-road coordinate frame. */
export function remapStationAfterSplit(
  station: number,
  splitStation: number,
): { side: 'first' | 'second'; station: number } {
  return station <= splitStation + EPSILON
    ? { side: 'first', station }
    : { side: 'second', station: station - splitStation }
}

export function objectStationRange(object: LaneObjectIntent): StationRange {
  const halfLength = Math.max(0, object.length ?? 0) * 0.5
  const repeatLength = Math.max(0, (object.repeat?.count ?? 1) - 1)
    * Math.max(0, object.repeat?.spacing ?? 0)
  return { sStart: object.s - halfLength, sEnd: object.s + repeatLength + halfLength }
}

function validRange(value: StationRange): boolean {
  return Number.isFinite(value.sStart) && Number.isFinite(value.sEnd)
    && value.sEnd >= value.sStart
}

function validFrame(frame: TrimmedRoadStationFrame): boolean {
  return Number.isFinite(frame.start) && Number.isFinite(frame.length) && frame.length >= 0
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}
