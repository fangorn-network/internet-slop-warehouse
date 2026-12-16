import { addRoadStroke } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument, TrafficManagementActivation } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import {
  buildT084EntryGeometry,
  buildT084ExitGeometry,
  T084_LAYOUT,
} from './roadworks-contraflow-layout.ts'

export const T084_ACTIVATION: TrafficManagementActivation = {
  planId: 't084-roadworks',
  phaseId: 'active',
}

export function addT084Roads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 't084-eastbound',
    name: 'T084 permanent eastbound carriageway',
    geometry: [makeLineSegment(0, 0, T084_LAYOUT.eastboundReferenceY, 0, T084_LAYOUT.roadLength)],
    templateSpans: [
      { templateId: 't084-eastbound-carriageway', s: 0 },
      { templateId: 't084-eastbound-carriageway', s: T084_LAYOUT.entryStart },
      { templateId: 't084-eastbound-carriageway', s: T084_LAYOUT.exitEnd },
    ],
  })
  next = addRoadStroke(next, {
    id: 't084-westbound',
    name: 'T084 permanent westbound carriageway',
    geometry: [makeLineSegment(0, 0, T084_LAYOUT.westboundReferenceY, 0, T084_LAYOUT.roadLength)],
    templateSpans: [
      { templateId: 't084-westbound-carriageway', s: 0 },
      { templateId: 't084-westbound-carriageway', s: T084_LAYOUT.entryEnd },
      { templateId: 't084-westbound-carriageway', s: T084_LAYOUT.exitStart },
    ],
  })
  next = addRoadStroke(next, {
    id: 't084-entry-crossover',
    name: 'T084 temporary entry crossover',
    geometry: buildT084EntryGeometry(),
    templateSpans: [{ templateId: 't084-temporary-crossover', s: 0 }],
    activation: T084_ACTIVATION,
  })
  return addRoadStroke(next, {
    id: 't084-exit-crossover',
    name: 'T084 temporary exit crossover',
    geometry: buildT084ExitGeometry(),
    templateSpans: [{ templateId: 't084-temporary-crossover', s: 0 }],
    activation: T084_ACTIVATION,
  })
}
