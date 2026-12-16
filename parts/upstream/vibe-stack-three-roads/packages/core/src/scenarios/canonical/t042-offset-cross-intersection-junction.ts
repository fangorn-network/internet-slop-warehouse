import { createLaneMappedJunctionIntent, type LaneMappedJunctionMovement } from '../../authoring-document/lane-mapped-junction-builder.ts'
import { solveConnectorCurve } from '../../geometry/connector-curve.ts'
import { solveTurnG2Connector } from '../../geometry/turn-g2-connector.ts'

export const T042_ARTERIAL_PORT_GAP = 4

export interface T042OffsetSideJunctionSpec {
  id: string
  sideRoadId: string
  westRoadId: string
  westContactPoint: 'start' | 'end'
  eastRoadId: string
  eastContactPoint: 'start' | 'end'
  centerX: number
  sidePortY: number
  sideReferenceHeading: number
}

export function createT042OffsetSideJunction(spec: T042OffsetSideJunctionSpec) {
  const contacts = compactLaneContacts(spec)
  const sideIsNorth = spec.sidePortY > 0
  const turn = (
    id: string,
    fromApproachKey: string,
    fromLaneRole: string,
    toApproachKey: string,
    toLaneRole: string,
    start: ContactPose,
    end: ContactPose,
    tight: boolean,
  ) => movement(
    id,
    fromApproachKey,
    fromLaneRole,
    toApproachKey,
    toLaneRole,
    tight ? 'g2' : 'g1',
    tight ? g2Turn(start, end) : g1Curve(start, end),
  )
  return createLaneMappedJunctionIntent({
    id: spec.id,
    approaches: [
      { key: 'west', roadId: spec.westRoadId, contactPoint: spec.westContactPoint },
      { key: 'east', roadId: spec.eastRoadId, contactPoint: spec.eastContactPoint },
      { key: 'side', roadId: spec.sideRoadId, contactPoint: 'end' },
    ],
    movements: [
      movement('west-through-east', 'west', 'eastbound', 'east', 'eastbound', 'g2'),
      movement('east-through-west', 'east', 'westbound', 'west', 'westbound', 'g2'),
      turn('side-to-east', 'side', 'side-inbound', 'east', 'eastbound', contacts.sideInbound, contacts.eastOutbound, !sideIsNorth),
      turn('side-to-west', 'side', 'side-inbound', 'west', 'westbound', contacts.sideInbound, contacts.westOutbound, sideIsNorth),
      turn('east-to-side', 'east', 'westbound', 'side', 'side-outbound', contacts.eastInbound, contacts.sideOutbound, sideIsNorth),
      turn('west-to-side', 'west', 'eastbound', 'side', 'side-outbound', contacts.westInbound, contacts.sideOutbound, !sideIsNorth),
    ],
    control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
  })
}

function movement(
  id: string,
  fromApproachKey: string,
  fromLaneRole: string,
  toApproachKey: string,
  toLaneRole: string,
  requiredContinuity: 'g1' | 'g2',
  connectorGeometry?: LaneMappedJunctionMovement['connectorGeometry'],
): LaneMappedJunctionMovement {
  return {
    id,
    fromApproachKey,
    fromLaneRole,
    toApproachKey,
    toLaneRole,
    requiredContinuity,
    minimumRadius: connectorGeometry ? (requiredContinuity === 'g2' ? 2 : 1) : 8,
    connectorGeometry,
  }
}

interface ContactPose {
  x: number
  y: number
  heading: number
  curvature: number
}

function compactLaneContacts(spec: T042OffsetSideJunctionSpec) {
  const westX = spec.centerX - T042_ARTERIAL_PORT_GAP
  const eastX = spec.centerX + T042_ARTERIAL_PORT_GAP
  return {
    westInbound: pose(westX, 0, 0),
    westOutbound: pose(westX, 0, Math.PI),
    eastInbound: pose(eastX, 0, Math.PI),
    eastOutbound: pose(eastX, 0, 0),
    sideInbound: pose(spec.centerX, spec.sidePortY, spec.sideReferenceHeading),
    sideOutbound: pose(spec.centerX, spec.sidePortY, spec.sideReferenceHeading + Math.PI),
  }
}

function pose(x: number, y: number, heading: number): ContactPose {
  return { x, y, heading, curvature: 0 }
}

function g1Curve(start: ContactPose, end: ContactPose) {
  return [solveConnectorCurve(start, end, { minRadius: 1 }).segment]
}

function g2Turn(start: ContactPose, end: ContactPose) {
  return solveTurnG2Connector(start, end, {
    minRadius: 2,
    maxRadius: 6,
    transitionLength: 0.5,
    minimumSpiralLength: 0.5,
  }).geometry
}
