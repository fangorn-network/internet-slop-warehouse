import { addRoadStroke } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { t092CrossingGeometry, t092MainGeometry, T092_LAYOUT } from './dual-crossing-layout.ts'

export function addT092Roads(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addRoadStroke(document, {
    id: 't092-main-road', geometry: t092MainGeometry(),
    templateSpans: [{ templateId: 't092-urban-road', s: 0 }],
  })
  next = addRoadStroke(next, {
    id: 't092-pedestrian-crossing', geometry: t092CrossingGeometry(T092_LAYOUT.zebraCenterS),
    templateSpans: [{ templateId: 't092-pedestrian-path', s: 0 }],
  })
  return addRoadStroke(next, {
    id: 't092-cycle-crossing', geometry: t092CrossingGeometry(T092_LAYOUT.cycleCenterS),
    templateSpans: [{ templateId: 't092-cycle-path', s: 0 }],
  })
}
