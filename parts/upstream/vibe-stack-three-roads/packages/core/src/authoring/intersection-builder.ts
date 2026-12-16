import type { Junction, Lane, Point2, Road, RoadNetwork } from '../model.ts'
import { addRoad, createJunction } from './network-builder.ts'
import { normalizeAngle } from '../geometry/math.ts'

export interface IntersectionApproachSpec {
  id: string
  name?: string
  /** Direction from the junction center toward the outside end of the approach. */
  outwardHeading: number
  length: number
  portalDistance: number
  lanes: Lane[]
  elevation?: Road['elevation']
  superelevation?: Road['superelevation']
  objects?: Road['objects']
  markings?: Road['markings']
}

export interface IntersectionMovementSpec {
  id: string
  fromApproachId: string
  fromLaneId: number
  toApproachId: string
  toLaneId: number
}

export interface BuildIntersectionSpec {
  id: string
  name?: string
  center: Point2
  approaches: IntersectionApproachSpec[]
  movements: IntersectionMovementSpec[]
  conflictZones?: Junction['conflictZones']
}

/**
 * Authors a common junction as endpoint approaches plus explicit connecting roads. Every
 * approach reference line points inward, so negative lanes enter and positive lanes leave.
 */
export function buildIntersection(network: RoadNetwork, spec: BuildIntersectionSpec): RoadNetwork {
  let next = network
  for (const approach of spec.approaches) {
    validateApproach(approach)
    const radialDistance = approach.portalDistance + approach.length
    const startX = spec.center.x + Math.cos(approach.outwardHeading) * radialDistance
    const startY = spec.center.y + Math.sin(approach.outwardHeading) * radialDistance
    next = addRoad(next, {
      id: approach.id,
      name: approach.name,
      referenceLine: {
        geometry: [{
          kind: 'line',
          s: 0,
          x: startX,
          y: startY,
          heading: normalizeAngle(approach.outwardHeading + Math.PI),
          length: approach.length,
        }],
      },
      laneSections: [{ id: `${approach.id}__section`, s: 0, lanes: structuredClone(approach.lanes) }],
      elevation: approach.elevation,
      superelevation: approach.superelevation,
      objects: approach.objects,
      markings: approach.markings,
    })
  }

  return createJunction(next, {
    id: spec.id,
    name: spec.name,
    kind: 'common',
    connections: spec.movements.map((movement) => {
      const incoming = approachById(spec, movement.fromApproachId)
      const outgoing = approachById(spec, movement.toApproachId)
      return {
        id: movement.id,
        incomingRoadId: incoming.id,
        connectingRoadId: outgoing.id,
        incomingS: incoming.length,
        connectingS: outgoing.length,
        incomingContactPoint: 'end' as const,
        contactPoint: 'end' as const,
        laneLinks: [{ from: movement.fromLaneId, to: movement.toLaneId }],
      }
    }),
    conflictZones: spec.conflictZones,
  })
}

export function allToAllVehicleMovements(
  approachIds: string[],
  incomingLaneId = -1,
  outgoingLaneId = 1,
): IntersectionMovementSpec[] {
  return approachIds.flatMap((fromApproachId) => approachIds
    .filter((toApproachId) => toApproachId !== fromApproachId)
    .map((toApproachId) => ({
      id: `${fromApproachId}__to__${toApproachId}`,
      fromApproachId,
      fromLaneId: incomingLaneId,
      toApproachId,
      toLaneId: outgoingLaneId,
    })))
}

function validateApproach(approach: IntersectionApproachSpec): void {
  if (approach.length <= 0) throw new Error(`Approach ${approach.id} needs positive length`)
  if (approach.portalDistance <= 0) throw new Error(`Approach ${approach.id} needs positive portal distance`)
  if (!approach.lanes.some((lane) => lane.id === 0)) throw new Error(`Approach ${approach.id} needs center lane 0`)
}

function approachById(spec: BuildIntersectionSpec, id: string): IntersectionApproachSpec {
  const approach = spec.approaches.find((candidate) => candidate.id === id)
  if (!approach) throw new Error(`Intersection ${spec.id} references missing approach ${id}`)
  return approach
}
