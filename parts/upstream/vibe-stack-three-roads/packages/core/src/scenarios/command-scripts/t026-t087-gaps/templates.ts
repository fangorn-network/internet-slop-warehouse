import type { RoadTemplate, RoadTemplateLane } from '../../../authoring-document/document.ts'

const motorAccess: RoadTemplateLane['access'] = ['car', 'bus', 'bicycle', 'emergency']

export function twoWayTemplate(id: string, width: number, speedKph: number): RoadTemplate {
  return {
    id,
    name: id,
    designLimits: { designSpeedKph: speedKph, minimumHorizontalRadius: speedKph <= 30 ? 4 : 12 },
    lanes: [
      trafficLane(`${id}-outbound`, 'outbound', 'left', width),
      trafficLane(`${id}-inbound`, 'inbound', 'right', width),
    ],
  }
}

export function residentialTemplate(id: string): RoadTemplate {
  return {
    ...twoWayTemplate(id, 2.65, 30),
    lanes: [
      trafficLane(`${id}-outbound`, 'outbound', 'left', 2.65),
      borderLane(`${id}-left-curb`, 'left', 2),
      sidewalkLane(`${id}-left-walk`, 'left', 3),
      trafficLane(`${id}-inbound`, 'inbound', 'right', 2.65),
      borderLane(`${id}-right-curb`, 'right', 2),
      sidewalkLane(`${id}-right-walk`, 'right', 3),
    ],
  }
}

export function motorwayTemplate(id: string, laneRoles: string[]): RoadTemplate {
  return {
    id,
    name: id,
    designLimits: {
      designSpeedKph: 120,
      minimumHorizontalRadius: 720,
      minimumLaneCenterRadius: 720,
      minimumSpiralLength: 50,
      minimumTaperLength: 60,
      maximumGrade: 0.04,
      maximumSuperelevation: 0.07,
      requireCurvatureContinuity: true,
    },
    lanes: laneRoles.map((role, index) => ({
      role,
      side: 'right' as const,
      order: index + 1,
      type: 'driving' as const,
      width: 3.5,
      access: ['car', 'bus', 'emergency'] as RoadTemplateLane['access'],
      boundaryMarkings: [{
        id: `${id}-${role}-outer`,
        kind: index === laneRoles.length - 1 ? 'edge' as const : 'broken' as const,
        boundary: 'outer' as const,
        width: index === laneRoles.length - 1 ? 0.2 : 0.15,
        laneChange: index === laneRoles.length - 1 ? 'none' as const : 'both' as const,
      }],
    })),
  }
}

function trafficLane(_id: string, role: string, side: 'left' | 'right', width: number): RoadTemplateLane {
  return { role, side, order: 1, type: 'driving', width, access: motorAccess }
}

function borderLane(role: string, side: 'left' | 'right', order: number): RoadTemplateLane {
  return {
    role, side, order, type: 'border', width: 0.2, access: [],
    heights: [{ sOffset: 0, inner: 0, outer: 0.12 }],
    boundaryMarkings: [{ id: `${role}-face`, kind: 'curb', boundary: 'outer', width: 0.14 }],
  }
}

function sidewalkLane(role: string, side: 'left' | 'right', order: number): RoadTemplateLane {
  return {
    role, side, order, type: 'sidewalk', width: 1.7, direction: 'both', level: true,
    heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }], access: ['pedestrian'],
  }
}
