import type { RoadAuthoringDocument, RoadNetwork } from "@three-roads/core"
import { junctionStreetscapeTracks } from "./junction-streetscape-tracks.ts"
import { isMotorwayBarrierAsset } from "./presets.ts"

export interface MotorwayInfrastructureOverrides {
  authoredMotorwayBarrierRoadIds: string[]
  authoredMotorwayDelineatorRoadIds: string[]
}

export function motorwayInfrastructureOverrides(
  document: RoadAuthoringDocument,
  network?: RoadNetwork,
): MotorwayInfrastructureOverrides {
  const barrierRoadIds = new Set<string>()
  const delineatorRoadIds = new Set<string>()
  for (const track of document.streetscape?.tracks ?? []) {
    if (track.enabled === false) continue
    if (track.events.some(({ assetSlot }) => isMotorwayBarrierAsset(assetSlot))) {
      barrierRoadIds.add(track.roadId)
    }
    if (track.events.some(({ assetSlot }) => assetSlot === "motorway.delineator-post")) {
      delineatorRoadIds.add(track.roadId)
    }
  }
  if (network) {
    for (const track of junctionStreetscapeTracks(network, document)) {
      if (!track.events.some(({ assetSlot }) => isMotorwayBarrierAsset(assetSlot))) continue
      barrierRoadIds.add(track.roadId)
    }
  }
  return {
    authoredMotorwayBarrierRoadIds: [...barrierRoadIds].sort(),
    authoredMotorwayDelineatorRoadIds: [...delineatorRoadIds].sort(),
  }
}
