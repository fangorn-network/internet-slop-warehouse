import {
  addJunctionGroupIntent,
  addJunctionIntent,
  addLaneMarkingIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import type { JunctionIntent, RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { solveConnectorCurve } from '../../geometry/connector-curve.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import {
  T067_ELLIPSE,
  t067EllipseArcSegment,
  t067EllipseCurvature,
  t067EllipseHeading,
  t067EllipseIslandPolygon,
  t067EllipsePoint,
  t067EllipseRadiusOnAxis,
} from './t067-elliptical-roundabout-geometry.ts'

const RING_WIDTH = 4.25
const ARM_WIDTH = 3.5
const APPROACH_LENGTH = 52
const APPROACH_SETBACK = 20
const ARM_KEYS = ['east', 'north', 'west', 'south'] as const

export function buildT067EllipticalRoundaboutDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t067-elliptical-roundabout',
    name: 'T067 elliptical roundabout with unequal curvature',
  })
  document = addRoadTemplate(document, ringTemplate())
  document = addRoadTemplate(document, armTemplate())
  for (let index = 0; index < ARM_KEYS.length; index++) {
    document = addRoadStroke(document, ringStroke(index))
    document = addRoadStroke(document, armStroke(index))
  }
  for (let index = 0; index < ARM_KEYS.length; index++) {
    document = addJunctionIntent(document, armJunction(index))
    document = addLaneMarkingIntent(document, {
      id: `t067-${ARM_KEYS[index]}-yield`, roadId: `t067-arm-${ARM_KEYS[index]}`, laneRoles: ['inbound'],
      kind: 'yield-line', sStart: APPROACH_LENGTH - 1.3, sEnd: APPROACH_LENGTH - 0.8, width: 0.45,
    })
  }
  return addJunctionGroupIntent(document, {
    id: 't067-roundabout-group',
    name: 'T067 elliptical roundabout',
    kind: 'roundabout',
    junctionIds: ARM_KEYS.map((key) => `t067-junction-${key}`),
  })
}

function ringStroke(index: number): RoadAuthoringDocument['strokes'][number] {
  const armAngle = index * Math.PI / 2
  const startAngle = armAngle + T067_ELLIPSE.throatHalfAngle
  const endAngle = (index + 1) * Math.PI / 2 - T067_ELLIPSE.throatHalfAngle
  return {
    id: `t067-ring-${index}`,
    name: `T067 ellipse sector ${index + 1}`,
    geometry: [t067EllipseArcSegment(startAngle, endAngle)],
    templateSpans: [{ templateId: 't067-ring', s: 0 }],
  }
}

function armStroke(index: number): RoadAuthoringDocument['strokes'][number] {
  const angle = index * Math.PI / 2
  const mouthRadius = t067EllipseRadiusOnAxis(angle) + APPROACH_SETBACK
  const startRadius = mouthRadius + APPROACH_LENGTH
  return {
    id: `t067-arm-${ARM_KEYS[index]}`,
    name: `T067 ${ARM_KEYS[index]} approach`,
    geometry: [makeLineSegment(
      0,
      Math.cos(angle) * startRadius,
      Math.sin(angle) * startRadius,
      angle + Math.PI,
      APPROACH_LENGTH,
    )],
    templateSpans: [{ templateId: 't067-arm', s: 0 }],
  }
}

function armJunction(index: number): JunctionIntent {
  const key = ARM_KEYS[index]
  const angle = index * Math.PI / 2
  const incomingRingIndex = (index - 1 + ARM_KEYS.length) % ARM_KEYS.length
  const outgoingRingIndex = index
  const incomingAngle = angle - T067_ELLIPSE.throatHalfAngle
  const outgoingAngle = angle + T067_ELLIPSE.throatHalfAngle
  const mouthRadius = t067EllipseRadiusOnAxis(angle) + APPROACH_SETBACK
  const mouth = { x: Math.cos(angle) * mouthRadius, y: Math.sin(angle) * mouthRadius }
  const incomingRingEndpoint = ellipseEndpoint(incomingAngle)
  const outgoingRingEndpoint = ellipseEndpoint(outgoingAngle)
  const waypointRadius = t067EllipseRadiusOnAxis(angle) + 6
  const radial = { x: Math.cos(angle), y: Math.sin(angle) }
  const across = { x: -radial.y, y: radial.x }
  const entryGeometry = solvedThroatGeometry(
    { ...mouth, heading: angle + Math.PI },
    {
      x: radial.x * waypointRadius + across.x * 2,
      y: radial.y * waypointRadius + across.y * 2,
      heading: angle + Math.PI - 0.1415926536,
    },
    outgoingRingEndpoint,
  )
  const exitGeometry = solvedThroatGeometry(
    incomingRingEndpoint,
    {
      x: radial.x * waypointRadius - across.x * 2,
      y: radial.y * waypointRadius - across.y * 2,
      heading: angle + 0.1415926536,
    },
    { ...mouth, heading: angle },
  )
  const circulation = solveConnectorCurve(incomingRingEndpoint, outgoingRingEndpoint, { minRadius: 8 })
  const circulatingId = `${key}-circulate`
  return {
    id: `t067-junction-${key}`,
    name: `T067 ${key} elliptical throat`,
    kind: 'common',
    ports: [
      { id: `${key}-ring-in`, roadId: `t067-ring-${incomingRingIndex}`, contactPoint: 'end' },
      { id: `${key}-ring-out`, roadId: `t067-ring-${outgoingRingIndex}`, contactPoint: 'start' },
      { id: `${key}-arm`, roadId: `t067-arm-${key}`, contactPoint: 'end' },
    ],
    maneuvers: [
      {
        id: circulatingId,
        fromRoadId: `t067-ring-${incomingRingIndex}`, fromPortId: `${key}-ring-in`, fromLaneRole: 'circulating',
        toRoadId: `t067-ring-${outgoingRingIndex}`, toPortId: `${key}-ring-out`, toLaneRole: 'circulating',
        connectorGeometry: [circulation.segment], requiredContinuity: 'g1',
      },
      {
        id: `${key}-entry`,
        fromRoadId: `t067-arm-${key}`, fromPortId: `${key}-arm`, fromLaneRole: 'inbound',
        toRoadId: `t067-ring-${outgoingRingIndex}`, toPortId: `${key}-ring-out`, toLaneRole: 'circulating',
        connectorGeometry: entryGeometry,
      },
      {
        id: `${key}-exit`,
        fromRoadId: `t067-ring-${incomingRingIndex}`, fromPortId: `${key}-ring-in`, fromLaneRole: 'circulating',
        toRoadId: `t067-arm-${key}`, toPortId: `${key}-arm`, toLaneRole: 'outbound',
        connectorGeometry: exitGeometry,
      },
    ],
    control: { kind: 'roundabout', circulatingManeuverIds: [circulatingId] },
    objects: [
      ...(index === 0 ? [{
        id: 't067-central-elliptical-island', kind: 'island' as const, height: 0.18,
        polygon: t067EllipseIslandPolygon(0.4),
      }] : []),
    ],
  }
}

function ellipseEndpoint(angle: number) {
  return {
    ...t067EllipsePoint(angle),
    heading: t067EllipseHeading(angle),
    curvature: t067EllipseCurvature(angle),
  }
}

function solvedThroatGeometry(
  start: { x: number; y: number; heading: number },
  waypoint: { x: number; y: number; heading: number },
  end: { x: number; y: number; heading: number },
) {
  const first = solveConnectorCurve(start, waypoint, { minRadius: 5 })
  const second = solveConnectorCurve(waypoint, end, { minRadius: 5 })
  return [first.segment, { ...second.segment, s: first.length }]
}

function ringTemplate(): RoadTemplate {
  return {
    id: 't067-ring',
    designLimits: { designSpeedKph: 35, minimumHorizontalRadius: 11 },
    lanes: [{
      role: 'circulating', side: 'right', order: 1, type: 'driving', width: RING_WIDTH,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [
        { id: 't067-island-edge', kind: 'edge', boundary: 'inner', width: 0.15 },
        { id: 't067-outer-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
      ],
    }],
  }
}

function armTemplate(): RoadTemplate {
  return {
    id: 't067-arm',
    lanes: [
      { role: 'outbound', side: 'left', order: 1, type: 'driving', width: ARM_WIDTH, access: ['car', 'bus', 'emergency'] },
      { role: 'inbound', side: 'right', order: 1, type: 'driving', width: ARM_WIDTH, access: ['car', 'bus', 'emergency'] },
    ],
  }
}
