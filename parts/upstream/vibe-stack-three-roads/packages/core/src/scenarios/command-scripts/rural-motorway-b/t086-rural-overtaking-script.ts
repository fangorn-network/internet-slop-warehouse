import type { RoadTemplate, RoadTemplateLane } from '../../../index.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const eastPassing = passingTemplate('t086-east-passing', 'east')
const neutral = passingTemplate('t086-neutral', 'none')
const westPassing = passingTemplate('t086-west-passing', 'west')

export const t086RuralOvertakingScript: CanonicalRoadCommandScript = {
  id: 'command-t086-rural-overtaking',
  name: 'T086 rural Federal Road alternating overtaking lane',
  presetIds: [],
  templates: [eastPassing, neutral, westPassing],
  commands: [
    {
      type: 'draw', stroke: { id: 't086-federal-road', templateSpans: [{ templateId: eastPassing.id, s: 0 }] },
      designAlignment: {
        id: 't086-alignment', start: { x: 0, y: 0, heading: 0 }, limits: eastPassing.designLimits,
        elements: [
          { id: 't086-main-curve', kind: 'turn', deflection: 0.35, radius: 800, transitionLength: 80 },
          { id: 't086-departure', kind: 'line', length: 920 },
        ],
      },
    },
    { type: 'set-preset', strokeId: 't086-federal-road', templateId: neutral.id, s: 300, transitionLength: 200 },
    { type: 'set-preset', strokeId: 't086-federal-road', templateId: westPassing.id, s: 600, transitionLength: 200 },
    ...[
      ['t086-east-passing-arrow', 'eastbound-passing', 150],
      ['t086-west-passing-arrow', 'westbound-passing', 850],
    ].map(([id, laneRole, s]) => ({
      type: 'add-marking' as const,
      marking: { id: id as string, roadId: 't086-federal-road', laneRole: laneRole as string, kind: 'arrow' as const, arrow: 'straight' as const, s: s as number },
    })),
    ...(['westbound-passing', 'eastbound-passing'] as const).map((laneRole) => ({
      type: 'add-marking' as const,
      marking: {
        id: `t086-neutral-${laneRole}-separator`, roadId: 't086-federal-road', laneRole,
        kind: 'solid' as const, boundary: 'outer' as const, sStart: 500, sEnd: 600,
        width: 0.18, laneChange: 'none' as const, application: 'replace-base' as const,
      },
    })),
    ...[
      ['t086-east-passing-closure', 'eastbound-passing', 300, 500],
      ['t086-west-passing-closure', 'westbound-passing', 600, 800],
    ].map(([id, laneRole, sStart, sEnd]) => ({
      type: 'add-marking' as const,
      marking: {
        id: id as string, roadId: 't086-federal-road', laneRoles: [laneRole as string],
        kind: 'hatched-area' as const, sStart: sStart as number, sEnd: sEnd as number, width: 0.15,
      },
    })),
    {
      type: 'add-regulation',
      regulation: {
        id: 't086-speed', kind: 'maximum-speed', roadId: 't086-federal-road',
        laneRoles: 'all-traffic', sStart: 0, sEnd: 1_200, maximumKph: 100,
      },
    },
  ],
}

function passingTemplate(id: string, direction: 'east' | 'west' | 'none'): RoadTemplate {
  return {
    id, name: id, designLimits: {
      designSpeedKph: 100, minimumHorizontalRadius: 600, minimumLaneCenterRadius: 600,
      maximumGrade: 0.06, maximumSuperelevation: 0.07, minimumSpiralLength: 60,
      minimumTaperLength: 200, requireCurvatureContinuity: true,
    },
    lanes: [
      direction === 'west' ? trafficLane('westbound-passing', 'left', 1, false) : inactiveLane('westbound-passing', 'left'),
      trafficLane('westbound-base', 'left', 2, true),
      shoulderLane('west-shoulder', 'left', 3),
      direction === 'east' ? trafficLane('eastbound-passing', 'right', 1, false) : inactiveLane('eastbound-passing', 'right'),
      trafficLane('eastbound-base', 'right', 2, true),
      shoulderLane('east-shoulder', 'right', 3),
    ],
  }
}

function trafficLane(role: string, side: 'left' | 'right', order: number, edge: boolean): RoadTemplateLane {
  return {
    role, side, order, type: 'driving', width: 3.5, access: ['car', 'bus', 'emergency'],
    boundaryMarkings: [
      ...(order === 1 ? [{ id: `${role}-center`, kind: 'solid' as const, boundary: 'inner' as const, width: 0.18, laneChange: 'none' as const }] : []),
      { id: `${role}-outer`, kind: edge ? 'edge' : 'broken', boundary: 'outer', width: edge ? 0.18 : 0.15, laneChange: edge ? 'none' : 'both' },
    ],
  }
}

function inactiveLane(role: string, side: 'left' | 'right'): RoadTemplateLane {
  return {
    role, side, order: 1, type: 'none', width: 0.2, direction: 'both',
    boundaryMarkings: [{ id: `${role}-closed`, kind: 'broken', boundary: 'outer', width: 0.18, laneChange: 'both' }],
  }
}

function shoulderLane(role: string, side: 'left' | 'right', order: number): RoadTemplateLane {
  return { role, side, order, type: 'shoulder', width: 1.5, access: ['emergency'] }
}
