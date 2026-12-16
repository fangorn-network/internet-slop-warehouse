import {
  addJunctionGroupIntent,
  addJunctionIntent,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { addT076Markings } from './partial-cloverleaf-markings.ts'
import { addT076Roads } from './partial-cloverleaf-roads.ts'
import { addT076Structures } from './partial-cloverleaf-structures.ts'
import {
  t076MainlineEntryTemplate,
  t076MainlineExitTemplate,
  t076MainlineGoreCoreTemplate,
  t076MainlineTwoLaneTemplate,
  t076RampOffTemplate,
  t076RampOnTemplate,
} from './partial-cloverleaf-templates.ts'
import { T076_TERMINALS } from './partial-cloverleaf-terminals.ts'

/** T076: two loop and two direct ramps between perpendicular divided motorways. */
export function buildPartialCloverleafDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t076-partial-cloverleaf',
    name: 'T076 canonical partial cloverleaf interchange',
  })
  for (const template of [
    t076MainlineTwoLaneTemplate(),
    t076MainlineGoreCoreTemplate(),
    t076MainlineExitTemplate(),
    t076MainlineEntryTemplate(),
    t076RampOffTemplate(),
    t076RampOnTemplate(),
  ]) document = addRoadTemplate(document, template)

  document = addT076Roads(document)
  for (const terminal of T076_TERMINALS) document = addJunctionIntent(document, terminal)
  document = addT076Markings(document)
  document = addT076Structures(document)
  return addJunctionGroupIntent(document, {
    id: 't076-interchange',
    name: 'T076 partial cloverleaf interchange system',
    kind: 'highway-interchange',
    junctionIds: T076_TERMINALS.map((terminal) => terminal.id),
  })
}
