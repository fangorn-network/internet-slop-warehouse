import { makeCubicElevationTransition, type RoadTemplate } from '../../../index.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const openProfile = motorwayTemplate('t083-open-motorway', 0.75, 2.5)
const tunnelProfile = motorwayTemplate('t083-tunnel-motorway', 0.5, 1)

export const t083TunnelPortalScript: CanonicalRoadCommandScript = {
  id: 'command-t083-tunnel-portal',
  name: 'T083 tunnel portal on Motorway',
  presetIds: [],
  templates: [openProfile, tunnelProfile],
  commands: [
    {
      type: 'draw', stroke: { id: 't083-mainline', templateSpans: [{ templateId: openProfile.id, s: 0 }] },
      designAlignment: {
        id: 't083-alignment', start: { x: 0, y: 0, heading: 0 }, limits: openProfile.designLimits,
        elements: [{ id: 't083-curve', kind: 'turn', deflection: 0.24, radius: 2_500, transitionLength: 60 }],
      },
    },
    { type: 'set-preset', strokeId: 't083-mainline', templateId: tunnelProfile.id, s: 120, transitionLength: 60 },
    {
      type: 'edit-vertical-profile', strokeId: 't083-mainline',
      elevation: [makeCubicElevationTransition({ s: 0, length: 600, startElevation: 0, endElevation: -6 })],
    },
    {
      type: 'add-road-structure',
      structure: {
        id: 't083-motorway-tunnel', name: 'Motorway tunnel envelope', roadId: 't083-mainline', kind: 'tunnel',
        sStart: 179.5, sEnd: 600, deckTMin: -10.1, deckTMax: 1.1,
        structuralThickness: 0.8, minimumLateralClearance: 1,
      },
    },
    ...(['inner-shoulder', 'outer-shoulder'] as const).map((laneRole) => ({
      type: 'add-object' as const,
      object: {
        id: `t083-${laneRole}-portal-pillar`, roadId: 't083-mainline', structureId: 't083-motorway-tunnel',
        laneRole, anchor: 'center' as const, containment: 'lane' as const, allowedLaneTypes: ['shoulder' as const],
        kind: 'custom' as const, s: 180, length: 0.8, width: 0.35, height: 5.5,
      },
    })),
    {
      type: 'add-regulation',
      regulation: {
        id: 't083-tunnel-speed', kind: 'maximum-speed', roadId: 't083-mainline',
        laneRoles: ['inside-driving', 'outside-driving'], sStart: 120, sEnd: 600, maximumKph: 100,
      },
    },
  ],
}

function motorwayTemplate(id: string, innerShoulder: number, outerShoulder: number): RoadTemplate {
  return {
    id, name: id, designLimits: {
      designSpeedKph: 100, minimumHorizontalRadius: 720, minimumLaneCenterRadius: 720,
      maximumGrade: 0.04, maximumSuperelevation: 0.07, minimumSpiralLength: 60,
      minimumTaperLength: 60, requireCurvatureContinuity: true,
    },
    lanes: [
      {
        role: 'inner-shoulder', side: 'right', order: 1, type: 'shoulder', width: innerShoulder, access: ['emergency'],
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
        boundaryMarkings: [{ id: `${id}-outer-edge`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }],
      },
      { role: 'outer-shoulder', side: 'right', order: 4, type: 'shoulder', width: outerShoulder, access: ['emergency'] },
    ],
  }
}
