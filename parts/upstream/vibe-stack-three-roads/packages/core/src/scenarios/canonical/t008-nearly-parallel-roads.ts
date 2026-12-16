import { addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'

const SERVICE_ROAD_HEADING = Math.atan2(0.02, 40)

/** T008: close, nearly parallel source alignments remain topologically independent. */
export function buildT008NearlyParallelRoadsDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t008-nearly-parallel-roads',
    name: 'T008 nearly parallel roads 0.5m apart without a false junction',
  })
  document = addRoadTemplate(document, {
    id: 't008-two-way',
    lanes: [
      { role: 'westbound', side: 'left', order: 1, type: 'driving', width: 2.8 },
      { role: 'eastbound', side: 'right', order: 1, type: 'driving', width: 2.8 },
    ],
  })
  document = addRoadStroke(document, roadStroke('t008-main-street', 0, 0))
  return addRoadStroke(document, roadStroke('t008-service-road', 0.48, SERVICE_ROAD_HEADING))
}

function roadStroke(id: string, y: number, heading: number): RoadAuthoringDocument['strokes'][number] {
  return {
    id,
    geometry: [makeLineSegment(0, 0, y, heading, 90)],
    templateSpans: [{ templateId: 't008-two-way', s: 0 }],
  }
}
