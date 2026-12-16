import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T093_LAYOUT, t093CycleGeometry, t093SlipGeometry } from './cycle-slip-crossing-layout.ts'
import { t093CyclePathTemplate, t093SlipLaneTemplate } from './cycle-slip-crossing-templates.ts'

/** T093: a bicycle-priority path crosses a curved one-way slip lane. */
export function buildCycleSlipCrossingDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t093-cycle-slip-crossing',
    name: 'T093 bike lane crosses slip lane',
  })
  document = addRoadTemplate(document, t093SlipLaneTemplate())
  document = addRoadTemplate(document, t093CyclePathTemplate())
  document = addRoadStroke(document, {
    id: 't093-slip-road', geometry: t093SlipGeometry(),
    templateSpans: [{ templateId: 't093-slip-lane', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't093-cycle-road', geometry: t093CycleGeometry(),
    templateSpans: [{ templateId: 't093-cycle-path', s: 0 }],
  })
  document = addJunctionIntent(document, {
    id: 't093-cycle-priority-crossing',
    kind: 'crossing',
    ports: [
      { id: 'slip', roadId: 't093-slip-road', contactPoint: 'end', s: T093_LAYOUT.crossingS },
      { id: 'cycle', roadId: 't093-cycle-road', contactPoint: 'end', s: T093_LAYOUT.cyclePathLength / 2 },
    ],
    maneuvers: [],
    trafficStreams: [
      { id: 't093-slip-car-stream', roadId: 't093-slip-road', portId: 'slip', laneRole: 'slip-car', movement: 'through' },
      { id: 't093-eastbound-bike-stream', roadId: 't093-cycle-road', portId: 'cycle', laneRole: 'eastbound-bike', movement: 'through' },
      { id: 't093-westbound-bike-stream', roadId: 't093-cycle-road', portId: 'cycle', laneRole: 'westbound-bike', movement: 'through' },
    ],
    control: { kind: 'priority', priorityPortIds: ['cycle'], minorControl: 'yield' },
  })
  document = addLaneMarkingIntent(document, {
    id: 't093-cycle-furth', roadId: 't093-slip-road', laneRoles: ['slip-car'],
    kind: 'cycle-crossing', width: 0.25,
    sStart: T093_LAYOUT.crossingS - T093_LAYOUT.cycleCrossingWidth / 2,
    sEnd: T093_LAYOUT.crossingS + T093_LAYOUT.cycleCrossingWidth / 2,
  })
  return addLaneMarkingIntent(document, {
    id: 't093-car-yield-line', roadId: 't093-slip-road', laneRoles: ['slip-car'],
    kind: 'yield-line', width: 0.5,
    sStart: T093_LAYOUT.crossingS - T093_LAYOUT.cycleCrossingWidth / 2 - T093_LAYOUT.yieldOffset,
    sEnd: T093_LAYOUT.crossingS - T093_LAYOUT.cycleCrossingWidth / 2 - T093_LAYOUT.yieldOffset,
  })
}
