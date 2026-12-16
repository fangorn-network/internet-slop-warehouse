import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

const DESIGN_LIMITS = {
  designSpeedKph: 100,
  minimumHorizontalRadius: 600,
  minimumLaneCenterRadius: 600,
  maximumGrade: 0.06,
  maximumSuperelevation: 0.07,
  minimumSpiralLength: 60,
  requireCurvatureContinuity: true,
  minimumTaperLength: 200,
}

export function t086EastPassingTemplate(): RoadTemplate {
  return template('t086-east-passing', [
    inactivePassing('westbound-passing', 'left'),
    traffic('westbound-base', 'left', 2, true),
    shoulder('west-shoulder', 'left', 3),
    traffic('eastbound-passing', 'right', 1, false),
    traffic('eastbound-base', 'right', 2, true),
    shoulder('east-shoulder', 'right', 3),
  ])
}

export function t086NeutralTemplate(): RoadTemplate {
  return template('t086-neutral', [
    inactivePassing('westbound-passing', 'left'),
    traffic('westbound-base', 'left', 2, true),
    shoulder('west-shoulder', 'left', 3),
    inactivePassing('eastbound-passing', 'right'),
    traffic('eastbound-base', 'right', 2, true),
    shoulder('east-shoulder', 'right', 3),
  ])
}

export function t086WestPassingTemplate(): RoadTemplate {
  return template('t086-west-passing', [
    traffic('westbound-passing', 'left', 1, false),
    traffic('westbound-base', 'left', 2, true),
    shoulder('west-shoulder', 'left', 3),
    inactivePassing('eastbound-passing', 'right'),
    traffic('eastbound-base', 'right', 2, true),
    shoulder('east-shoulder', 'right', 3),
  ])
}

function template(id: string, lanes: RoadTemplateLane[]): RoadTemplate {
  return { id, designLimits: DESIGN_LIMITS, lanes }
}

function traffic(
  role: string,
  side: 'left' | 'right',
  order: number,
  outerEdge: boolean,
): RoadTemplateLane {
  return {
    role,
    side,
    order,
    type: 'driving',
    width: 3.5,
    access: ['car', 'bus', 'emergency'],
    boundaryMarkings: [
      ...(order === 1
        ? [{ id: `${role}-center`, kind: 'solid' as const, boundary: 'inner' as const, width: 0.18, laneChange: 'none' as const }]
        : []),
      {
        id: `${role}-outer`,
        kind: outerEdge ? 'edge' : 'broken',
        boundary: 'outer',
        width: outerEdge ? 0.18 : 0.15,
        laneChange: outerEdge ? 'none' : 'both',
      },
    ],
  }
}

function shoulder(role: string, side: 'left' | 'right', order: number): RoadTemplateLane {
  return { role, side, order, type: 'shoulder', width: 1.5, access: ['emergency'] }
}

function inactivePassing(role: string, side: 'left' | 'right'): RoadTemplateLane {
  return {
    role,
    side,
    order: 1,
    type: 'none',
    width: 0.2,
    direction: 'both',
    boundaryMarkings: [{
      id: `${role}-closed-separator`,
      kind: 'broken',
      boundary: 'outer',
      width: 0.18,
      laneChange: 'both',
    }],
  }
}
