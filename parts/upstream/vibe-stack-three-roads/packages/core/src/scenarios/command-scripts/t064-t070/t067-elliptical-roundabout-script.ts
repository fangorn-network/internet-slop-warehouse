import type { ParamPoly3Segment, Point2 } from '../../../model.ts'
import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { CARDINAL_ARMS, singleRingTemplate, twoWayArmTemplate, yieldMarking } from './roundabout-script-support.ts'

const semiMajor = 30
const semiMinor = 18
const throatHalfAngle = 0.23
const approachLength = 52
const ringTemplate = singleRingTemplate('t067-command-ring')
const armTemplate = twoWayArmTemplate('t067-command-arm')

function ellipsePoint(angle: number): Point2 {
  return { x: semiMajor * Math.cos(angle), y: semiMinor * Math.sin(angle) }
}

function ellipseHeading(angle: number): number {
  return Math.atan2(semiMinor * Math.cos(angle), -semiMajor * Math.sin(angle))
}

function ellipseSector(startAngle: number, endAngle: number): ParamPoly3Segment {
  const alpha = 4 / 3 * Math.tan((endAngle - startAngle) / 4)
  const p0 = ellipsePoint(startAngle)
  const p3 = ellipsePoint(endAngle)
  const derivative = (angle: number) => ({ x: -semiMajor * Math.sin(angle), y: semiMinor * Math.cos(angle) })
  const d0 = derivative(startAngle)
  const d1 = derivative(endAngle)
  const controls = [p0, add(p0, d0, alpha), add(p3, d1, -alpha), p3]
  const heading = ellipseHeading(startAngle)
  const local = controls.map((point) => localPoint(point, p0, heading))
  return {
    kind: 'param-poly3', s: 0, x: p0.x, y: p0.y, heading,
    length: approximateLength(controls), pRange: 'normalized',
    u: polynomial(local.map(({ x }) => x)), v: polynomial(local.map(({ y }) => y)),
  }
}

function ringAndArmCommands(): RoadCommand[] {
  return CARDINAL_ARMS.flatMap((key, index) => {
    const angle = index * Math.PI / 2
    const startAngle = angle + throatHalfAngle
    const endAngle = (index + 1) * Math.PI / 2 - throatHalfAngle
    const axisRadius = index % 2 === 0 ? semiMajor : semiMinor
    const armStartRadius = axisRadius + 20 + approachLength
    return [
      {
        type: 'draw' as const,
        stroke: {
          id: `t067-ring-${index}`, geometry: [ellipseSector(startAngle, endAngle)],
          templateSpans: [{ templateId: ringTemplate.id, s: 0 }],
        },
      },
      {
        type: 'draw' as const,
        stroke: {
          id: `t067-arm-${key}`,
          geometry: [{
            kind: 'line' as const, s: 0,
            x: Math.cos(angle) * armStartRadius, y: Math.sin(angle) * armStartRadius,
            heading: angle + Math.PI, length: approachLength,
          }],
          templateSpans: [{ templateId: armTemplate.id, s: 0 }],
        },
      },
    ]
  })
}

function throatCommands(): RoadCommand[] {
  return CARDINAL_ARMS.flatMap((key, index) => {
    const incomingRing = (index + 3) % 4
    const junctionId = `t067-junction-${key}`
    const circulateId = `${key}-circulate`
    return [
      {
        type: 'create-lane-mapped-junction' as const,
        spec: {
          id: junctionId,
          approaches: [
            { key: 'ring-in', roadId: `t067-ring-${incomingRing}`, contactPoint: 'end' as const },
            { key: 'ring-out', roadId: `t067-ring-${index}`, contactPoint: 'start' as const },
            { key: 'arm', roadId: `t067-arm-${key}`, contactPoint: 'end' as const },
          ],
          movements: [
            { id: circulateId, fromApproachKey: 'ring-in', fromLaneRole: 'circulating', toApproachKey: 'ring-out', toLaneRole: 'circulating', requiredContinuity: 'g1' as const },
            { id: `${key}-entry`, fromApproachKey: 'arm', fromLaneRole: 'inbound', toApproachKey: 'ring-out', toLaneRole: 'circulating' },
            { id: `${key}-exit`, fromApproachKey: 'ring-in', fromLaneRole: 'circulating', toApproachKey: 'arm', toLaneRole: 'outbound' },
          ],
        },
      },
      { type: 'set-junction-control' as const, junctionId, control: { kind: 'priority' as const, priorityPortIds: ['ring-in'], minorControl: 'yield' as const } },
      yieldMarking(`t067-arm-${key}`, ['inbound'], approachLength - 0.8),
    ]
  })
}

export const t067EllipticalRoundaboutCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t067-elliptical-roundabout', name: 'T067 elliptical roundabout',
  presetIds: [], templates: [ringTemplate, armTemplate],
  commands: [...ringAndArmCommands(), ...throatCommands()],
}

function add(point: Point2, direction: Point2, scale: number): Point2 {
  return { x: point.x + direction.x * scale, y: point.y + direction.y * scale }
}

function localPoint(point: Point2, origin: Point2, heading: number): Point2 {
  const x = point.x - origin.x
  const y = point.y - origin.y
  return { x: x * Math.cos(heading) + y * Math.sin(heading), y: -x * Math.sin(heading) + y * Math.cos(heading) }
}

function polynomial(values: number[]) {
  const [p0, p1, p2, p3] = values
  return { a: p0, b: 3 * (p1 - p0), c: 3 * (p2 - 2 * p1 + p0), d: p3 - 3 * p2 + 3 * p1 - p0 }
}

function approximateLength(points: Point2[]): number {
  let length = 0
  let previous = points[0]
  for (let index = 1; index <= 48; index++) {
    const t = index / 48
    const point = bezier(points, t)
    length += Math.hypot(point.x - previous.x, point.y - previous.y)
    previous = point
  }
  return length
}

function bezier(points: Point2[], t: number): Point2 {
  const u = 1 - t
  return {
    x: u ** 3 * points[0].x + 3 * u ** 2 * t * points[1].x + 3 * u * t ** 2 * points[2].x + t ** 3 * points[3].x,
    y: u ** 3 * points[0].y + 3 * u ** 2 * t * points[1].y + 3 * u * t ** 2 * points[2].y + t ** 3 * points[3].y,
  }
}
