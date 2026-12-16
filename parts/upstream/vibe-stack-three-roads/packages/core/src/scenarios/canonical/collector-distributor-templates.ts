import type { RoadTemplate, RoadTemplateLane } from '../../authoring-document/document.ts'

export const T078_LANE_WIDTHS = {
  leftShoulder: 0.75,
  mainline: 3.75,
  transfer: 3.75,
  collector: 3.75,
  rightShoulder: 2.5,
} as const

const MAINLINE_LIMITS = {
  designSpeedKph: 130,
  minimumHorizontalRadius: 720,
  maximumGrade: 0.04,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

const COLLECTOR_LIMITS = {
  designSpeedKph: 100,
  minimumHorizontalRadius: 450,
  maximumGrade: 0.05,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

const TRANSFER_LIMITS = {
  designSpeedKph: 100,
  minimumHorizontalRadius: 450,
  maximumGrade: 0.05,
  maximumSuperelevation: 0.07,
  requireCurvatureContinuity: true,
}

export function t078MainlineTemplate(transferKind?: 'entry' | 'exit'): RoadTemplate {
  const id = transferKind ? `t078-mainline-${transferKind}` : 't078-mainline-base'
  return {
    id,
    name: transferKind ? `T078 mainline ${transferKind} transfer lane` : 'T078 three-lane mainline',
    designLimits: MAINLINE_LIMITS,
    lanes: [
      shoulder(id, 'left-shoulder', 1, T078_LANE_WIDTHS.leftShoulder, true),
      trafficLane(id, 'inner-through', 2, 'driving', 'broken', 'both'),
      trafficLane(id, 'middle-through', 3, 'driving', 'broken', 'both'),
      trafficLane(id, 'outer-through', 4, 'driving', transferKind ? 'broken' : 'edge', transferKind ? 'both' : 'none'),
      ...(transferKind
        ? [trafficLane(id, 'transfer-lane', 5, transferKind, 'edge', 'none')]
        : []),
      shoulder(id, 'right-shoulder', transferKind ? 6 : 5, T078_LANE_WIDTHS.rightShoulder),
    ],
  }
}

export function t078CollectorTemplate(withExchangeLane: boolean): RoadTemplate {
  const id = withExchangeLane ? 't078-collector-weave' : 't078-collector-base'
  return {
    id,
    name: withExchangeLane ? 'T078 collector-distributor weaving pair' : 'T078 collector feeder',
    designLimits: COLLECTOR_LIMITS,
    lanes: [
      ...(withExchangeLane
        ? [trafficLane(id, 'exchange-lane', 1, 'driving', 'broken', 'both')]
        : []),
      trafficLane(id, 'collector-through', withExchangeLane ? 2 : 1, 'driving', 'edge', 'none'),
      shoulder(id, 'right-shoulder', withExchangeLane ? 3 : 2, T078_LANE_WIDTHS.rightShoulder),
    ],
  }
}

export function t078TransferTemplate(
  kind: 'on-ramp' | 'off-ramp',
  withShoulder: boolean,
): RoadTemplate {
  const id = `t078-transfer-${kind}-${withShoulder ? 'shouldered' : 'terminal'}`
  return {
    id,
    name: `T078 ${kind} transfer ${withShoulder ? 'with shoulder' : 'terminal lane'}`,
    designLimits: TRANSFER_LIMITS,
    lanes: [
      trafficLane(id, 'transfer-lane', 1, kind, 'edge', 'none', true),
      ...(withShoulder
        ? [shoulder(id, 'right-shoulder', 2, T078_LANE_WIDTHS.rightShoulder)]
        : []),
    ],
  }
}

function trafficLane(
  prefix: string,
  role: string,
  order: number,
  type: RoadTemplateLane['type'],
  outerMarking: 'broken' | 'edge',
  laneChange: 'both' | 'none',
  innerEdge = false,
): RoadTemplateLane {
  return {
    role,
    side: 'right',
    order,
    type,
    width: role === 'collector-through' ? T078_LANE_WIDTHS.collector : role === 'transfer-lane'
      ? T078_LANE_WIDTHS.transfer : T078_LANE_WIDTHS.mainline,
    boundaryMarkings: [
      ...(innerEdge
        ? [{ id: `${prefix}-${role}-inner`, kind: 'edge' as const, boundary: 'inner' as const, width: 0.2, laneChange: 'none' as const }]
        : []),
      {
        id: `${prefix}-${role}-outer`,
        kind: outerMarking,
        boundary: 'outer',
        width: outerMarking === 'edge' ? 0.2 : 0.15,
        laneChange,
      },
    ],
  }
}

function shoulder(
  prefix: string,
  role: string,
  order: number,
  width: number,
  innerEdge = false,
): RoadTemplateLane {
  return {
    role,
    side: 'right',
    order,
    type: 'shoulder',
    width,
    boundaryMarkings: [
      ...(innerEdge
        ? [{ id: `${prefix}-${role}-inner`, kind: 'edge' as const, boundary: 'inner' as const, width: 0.2, laneChange: 'none' as const }]
        : []),
      { id: `${prefix}-${role}-outer`, kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' },
    ],
  }
}
