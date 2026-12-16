import type {
  OrdinaryNodeEndpointContact,
  OrdinaryNodeIntent,
  OrdinaryNodeMovementSelector,
} from './document.ts'

export function ordinaryNodeContactKey(contact: OrdinaryNodeEndpointContact): string {
  return `${contact.roadId}:${contact.contactPoint}`
}

export function ordinaryNodeContactsKey(contacts: readonly OrdinaryNodeEndpointContact[]): string {
  return contacts.map(ordinaryNodeContactKey).sort().join('|')
}

export function ordinaryNodeMovementKey(selector: OrdinaryNodeMovementSelector): string {
  return `${ordinaryNodeContactKey(selector.from)}:${selector.from.laneRole}->${ordinaryNodeContactKey(selector.to)}:${selector.to.laneRole}`
}

export function canonicalizeOrdinaryNodeIntent(intent: OrdinaryNodeIntent): OrdinaryNodeIntent {
  const contacts = [...intent.contacts]
    .map((contact) => structuredClone(contact))
    .sort((left, right) => ordinaryNodeContactKey(left).localeCompare(ordinaryNodeContactKey(right)))
  const prohibitedMovements = intent.prohibitedMovements
    ? [...intent.prohibitedMovements]
      .map((selector) => structuredClone(selector))
      .sort((left, right) => ordinaryNodeMovementKey(left).localeCompare(ordinaryNodeMovementKey(right)))
    : undefined
  const movementMappings = intent.movementMappings
    ? [...intent.movementMappings]
      .map((selector) => structuredClone(selector))
      .sort((left, right) => ordinaryNodeMovementKey(left).localeCompare(ordinaryNodeMovementKey(right)))
    : undefined
  const prohibitedParticipantClasses = intent.prohibitedParticipantClasses
    ? [...new Set(intent.prohibitedParticipantClasses)].sort()
    : undefined
  return {
    ...structuredClone(intent),
    contacts,
    ...(prohibitedMovements ? { prohibitedMovements } : {}),
    ...(movementMappings ? { movementMappings } : {}),
    ...(prohibitedParticipantClasses ? { prohibitedParticipantClasses } : {}),
  }
}
