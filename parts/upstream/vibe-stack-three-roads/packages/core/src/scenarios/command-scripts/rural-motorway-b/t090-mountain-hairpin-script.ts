import {
  makeCubicElevationTransition,
  makeCubicStationTransition,
  type RoadTemplate,
} from '../../../index.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const turnLength = Math.PI * 35 + 18
const roadLength = 160 + turnLength
const turnEnd = 80 + turnLength
const exitSpiralStart = turnEnd - 18

const mountainRoad: RoadTemplate = {
  id: 't090-mountain-road-profile',
  name: 'Narrow two-way mountain road',
  designLimits: {
    designSpeedKph: 30, minimumHorizontalRadius: 35, minimumLaneCenterRadius: 30,
    maximumGrade: 0.08, maximumSuperelevation: 0.07, minimumSpiralLength: 18,
    requireCurvatureContinuity: true,
  },
  lanes: [
    {
      role: 'downhill-driving', side: 'left', order: 1, type: 'driving', width: 3,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [
        { id: 't090-centerline', kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
        { id: 't090-inside-edge', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
      ],
    },
    { role: 'inside-shoulder', side: 'left', order: 2, type: 'shoulder', width: 0.75, access: ['emergency'] },
    {
      role: 'uphill-driving', side: 'right', order: 1, type: 'driving', width: 3,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{ id: 't090-outside-edge', kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' }],
    },
    { role: 'outside-shoulder', side: 'right', order: 2, type: 'shoulder', width: 0.75, access: ['emergency'] },
  ],
}

export const t090MountainHairpinScript: CanonicalRoadCommandScript = {
  id: 'command-t090-mountain-hairpin',
  name: 'T090 hairpin mountain road',
  presetIds: [],
  templates: [mountainRoad],
  commands: [
    {
      type: 'draw', stroke: { id: 't090-hairpin-road', templateSpans: [{ templateId: mountainRoad.id, s: 0 }] },
      designAlignment: {
        id: 't090-alignment', start: { x: 0, y: 0, heading: 0 }, limits: mountainRoad.designLimits,
        elements: [
          { id: 't090-approach', kind: 'line', length: 80 },
          { id: 't090-hairpin', kind: 'turn', deflection: Math.PI, radius: 35, transitionLength: 18 },
          { id: 't090-departure', kind: 'line', length: 80 },
        ],
      },
    },
    {
      type: 'edit-vertical-profile', strokeId: 't090-hairpin-road',
      elevation: [makeCubicElevationTransition({ s: 0, length: roadLength, startElevation: 0, endElevation: 14 })],
      superelevation: [
        { s: 0, a: 0, b: 0, c: 0, d: 0 },
        makeCubicStationTransition({ s: 80, length: 18, startValue: 0, endValue: 0.06 }),
        { s: 98, a: 0.06, b: 0, c: 0, d: 0 },
        makeCubicStationTransition({ s: exitSpiralStart, length: 18, startValue: 0.06, endValue: 0 }),
        { s: turnEnd, a: 0, b: 0, c: 0, d: 0 },
      ],
    },
    {
      type: 'add-roadside-feature',
      feature: {
        id: 't090-inside-cut-wall', name: 'Inside uphill retaining wall', kind: 'retaining-wall',
        roadId: 't090-hairpin-road', laneRole: 'inside-shoulder', sStart: 92, sEnd: 196,
        gap: 0.35, thickness: 0.5, heightStart: 2.5, heightEnd: 4.5, face: 'cut',
      },
    },
    {
      type: 'add-object',
      object: {
        id: 't090-outside-guard-rail', roadId: 't090-hairpin-road', laneRole: 'outside-shoulder',
        anchor: 'outer', inset: 0.15, containment: 'lane', allowedLaneTypes: ['shoulder'],
        kind: 'guard-rail', s: 92, length: 3.9, width: 0.2, height: 0.75,
        repeat: { count: 27, spacing: 4 },
      },
    },
    {
      type: 'add-regulation',
      regulation: {
        id: 't090-hairpin-speed', kind: 'maximum-speed', roadId: 't090-hairpin-road',
        laneRoles: 'all-traffic', sStart: 70, sEnd: 210, maximumKph: 30,
      },
    },
  ],
}
