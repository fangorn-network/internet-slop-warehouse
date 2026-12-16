import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'
import { T084_LAYOUT } from './roadworks-contraflow-layout.ts'

const MOTORWAY_LIMITS = {
  designSpeedKph: 130,
  minimumHorizontalRadius: 720,
  minimumLaneCenterRadius: 720,
  maximumGrade: 0.04,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

export function t084EastboundTemplate(): RoadTemplate {
  return {
    id: 't084-eastbound-carriageway',
    name: 'T084 eastbound two-lane carriageway',
    designLimits: MOTORWAY_LIMITS,
    lanes: carriagewayLanes('right'),
  }
}

export function t084WestboundTemplate(): RoadTemplate {
  return {
    id: 't084-westbound-carriageway',
    name: 'T084 westbound carriageway with convertible lane',
    designLimits: MOTORWAY_LIMITS,
    lanes: [
      lane('outer-shoulder', 'left', 1, 'shoulder', 2.5, [
        { id: 't084-west-outer-edge', kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
      ]),
      lane('convertible-lane', 'left', 2, 'driving', 3.5, [
        { id: 't084-west-convertible-inner', kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
        { id: 't084-west-lane-divider', kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both' },
      ]),
      lane('westbound-through', 'left', 3, 'driving', 3.5, [
        { id: 't084-west-median-edge', kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
      ]),
      lane('median-shoulder', 'left', 4, 'shoulder', 0.75),
    ],
  }
}

export function t084CrossoverTemplate(): RoadTemplate {
  return {
    id: 't084-temporary-crossover',
    name: 'T084 temporary single-lane crossover',
    designLimits: {
      designSpeedKph: 60,
      minimumHorizontalRadius: T084_LAYOUT.minimumRadius,
      minimumLaneCenterRadius: T084_LAYOUT.minimumRadius,
      maximumGrade: 0.04,
      maximumSuperelevation: 0.05,
      requireCurvatureContinuity: true,
    },
    lanes: [lane('eastbound-contraflow', 'right', 1, 'driving', T084_LAYOUT.crossoverLaneWidth, [
      { id: 't084-crossover-left', kind: 'solid', boundary: 'inner', color: 'yellow', width: 0.15, laneChange: 'none' },
      { id: 't084-crossover-right', kind: 'solid', boundary: 'outer', color: 'yellow', width: 0.15, laneChange: 'none' },
    ])],
  }
}

function carriagewayLanes(side: 'right'): RoadTemplateLane[] {
  return [
    lane('median-shoulder', side, 1, 'shoulder', 0.75, [
      { id: 't084-east-median-edge', kind: 'edge', boundary: 'inner', width: 0.2, laneChange: 'none' },
    ]),
    lane('inner-through', side, 2, 'driving', 3.5, [
      { id: 't084-east-lane-divider', kind: 'broken', boundary: 'outer', width: 0.15, laneChange: 'both' },
    ]),
    lane('outer-through', side, 3, 'driving', 3.5, [
      { id: 't084-east-outer-edge', kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
    ]),
    lane('outer-shoulder', side, 4, 'shoulder', 2.5),
  ]
}

function lane(
  role: string,
  side: 'left' | 'right',
  order: number,
  type: RoadTemplateLane['type'],
  width: number,
  boundaryMarkings?: RoadTemplateLane['boundaryMarkings'],
): RoadTemplateLane {
  return {
    role,
    side,
    order,
    type,
    width,
    access: type === 'driving' ? ['car', 'bus', 'emergency'] : ['emergency'],
    boundaryMarkings,
  }
}
