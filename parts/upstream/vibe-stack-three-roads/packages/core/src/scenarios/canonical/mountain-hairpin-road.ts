import { addRoadStroke } from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { buildT090Elevation, buildT090Geometry, buildT090Superelevation } from './mountain-hairpin-layout.ts'

export function addT090Road(document: RoadAuthoringDocument): RoadAuthoringDocument {
  return addRoadStroke(document, {
    id: 't090-hairpin-road',
    name: 'T090 G2 mountain switchback',
    geometry: buildT090Geometry(),
    elevation: buildT090Elevation(),
    superelevation: buildT090Superelevation(),
    templateSpans: [{ templateId: 't090-mountain-road-profile', s: 0 }],
  })
}
