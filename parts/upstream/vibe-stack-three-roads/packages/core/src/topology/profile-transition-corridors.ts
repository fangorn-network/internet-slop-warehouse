import type { Lane, RoadNetwork } from '../model.ts'
import { junctionBandCorridors } from './junction-band-corridors.ts'

export interface ProfileTransitionCorridor {
  junctionId: string
  connectorRoadId: string
  dominantRoadId: string
  position: 'inner' | 'outer'
  sourceRoadIds: [string, string]
  sourceLaneTypes: [Lane['type'], Lane['type']]
}

/** Resolves the physical-band connector roads owned by automatic profile transitions. */
export function profileTransitionCorridors(
  network: RoadNetwork,
): ProfileTransitionCorridor[] {
  return junctionBandCorridors(network).flatMap((corridor) => {
    const { dominantRoadId, contacts } = corridor
    if (!dominantRoadId) return []
    return [{
      junctionId: corridor.junctionId,
      connectorRoadId: corridor.connectorRoadId,
      dominantRoadId,
      position: corridor.position,
      sourceRoadIds: [contacts[0].roadId, contacts[1].roadId] as [string, string],
      sourceLaneTypes: [contacts[0].laneType, contacts[1].laneType] as [Lane['type'], Lane['type']],
    }]
  })
}
