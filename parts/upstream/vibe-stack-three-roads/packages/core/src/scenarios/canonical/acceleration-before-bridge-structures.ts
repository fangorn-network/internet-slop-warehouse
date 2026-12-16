import {
  addGradeSeparationIntent,
  addLaneObjectIntent,
  addRoadStructureIntent,
} from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T079_LAYOUT } from './acceleration-before-bridge-layout.ts'

export const T079_BRIDGE_ID = 't079-constrained-bridge'

export function addT079Structures(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStructureIntent(document, {
    id: T079_BRIDGE_ID,
    name: 'T079 narrow Motorway bridge deck',
    roadId: 'mainline-bridge',
    kind: 'bridge',
    sStart: T079_LAYOUT.bridgeStart,
    sEnd: T079_LAYOUT.bridgeEnd,
    deckTMin: T079_LAYOUT.bridgeDeckTMin,
    deckTMax: T079_LAYOUT.bridgeDeckTMax,
    structuralThickness: T079_LAYOUT.bridgeThickness,
    minimumLateralClearance: T079_LAYOUT.bridgeEdgeClearance,
  })
  next = addGradeSeparationIntent(next, {
    id: 't079-under-bridge-crossing',
    structureId: T079_BRIDGE_ID,
    upperRoad: { roadId: 'mainline-bridge', s: T079_LAYOUT.bridgeCrossingS },
    lowerRoad: { roadId: 'lower-road', s: T079_LAYOUT.lowerRoadHalfLength },
    kind: 'bridge',
    deckThickness: T079_LAYOUT.bridgeThickness,
    minimumClearance: T079_LAYOUT.requiredVerticalClearance,
    deckExtent: { sStart: T079_LAYOUT.bridgeStart, sEnd: T079_LAYOUT.bridgeEnd },
  })
  for (const [id, laneRole, anchor] of [
    ['t079-left-bridge-rail', 'left-shoulder', 'inner'],
    ['t079-right-bridge-rail', 'right-shoulder', 'outer'],
  ] as const) {
    next = addLaneObjectIntent(next, {
      id,
      roadId: 'mainline-bridge',
      structureId: T079_BRIDGE_ID,
      laneRole,
      anchor,
      kind: 'guard-rail',
      s: (T079_LAYOUT.bridgeStart + T079_LAYOUT.bridgeEnd) * 0.5,
      length: T079_LAYOUT.bridgeLength,
      width: 0.2,
    })
  }
  return next
}
