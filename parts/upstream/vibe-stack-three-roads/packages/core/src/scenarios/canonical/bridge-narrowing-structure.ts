import { addLaneObjectIntent, addRoadStructureIntent } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T089_LAYOUT } from './bridge-narrowing-layout.ts'

export const T089_BRIDGE_ID = 't089-constrained-bridge'

export function addT089Bridge(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStructureIntent(document, {
    id: T089_BRIDGE_ID,
    name: 'T089 finite narrow bridge deck',
    roadId: 't089-bridge-road',
    kind: 'bridge',
    sStart: T089_LAYOUT.bridgeStart,
    sEnd: T089_LAYOUT.bridgeEnd,
    deckTMin: T089_LAYOUT.bridgeDeckTMin,
    deckTMax: T089_LAYOUT.bridgeDeckTMax,
    structuralThickness: T089_LAYOUT.bridgeThickness,
    minimumLateralClearance: T089_LAYOUT.bridgeClearance,
  })
  for (const [id, laneRole] of [
    ['t089-left-bridge-rail', 'westbound-driving'],
    ['t089-right-bridge-rail', 'eastbound-driving'],
  ] as const) {
    next = addLaneObjectIntent(next, {
      id,
      roadId: 't089-bridge-road',
      structureId: T089_BRIDGE_ID,
      laneRole,
      anchor: 'outer',
      inset: 0.15,
      containment: 'lane',
      allowedLaneTypes: ['driving'],
      kind: 'guard-rail',
      s: (T089_LAYOUT.bridgeStart + T089_LAYOUT.bridgeEnd) * 0.5,
      length: T089_LAYOUT.bridgeEnd - T089_LAYOUT.bridgeStart,
      width: 0.2,
      height: 1.1,
    })
  }
  return next
}
