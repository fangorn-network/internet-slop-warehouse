import type { RoadTemplate } from '../../../index.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const normal = motorwayTemplate('t082-motorway-normal', 2.5)
const layBy = motorwayTemplate('t082-motorway-lay-by', 5.5)

export const t082EmergencyLayByScript: CanonicalRoadCommandScript = {
  id: 'command-t082-emergency-lay-by',
  name: 'T082 emergency lay-by on shoulder',
  presetIds: [],
  templates: [normal, layBy],
  commands: [
    {
      type: 'draw', stroke: { id: 't082-mainline', templateSpans: [{ templateId: normal.id, s: 0 }] },
      designAlignment: {
        id: 't082-alignment', start: { x: 0, y: 0, heading: 0 }, limits: normal.designLimits,
        elements: [{ id: 't082-curve', kind: 'turn', deflection: 0.21, radius: 2_000, transitionLength: 60 }],
      },
    },
    { type: 'set-preset', strokeId: 't082-mainline', templateId: layBy.id, s: 120, transitionLength: 50 },
    { type: 'set-preset', strokeId: 't082-mainline', templateId: normal.id, s: 250, transitionLength: 50 },
    {
      type: 'add-object',
      object: {
        id: 't082-emergency-call-cabinet', roadId: 't082-mainline', laneRole: 'outer-shoulder',
        anchor: 'outer', inset: 0.8, containment: 'lane', allowedLaneTypes: ['shoulder'],
        kind: 'custom', s: 210, length: 0.8, width: 0.5, height: 1.4,
      },
    },
    {
      type: 'add-regulation',
      regulation: {
        id: 't082-speed', kind: 'maximum-speed', roadId: 't082-mainline',
        laneRoles: ['inside-driving', 'outside-driving'], sStart: 0, sEnd: 420, maximumKph: 130,
      },
    },
  ],
}

function motorwayTemplate(id: string, shoulderWidth: number): RoadTemplate {
  return {
    id, name: id, designLimits: {
      designSpeedKph: 130, minimumHorizontalRadius: 720, minimumLaneCenterRadius: 720,
      maximumGrade: 0.04, maximumSuperelevation: 0.07, minimumSpiralLength: 50,
      minimumTaperLength: 50, requireCurvatureContinuity: true,
    },
    lanes: [
      {
        role: 'inner-shoulder', side: 'right', order: 1, type: 'shoulder', width: 0.75, access: ['emergency'],
        boundaryMarkings: [{ id: `${id}-inner-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
      },
      {
        role: 'inside-driving', side: 'right', order: 2, type: 'driving', width: 3.75,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [{ id: `${id}-divider`, kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both' }],
      },
      {
        role: 'outside-driving', side: 'right', order: 3, type: 'driving', width: 3.75,
        access: ['car', 'bus', 'emergency'],
        boundaryMarkings: [{ id: `${id}-carriageway-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
      },
      { role: 'outer-shoulder', side: 'right', order: 4, type: 'shoulder', width: shoulderWidth, access: ['emergency'] },
    ],
  }
}
