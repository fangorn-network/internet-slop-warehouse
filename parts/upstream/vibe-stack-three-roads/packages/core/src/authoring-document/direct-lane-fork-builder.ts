import type { RoadContinuity } from '../model.ts'
import type { JunctionIntent, JunctionManeuver } from './document.ts'

export interface DirectLaneForkRoleMapping {
  trunkRole: string
  branchRole: string
}

export interface DirectLaneForkBranch {
  roadId: string
  roleMappings: ReadonlyArray<DirectLaneForkRoleMapping>
}

export interface DirectLaneForkSpec {
  id: string
  name?: string
  kind: 'split' | 'merge'
  trunkRoadId: string
  branches: ReadonlyArray<DirectLaneForkBranch>
  requiredContinuity?: RoadContinuity
}

/** Creates a geometry-free direct split or merge between a trunk and two or more branches. */
export function createDirectLaneForkIntent(spec: DirectLaneForkSpec): JunctionIntent {
  validateIdentifier(spec.id, 'Direct lane fork ID')
  validateIdentifier(spec.trunkRoadId, 'Trunk road ID')
  validateKind(spec.kind)
  validateContinuity(spec.requiredContinuity)
  validateBranches(spec)

  const trunkPortId = portId(spec.trunkRoadId)
  const requiredContinuity = spec.requiredContinuity ?? 'g2'

  return {
    id: spec.id,
    name: spec.name,
    kind: 'direct',
    ports: [
      {
        id: trunkPortId,
        roadId: spec.trunkRoadId,
        contactPoint: spec.kind === 'split' ? 'end' : 'start',
      },
      ...spec.branches.map((branch) => ({
        id: portId(branch.roadId),
        roadId: branch.roadId,
        contactPoint: spec.kind === 'split' ? 'start' as const : 'end' as const,
      })),
    ],
    maneuvers: spec.branches.flatMap((branch) => branch.roleMappings.map((mapping) =>
      createManeuver(spec, branch, mapping, trunkPortId, requiredContinuity))),
  }
}

function validateBranches(spec: DirectLaneForkSpec): void {
  if (!Array.isArray(spec.branches) || spec.branches.length < 2) {
    throw new Error('Direct lane fork needs at least two branches')
  }

  const roadIds = new Set([spec.trunkRoadId])
  const trunkRoles = new Set<string>()

  for (const branch of spec.branches) {
    validateIdentifier(branch?.roadId, 'Branch road ID')
    if (roadIds.has(branch.roadId)) throw new Error('Direct lane fork roads must be distinct')
    roadIds.add(branch.roadId)

    if (!Array.isArray(branch.roleMappings) || branch.roleMappings.length === 0) {
      throw new Error(`Direct lane fork branch ${branch.roadId} needs at least one role mapping`)
    }

    const branchRoles = new Set<string>()
    for (const mapping of branch.roleMappings) {
      validateIdentifier(mapping?.trunkRole, 'Trunk role')
      validateIdentifier(mapping?.branchRole, 'Branch role')
      addUniqueRole(trunkRoles, mapping.trunkRole, 'trunk')
      addUniqueRole(branchRoles, mapping.branchRole, `branch ${branch.roadId}`)
    }
  }
}

function validateKind(kind: DirectLaneForkSpec['kind']): void {
  if (kind !== 'split' && kind !== 'merge') {
    throw new Error('Direct lane fork kind must be split or merge')
  }
}

function validateContinuity(continuity: RoadContinuity | undefined): void {
  if (continuity !== undefined && continuity !== 'g1' && continuity !== 'g2') {
    throw new Error('Direct lane fork continuity must be g1 or g2')
  }
}

function addUniqueRole(roles: Set<string>, role: string, endpoint: string): void {
  if (roles.has(role)) throw new Error(`Duplicate direct lane fork role mapping for ${endpoint} role ${role}`)
  roles.add(role)
}

function validateIdentifier(value: string, label: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) throw new Error(`${label} is required`)
}

function portId(roadId: string): string {
  return `${roadId}-contact`
}

function createManeuver(
  spec: DirectLaneForkSpec,
  branch: DirectLaneForkBranch,
  mapping: DirectLaneForkRoleMapping,
  trunkPortId: string,
  requiredContinuity: RoadContinuity,
): JunctionManeuver {
  const branchPortId = portId(branch.roadId)
  const trunkEndpoint = {
    roadId: spec.trunkRoadId,
    portId: trunkPortId,
    laneRole: mapping.trunkRole,
  }
  const branchEndpoint = {
    roadId: branch.roadId,
    portId: branchPortId,
    laneRole: mapping.branchRole,
  }
  const from = spec.kind === 'split' ? trunkEndpoint : branchEndpoint
  const to = spec.kind === 'split' ? branchEndpoint : trunkEndpoint

  return {
    id: `${spec.id}-${mapping.trunkRole}`,
    fromRoadId: from.roadId,
    fromPortId: from.portId,
    fromLaneRole: from.laneRole,
    toRoadId: to.roadId,
    toPortId: to.portId,
    toLaneRole: to.laneRole,
    requiredContinuity,
  }
}
