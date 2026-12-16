import type { RoadTemplate, RoadTemplateLane } from '../../../index.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const normal = ruralTemplate('t088-rural-normal', false)
const busBay = ruralTemplate('t088-rural-bus-bay', true)

export const t088RuralBusBayScript: CanonicalRoadCommandScript = {
  id: 'command-t088-rural-bus-bay',
  name: 'T088 rural road with bus bay and ditch',
  presetIds: [],
  templates: [normal, busBay],
  commands: [
    {
      type: 'draw', stroke: { id: 't088-rural-road', templateSpans: [{ templateId: normal.id, s: 0 }] },
      designAlignment: {
        id: 't088-alignment', start: { x: 0, y: 0, heading: 0 }, limits: normal.designLimits,
        elements: [
          { id: 't088-curve', kind: 'turn', deflection: 0.18, radius: 1_200, transitionLength: 55 },
          { id: 't088-departure', kind: 'line', length: 304 },
        ],
      },
    },
    { type: 'set-preset', strokeId: 't088-rural-road', templateId: busBay.id, s: 130, transitionLength: 60 },
    { type: 'set-preset', strokeId: 't088-rural-road', templateId: normal.id, s: 280, transitionLength: 60 },
    {
      type: 'add-roadside-feature',
      feature: {
        id: 't088-right-drainage-ditch', name: 'Road-following drainage ditch', kind: 'ditch',
        roadId: 't088-rural-road', laneRole: 'right-shoulder', sStart: 20, sEnd: 500,
        gap: 0.65, depth: 0.8, bottomWidth: 0.5, sideSlope: 2,
      },
    },
    ...[
      ['t088-bus-stop-sign', 'traffic-sign', 235, 0.25, 0.25, 2.4],
      ['t088-bus-shelter', 'custom', 250, 3, 0.7, 2.3],
    ].map(([id, kind, s, objectLength, width, height]) => ({
      type: 'add-object' as const,
      object: {
        id: id as string, roadId: 't088-rural-road', laneRole: 'right-shoulder', anchor: 'center' as const,
        containment: 'lane' as const, allowedLaneTypes: ['shoulder' as const], kind: kind as 'custom' | 'traffic-sign',
        s: s as number, length: objectLength as number, width: width as number, height: height as number,
      },
    })),
    {
      type: 'add-regulation',
      regulation: {
        id: 't088-bus-bay-speed', kind: 'maximum-speed', roadId: 't088-rural-road',
        laneRoles: 'all-traffic', sStart: 130, sEnd: 340, maximumKph: 70,
      },
    },
  ],
}

function ruralTemplate(id: string, hasBusBay: boolean): RoadTemplate {
  const lanes: RoadTemplateLane[] = [
    {
      role: 'westbound-driving', side: 'left', order: 1, type: 'driving', width: 3.25,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [
        { id: `${id}-center`, kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
        { id: `${id}-left-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
      ],
    },
    { role: 'left-shoulder', side: 'left', order: 2, type: 'shoulder', width: 1.25, access: ['emergency'] },
    {
      role: 'eastbound-driving', side: 'right', order: 1, type: 'driving', width: 3.25,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{ id: `${id}-right-edge`, kind: hasBusBay ? 'broken' : 'edge', boundary: 'outer', width: 0.15, laneChange: hasBusBay ? 'both' : 'none' }],
    },
  ]
  if (hasBusBay) {
    lanes.push({
      role: 'bus-bay', side: 'right', order: 2, type: 'stop', width: 3.1, access: ['bus', 'emergency'],
      boundaryMarkings: [{ id: `${id}-bay-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' }],
    })
  }
  lanes.push({ role: 'right-shoulder', side: 'right', order: hasBusBay ? 3 : 2, type: 'shoulder', width: 1.25, access: ['emergency'] })
  return {
    id, name: id, designLimits: {
      designSpeedKph: 70, minimumHorizontalRadius: 400, minimumLaneCenterRadius: 400,
      maximumGrade: 0.08, maximumSuperelevation: 0.07, minimumSpiralLength: 50,
      minimumTaperLength: 60, requireCurvatureContinuity: true,
    },
    lanes,
  }
}
