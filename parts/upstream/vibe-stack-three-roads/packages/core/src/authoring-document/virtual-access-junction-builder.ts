import type { JunctionControlPlan } from '../model.ts'
import type { JunctionIntent, JunctionManeuver, JunctionTrafficStreamIntent } from './document.ts'

export interface VirtualAccessJunctionLaneRoleMapping {
  id: string
  hostLaneRole: string
  accessLaneRole: string
  movement: 'entering' | 'leaving'
  conflictEnvelopeWidth?: number
  conflictWindow?: number
}

export interface VirtualAccessJunctionSpec {
  id: string
  name?: string
  hostRoadId: string
  hostStation: number
  range: {
    sStart: number
    sEnd: number
    orientation: 'forward' | 'backward' | 'both'
  }
  accessRoadId: string
  accessContactPoint: 'start' | 'end'
  laneRoleMappings: ReadonlyArray<VirtualAccessJunctionLaneRoleMapping>
  priorityRoadIds: string[]
  control: JunctionControlPlan
}

/** Attaches one road endpoint to a station contact on an otherwise uninterrupted host road. */
export function createVirtualAccessJunctionIntent(spec: VirtualAccessJunctionSpec): JunctionIntent {
  validateIdentifier(spec.id, 'Virtual access junction ID')
  validateIdentifier(spec.hostRoadId, 'Host road ID')
  validateIdentifier(spec.accessRoadId, 'Access road ID')
  if (spec.hostRoadId === spec.accessRoadId) throw new Error('Virtual access junction roads must be distinct')
  validateRange(spec)
  validateMappings(spec.laneRoleMappings)

  const hostPortId = `${spec.hostRoadId}-contact`
  const accessPortId = `${spec.accessRoadId}-contact`
  validatePriorityAndControl(spec, hostPortId, accessPortId)

  const maneuvers = spec.laneRoleMappings.map((mapping) => createManeuver(
    spec,
    mapping,
    hostPortId,
    accessPortId,
  ))
  const trafficStreams = spec.laneRoleMappings.flatMap((mapping) => createContactStreams(
    spec,
    mapping,
    hostPortId,
    accessPortId,
  ))

  return {
    id: spec.id,
    name: spec.name,
    kind: 'virtual',
    virtualRange: {
      mainRoadId: spec.hostRoadId,
      sStart: spec.range.sStart,
      sEnd: spec.range.sEnd,
      orientation: spec.range.orientation,
    },
    ports: [
      { id: hostPortId, roadId: spec.hostRoadId, contactPoint: 'start', s: spec.hostStation },
      { id: accessPortId, roadId: spec.accessRoadId, contactPoint: spec.accessContactPoint },
    ],
    maneuvers,
    trafficStreams,
    control: structuredClone(spec.control),
  }
}

function validateRange(spec: VirtualAccessJunctionSpec): void {
  const { sStart, sEnd, orientation } = spec.range
  if (![sStart, sEnd, spec.hostStation].every(Number.isFinite) || sStart < 0 || sEnd <= sStart) {
    throw new Error('Virtual access junction range must have finite 0 <= sStart < sEnd')
  }
  if (spec.hostStation !== sStart && spec.hostStation !== sEnd) {
    throw new Error('Virtual access junction host station must equal sStart or sEnd')
  }
  if (orientation !== 'forward' && orientation !== 'backward' && orientation !== 'both') {
    throw new Error('Virtual access junction orientation must be forward, backward, or both')
  }
  if (spec.accessContactPoint !== 'start' && spec.accessContactPoint !== 'end') {
    throw new Error('Virtual access junction access contact point must be start or end')
  }
}

function validateMappings(mappings: ReadonlyArray<VirtualAccessJunctionLaneRoleMapping>): void {
  if (!Array.isArray(mappings) || mappings.length === 0) {
    throw new Error('Virtual access junction needs at least one lane role mapping')
  }
  const ids = new Set<string>()
  const mappingTuples = new Set<string>()
  for (const mapping of mappings) {
    validateIdentifier(mapping?.id, 'Virtual access junction mapping ID')
    validateIdentifier(mapping?.hostLaneRole, 'Host lane role')
    validateIdentifier(mapping?.accessLaneRole, 'Access lane role')
    addUnique(ids, mapping.id, 'mapping ID')
    if (mapping.movement !== 'entering' && mapping.movement !== 'leaving') {
      throw new Error('Virtual access junction mapping movement must be entering or leaving')
    }
    addUnique(
      mappingTuples,
      JSON.stringify([mapping.hostLaneRole, mapping.accessLaneRole, mapping.movement]),
      'lane role and movement mapping',
    )
    validatePositiveOptional(mapping.conflictEnvelopeWidth, 'conflict envelope width')
    validatePositiveOptional(mapping.conflictWindow, 'conflict window')
  }
}

function validatePriorityAndControl(
  spec: VirtualAccessJunctionSpec,
  hostPortId: string,
  accessPortId: string,
): void {
  if (!Array.isArray(spec.priorityRoadIds) || spec.priorityRoadIds.length === 0) {
    throw new Error('Virtual access junction needs an explicit priority road')
  }
  const roadIds = new Set([spec.hostRoadId, spec.accessRoadId])
  if (new Set(spec.priorityRoadIds).size !== spec.priorityRoadIds.length
    || spec.priorityRoadIds.some((roadId) => !roadIds.has(roadId))) {
    throw new Error('Virtual access junction priority roads must be unique contacted roads')
  }
  if (!spec.control) throw new Error('Virtual access junction control is required')
  if (spec.control.kind === 'priority') {
    const portIds = new Set([hostPortId, accessPortId])
    if (spec.control.priorityPortIds.length === 0
      || new Set(spec.control.priorityPortIds).size !== spec.control.priorityPortIds.length
      || spec.control.priorityPortIds.some((portId) => !portIds.has(portId))) {
      throw new Error('Virtual access junction priority control must reference unique contacted ports')
    }
  }
}

function createManeuver(
  spec: VirtualAccessJunctionSpec,
  mapping: VirtualAccessJunctionLaneRoleMapping,
  hostPortId: string,
  accessPortId: string,
): JunctionManeuver {
  const host = { roadId: spec.hostRoadId, portId: hostPortId, laneRole: mapping.hostLaneRole }
  const access = { roadId: spec.accessRoadId, portId: accessPortId, laneRole: mapping.accessLaneRole }
  const from = mapping.movement === 'entering' ? access : host
  const to = mapping.movement === 'entering' ? host : access
  return {
    id: `${spec.id}-${mapping.id}`,
    fromRoadId: from.roadId,
    fromPortId: from.portId,
    fromLaneRole: from.laneRole,
    toRoadId: to.roadId,
    toPortId: to.portId,
    toLaneRole: to.laneRole,
  }
}

function createContactStreams(
  spec: VirtualAccessJunctionSpec,
  mapping: VirtualAccessJunctionLaneRoleMapping,
  hostPortId: string,
  accessPortId: string,
): JunctionTrafficStreamIntent[] {
  const shared = {
    contactGroupId: `${spec.id}-${mapping.id}-contact`,
    conflictEnvelopeWidth: mapping.conflictEnvelopeWidth,
    conflictWindow: mapping.conflictWindow,
  }
  return [
    {
      id: `${spec.id}-${mapping.id}-host-stream`,
      roadId: spec.hostRoadId,
      portId: hostPortId,
      laneRole: mapping.hostLaneRole,
      movement: 'through',
      ...shared,
    },
    {
      id: `${spec.id}-${mapping.id}-access-stream`,
      roadId: spec.accessRoadId,
      portId: accessPortId,
      laneRole: mapping.accessLaneRole,
      movement: mapping.movement,
      ...shared,
    },
  ]
}

function addUnique(values: Set<string>, value: string, label: string): void {
  if (values.has(value)) throw new Error(`Duplicate virtual access junction ${label} ${value}`)
  values.add(value)
}

function validateIdentifier(value: string, label: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) throw new Error(`${label} is required`)
}

function validatePositiveOptional(value: number | undefined, label: string): void {
  if (value !== undefined && (!Number.isFinite(value) || value <= 0)) {
    throw new Error(`Virtual access junction ${label} must be positive and finite`)
  }
}
