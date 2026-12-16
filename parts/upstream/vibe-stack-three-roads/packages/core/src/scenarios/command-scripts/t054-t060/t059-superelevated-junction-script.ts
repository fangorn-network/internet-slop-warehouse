import type { RoadTemplate } from '../../../authoring-document/document.ts'
import { evaluateReferenceLine, makeArcSegment, makeLineSegment } from '../../../geometry/reference-line.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const radius = 120
const bank = 0.045
const westLength = 70
const junctionLength = 26
const eastLength = 70
const whole = { geometry: [makeArcSegment(0, -78, -18, -0.08, westLength + junctionLength + eastLength, 1 / radius)] }
const eastPortal = evaluateReferenceLine(whole, westLength + junctionLength)
const center = evaluateReferenceLine(whole, westLength + junctionLength / 2)
const sideHeading = center.heading + Math.PI / 2
const sidePortal = { x: center.x + Math.cos(center.heading - Math.PI / 2) * 14, y: center.y + Math.sin(center.heading - Math.PI / 2) * 14 }

function template(id: string, contact: 'start' | 'end'): RoadTemplate {
  const left = contact === 'end' ? 'outbound' : 'inbound'
  const right = contact === 'end' ? 'inbound' : 'outbound'
  return {
    id,
    designLimits: { designSpeedKph: contact === 'end' ? 70 : 50, minimumHorizontalRadius: 15, maximumSuperelevation: 0.08 },
    lanes: [
      { role: left, side: 'left', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: `${id}-left-center`, kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'left-curb', side: 'left', order: 2, type: 'border', width: 0.2, direction: 'both', level: true, heights: [{ sOffset: 0, inner: 0, outer: 0.15 }] },
      { role: 'left-sidewalk', side: 'left', order: 3, type: 'sidewalk', width: 2.1, direction: 'both', level: true, heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }], access: ['pedestrian'] },
      { role: right, side: 'right', order: 1, type: 'driving', width: 3.25, boundaryMarkings: [{ id: `${id}-right-center`, kind: 'broken', boundary: 'inner', width: 0.12 }] },
      { role: 'right-curb', side: 'right', order: 2, type: 'border', width: 0.2, direction: 'both', level: true, heights: [{ sOffset: 0, inner: 0, outer: 0.15 }] },
      { role: 'right-sidewalk', side: 'right', order: 3, type: 'sidewalk', width: 2.1, direction: 'both', level: true, heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }], access: ['pedestrian'] },
    ],
  }
}

const westTemplate = template('t059-west-template', 'end')
const eastTemplate = template('t059-east-template', 'start')
const sideTemplate = template('t059-side-template', 'end')

export const t059SuperelevatedJunctionCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t059-superelevated-curve-junction',
  name: 'T059 junction inside a superelevated curve',
  presetIds: [],
  templates: [westTemplate, eastTemplate, sideTemplate],
  commands: [
    { type: 'draw', stroke: { id: 't059-main-west', geometry: [makeArcSegment(0, -78, -18, -0.08, westLength, 1 / radius)], templateSpans: [{ templateId: westTemplate.id, s: 0 }] } },
    { type: 'draw', stroke: { id: 't059-main-east', geometry: [makeArcSegment(0, eastPortal.x, eastPortal.y, eastPortal.heading, eastLength, 1 / radius)], templateSpans: [{ templateId: eastTemplate.id, s: 0 }] } },
    { type: 'draw', stroke: { id: 't059-side-south', geometry: [makeLineSegment(0, sidePortal.x - Math.cos(sideHeading) * 62, sidePortal.y - Math.sin(sideHeading) * 62, sideHeading, 62)], templateSpans: [{ templateId: sideTemplate.id, s: 0 }] } },
    { type: 'edit-vertical-profile', strokeId: 't059-main-west', elevation: [{ s: 0, a: 0, b: 0, c: 0, d: 0 }], superelevation: [{ s: 0, a: bank, b: 0, c: 0, d: 0 }] },
    { type: 'edit-vertical-profile', strokeId: 't059-main-east', elevation: [{ s: 0, a: 0, b: 0, c: 0, d: 0 }], superelevation: [{ s: 0, a: bank, b: 0, c: 0, d: 0 }] },
    { type: 'edit-vertical-profile', strokeId: 't059-side-south', elevation: [{ s: 0, a: -Math.sin(bank) * 3.25, b: 0, c: 0, d: 0 }] },
    {
      type: 'create-lane-mapped-junction',
      spec: {
        id: 't059-junction',
        approaches: [
          { key: 'west', roadId: 't059-main-west', contactPoint: 'end' },
          { key: 'east', roadId: 't059-main-east', contactPoint: 'start' },
          { key: 'south', roadId: 't059-side-south', contactPoint: 'end' },
        ],
        movements: [
          move('west-through-east', 'west', 'east'), move('east-through-west', 'east', 'west'),
          move('west-to-south', 'west', 'south'), move('south-to-west', 'south', 'west'),
          move('east-to-south', 'east', 'south'), move('south-to-east', 'south', 'east'),
        ],
        control: { kind: 'priority', priorityPortIds: ['west', 'east'], minorControl: 'yield' },
      },
    },
    {
      type: 'add-junction-lane-continuations', junctionId: 't059-junction',
      continuations: [
        continuation('north-sidewalk', 'west', 'left-sidewalk', 'east', 'left-sidewalk'),
        continuation('north-curb', 'west', 'left-curb', 'east', 'left-curb'),
        continuation('southwest-sidewalk', 'west', 'right-sidewalk', 'south', 'left-sidewalk'),
        continuation('southwest-curb', 'west', 'right-curb', 'south', 'left-curb'),
        continuation('southeast-sidewalk', 'south', 'right-sidewalk', 'east', 'right-sidewalk'),
        continuation('southeast-curb', 'south', 'right-curb', 'east', 'right-curb'),
      ],
    },
    { type: 'add-marking', marking: { id: 't059-side-yield-line', roadId: 't059-side-south', laneRoles: ['inbound'], kind: 'yield-line', sStart: 60, sEnd: 60.45, width: 0.45 } },
  ],
}

function move(id: string, from: string, to: string, continuity: 'g1' | 'g2' = 'g1') {
  return { id, fromApproachKey: from, fromLaneRole: 'inbound', toApproachKey: to, toLaneRole: 'outbound', requiredContinuity: continuity, minimumRadius: 7 }
}

function continuation(id: string, fromPortId: string, fromLaneRole: string, toPortId: string, toLaneRole: string) {
  return { id, fromPortId, fromLaneRole, toPortId, toLaneRole, minimumRadius: 1.5 }
}
