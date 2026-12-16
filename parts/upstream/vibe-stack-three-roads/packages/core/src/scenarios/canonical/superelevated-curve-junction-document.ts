import { addJunctionIntent, addLaneMarkingIntent, addRoadStroke, addRoadTemplate } from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { addJunctionLaneContinuations } from '../../authoring-document/junction-lane-continuations.ts'
import { createLaneMappedJunctionIntent, type LaneMappedJunctionMovement } from '../../authoring-document/lane-mapped-junction-builder.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../../authoring-document/document.ts'
import { evaluateReferenceLine, makeArcSegment, makeLineSegment } from '../../geometry/reference-line.ts'

export const T059_CANONICAL = {
  radius: 120,
  banking: 0.045,
  westLength: 70,
  junctionArcLength: 26,
  eastLength: 70,
  sideLength: 62,
  sideSetback: 14,
  drivingWidth: 3.25,
  curbWidth: 0.2,
  curbHeight: 0.15,
  sidewalkWidth: 2.1,
} as const

/** T059: a three-arm priority junction embedded in a continuously banked circular road. */
export function buildSuperelevatedCurveJunctionDocument(): RoadAuthoringDocument {
  const geometry = mainlineGeometry()
  const westPortal = evaluateReferenceLine(geometry, T059_CANONICAL.westLength)
  const eastPortal = evaluateReferenceLine(
    geometry,
    T059_CANONICAL.westLength + T059_CANONICAL.junctionArcLength,
  )
  const junctionCenter = evaluateReferenceLine(
    geometry,
    T059_CANONICAL.westLength + T059_CANONICAL.junctionArcLength * 0.5,
  )
  const sideHeading = junctionCenter.heading + Math.PI / 2
  const sidePortal = {
    x: junctionCenter.x + Math.cos(junctionCenter.heading - Math.PI / 2) * T059_CANONICAL.sideSetback,
    y: junctionCenter.y + Math.sin(junctionCenter.heading - Math.PI / 2) * T059_CANONICAL.sideSetback,
  }
  const sideStart = {
    x: sidePortal.x - Math.cos(sideHeading) * T059_CANONICAL.sideLength,
    y: sidePortal.y - Math.sin(sideHeading) * T059_CANONICAL.sideLength,
  }

  let document = createRoadAuthoringDocument({
    id: 'canonical-t059-superelevated-curve-junction',
    name: 'T059 junction inside a superelevated curve',
  })
  document = addRoadTemplate(document, approachTemplate('t059-priority-west', 70, 100, 'end'))
  document = addRoadTemplate(document, approachTemplate('t059-priority-east', 70, 100, 'start'))
  document = addRoadTemplate(document, approachTemplate('t059-side-approach', 50, 15, 'end'))
  document = addRoadStroke(document, {
    id: 'main-west',
    name: 'T059 curved priority west approach',
    geometry: [makeArcSegment(0, geometry.geometry[0].x, geometry.geometry[0].y, geometry.geometry[0].heading, T059_CANONICAL.westLength, 1 / T059_CANONICAL.radius)],
    superelevation: [constantProfile(T059_CANONICAL.banking)],
    templateSpans: [{ templateId: 't059-priority-west', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 'main-east',
    name: 'T059 curved priority east approach',
    geometry: [makeArcSegment(0, eastPortal.x, eastPortal.y, eastPortal.heading, T059_CANONICAL.eastLength, 1 / T059_CANONICAL.radius)],
    superelevation: [constantProfile(T059_CANONICAL.banking)],
    templateSpans: [{ templateId: 't059-priority-east', s: 0 }],
  })
  document = addRoadStroke(document, {
    id: 'side-south',
    name: 'T059 side-road approach',
    geometry: [makeLineSegment(0, sideStart.x, sideStart.y, sideHeading, T059_CANONICAL.sideLength)],
    elevation: [constantProfile(-Math.sin(T059_CANONICAL.banking) * T059_CANONICAL.drivingWidth)],
    templateSpans: [{ templateId: 't059-side-approach', s: 0 }],
  })

  let junction = createLaneMappedJunctionIntent({
    id: 't059-junction',
    name: 'T059 banked curved priority junction',
    approaches: [
      { key: 'west', roadId: 'main-west', contactPoint: 'end' },
      { key: 'east', roadId: 'main-east', contactPoint: 'start' },
      { key: 'south', roadId: 'side-south', contactPoint: 'end' },
    ],
    movements: trafficMovements(westPortal, eastPortal),
    control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
  })
  junction = addJunctionLaneContinuations(junction, perimeterContinuations())
  document = addJunctionIntent(document, junction)
  document = addLaneMarkingIntent(document, {
    id: 'side-yield-line',
    roadId: 'side-south',
    laneRoles: ['inbound'],
    kind: 'yield-line',
    sStart: T059_CANONICAL.sideLength - 2,
    sEnd: T059_CANONICAL.sideLength - 1.55,
    width: 0.45,
  })
  return addLaneMarkingIntent(document, {
    id: 'side-direction-arrow',
    roadId: 'side-south',
    laneRole: 'inbound',
    kind: 'arrow',
    arrow: 'left-right',
    s: T059_CANONICAL.sideLength - 13,
  })
}

function mainlineGeometry() {
  const totalLength = T059_CANONICAL.westLength
    + T059_CANONICAL.junctionArcLength
    + T059_CANONICAL.eastLength
  return {
    geometry: [makeArcSegment(0, -78, -18, -0.08, totalLength, 1 / T059_CANONICAL.radius)],
  }
}

function trafficMovements(
  westPortal: ReturnType<typeof evaluateReferenceLine>,
  eastPortal: ReturnType<typeof evaluateReferenceLine>,
): LaneMappedJunctionMovement[] {
  const forwardArc = [makeArcSegment(
    0,
    westPortal.x,
    westPortal.y,
    westPortal.heading,
    T059_CANONICAL.junctionArcLength,
    1 / T059_CANONICAL.radius,
  )]
  const reverseArc = [makeArcSegment(
    0,
    eastPortal.x,
    eastPortal.y,
    eastPortal.heading + Math.PI,
    T059_CANONICAL.junctionArcLength,
    -1 / T059_CANONICAL.radius,
  )]
  return [
    movement('west-through-east', 'west', 'inbound', 'east', 'outbound', { requiredContinuity: 'g2', connectorGeometry: forwardArc }),
    movement('east-through-west', 'east', 'inbound', 'west', 'outbound', { requiredContinuity: 'g2', connectorGeometry: reverseArc }),
    movement('west-to-south', 'west', 'inbound', 'south', 'outbound'),
    movement('south-to-west', 'south', 'inbound', 'west', 'outbound'),
    movement('east-to-south', 'east', 'inbound', 'south', 'outbound'),
    movement('south-to-east', 'south', 'inbound', 'east', 'outbound'),
  ]
}

function movement(
  id: string,
  fromApproachKey: string,
  fromLaneRole: string,
  toApproachKey: string,
  toLaneRole: string,
  extras: Partial<LaneMappedJunctionMovement> = {},
): LaneMappedJunctionMovement {
  return {
    id,
    fromApproachKey,
    fromLaneRole,
    toApproachKey,
    toLaneRole,
    minimumRadius: 7,
    ...extras,
  }
}

function perimeterContinuations() {
  return [
    continuation('north-sidewalk', 'west', 'left-sidewalk', 'east', 'left-sidewalk'),
    continuation('north-curb', 'west', 'left-curb', 'east', 'left-curb'),
    continuation('southwest-sidewalk', 'west', 'right-sidewalk', 'south', 'left-sidewalk'),
    continuation('southwest-curb', 'west', 'right-curb', 'south', 'left-curb'),
    continuation('southeast-sidewalk', 'south', 'right-sidewalk', 'east', 'right-sidewalk'),
    continuation('southeast-curb', 'south', 'right-curb', 'east', 'right-curb'),
  ]
}

function continuation(
  id: string,
  fromPortId: string,
  fromLaneRole: string,
  toPortId: string,
  toLaneRole: string,
) {
  return { id, fromPortId, fromLaneRole, toPortId, toLaneRole, minimumRadius: 1.5 }
}

function approachTemplate(
  id: string,
  designSpeedKph: number,
  minimumHorizontalRadius: number,
  contactPoint: 'start' | 'end',
): RoadTemplate {
  const leftDrivingRole = contactPoint === 'end' ? 'outbound' : 'inbound'
  const rightDrivingRole = contactPoint === 'end' ? 'inbound' : 'outbound'
  return {
    id,
    name: `${designSpeedKph} km/h bank-aware urban approach`,
    designLimits: {
      designSpeedKph,
      minimumHorizontalRadius,
      maximumGrade: 0.08,
      maximumSuperelevation: 0.08,
    },
    lanes: [
      drivingLane(leftDrivingRole, 'left', 1),
      curbLane('left-curb', 'left', 2),
      sidewalkLane('left-sidewalk', 'left', 3),
      drivingLane(rightDrivingRole, 'right', 1),
      curbLane('right-curb', 'right', 2),
      sidewalkLane('right-sidewalk', 'right', 3),
    ],
  }
}

function drivingLane(role: string, side: 'left' | 'right', order: number): RoadTemplate['lanes'][number] {
  return {
    role,
    side,
    order,
    type: 'driving',
    width: T059_CANONICAL.drivingWidth,
    boundaryMarkings: [{ id: `${role}-center`, kind: 'broken', boundary: 'inner', width: 0.12 }],
  }
}

function curbLane(role: string, side: 'left' | 'right', order: number): RoadTemplate['lanes'][number] {
  return {
    role,
    side,
    order,
    type: 'border',
    width: T059_CANONICAL.curbWidth,
    direction: 'both',
    level: true,
    heights: [{ sOffset: 0, inner: 0, outer: T059_CANONICAL.curbHeight }],
    boundaryMarkings: [{ id: `${role}-edge`, kind: 'curb', boundary: 'outer', width: 0.14 }],
  }
}

function sidewalkLane(role: string, side: 'left' | 'right', order: number): RoadTemplate['lanes'][number] {
  return {
    role,
    side,
    order,
    type: 'sidewalk',
    width: T059_CANONICAL.sidewalkWidth,
    direction: 'both',
    level: true,
    heights: [{ sOffset: 0, inner: T059_CANONICAL.curbHeight, outer: T059_CANONICAL.curbHeight }],
    access: ['pedestrian'],
  }
}

function constantProfile(value: number) {
  return { s: 0, a: value, b: 0, c: 0, d: 0 }
}
