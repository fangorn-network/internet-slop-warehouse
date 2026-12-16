import type { Lane, RoadParticipant } from '../model.ts'

/** Resolves omitted access from lane use while preserving an explicit empty prohibition. */
export function effectiveLaneAccess(
  lane: Pick<Lane, 'type' | 'access'>,
): RoadParticipant[] {
  if (lane.access !== undefined) return [...lane.access]
  if (lane.type === 'biking') return ['bicycle']
  if (lane.type === 'sidewalk') return ['pedestrian']
  if (lane.type === 'tram' || lane.type === 'rail') return ['tram']
  if (lane.type === 'bus' || lane.type === 'stop') return ['bus']
  if (lane.type === 'restricted') return ['car', 'emergency']
  if (lane.type === 'shared') return ['car', 'bus', 'bicycle', 'pedestrian', 'emergency']
  if (lane.type === 'shoulder') return ['emergency']
  if (lane.type === 'driving' || lane.type === 'entry' || lane.type === 'exit'
    || lane.type === 'on-ramp' || lane.type === 'off-ramp') {
    return ['car', 'bus', 'emergency']
  }
  return []
}

export function mergeLaneAccess(incoming: Lane, outgoing: Lane): RoadParticipant[] | undefined {
  if (!incoming.access) return outgoing.access ? [...outgoing.access] : undefined
  if (!outgoing.access) return [...incoming.access]
  return incoming.access.filter((participant) => outgoing.access?.includes(participant))
}

/** A connector retains a physical finish only when its contacted lanes agree or one is unspecified. */
export function mergeLaneSurface(incoming: Lane, outgoing: Lane): Lane['surface'] {
  if (incoming.surface && outgoing.surface && incoming.surface !== outgoing.surface) return undefined
  return incoming.surface ?? outgoing.surface
}

/** Priority is continuous only when both contacted lanes explicitly grant it. */
export function mergeLanePriorityParticipants(
  incoming: Lane,
  outgoing: Lane,
): RoadParticipant[] | undefined {
  if (!incoming.priorityParticipants || !outgoing.priorityParticipants) return undefined
  return incoming.priorityParticipants.filter((participant) =>
    outgoing.priorityParticipants?.includes(participant))
}
