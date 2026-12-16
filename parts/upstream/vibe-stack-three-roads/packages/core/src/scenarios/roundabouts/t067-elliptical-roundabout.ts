import type { Lane, ParamPoly3Segment, Point2, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import { createRoadScenario, singleLaneRoundaboutConnections } from './shared-roundabout.ts'

export const t067EllipticalRoundaboutScenario = createRoadScenario(
  'de-t067-elliptical-roundabout',
  'T067 elliptical roundabout',
  'junction',
  ['t067', 'roundabout', 'ellipse', 'param-poly3'],
  buildT067EllipticalRoundabout,
)

function buildT067EllipticalRoundabout(): RoadNetwork {
  const semiMajor = 16
  const semiMinor = 10
  const laneWidth = 4.6
  const quadrantLength = approximateEllipseQuarterLength(semiMajor, semiMinor)
  const armLength = 34
  const armGap = 10
  const armNames = ['e', 'n', 'w', 's']
  const armEndDistances = [semiMajor + armGap, semiMinor + armGap, semiMajor + armGap, semiMinor + armGap]
  let network = createRoadNetwork({ id: 'de-t067-elliptical-roundabout', name: 'T067 elliptical roundabout' })

  for (let k = 0; k < 4; k++) {
    const startAngle = (k * Math.PI) / 2
    network = addRoad(network, {
      id: `quadrant-${k}`,
      kind: 'connector',
      junctionId: 'junction-0',
      referenceLine: {
        geometry: [makeEllipseQuadrantSegment(startAngle, semiMajor, semiMinor, quadrantLength)],
      },
      laneSections: [{
        id: `quadrant-${k}-section`,
        s: 0,
        lanes: circulatingLanes(laneWidth),
      }],
      objects: k === 0 ? [{
        id: 'central-ellipse-island',
        kind: 'island',
        s: 0,
        t: 0,
        height: 0.12,
        polygon: ellipsePolygon(0, 0, 10.5, 4.9, 40),
      }] : undefined,
    })
  }

  for (let k = 0; k < 4; k++) {
    const azimuth = (k * Math.PI) / 2
    const startDistance = armEndDistances[k] + armLength
    network = addRoad(network, {
      id: `arm-${armNames[k]}`,
      junctionId: 'junction-0',
      referenceLine: {
        geometry: [makeLineSegment(0, Math.cos(azimuth) * startDistance, Math.sin(azimuth) * startDistance, azimuth + Math.PI, armLength)],
      },
      laneSections: [{
        id: `arm-${armNames[k]}-section`,
        s: 0,
        lanes: approachLanes(),
      }],
      markings: [{
        id: `yield-${armNames[k]}`,
        kind: 'yield-line',
        sStart: armLength - 5,
        sEnd: armLength - 4.5,
        tOffset: -1.65,
        tStart: -3.3,
        tEnd: 0,
        width: 0.35,
      }],
    })
  }

  return createJunction(network, {
    id: 'junction-0',
    kind: 'common',
    connections: singleLaneRoundaboutConnections(armNames, quadrantLength, armLength),
  })
}

function circulatingLanes(width: number): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', width),
  ], { edges: true })
}

function approachLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(-1, 'driving', 3.25),
  ], { center: 'solid', edges: true })
}

function makeEllipseQuadrantSegment(
  startAngle: number,
  semiMajor: number,
  semiMinor: number,
  length: number,
): ParamPoly3Segment {
  const kappa = 4 / 3 * Math.tan(Math.PI / 8)
  const endAngle = startAngle + Math.PI / 2
  const p0 = ellipsePoint(startAngle, semiMajor, semiMinor)
  const p3 = ellipsePoint(endAngle, semiMajor, semiMinor)
  const d0 = ellipseDerivative(startAngle, semiMajor, semiMinor)
  const d1 = ellipseDerivative(endAngle, semiMajor, semiMinor)
  const p1 = { x: p0.x + kappa * d0.x, y: p0.y + kappa * d0.y }
  const p2 = { x: p3.x - kappa * d1.x, y: p3.y - kappa * d1.y }
  const heading = Math.atan2(d0.y, d0.x)
  const local = [p0, p1, p2, p3].map((point) => toLocal(point, p0, heading))

  return {
    kind: 'param-poly3',
    s: 0,
    x: p0.x,
    y: p0.y,
    heading,
    length,
    pRange: 'normalized',
    u: bezierPolynomial(local[0].x, local[1].x, local[2].x, local[3].x),
    v: bezierPolynomial(local[0].y, local[1].y, local[2].y, local[3].y),
  }
}

function approximateEllipseQuarterLength(semiMajor: number, semiMinor: number): number {
  const h = ((semiMajor - semiMinor) ** 2) / ((semiMajor + semiMinor) ** 2)
  const circumference = Math.PI * (semiMajor + semiMinor) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)))
  return circumference / 4
}

function ellipsePoint(angle: number, semiMajor: number, semiMinor: number): Point2 {
  return { x: semiMajor * Math.cos(angle), y: semiMinor * Math.sin(angle) }
}

function ellipseDerivative(angle: number, semiMajor: number, semiMinor: number): Point2 {
  return { x: -semiMajor * Math.sin(angle), y: semiMinor * Math.cos(angle) }
}

function toLocal(point: Point2, origin: Point2, heading: number): Point2 {
  const dx = point.x - origin.x
  const dy = point.y - origin.y
  const cos = Math.cos(heading)
  const sin = Math.sin(heading)
  return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos }
}

function bezierPolynomial(p0: number, p1: number, p2: number, p3: number): { a: number; b: number; c: number; d: number } {
  return {
    a: p0,
    b: 3 * (p1 - p0),
    c: 3 * (p2 - 2 * p1 + p0),
    d: p3 - 3 * p2 + 3 * p1 - p0,
  }
}

function ellipsePolygon(cx: number, cy: number, radiusX: number, radiusY: number, count: number): Point2[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2
    return { x: cx + Math.cos(angle) * radiusX, y: cy + Math.sin(angle) * radiusY }
  })
}
