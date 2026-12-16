import type { RoadTemplateLane } from './document.ts'
import { isPhysicalLaneContinuationType } from '../lanes/lane-continuation-semantics.ts'

export type LaneContinuationDirection = 'standard' | 'both'

/**
 * Resolves whether a typed physical band can run from one junction port to
 * another. Bidirectional bands keep their two-way semantics; directional
 * bands must enter at the source contact and leave at the target contact.
 */
export function laneContinuationDirection(
  fromLane: RoadTemplateLane,
  fromContactPoint: 'start' | 'end',
  toLane: RoadTemplateLane,
  toContactPoint: 'start' | 'end',
  allowPhysicalMorph = false,
): LaneContinuationDirection | undefined {
  if (!isPhysicalLaneContinuationType(fromLane.type)
    || !isPhysicalLaneContinuationType(toLane.type)
    || !allowPhysicalMorph && fromLane.type !== toLane.type) return undefined
  const fromDirection = effectiveTemplateLaneDirection(fromLane)
  const toDirection = effectiveTemplateLaneDirection(toLane)
  if (fromDirection === 'both' && toDirection === 'both') return 'both'
  if (!allowPhysicalMorph && (fromDirection === 'both') !== (toDirection === 'both')) return undefined
  return laneFlowsIntoContact(fromLane, fromContactPoint)
    && laneFlowsOutOfContact(toLane, toContactPoint)
    ? 'standard'
    : undefined
}

function laneFlowsIntoContact(
  lane: RoadTemplateLane,
  contactPoint: 'start' | 'end',
): boolean {
  if (effectiveTemplateLaneDirection(lane) === 'both') return true
  const sign = templateLaneTravelSign(lane)
  return contactPoint === 'end' ? sign > 0 : sign < 0
}

function laneFlowsOutOfContact(
  lane: RoadTemplateLane,
  contactPoint: 'start' | 'end',
): boolean {
  if (lane.direction === 'both') return true
  return !laneFlowsIntoContact(lane, contactPoint)
}

function templateLaneTravelSign(lane: RoadTemplateLane): 1 | -1 {
  const standard = lane.side === 'right' ? 1 : -1
  return effectiveTemplateLaneDirection(lane) === 'reversed'
    ? (standard === 1 ? -1 : 1)
    : standard
}

function effectiveTemplateLaneDirection(
  lane: RoadTemplateLane,
): NonNullable<RoadTemplateLane['direction']> {
  if (lane.direction) return lane.direction
  return lane.type === 'border' || lane.type === 'sidewalk' || lane.type === 'median'
    ? 'both'
    : 'standard'
}
