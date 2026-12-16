import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate, addRoadTemplateSpan } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneAddRampTerminalIntent } from '../../authoring-document/junction-intent-builders.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

export function buildG2RampTerminalDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({ id: 'canonical-g2-ramp-terminal', name: 'Canonical G2 lane-add ramp terminal' })
  document = addRoadTemplate(document, mainlineIncomingTemplate())
  document = addRoadTemplate(document, rampIncomingTemplate())
  document = addRoadTemplate(document, downstreamTwoLaneTemplate())
  document = addRoadTemplate(document, downstreamOneLaneTemplate())
  document = addRoadStroke(document, {
    id: 'mainline-in', geometry: [makeLineSegment(0, 0, 0, 0, 100)], templateSpans: [{ templateId: 'mainline-incoming', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 'ramp-in', geometry: [makeLineSegment(0, 0, -8, 0, 100)], templateSpans: [{ templateId: 'ramp-incoming', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 'mainline-out', geometry: [makeLineSegment(0, 180, 0, 0, 240)], templateSpans: [{ templateId: 'downstream-two-lane', s: 0 }],
  })
  document = addRoadTemplateSpan(document, 'mainline-out', { templateId: 'downstream-one-lane', s: 100, transitionLength: 80 })
  document = addJunctionIntent(document, createLaneAddRampTerminalIntent({
    id: 'lane-add-terminal',
    name: 'G2 lane-add terminal',
    through: { key: 'mainline', roadId: 'mainline-in', contactPoint: 'end', inboundLaneRole: 'through' },
    ramp: { key: 'ramp', roadId: 'ramp-in', contactPoint: 'end', inboundLaneRole: 'ramp' },
    downstream: { key: 'downstream', roadId: 'mainline-out', contactPoint: 'start', throughLaneRole: 'through', accelerationLaneRole: 'acceleration' },
    minimumRadius: 100,
  }))
  document = addLaneMarkingIntent(document, { id: 'merge-arrow-1', roadId: 'mainline-out', laneRole: 'acceleration', kind: 'arrow', arrow: 'merge-left', s: 118 })
  return addLaneMarkingIntent(document, { id: 'merge-arrow-2', roadId: 'mainline-out', laneRole: 'acceleration', kind: 'arrow', arrow: 'merge-left', s: 148 })
}

function mainlineIncomingTemplate(): RoadTemplate {
  return {
    id: 'mainline-incoming', lanes: [
      { role: 'through', side: 'right', order: 1, type: 'driving', width: 3.5, boundaryMarkings: [{ id: 'main-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}

function rampIncomingTemplate(): RoadTemplate {
  return {
    id: 'ramp-incoming', lanes: [
      { role: 'ramp', side: 'right', order: 1, type: 'on-ramp', width: 3.5, boundaryMarkings: [{ id: 'ramp-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}

function downstreamTwoLaneTemplate(): RoadTemplate {
  return {
    id: 'downstream-two-lane', lanes: [
      { role: 'through', side: 'right', order: 1, type: 'driving', width: 3.5, boundaryMarkings: [{ id: 'lane-divider', kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both' }] },
      { role: 'acceleration', side: 'right', order: 2, type: 'entry', width: 3.5, boundaryMarkings: [{ id: 'outer-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}

function downstreamOneLaneTemplate(): RoadTemplate {
  return {
    id: 'downstream-one-lane', lanes: [
      { role: 'through', side: 'right', order: 1, type: 'driving', width: 3.5, boundaryMarkings: [{ id: 'outer-edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  }
}
