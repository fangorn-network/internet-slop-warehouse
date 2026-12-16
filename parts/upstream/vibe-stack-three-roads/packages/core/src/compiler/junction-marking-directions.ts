import { normalizeAngle } from '../geometry/math.ts'
import { evaluateRoadReference } from '../geometry/reference-line.ts'
import { laneTravelSign } from '../lanes/lane-contact.ts'
import type { ArrowDirection, Lane, Road } from '../model.ts'

export type BasicManeuverDirection = 'straight' | 'left' | 'right'

export function classifyLaneManeuver(
  sourceRoad: Road,
  sourceLane: Lane,
  sourceS: number,
  targetRoad: Road,
  targetLane: Lane,
  targetS: number,
): BasicManeuverDirection | undefined {
  const sourceHeading = laneHeading(sourceRoad, sourceLane, sourceS)
  const targetHeading = laneHeading(targetRoad, targetLane, targetS)
  const delta = normalizeAngle(targetHeading - sourceHeading)
  if (Math.abs(delta) > Math.PI * 0.8) return undefined
  if (Math.abs(delta) < Math.PI / 4) return 'straight'
  return delta > 0 ? 'left' : 'right'
}

export function arrowForManeuverDirections(
  directions: Iterable<BasicManeuverDirection>,
): ArrowDirection | undefined {
  const values = new Set(directions)
  const straight = values.has('straight')
  const left = values.has('left')
  const right = values.has('right')
  if (straight && left && right) return 'straight-left-right'
  if (straight && left) return 'straight-left'
  if (straight && right) return 'straight-right'
  if (left && right) return 'left-right'
  if (straight) return 'straight'
  if (left) return 'left'
  if (right) return 'right'
  return undefined
}

function laneHeading(road: Road, lane: Lane, s: number): number {
  const referenceHeading = evaluateRoadReference(road, s).heading
  return normalizeAngle(referenceHeading + (laneTravelSign(lane) < 0 ? Math.PI : 0))
}
