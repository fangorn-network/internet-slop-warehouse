import { addLaneMarkingIntent, addLaneObjectIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { splitRoadStroke } from '../../authoring-document/split-road-stroke.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeArcSegment } from '../../geometry/reference-line.ts'

/** A curved arterial split into independently editable, directly linked road strokes. */
export function buildSplitArterialDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({ id: 'canonical-split-arterial', name: 'Canonical split curved arterial' })
  document = addRoadTemplate(document, {
    id: 'two-way-arterial',
    lanes: [
      { role: 'opposing', side: 'left', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'centerline', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'through', side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: 'centerline', kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-edge', side: 'right', order: 2, type: 'shoulder', width: 1.5, boundaryMarkings: [{ id: 'edge', kind: 'edge', boundary: 'outer', width: 0.15 }] },
    ],
  })
  document = addRoadStroke(document, {
    id: 'arterial-west',
    name: 'Curved arterial',
    geometry: [makeArcSegment(0, 0, 0, 0, 100, 1 / 180)],
    elevation: [{ s: 0, a: 0, b: 0.025, c: 0, d: 0 }],
    templateSpans: [{ templateId: 'two-way-arterial', s: 0 }],
  })
  document = addLaneMarkingIntent(document, {
    id: 'eastbound-straight', roadId: 'arterial-west', laneRole: 'through', kind: 'arrow', arrow: 'straight', s: 75,
  })
  document = addLaneObjectIntent(document, {
    id: 'outer-bollards', kind: 'bollard', roadId: 'arterial-west', laneRole: 'right-edge', anchor: 'outer', s: 80, repeat: { count: 3, spacing: 5 },
  })
  return splitRoadStroke(document, 'arterial-west', 50, { secondStrokeId: 'arterial-east' }).document
}
