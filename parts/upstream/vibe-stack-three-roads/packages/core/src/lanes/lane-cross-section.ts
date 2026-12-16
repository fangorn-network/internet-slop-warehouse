import type { Lane, LaneSection, LaneWidth } from '../model.ts'
import { evaluateCubic, shiftCubic } from '../geometry/math.ts'

export interface LaneOffsets {
  inner: number
  outer: number
}

export function laneWidthAt(lane: Lane, sectionLocalS: number): number {
  return Math.max(0, laneWidthUnclampedAt(lane, sectionLocalS))
}

export function laneWidthUnclampedAt(lane: Lane, sectionLocalS: number): number {
  if (lane.id === 0 || lane.widths.length === 0) return 0
  const width = [...lane.widths]
    .sort((left, right) => left.sOffset - right.sOffset)
    .filter((candidate) => candidate.sOffset <= sectionLocalS)
    .at(-1)
  return width ? evaluateCubic(width, sectionLocalS - width.sOffset) : 0
}

export function laneBorderAt(lane: Lane, sectionLocalS: number): number | undefined {
  const border = [...(lane.borders ?? [])]
    .sort((left, right) => left.sOffset - right.sOffset)
    .filter((candidate) => candidate.sOffset <= sectionLocalS)
    .at(-1)
  return border ? evaluateCubic(border, sectionLocalS - border.sOffset) : undefined
}

export function laneHeightAt(lane: Lane, sectionLocalS: number): { inner: number; outer: number } {
  const heights = [...(lane.heights ?? [])].sort((left, right) => left.sOffset - right.sOffset)
  const active = heights.filter((candidate) => candidate.sOffset <= sectionLocalS + 1e-7).at(-1)
  if (!active) return { inner: 0, outer: 0 }
  const index = heights.indexOf(active)
  const next = heights[index + 1]
  if (!next || next.sOffset <= active.sOffset + 1e-9) return { inner: active.inner, outer: active.outer }
  const ratio = Math.max(0, Math.min(1, (sectionLocalS - active.sOffset) / (next.sOffset - active.sOffset)))
  return {
    inner: active.inner + (next.inner - active.inner) * ratio,
    outer: active.outer + (next.outer - active.outer) * ratio,
  }
}

export function shiftedLaneWidths(widths: LaneWidth[], delta: number): LaneWidth[] {
  const sorted = [...widths].sort((left, right) => left.sOffset - right.sOffset)
  const active = sorted.filter((width) => width.sOffset <= delta).at(-1)
  return sorted
    .filter((width) => width.sOffset >= delta || width === active)
    .map((width, index) => {
      if (index === 0 && width.sOffset < delta) {
        return { sOffset: 0, ...shiftCubic(width, delta - width.sOffset) }
      }
      return { ...width, sOffset: Math.max(0, width.sOffset - delta) }
    })
}

export function laneOffsetsAt(section: LaneSection, laneId: number, sectionLocalS: number): LaneOffsets {
  if (laneId === 0) return { inner: 0, outer: 0 }
  const sign = Math.sign(laneId)
  return {
    inner: laneBoundaryOffsetAt(section, sign * (Math.abs(laneId) - 1), sectionLocalS),
    outer: laneBoundaryOffsetAt(section, laneId, sectionLocalS),
  }
}

/** Evaluates one shared cross-section boundary; adjacent lane bands use the same ordinal. */
export function laneBoundaryOffsetAt(
  section: LaneSection,
  boundaryOrdinal: number,
  sectionLocalS: number,
): number {
  if (boundaryOrdinal === 0) return 0
  const lanes = new Map(section.lanes.map((lane) => [lane.id, lane]))
  const sign = Math.sign(boundaryOrdinal)
  let offset = 0
  for (let order = 1; order <= Math.abs(boundaryOrdinal); order++) {
    const lane = lanes.get(sign * order)
    if (!lane) continue
    const border = laneBorderAt(lane, sectionLocalS)
    offset = border === undefined
      ? offset + sign * laneWidthAt(lane, sectionLocalS)
      : sign * Math.max(0, border)
  }
  return offset
}

export function laneCenterOffsetAt(section: LaneSection, laneId: number, sectionLocalS: number): number {
  const offsets = laneOffsetsAt(section, laneId, sectionLocalS)
  return (offsets.inner + offsets.outer) * 0.5
}
