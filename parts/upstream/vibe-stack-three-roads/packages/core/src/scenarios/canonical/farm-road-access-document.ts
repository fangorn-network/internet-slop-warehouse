import {
  addJunctionIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createSingleLanePriorityTJunctionIntent } from '../../authoring-document/junction-intent-builders.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { T087_LAYOUT } from './farm-road-access-layout.ts'
import { t087FarmRoadTemplate, t087RuralRoadTemplate } from './farm-road-access-templates.ts'

/** T087: an unmarked farm road meets a marked rural priority road. */
export function buildFarmRoadAccessDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t087-farm-road-access',
    name: 'T087 Rural Road with farm road access',
  })
  document = addRoadTemplate(document, t087RuralRoadTemplate())
  document = addRoadTemplate(document, t087FarmRoadTemplate())
  document = addRoadStroke(document, {
    id: 't087-main-west',
    geometry: [makeLineSegment(0, -T087_LAYOUT.portalOffset - T087_LAYOUT.mainArmLength, 0, 0, T087_LAYOUT.mainArmLength)],
    templateSpans: [{ templateId: 't087-rural-road', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't087-main-east',
    geometry: [makeLineSegment(0, T087_LAYOUT.portalOffset, 0, 0, T087_LAYOUT.mainArmLength)],
    templateSpans: [{ templateId: 't087-rural-road', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 't087-farm-access',
    name: 'Unmarked farm access',
    geometry: [makeLineSegment(0, 0, -T087_LAYOUT.portalOffset - T087_LAYOUT.farmArmLength, Math.PI / 2, T087_LAYOUT.farmArmLength)],
    templateSpans: [{ templateId: 't087-farm-road', s: 0 }],
  })
  document = addJunctionIntent(document, createSingleLanePriorityTJunctionIntent({
    id: 't087-farm-access-junction',
    name: 'T087 minor farm access',
    mainline: [
      { key: 'west', roadId: 't087-main-west', contactPoint: 'end', inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
      { key: 'east', roadId: 't087-main-east', contactPoint: 'start', inboundLaneRole: 'outbound', outboundLaneRole: 'inbound' },
    ],
    side: { key: 'farm', roadId: 't087-farm-access', contactPoint: 'end', inboundLaneRole: 'inbound', outboundLaneRole: 'outbound' },
  }))
  return addLaneObjectIntent(document, {
    id: 't087-farm-yield-sign',
    roadId: 't087-farm-access',
    laneRole: 'inbound',
    anchor: 'outer',
    kind: 'traffic-sign',
    s: T087_LAYOUT.farmArmLength - 2,
  })
}
