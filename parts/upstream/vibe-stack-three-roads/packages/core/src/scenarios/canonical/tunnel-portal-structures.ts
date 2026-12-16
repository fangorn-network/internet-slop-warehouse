import { addLaneObjectIntent, addRoadStructureIntent } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T083_LAYOUT } from './tunnel-portal-layout.ts'

export const T083_TUNNEL_ID = 't083-motorway-tunnel'

export function addT083Tunnel(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStructureIntent(document, {
    id: T083_TUNNEL_ID,
    name: 'T083 Motorway tunnel envelope',
    roadId: 't083-mainline',
    kind: 'tunnel',
    sStart: T083_LAYOUT.tunnelStart,
    sEnd: T083_LAYOUT.tunnelEnd,
    deckTMin: T083_LAYOUT.tunnelTMin,
    deckTMax: T083_LAYOUT.tunnelTMax,
    structuralThickness: 0.8,
    minimumLateralClearance: T083_LAYOUT.requiredLateralClearance,
  })
  for (const [id, laneRole] of [
    ['t083-inner-portal-pillar', 'inner-shoulder'],
    ['t083-outer-portal-pillar', 'outer-shoulder'],
  ] as const) {
    next = addLaneObjectIntent(next, {
      id,
      roadId: 't083-mainline',
      structureId: T083_TUNNEL_ID,
      laneRole,
      anchor: 'center',
      containment: 'lane',
      allowedLaneTypes: ['shoulder'],
      kind: 'custom',
      s: T083_LAYOUT.portalS,
      length: T083_LAYOUT.portalPillarLength,
      width: T083_LAYOUT.portalPillarWidth,
      height: 5.5,
    })
  }
  return next
}
