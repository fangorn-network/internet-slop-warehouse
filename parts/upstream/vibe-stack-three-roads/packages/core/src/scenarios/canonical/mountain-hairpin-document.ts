import { addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { addT090Road } from './mountain-hairpin-road.ts'
import { addT090Roadside } from './mountain-hairpin-roadside.ts'
import { t090MountainRoadTemplate } from './mountain-hairpin-template.ts'

/** T090: a G2, graded and banked mountain hairpin with cut wall and outside barrier. */
export function buildMountainHairpinDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t090-mountain-hairpin',
    name: 'T090 hairpin mountain road',
  })
  document = addRoadTemplate(document, t090MountainRoadTemplate())
  document = addT090Road(document)
  return addT090Roadside(document)
}
