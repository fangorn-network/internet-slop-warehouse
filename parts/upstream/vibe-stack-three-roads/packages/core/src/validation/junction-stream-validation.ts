import type { Junction, JunctionInteractionControl, JunctionMovementInteractionKind, RoadNetwork } from '../model.ts'
import type { ValidationDiagnostic } from './validation.ts'

export function validateJunctionStreams(
  network: RoadNetwork,
  junction: Junction,
): ValidationDiagnostic[] {
  const diagnostics: ValidationDiagnostic[] = []
  const streams = junction.trafficStreams ?? []
  const streamIds = new Set<string>()
  const portIds = new Set((junction.ports ?? []).map((port) => port.id))
  for (const stream of streams) {
    if (streamIds.has(stream.id)) diagnostics.push(error(junction, 'duplicate-junction-stream-id', `Junction ${junction.id} repeats stream ${stream.id}`))
    streamIds.add(stream.id)
    const road = network.roads.find((candidate) => candidate.id === stream.roadId)
    const section = road?.laneSections.find((candidate, index) => {
      const nextS = road.laneSections[index + 1]?.s ?? road.length
      return candidate.s <= stream.s + 1e-7 && stream.s <= nextS + 1e-7
    })
    if (!road || !section?.lanes.some((lane) => lane.id === stream.laneId)) {
      diagnostics.push(error(junction, 'junction-stream-lane-missing', `Junction ${junction.id} stream ${stream.id} cannot resolve its lane`))
    }
    if (!portIds.has(stream.portId)) diagnostics.push(error(junction, 'junction-stream-port-missing', `Junction ${junction.id} stream ${stream.id} references missing port ${stream.portId}`))
    if (stream.movement !== 'through' && !stream.contactGroupId) {
      diagnostics.push(error(junction, 'junction-stream-contact-group', `Junction ${junction.id} ${stream.movement} stream ${stream.id} has no contact group`))
    }
    if (stream.contactGroupId !== undefined && stream.contactGroupId.trim().length === 0) {
      diagnostics.push(error(junction, 'junction-stream-contact-group', `Junction ${junction.id} stream ${stream.id} has an empty contact group`))
    }
    if (!Number.isFinite(stream.travelHeading) || stream.conflictEnvelopeWidth <= 0
      || stream.sStart < 0 || stream.sEnd > (road?.length ?? -1) || stream.sStart > stream.s || stream.sEnd < stream.s) {
      diagnostics.push(error(junction, 'junction-stream-geometry', `Junction ${junction.id} stream ${stream.id} has invalid occupancy geometry`))
    }
  }
  validateContactGroups(junction, streams, diagnostics)

  const zoneIds = new Set((junction.conflictZones ?? []).map((zone) => zone.id))
  const interactionIds = new Set<string>()
  const pairKeys = new Set<string>()
  const zoneClaims = new Map<string, number>()
  for (const interaction of junction.streamInteractions ?? []) {
    if (interactionIds.has(interaction.id)) diagnostics.push(error(junction, 'duplicate-junction-stream-interaction-id', `Junction ${junction.id} repeats stream interaction ${interaction.id}`))
    interactionIds.add(interaction.id)
    const pairKey = [...interaction.streamIds].sort().join('\u0000')
    if (pairKeys.has(pairKey)) diagnostics.push(error(junction, 'duplicate-junction-stream-interaction-pair', `Junction ${junction.id} repeats stream pair ${interaction.streamIds.join('/')}`))
    pairKeys.add(pairKey)
    for (const streamId of interaction.streamIds) {
      if (!streamIds.has(streamId)) diagnostics.push(error(junction, 'junction-stream-interaction-stream-missing', `Junction ${junction.id} interaction references missing stream ${streamId}`))
    }
    if ((interaction.kind === 'compatible' || interaction.kind === 'diverge') && interaction.conflictZoneIds.length > 0) {
      diagnostics.push(error(junction, 'junction-compatible-stream-conflict', `Junction ${junction.id} compatible stream interaction owns a conflict`))
    }
    validateControl(junction, interaction.streamIds, interaction.kind, interaction.priorityStreamId, interaction.control, diagnostics)
    for (const zoneId of interaction.conflictZoneIds) {
      if (!zoneIds.has(zoneId)) diagnostics.push(error(junction, 'junction-stream-conflict-zone-missing', `Junction ${junction.id} stream interaction references missing zone ${zoneId}`))
      zoneClaims.set(zoneId, (zoneClaims.get(zoneId) ?? 0) + 1)
    }
  }
  for (let leftIndex = 0; leftIndex < streams.length; leftIndex++) {
    for (let rightIndex = leftIndex + 1; rightIndex < streams.length; rightIndex++) {
      const key = [streams[leftIndex].id, streams[rightIndex].id].sort().join('\u0000')
      if (!pairKeys.has(key)) diagnostics.push(error(junction, 'junction-stream-interaction-pair-missing', `Junction ${junction.id} has no interaction for stream pair ${key.replace('\u0000', '/')}`))
    }
  }
  for (const zone of junction.conflictZones ?? []) {
    if (!zone.streamIds) continue
    for (const streamId of zone.streamIds) {
      if (!streamIds.has(streamId)) diagnostics.push(error(junction, 'conflict-zone-stream-missing', `Junction ${junction.id} zone ${zone.id} references missing stream ${streamId}`))
    }
    if (zoneClaims.get(zone.id) !== 1) diagnostics.push(error(junction, 'conflict-zone-stream-owner', `Junction ${junction.id} zone ${zone.id} must have one stream interaction owner`))
  }
  return diagnostics
}

function validateContactGroups(
  junction: Junction,
  streams: NonNullable<Junction['trafficStreams']>,
  diagnostics: ValidationDiagnostic[],
): void {
  const streamsByGroup = new Map<string, typeof streams>()
  for (const stream of streams) {
    if (!stream.contactGroupId) continue
    const group = streamsByGroup.get(stream.contactGroupId) ?? []
    group.push(stream)
    streamsByGroup.set(stream.contactGroupId, group)
  }
  for (const stream of streams) {
    if (stream.movement === 'through' || !stream.contactGroupId) continue
    const counterparts = (streamsByGroup.get(stream.contactGroupId) ?? [])
      .filter((candidate) => candidate.id !== stream.id)
    if (!counterparts.some((candidate) => candidate.movement === 'through' || candidate.movement === stream.movement)) {
      diagnostics.push(error(
        junction,
        'junction-stream-contact-group-incomplete',
        `Junction ${junction.id} ${stream.movement} stream ${stream.id} has no contact counterpart`,
      ))
    }
  }
}

function validateControl(
  junction: Junction,
  participantIds: [string, string],
  interactionKind: JunctionMovementInteractionKind,
  priorityMirror: string | undefined,
  control: JunctionInteractionControl,
  diagnostics: ValidationDiagnostic[],
): void {
  if (interactionKind === 'compatible' || interactionKind === 'diverge') {
    if (control.kind !== 'none') diagnostics.push(error(junction, 'junction-stream-control-superfluous', `Junction ${junction.id} compatible streams must use no control`))
    return
  }
  if (control.kind === 'none' || control.kind === 'unresolved') {
    diagnostics.push(error(junction, 'junction-stream-control-unresolved', `Junction ${junction.id} crossing stream control is ${control.kind}`))
    return
  }
  if (control.kind === 'fixed-priority') {
    if (!participantIds.includes(control.priorityParticipantId)
      || !participantIds.includes(control.yieldingParticipantId)
      || priorityMirror !== control.priorityParticipantId) {
      diagnostics.push(error(junction, 'junction-stream-fixed-priority-members', `Junction ${junction.id} stream priority members are inconsistent`))
    }
    return
  }
  if (priorityMirror) diagnostics.push(error(junction, 'junction-stream-dynamic-priority', `Junction ${junction.id} dynamic stream control exposes fixed priority`))
  if (control.kind === 'zipper' && interactionKind !== 'merge') diagnostics.push(error(junction, 'junction-stream-zipper-control', `Junction ${junction.id} can only zipper merge streams`))
}

function error(junction: Junction, code: string, message: string): ValidationDiagnostic {
  return { severity: 'error', code, message, junctionId: junction.id }
}
