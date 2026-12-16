import { addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { addT083Road } from './tunnel-portal-road.ts'
import { addT083Tunnel } from './tunnel-portal-structures.ts'
import { t083OpenMotorwayTemplate, t083TunnelMotorwayTemplate } from './tunnel-portal-templates.ts'

/** T083: stable motorway lanes continue through a shoulder-narrowing tunnel portal. */
export function buildTunnelPortalDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t083-motorway-tunnel-portal',
    name: 'T083 tunnel portal on Motorway',
  })
  document = addRoadTemplate(document, t083OpenMotorwayTemplate())
  document = addRoadTemplate(document, t083TunnelMotorwayTemplate())
  document = addT083Road(document)
  return addT083Tunnel(document)
}
