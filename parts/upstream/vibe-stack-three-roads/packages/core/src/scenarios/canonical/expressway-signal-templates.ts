import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'
import { T085_LAYOUT } from './expressway-signal-layout.ts'

export function t085ExpresswayTemplate(): RoadTemplate {
  return {
    id: 't085-expressway-profile',
    name: 'T085 100 km/h Expressway profile',
    designLimits: {
      designSpeedKph: 100,
      minimumHorizontalRadius: 600,
      minimumLaneCenterRadius: 600,
      maximumGrade: 0.05,
      maximumSuperelevation: 0.07,
      maximumCurvatureRate: 1 / 40_000,
      minimumSpiralLength: 60,
      requireCurvatureContinuity: true,
      minimumTaperLength: T085_LAYOUT.westCrossSectionTransition,
    },
    lanes: [
      driving('outbound', 'left', 1, 3.5, 'solid'),
      verge('left-verge', 'left', 2, 2.5),
      driving('inbound', 'right', 1, 3.5, 'solid'),
      verge('right-verge', 'right', 2, 2.5),
    ],
  }
}

export function t085UrbanSignalTemplate(): RoadTemplate {
  return {
    id: 't085-urban-signal-profile',
    name: 'T085 50 km/h signal approach profile',
    designLimits: {
      designSpeedKph: 50,
      minimumHorizontalRadius: 80,
      minimumLaneCenterRadius: 75,
      maximumGrade: 0.08,
      maximumSuperelevation: 0.04,
      requireCurvatureContinuity: true,
      minimumTaperLength: T085_LAYOUT.westCrossSectionTransition,
    },
    lanes: [
      driving('outbound', 'left', 1, 3.25, 'broken'),
      verge('left-verge', 'left', 2, 0.5),
      sidewalk('left-sidewalk', 'left', 3),
      driving('inbound', 'right', 1, 3.25, 'broken'),
      verge('right-verge', 'right', 2, 0.5),
      sidewalk('right-sidewalk', 'right', 3),
    ],
  }
}

function driving(
  role: string,
  side: 'left' | 'right',
  order: number,
  width: number,
  centerKind: 'solid' | 'broken',
): RoadTemplateLane {
  return {
    role, side, order, type: 'driving', width,
    access: ['car', 'bus', 'emergency'],
    boundaryMarkings: [
      { id: `${role}-center`, kind: centerKind, boundary: 'inner', width: 0.15, laneChange: centerKind === 'solid' ? 'none' : 'both' },
      { id: `${role}-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' },
    ],
  }
}

function verge(role: string, side: 'left' | 'right', order: number, width: number): RoadTemplateLane {
  const urbanCurb = width <= 0.5
  return {
    role,
    side,
    order,
    type: urbanCurb ? 'border' : 'shoulder',
    width,
    direction: urbanCurb ? 'both' : undefined,
    level: urbanCurb || undefined,
    heights: urbanCurb ? [{ sOffset: 0, inner: 0, outer: 0.15 }] : undefined,
    access: urbanCurb ? ['pedestrian'] : ['emergency'],
  }
}

function sidewalk(role: string, side: 'left' | 'right', order: number): RoadTemplateLane {
  return {
    role, side, order, type: 'sidewalk', width: 2.2, direction: 'both', level: true,
    heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }],
    access: ['pedestrian'],
    boundaryMarkings: [{ id: `${role}-curb`, kind: 'curb', boundary: 'inner', width: 0.14, laneChange: 'none' }],
  }
}
