import type { RoadTemplate, RoadTemplateLane } from '../../../index.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const openProfile = roadTemplate('t089-open-profile', true)
const bridgeProfile = roadTemplate('t089-bridge-profile', false)

export const t089BridgeNarrowingScript: CanonicalRoadCommandScript = {
  id: 'command-t089-bridge-narrowing',
  name: 'T089 road narrows over bridge',
  presetIds: [],
  templates: [openProfile, bridgeProfile],
  commands: [
    {
      type: 'draw', stroke: { id: 't089-bridge-road', templateSpans: [{ templateId: openProfile.id, s: 0 }] },
      designAlignment: {
        id: 't089-alignment', start: { x: 0, y: 0, heading: 0 }, limits: openProfile.designLimits,
        elements: [
          { id: 't089-curve', kind: 'turn', deflection: 0.12, radius: 900, transitionLength: 45 },
          { id: 't089-departure', kind: 'line', length: 372 },
        ],
      },
    },
    { type: 'set-preset', strokeId: 't089-bridge-road', templateId: bridgeProfile.id, s: 120, transitionLength: 60 },
    { type: 'set-preset', strokeId: 't089-bridge-road', templateId: openProfile.id, s: 340, transitionLength: 60 },
    {
      type: 'add-road-structure',
      structure: {
        id: 't089-constrained-bridge', name: 'Finite narrow bridge deck', roadId: 't089-bridge-road', kind: 'bridge',
        sStart: 200, sEnd: 320, deckTMin: -3.75, deckTMax: 3.75,
        structuralThickness: 0.75, minimumLateralClearance: 0.5,
      },
    },
    ...[
      ['t089-left-bridge-rail', 'westbound-driving'],
      ['t089-right-bridge-rail', 'eastbound-driving'],
    ].map(([id, laneRole]) => ({
      type: 'add-object' as const,
      object: {
        id, roadId: 't089-bridge-road', structureId: 't089-constrained-bridge', laneRole,
        anchor: 'outer' as const, inset: 0.15, containment: 'lane' as const,
        allowedLaneTypes: ['driving' as const], kind: 'guard-rail' as const,
        s: 260, length: 120, width: 0.2, height: 1.1,
      },
    })),
    {
      type: 'add-regulation',
      regulation: {
        id: 't089-bridge-speed', kind: 'maximum-speed', roadId: 't089-bridge-road',
        laneRoles: 'all-traffic', sStart: 120, sEnd: 400, maximumKph: 50,
      },
    },
  ],
}

function roadTemplate(id: string, includeRoadside: boolean): RoadTemplate {
  const lanes: RoadTemplateLane[] = [
    {
      role: 'westbound-driving', side: 'left', order: 1, type: 'driving', width: 3.25,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [
        { id: `${id}-center`, kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' },
        { id: `${id}-left-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
      ],
    },
    {
      role: 'eastbound-driving', side: 'right', order: 1, type: 'driving', width: 3.25,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{ id: `${id}-right-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' }],
    },
  ]
  if (includeRoadside) lanes.push(...roadsideLanes())
  return {
    id, name: id, designLimits: {
      designSpeedKph: 70, minimumHorizontalRadius: 500, minimumLaneCenterRadius: 500,
      maximumGrade: 0.07, maximumSuperelevation: 0.07, minimumSpiralLength: 40,
      minimumTaperLength: 60, requireCurvatureContinuity: true,
    },
    lanes,
  }
}

function roadsideLanes(): RoadTemplateLane[] {
  return [
    { role: 'left-shoulder', side: 'left', order: 2, type: 'shoulder', width: 1.2, access: ['emergency'] },
    {
      role: 'left-curb', side: 'left', order: 3, type: 'border', width: 0.18, access: [],
      heights: [{ sOffset: 0, inner: 0, outer: 0.12 }],
      boundaryMarkings: [{ id: 't089-left-curb', kind: 'curb', boundary: 'outer', width: 0.18, laneChange: 'none' }],
    },
    { role: 'left-sidewalk', side: 'left', order: 4, type: 'sidewalk', width: 2, access: ['pedestrian'], level: true, heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }] },
    { role: 'right-shoulder', side: 'right', order: 2, type: 'shoulder', width: 1.2, access: ['emergency'] },
    {
      role: 'right-curb', side: 'right', order: 3, type: 'border', width: 0.18, access: [],
      heights: [{ sOffset: 0, inner: 0, outer: 0.12 }],
      boundaryMarkings: [{ id: 't089-right-curb', kind: 'curb', boundary: 'outer', width: 0.18, laneChange: 'none' }],
    },
    { role: 'right-sidewalk', side: 'right', order: 4, type: 'sidewalk', width: 2, access: ['pedestrian'], level: true, heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }] },
  ]
}
