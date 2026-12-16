import { addJunctionIntent, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { t091JunctionIntent } from './protected-cycle-junction-intent.ts'
import { addT091Roads } from './protected-cycle-junction-roads.ts'
import { t091ProtectedCycleTemplate } from './protected-cycle-junction-template.ts'

/** T091: protected bicycle tracks retain separate connector pavement around every T-junction turn. */
export function buildProtectedCycleJunctionDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t091-protected-cycle-junction',
    name: 'T091 protected cycle track around junction corner',
  })
  document = addRoadTemplate(document, t091ProtectedCycleTemplate())
  document = addT091Roads(document)
  return addJunctionIntent(document, t091JunctionIntent())
}
