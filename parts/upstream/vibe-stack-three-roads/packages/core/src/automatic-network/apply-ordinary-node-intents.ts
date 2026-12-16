import type { JunctionIntent, OrdinaryNodeMovementSelector, RoadAuthoringDocument } from '../authoring-document/document.ts'
import { ordinaryNodeContactsKey } from '../authoring-document/ordinary-node-intent.ts'
import type { AutomaticNodeDiagnostic, AutomaticNodeResult } from './automatic-node-types.ts'

export interface AppliedOrdinaryNodeIntents {
  document: RoadAuthoringDocument
  diagnostics: AutomaticNodeDiagnostic[]
}

export function applyOrdinaryNodeIntents(
  document: RoadAuthoringDocument,
  nodes: readonly AutomaticNodeResult[],
): AppliedOrdinaryNodeIntents {
  const diagnostics: AutomaticNodeDiagnostic[] = []
  const generatedIds = new Set(nodes.filter(({ kind }) => kind === 'common-junction').map(({ sourceId }) => sourceId))
  let junctions = document.junctions
  for (const intent of document.ordinaryNodeIntents ?? []) {
    const index = junctions.findIndex((junction) =>
      generatedIds.has(junction.id) && junctionContactsKey(junction) === ordinaryNodeContactsKey(intent.contacts))
    const point = nodePoint(nodes, intent.contacts.map(({ roadId }) => roadId))
    const roadIds = intent.contacts.map(({ roadId }) => roadId).sort()
    if (index < 0) {
      diagnostics.push({ code: 'ordinary-node-target-missing', message: `Ordinary node intent ${intent.id} does not match generated topology`, roadIds, point, sourceId: intent.id })
      continue
    }
    const junction = junctions[index]!
    const remapped = applyMovementMappings(document, junction, intent.movementMappings ?? [], diagnostics, roadIds, point, intent.id)
    const prohibitedClasses = new Set(intent.prohibitedParticipantClasses ?? [])
    const classFiltered = remapped.filter(({ participantClass }) => !participantClass || !prohibitedClasses.has(participantClass))
    const prohibited = new Set<string>()
    for (const selector of intent.prohibitedMovements ?? []) {
      const maneuver = classFiltered.find((candidate) => matchesSelector(junction, candidate, selector))
      if (!maneuver) diagnostics.push({ code: 'ordinary-node-selector-stale', message: `Ordinary node intent ${intent.id} has a stale prohibited movement selector`, roadIds, point, sourceId: intent.id })
      else prohibited.add(maneuver.id)
    }
    const maneuvers = classFiltered.filter(({ id }) => !prohibited.has(id))
    if (intent.control) {
      for (const reference of staleControlReferences(junction, maneuvers, intent.control)) {
        diagnostics.push({ code: 'ordinary-node-control-reference-stale', message: `Ordinary node intent ${intent.id} control references missing ${reference}`, roadIds, point, sourceId: intent.id })
      }
    }
    const updated: JunctionIntent = {
      ...junction,
      maneuvers,
      ...(intent.control ? { control: structuredClone(intent.control) } : {}),
    }
    junctions = junctions.map((candidate, candidateIndex) => candidateIndex === index ? updated : candidate)
  }
  return { document: { ...document, junctions }, diagnostics }
}

function applyMovementMappings(
  document: RoadAuthoringDocument,
  junction: JunctionIntent,
  mappings: readonly OrdinaryNodeMovementSelector[],
  diagnostics: AutomaticNodeDiagnostic[],
  roadIds: string[],
  point: { x: number; y: number },
  sourceId: string,
): JunctionIntent['maneuvers'] {
  let maneuvers = [...junction.maneuvers]
  for (const selector of mappings) {
    const candidates = maneuvers.filter((maneuver) => matchesOriginDestination(junction, maneuver, selector))
    const targetLane = endpointLane(document, selector.to)
    const participantCompatible = candidates.length > 0 && targetLane
      ? laneSupportsParticipant(targetLane.type, candidates[0]!.participantClass)
      : false
    if (candidates.length === 0 || !targetLane || !participantCompatible) {
      diagnostics.push({ code: 'ordinary-node-mapping-stale', message: `Ordinary node intent ${sourceId} has a stale explicit lane mapping`, roadIds, point, sourceId })
      continue
    }
    const base = candidates[0]!
    maneuvers = [
      ...maneuvers.filter((maneuver) => !matchesOriginDestination(junction, maneuver, selector)),
      {
        ...base,
        id: `${sourceId}|mapped|${ordinaryNodeMappingToken(selector)}`,
        toLaneRole: selector.to.laneRole,
      },
    ]
  }
  return maneuvers
}

function endpointLane(
  document: RoadAuthoringDocument,
  endpoint: OrdinaryNodeMovementSelector['to'],
) {
  const stroke = document.strokes.find(({ id }) => id === endpoint.roadId)
  if (!stroke) return undefined
  const station = endpoint.contactPoint === 'start'
    ? 0
    : stroke.geometry.reduce((sum, segment) => sum + segment.length, 0)
  const span = [...stroke.templateSpans]
    .sort((left, right) => left.s - right.s)
    .filter(({ s }) => s <= station + 1e-7)
    .at(-1)
  const template = document.templates.find(({ id }) => id === span?.templateId)
  return template?.lanes.find(({ role }) => role === endpoint.laneRole)
}

function laneSupportsParticipant(
  laneType: string,
  participantClass: JunctionIntent['maneuvers'][number]['participantClass'],
): boolean {
  if (participantClass === 'bicycle') return laneType === 'biking'
  if (participantClass === 'tram') return laneType === 'tram' || laneType === 'rail'
  if (participantClass === 'pedestrian') return laneType === 'sidewalk'
  return ['driving', 'entry', 'exit', 'on-ramp', 'off-ramp', 'bus', 'restricted', 'shared'].includes(laneType)
}

function matchesOriginDestination(
  junction: JunctionIntent,
  maneuver: JunctionIntent['maneuvers'][number],
  selector: OrdinaryNodeMovementSelector,
): boolean {
  const fromPort = junction.ports.find(({ id }) => id === maneuver.fromPortId)
  const toPort = junction.ports.find(({ id }) => id === maneuver.toPortId)
  return maneuver.fromRoadId === selector.from.roadId
    && maneuver.fromLaneRole === selector.from.laneRole
    && fromPort?.contactPoint === selector.from.contactPoint
    && maneuver.toRoadId === selector.to.roadId
    && toPort?.contactPoint === selector.to.contactPoint
}

function ordinaryNodeMappingToken(selector: OrdinaryNodeMovementSelector): string {
  return [selector.from.roadId, selector.from.laneRole, selector.to.roadId, selector.to.laneRole]
    .join('-')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
}

function junctionContactsKey(junction: JunctionIntent): string {
  return ordinaryNodeContactsKey(junction.ports.map(({ roadId, contactPoint }) => ({ roadId, contactPoint })))
}

function matchesSelector(junction: JunctionIntent, maneuver: JunctionIntent['maneuvers'][number], selector: OrdinaryNodeMovementSelector): boolean {
  const fromPort = junction.ports.find(({ id }) => id === maneuver.fromPortId)
  const toPort = junction.ports.find(({ id }) => id === maneuver.toPortId)
  return maneuver.fromRoadId === selector.from.roadId
    && maneuver.fromLaneRole === selector.from.laneRole
    && fromPort?.contactPoint === selector.from.contactPoint
    && maneuver.toRoadId === selector.to.roadId
    && maneuver.toLaneRole === selector.to.laneRole
    && toPort?.contactPoint === selector.to.contactPoint
}

function staleControlReferences(
  junction: JunctionIntent,
  maneuvers: JunctionIntent['maneuvers'],
  control: NonNullable<JunctionIntent['control']>,
): string[] {
  const portIds = new Set(junction.ports.flatMap(({ id }) => id ? [id] : []))
  const maneuverIds = new Set(maneuvers.map(({ id }) => id))
  if (control.kind === 'priority') return control.priorityPortIds.filter((id) => !portIds.has(id)).map((id) => `port ${id}`)
  if (control.kind === 'roundabout') return control.circulatingManeuverIds.filter((id) => !maneuverIds.has(id)).map((id) => `maneuver ${id}`)
  if (control.kind !== 'signal') return []
  const groupIds = new Set(control.groups.map(({ id }) => id))
  return [
    ...control.groups.flatMap(({ participantIds }) => participantIds.filter((id) => !maneuverIds.has(id)).map((id) => `participant ${id}`)),
    ...control.phases.flatMap(({ greenGroupIds }) => greenGroupIds.filter((id) => !groupIds.has(id)).map((id) => `group ${id}`)),
  ]
}

function nodePoint(nodes: readonly AutomaticNodeResult[], roadIds: string[]): { x: number; y: number } {
  return nodes.find((node) => roadIds.every((id) => node.roadIds.includes(id)))?.point ?? { x: 0, y: 0 }
}
