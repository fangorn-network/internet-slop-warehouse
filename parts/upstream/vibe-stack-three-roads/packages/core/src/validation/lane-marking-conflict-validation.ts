import type { Lane, LaneMarking, RoadNetwork } from '../model.ts'
import { laneSectionEndS } from '../lanes/lane-geometry.ts'
import type { ValidationDiagnostic } from './validation.ts'

interface BoundaryMarking {
  lane: Lane
  marking: LaneMarking
  sStart: number
  sEnd: number
}

/** Rejects contradictory declarations attached to opposite owners of one physical boundary. */
export function validateLaneBoundaryMarkingConflicts(network: RoadNetwork): ValidationDiagnostic[] {
  const diagnostics: ValidationDiagnostic[] = []
  for (const road of network.roads) {
    for (const section of road.laneSections) {
      const boundaries = new Map<number, BoundaryMarking[]>()
      const sectionEnd = laneSectionEndS(road, section)
      for (const lane of section.lanes) {
        for (const marking of lane.markings ?? []) {
          const boundary = physicalBoundaryOrdinal(lane.id, marking.boundary)
          if (boundary === undefined) continue
          boundaries.set(boundary, [
            ...(boundaries.get(boundary) ?? []),
            {
              lane,
              marking,
              sStart: Math.max(section.s, marking.sStart ?? section.s),
              sEnd: Math.min(sectionEnd, marking.sEnd ?? sectionEnd),
            },
          ])
        }
      }
      for (const [boundary, markings] of boundaries) {
        for (let leftIndex = 0; leftIndex < markings.length; leftIndex++) {
          for (let rightIndex = leftIndex + 1; rightIndex < markings.length; rightIndex++) {
            const left = markings[leftIndex]
            const right = markings[rightIndex]
            if (Math.max(left.sStart, right.sStart) >= Math.min(left.sEnd, right.sEnd) - 1e-7) continue
            if (left.marking.kind === right.marking.kind
              && normalizedLaneChange(left.marking) === normalizedLaneChange(right.marking)
              && normalizedColor(left.marking) === normalizedColor(right.marking)
              && normalizedWidth(left.marking) === normalizedWidth(right.marking)) continue
            diagnostics.push({
              severity: 'error',
              code: 'lane-boundary-marking-conflict',
              message: `Road ${road.id} boundary ${boundary} has conflicting markings ${left.marking.id} and ${right.marking.id}`,
              roadId: road.id,
              sectionId: section.id,
              laneId: left.lane.id,
            })
          }
        }
      }
    }
  }
  return diagnostics
}

function physicalBoundaryOrdinal(
  laneId: number,
  boundary: LaneMarking['boundary'],
): number | undefined {
  if (boundary === 'center') return 0
  if (!boundary || laneId === 0) return undefined
  return boundary === 'outer'
    ? laneId
    : Math.sign(laneId) * (Math.abs(laneId) - 1)
}

function normalizedLaneChange(marking: LaneMarking): NonNullable<LaneMarking['laneChange']> {
  return marking.laneChange ?? 'none'
}

function normalizedColor(marking: LaneMarking): NonNullable<LaneMarking['color']> {
  return marking.color ?? 'white'
}

function normalizedWidth(marking: LaneMarking): number {
  return marking.width ?? 0.15
}
