import type { AuthoringDiagnostic } from './validation.ts'
import type { RoadAuthoringDocument } from './document.ts'
import { canonicalizeOrdinaryNodeIntent, ordinaryNodeContactKey, ordinaryNodeMovementKey } from './ordinary-node-intent.ts'

export function validateOrdinaryNodeIntents(document: RoadAuthoringDocument, diagnostics: AuthoringDiagnostic[]): void {
  const ids = new Set<string>()
  const contactSets = new Set<string>()
  const roadIds = new Set(document.strokes.map(({ id }) => id))
  for (const intent of document.ordinaryNodeIntents ?? []) {
    const canonical = canonicalizeOrdinaryNodeIntent(intent)
    if (ids.has(intent.id)) add(diagnostics, 'duplicate-ordinary-node-intent', `Duplicate ordinary node intent ${intent.id}`, intent.id)
    ids.add(intent.id)
    if (intent.contacts.length < 2) add(diagnostics, 'ordinary-node-contacts', `Ordinary node intent ${intent.id} needs at least two contacts`, intent.id)
    const contactsKey = canonical.contacts.map(ordinaryNodeContactKey).join('|')
    if (contactSets.has(contactsKey)) add(diagnostics, 'duplicate-ordinary-node-contacts', `Ordinary node intent ${intent.id} duplicates another contact set`, intent.id)
    contactSets.add(contactsKey)
    const contacts = new Set(intent.contacts.map(ordinaryNodeContactKey))
    if (contacts.size !== intent.contacts.length) add(diagnostics, 'duplicate-ordinary-node-contact', `Ordinary node intent ${intent.id} repeats a contact`, intent.id)
    for (const contact of intent.contacts) if (!roadIds.has(contact.roadId)) add(diagnostics, 'ordinary-node-road-missing', `Ordinary node intent ${intent.id} references missing stroke ${contact.roadId}`, intent.id)
    const selectors = new Set<string>()
    for (const selector of intent.prohibitedMovements ?? []) {
      const key = ordinaryNodeMovementKey(selector)
      if (selectors.has(key)) add(diagnostics, 'duplicate-ordinary-node-selector', `Ordinary node intent ${intent.id} repeats prohibited movement ${key}`, intent.id)
      selectors.add(key)
      if (!contacts.has(ordinaryNodeContactKey(selector.from)) || !contacts.has(ordinaryNodeContactKey(selector.to))) {
        add(diagnostics, 'ordinary-node-selector-contact', `Ordinary node intent ${intent.id} has a selector outside its contacts`, intent.id)
      }
    }
    const mappingDestinations = new Set<string>()
    for (const selector of intent.movementMappings ?? []) {
      const key = `${ordinaryNodeContactKey(selector.from)}:${selector.from.laneRole}->${ordinaryNodeContactKey(selector.to)}`
      if (mappingDestinations.has(key)) add(diagnostics, 'duplicate-ordinary-node-mapping', `Ordinary node intent ${intent.id} repeats explicit mapping source/destination ${key}`, intent.id)
      mappingDestinations.add(key)
      if (!contacts.has(ordinaryNodeContactKey(selector.from)) || !contacts.has(ordinaryNodeContactKey(selector.to))) {
        add(diagnostics, 'ordinary-node-mapping-contact', `Ordinary node intent ${intent.id} has a lane mapping outside its contacts`, intent.id)
      }
    }
    const participantClasses = new Set<string>()
    for (const participantClass of intent.prohibitedParticipantClasses ?? []) {
      if (!['motor', 'bicycle', 'tram', 'pedestrian'].includes(participantClass)) {
        add(diagnostics, 'ordinary-node-participant-class', `Ordinary node intent ${intent.id} has invalid participant class ${participantClass}`, intent.id)
      }
      if (participantClasses.has(participantClass)) add(diagnostics, 'duplicate-ordinary-node-participant-class', `Ordinary node intent ${intent.id} repeats participant class ${participantClass}`, intent.id)
      participantClasses.add(participantClass)
    }
  }
}

function add(diagnostics: AuthoringDiagnostic[], code: string, message: string, sourceId: string): void {
  diagnostics.push({ severity: 'error', code, message, sourceId })
}
