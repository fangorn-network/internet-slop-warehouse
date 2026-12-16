import type { Lane, LaneMarking, LaneSection, Road } from '../model.ts'

const LONGITUDINAL_PAINT_KINDS = new Set<LaneMarking['kind']>([
  'solid',
  'broken',
  'guide',
  'solid-solid',
  'solid-broken',
  'broken-solid',
  'edge',
])

export function isLongitudinalPaint(marking: LaneMarking): boolean {
  return LONGITUDINAL_PAINT_KINDS.has(marking.kind) && marking.color !== 'none'
}

export function laneSectionHasLongitudinalPaint(section: LaneSection): boolean {
  return section.lanes.some((lane) => lane.markings?.some(isLongitudinalPaint))
}

export function roadHasLongitudinalPaint(road: Road, s?: number): boolean {
  if (s === undefined) return road.laneSections.some(laneSectionHasLongitudinalPaint)
  const section = [...road.laneSections]
    .sort((left, right) => left.s - right.s)
    .filter((candidate) => candidate.s <= s + 1e-7)
    .at(-1)
  return section ? laneSectionHasLongitudinalPaint(section) : false
}

export function laneHasLongitudinalPaint(lane: Lane): boolean {
  return lane.markings?.some(isLongitudinalPaint) ?? false
}
