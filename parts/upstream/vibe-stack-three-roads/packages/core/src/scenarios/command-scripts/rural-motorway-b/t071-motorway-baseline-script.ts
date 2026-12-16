import type { RoadTemplate } from '../../../index.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const length = 520
const transitionLength = 20

const carriageway = motorwayTemplate('t071-carriageway', 2.5)
const emergencyBay = motorwayTemplate('t071-emergency-bay', 4.5)

export const t071MotorwayBaselineScript: CanonicalRoadCommandScript = {
  id: 'command-t071-motorway-baseline',
  name: 'T071 Motorway 2x2 with hard shoulders',
  presetIds: [],
  templates: [carriageway, emergencyBay],
  commands: [
    ...carriagewayCommands('t071-eastbound', -2, 0, 120),
    ...carriagewayCommands('t071-westbound', 2, Math.PI, 300),
  ],
}

function carriagewayCommands(roadId: string, y: number, heading: number, bayStart: number) {
  return [
    {
      type: 'draw' as const,
      stroke: { id: roadId, name: roadId, templateSpans: [{ templateId: carriageway.id, s: 0 }] },
      designAlignment: {
        id: `${roadId}-alignment`, start: { x: heading === 0 ? 0 : length, y, heading },
        limits: carriageway.designLimits,
        elements: [{ id: `${roadId}-tangent`, kind: 'line' as const, length }],
      },
    },
    { type: 'set-preset' as const, strokeId: roadId, templateId: emergencyBay.id, s: bayStart, transitionLength },
    { type: 'set-preset' as const, strokeId: roadId, templateId: carriageway.id, s: bayStart + 75, transitionLength },
    {
      type: 'edit-vertical-profile' as const, strokeId: roadId,
      elevation: [
        { s: 0, a: 0, b: 0.004, c: 0, d: 0 },
        { s: 260, a: 1.04, b: 0.004, c: -0.000015384615, d: 0 },
      ],
    },
    {
      type: 'add-object' as const,
      object: {
        id: `${roadId}-median-barrier`, roadId, laneRole: 'left-shoulder', anchor: 'inner' as const,
        containment: 'none' as const, kind: 'guard-rail' as const, s: length / 2,
        length, width: 0.25, height: 0.8,
      },
    },
    {
      type: 'add-object' as const,
      object: {
        id: `${roadId}-emergency-bay-sign`, roadId, laneRole: 'hard-shoulder', anchor: 'outer' as const,
        inset: 0.35, containment: 'lane' as const, allowedLaneTypes: ['shoulder' as const],
        kind: 'traffic-sign' as const, s: bayStart + 32, width: 0.5, height: 2.2,
      },
    },
    {
      type: 'add-regulation' as const,
      regulation: {
        id: `${roadId}-speed`, kind: 'maximum-speed' as const, roadId,
        laneRoles: ['inner-lane', 'outer-lane'], sStart: 0, sEnd: length, maximumKph: 130,
      },
    },
  ]
}

function motorwayTemplate(id: string, hardShoulderWidth: number): RoadTemplate {
  return {
    id,
    name: id === 't071-carriageway' ? 'Motorway carriageway' : 'Motorway emergency-bay section',
    designLimits: {
      designSpeedKph: 130, minimumHorizontalRadius: 720, maximumGrade: 0.04,
      maximumSuperelevation: 0.07, requireCurvatureContinuity: true,
    },
    lanes: [
      {
        role: 'left-shoulder', side: 'right', order: 1, type: 'shoulder', width: 0.75, access: ['emergency'],
        boundaryMarkings: [
          { id: `${id}-median-edge`, kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
          { id: `${id}-left-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
        ],
      },
      {
        role: 'inner-lane', side: 'right', order: 2, type: 'driving', width: 3.75,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [{ id: `${id}-divider`, kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both' }],
      },
      {
        role: 'outer-lane', side: 'right', order: 3, type: 'driving', width: 3.75,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [{ id: `${id}-shoulder-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
      },
      {
        role: 'hard-shoulder', side: 'right', order: 4, type: 'shoulder', width: hardShoulderWidth,
        access: ['emergency'],
        boundaryMarkings: [{ id: `${id}-outer-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
      },
    ],
  }
}
