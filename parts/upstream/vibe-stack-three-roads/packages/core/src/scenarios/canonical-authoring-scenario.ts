import type { CompileRoadNetworkOptions } from '../compiler/traffic-management.ts'
import type { RoadAuthoringDocument } from '../authoring-document/document.ts'

export interface CanonicalAuthoringScenario {
  id: string
  caseId?: string
  name: string
  buildDocument: () => RoadAuthoringDocument
  compileOptions?: CompileRoadNetworkOptions
}
