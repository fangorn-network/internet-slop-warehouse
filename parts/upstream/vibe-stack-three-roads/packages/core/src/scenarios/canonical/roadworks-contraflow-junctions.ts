import { addJunctionGroupIntent, addJunctionIntent } from '../../authoring-document/document-commands.ts'
import type { JunctionIntent, RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T084_LAYOUT } from './roadworks-contraflow-layout.ts'
import { T084_ACTIVATION } from './roadworks-contraflow-roads.ts'

export function addT084DirectContacts(document: RoadAuthoringDocument): RoadAuthoringDocument {
  const junctions = [
    directContact('t084-enter-crossover', 't084-eastbound', T084_LAYOUT.entryStart, 'inner-through', 't084-entry-crossover', 0, 'eastbound-contraflow'),
    directContact('t084-enter-contraflow', 't084-entry-crossover', T084_LAYOUT.entryLength, 'eastbound-contraflow', 't084-westbound', T084_LAYOUT.entryEnd, 'convertible-lane'),
    directContact('t084-leave-contraflow', 't084-westbound', T084_LAYOUT.exitStart, 'convertible-lane', 't084-exit-crossover', 0, 'eastbound-contraflow'),
    directContact('t084-leave-crossover', 't084-exit-crossover', T084_LAYOUT.exitLength, 'eastbound-contraflow', 't084-eastbound', T084_LAYOUT.exitEnd, 'inner-through'),
  ]
  let next = document
  for (const junction of junctions) next = addJunctionIntent(next, junction)
  return addJunctionGroupIntent(next, {
    id: 't084-contraflow-terminal-system',
    name: 'T084 temporary contraflow terminals',
    kind: 'complex-junction',
    junctionIds: junctions.map((junction) => junction.id),
    activation: T084_ACTIVATION,
  })
}

function directContact(
  id: string,
  fromRoadId: string,
  fromS: number,
  fromLaneRole: string,
  toRoadId: string,
  toS: number,
  toLaneRole: string,
): JunctionIntent {
  const fromPortId = `${id}-from`
  const toPortId = `${id}-to`
  return {
    id,
    kind: 'direct',
    activation: T084_ACTIVATION,
    ports: [
      { id: fromPortId, roadId: fromRoadId, contactPoint: 'end', s: fromS },
      { id: toPortId, roadId: toRoadId, contactPoint: 'start', s: toS },
    ],
    maneuvers: [{
      id: `${id}-movement`,
      fromRoadId,
      fromPortId,
      fromLaneRole,
      toRoadId,
      toPortId,
      toLaneRole,
      requiredContinuity: 'g2',
      minimumRadius: T084_LAYOUT.minimumRadius,
    }],
  }
}
