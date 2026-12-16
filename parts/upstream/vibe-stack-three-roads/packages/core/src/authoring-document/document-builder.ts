import type { RoadAuthoringDocument } from './document.ts'
import { createRoadStreetscapeDocument } from '../streetscape/streetscape-types.ts'

export interface CreateRoadAuthoringDocumentOptions {
  id: string
  name?: string
}

export function createRoadAuthoringDocument(
  options: CreateRoadAuthoringDocumentOptions,
): RoadAuthoringDocument {
  return {
    id: options.id,
    name: options.name,
    templates: [],
    strokes: [],
    junctions: [],
    junctionGroups: [],
    gradeSeparations: [],
    roadStructures: [],
    roadsideFeatures: [],
    roadSurfaceElevations: [],
    weavingSections: [],
    markings: [],
    objects: [],
    regulations: [],
    trafficManagementPlans: [],
    ordinaryNodeIntents: [],
    streetscape: createRoadStreetscapeDocument(`${options.id}-streetscape`),
  }
}
