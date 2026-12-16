import type { Lane, LaneMarking } from '../model.ts'

export interface LaneMarkingProfile {
  center?: 'none' | 'broken' | 'solid'
  dividers?: boolean
  edges?: boolean
}

export function applyLaneMarkingProfile(lanes: Lane[], profile: LaneMarkingProfile = {}): Lane[] {
  return lanes.map((lane) => ({
    ...lane,
    markings: [...(lane.markings ?? []), ...profileLaneMarkings(lane, lanes, profile)],
  }))
}

function profileLaneMarkings(lane: Lane, lanes: Lane[], profile: LaneMarkingProfile): LaneMarking[] {
  if (lane.id === 0) return []

  const markings: LaneMarking[] = []
  const adjacentOuter = lanes.find((candidate) => candidate.id === lane.id + Math.sign(lane.id))

  if (profile.center && profile.center !== 'none' && lane.id === 1 && hasOppositeMotorLane(lane, lanes)) {
    markings.push({ id: `lane-${lane.id}-center-marking`, kind: profile.center, boundary: 'inner', width: 0.12 })
  }

  if (profile.dividers && adjacentOuter && lane.type !== 'shared') {
    markings.push({ id: `lane-${lane.id}-outer-divider`, kind: dividerKind(lane, adjacentOuter), boundary: 'outer', width: 0.12 })
  }

  if (profile.edges && !adjacentOuter && lane.type !== 'shared') {
    markings.push({ id: `lane-${lane.id}-edge`, kind: 'edge', boundary: 'outer', width: 0.14 })
  }

  return markings
}

function hasOppositeMotorLane(lane: Lane, lanes: Lane[]): boolean {
  if (lane.type !== 'driving') return false
  return lanes.some((candidate) => candidate.id === -lane.id && candidate.type === 'driving')
}

function dividerKind(lane: Lane, adjacentOuter: Lane): LaneMarking['kind'] {
  if (lane.type === 'driving' && adjacentOuter.type === 'driving') return 'broken'
  if (lane.type === 'sidewalk' || adjacentOuter.type === 'sidewalk') return 'curb'
  if (isSeparatedLaneType(lane.type) || isSeparatedLaneType(adjacentOuter.type)) return 'solid'
  return 'solid'
}

function isSeparatedLaneType(type: Lane['type']): boolean {
  return type === 'shoulder' ||
    type === 'border' ||
    type === 'biking' ||
    type === 'parking' ||
    type === 'tram' ||
    type === 'restricted' ||
    type === 'entry' ||
    type === 'exit' ||
    type === 'on-ramp' ||
    type === 'off-ramp' ||
    type === 'bus' ||
    type === 'stop' ||
    type === 'median'
}
