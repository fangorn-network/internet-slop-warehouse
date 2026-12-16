import type { Lane, Point2, RoadContinuity } from '../model.ts'
import type { JunctionAreaMarkingIntent, JunctionIntent, JunctionManeuver, JunctionTerminalProtectionIntent } from './document.ts'

export interface DirectRampTerminalCoreRoleMapping {
  upstreamRole: string
  downstreamRole: string
  /** Travel direction for this mainline lane continuation. Defaults to with-reference. */
  travelDirection?: DirectRampTerminalMainlineDirection
}

export type DirectRampTerminalMainlineDirection = 'with-reference' | 'against-reference'

export interface DirectRampTerminalShoulderRoleMapping {
  mainlineRole: string
  rampRole: string
}

export interface DirectRampTerminalLaneRoleMapping {
  auxiliaryMainlineRole: string
  rampRole: string
}

export interface DirectRampTerminalSpec {
  id: string
  name?: string
  kind: 'split' | 'merge'
  upstreamMainlineRoadId: string
  downstreamMainlineRoadId: string
  rampRoadId: string
  /** A string maps the same role with the mainline reference direction. */
  coreLaneRoleMappings: ReadonlyArray<string | DirectRampTerminalCoreRoleMapping>
  /** Travel direction of the mainline carriageway that branches to or receives the ramp. Defaults to with-reference. */
  mainlineTravelDirection?: DirectRampTerminalMainlineDirection
  auxiliaryMainlineRole: string
  rampRole: string
  /** Additional parallel ramp lanes, ordered from inner to outer. */
  additionalRampLaneRoleMappings?: ReadonlyArray<DirectRampTerminalLaneRoleMapping>
  shoulderRoleMapping?: DirectRampTerminalShoulderRoleMapping
  requiredContinuity?: RoadContinuity
  /** Pavement owned by the terminal, used to fill the physical gore and cut overlapping road bands. */
  surfacePolygon?: Point2[]
  surfaceLaneType?: Lane['type']
  surfacePatches?: Array<{ id: string; polygon: Point2[]; laneType?: Lane['type'] }>
  areaMarkings?: JunctionAreaMarkingIntent[]
  terminalProtections?: JunctionTerminalProtectionIntent[]
}

interface NormalizedCoreRoleMapping {
  upstreamRole: string
  downstreamRole: string
  travelDirection: DirectRampTerminalMainlineDirection
}

/** Creates a geometry-free direct split or merge between two mainline strokes and a ramp. */
export function createDirectRampTerminalIntent(spec: DirectRampTerminalSpec): JunctionIntent {
  validateIdentifier(spec.id, 'Direct ramp terminal ID')
  validateIdentifier(spec.upstreamMainlineRoadId, 'Upstream mainline road ID')
  validateIdentifier(spec.downstreamMainlineRoadId, 'Downstream mainline road ID')
  validateIdentifier(spec.rampRoadId, 'Ramp road ID')
  validateDistinctRoads(spec)

  if (spec.kind !== 'split' && spec.kind !== 'merge') {
    throw new Error('Direct ramp terminal kind must be split or merge')
  }
  if (spec.requiredContinuity !== undefined
    && spec.requiredContinuity !== 'g1'
    && spec.requiredContinuity !== 'g2') {
    throw new Error('Direct ramp terminal continuity must be g1 or g2')
  }
  validateMainlineDirection(spec.mainlineTravelDirection)

  const coreMappings = normalizeCoreMappings(spec.coreLaneRoleMappings)
  const rampMappings = [
    {
      auxiliaryMainlineRole: spec.auxiliaryMainlineRole,
      rampRole: spec.rampRole,
    },
    ...(spec.additionalRampLaneRoleMappings ?? []),
  ]
  for (const mapping of rampMappings) {
    validateRole(mapping.auxiliaryMainlineRole, 'Auxiliary mainline role')
    validateRole(mapping.rampRole, 'Ramp role')
  }
  validateEndpointRoleMappings(spec, coreMappings, rampMappings)

  const upstreamPortId = `${spec.upstreamMainlineRoadId}-contact`
  const downstreamPortId = `${spec.downstreamMainlineRoadId}-contact`
  const rampPortId = `${spec.rampRoadId}-contact`
  const requiredContinuity = spec.requiredContinuity ?? 'g2'
  const maneuvers = coreMappings.map(({ upstreamRole, downstreamRole, travelDirection }) => travelDirection === 'with-reference'
    ? directManeuver(
        `${spec.id}-${upstreamRole}`,
        spec.upstreamMainlineRoadId,
        upstreamPortId,
        upstreamRole,
        spec.downstreamMainlineRoadId,
        downstreamPortId,
        downstreamRole,
        requiredContinuity,
      )
    : directManeuver(
        `${spec.id}-${upstreamRole}`,
        spec.downstreamMainlineRoadId,
        downstreamPortId,
        downstreamRole,
        spec.upstreamMainlineRoadId,
        upstreamPortId,
        upstreamRole,
        requiredContinuity,
      ))

  const mainlineTravelDirection = spec.mainlineTravelDirection ?? 'with-reference'
  const branchMainlineRoadId = mainlineTravelDirection === 'with-reference'
    ? (spec.kind === 'split' ? spec.upstreamMainlineRoadId : spec.downstreamMainlineRoadId)
    : (spec.kind === 'split' ? spec.downstreamMainlineRoadId : spec.upstreamMainlineRoadId)
  const branchMainlinePortId = mainlineTravelDirection === 'with-reference'
    ? (spec.kind === 'split' ? upstreamPortId : downstreamPortId)
    : (spec.kind === 'split' ? downstreamPortId : upstreamPortId)

  for (const [index, mapping] of rampMappings.entries()) {
    const maneuverId = index === 0
      ? `${spec.id}-ramp`
      : `${spec.id}-ramp-${index + 1}`
    if (spec.kind === 'split') {
      maneuvers.push(directManeuver(
        maneuverId,
        branchMainlineRoadId,
        branchMainlinePortId,
        mapping.auxiliaryMainlineRole,
        spec.rampRoadId,
        rampPortId,
        mapping.rampRole,
        requiredContinuity,
      ))
    } else {
      maneuvers.push(directManeuver(
        maneuverId,
        spec.rampRoadId,
        rampPortId,
        mapping.rampRole,
        branchMainlineRoadId,
        branchMainlinePortId,
        mapping.auxiliaryMainlineRole,
        requiredContinuity,
      ))
    }
  }

  if (spec.shoulderRoleMapping) {
    const { mainlineRole, rampRole } = spec.shoulderRoleMapping
    maneuvers.push(spec.kind === 'split'
      ? directManeuver(
        `${spec.id}-shoulder`,
        branchMainlineRoadId,
        branchMainlinePortId,
        mainlineRole,
        spec.rampRoadId,
        rampPortId,
        rampRole,
        requiredContinuity,
      )
      : directManeuver(
        `${spec.id}-shoulder`,
        spec.rampRoadId,
        rampPortId,
        rampRole,
        branchMainlineRoadId,
        branchMainlinePortId,
        mainlineRole,
        requiredContinuity,
      ))
  }

  validateManeuverIds(maneuvers)

  return {
    id: spec.id,
    name: spec.name,
    kind: 'direct',
    ports: [
      { id: upstreamPortId, roadId: spec.upstreamMainlineRoadId, contactPoint: 'end' },
      { id: downstreamPortId, roadId: spec.downstreamMainlineRoadId, contactPoint: 'start' },
      { id: rampPortId, roadId: spec.rampRoadId, contactPoint: spec.kind === 'split' ? 'start' : 'end' },
    ],
    maneuvers,
    surfacePolygon: structuredClone(spec.surfacePolygon),
    surfaceLaneType: spec.surfaceLaneType,
    surfacePatches: structuredClone(spec.surfacePatches),
    areaMarkings: structuredClone(spec.areaMarkings),
    terminalProtections: structuredClone(spec.terminalProtections),
  }
}

function normalizeCoreMappings(
  mappings: DirectRampTerminalSpec['coreLaneRoleMappings'],
): NormalizedCoreRoleMapping[] {
  if (!Array.isArray(mappings) || mappings.length === 0) {
    throw new Error('Direct ramp terminal needs at least one core lane role mapping')
  }

  return mappings.map((mapping) => {
    const normalized = typeof mapping === 'string'
      ? { upstreamRole: mapping, downstreamRole: mapping, travelDirection: 'with-reference' as const }
      : { ...mapping, travelDirection: mapping.travelDirection ?? 'with-reference' }
    validateRole(normalized.upstreamRole, 'Core upstream role')
    validateRole(normalized.downstreamRole, 'Core downstream role')
    validateMainlineDirection(normalized.travelDirection)
    return { ...normalized }
  })
}

function validateDistinctRoads(spec: DirectRampTerminalSpec): void {
  const roadIds = [spec.upstreamMainlineRoadId, spec.downstreamMainlineRoadId, spec.rampRoadId]
  if (new Set(roadIds).size !== roadIds.length) {
    throw new Error('Direct ramp terminal roads must be distinct')
  }
}

function validateEndpointRoleMappings(
  spec: DirectRampTerminalSpec,
  coreMappings: NormalizedCoreRoleMapping[],
  rampMappings: DirectRampTerminalLaneRoleMapping[],
): void {
  const upstreamRoles = new Set<string>()
  const downstreamRoles = new Set<string>()
  for (const mapping of coreMappings) {
    addUniqueRole(upstreamRoles, mapping.upstreamRole, 'upstream mainline')
    addUniqueRole(downstreamRoles, mapping.downstreamRole, 'downstream mainline')
  }

  const withReference = (spec.mainlineTravelDirection ?? 'with-reference') === 'with-reference'
  const branchMainlineRoles = spec.kind === 'split'
    ? (withReference ? upstreamRoles : downstreamRoles)
    : (withReference ? downstreamRoles : upstreamRoles)
  const rampRoles = new Set<string>()
  for (const mapping of rampMappings) {
    addUniqueRole(
      branchMainlineRoles,
      mapping.auxiliaryMainlineRole,
      `${spec.kind} mainline`,
    )
    addUniqueRole(rampRoles, mapping.rampRole, 'ramp')
  }
  if (!spec.shoulderRoleMapping) return
  validateRole(spec.shoulderRoleMapping.mainlineRole, 'Shoulder mainline role')
  validateRole(spec.shoulderRoleMapping.rampRole, 'Shoulder ramp role')
  addUniqueRole(branchMainlineRoles, spec.shoulderRoleMapping.mainlineRole, `${spec.kind} mainline`)
  addUniqueRole(rampRoles, spec.shoulderRoleMapping.rampRole, 'ramp')
}

function addUniqueRole(roles: Set<string>, role: string, endpoint: string): void {
  if (roles.has(role)) throw new Error(`Duplicate direct ramp terminal role mapping for ${endpoint} role ${role}`)
  roles.add(role)
}

function validateManeuverIds(maneuvers: JunctionManeuver[]): void {
  const ids = new Set<string>()
  for (const maneuver of maneuvers) {
    if (ids.has(maneuver.id)) throw new Error(`Duplicate direct ramp terminal maneuver ID ${maneuver.id}`)
    ids.add(maneuver.id)
  }
}

function validateIdentifier(value: string, label: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) throw new Error(`${label} is required`)
}

function validateRole(value: string, label: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) throw new Error(`${label} is required`)
}

function validateMainlineDirection(value: DirectRampTerminalMainlineDirection | undefined): void {
  if (value !== undefined && value !== 'with-reference' && value !== 'against-reference') {
    throw new Error('Direct ramp terminal mainline travel direction must be with-reference or against-reference')
  }
}

function directManeuver(
  id: string,
  fromRoadId: string,
  fromPortId: string,
  fromLaneRole: string,
  toRoadId: string,
  toPortId: string,
  toLaneRole: string,
  requiredContinuity: RoadContinuity,
): JunctionManeuver {
  return {
    id,
    fromRoadId,
    fromPortId,
    fromLaneRole,
    toRoadId,
    toPortId,
    toLaneRole,
    requiredContinuity,
  }
}
