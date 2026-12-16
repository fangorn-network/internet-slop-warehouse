import { solveParallelG2Connector } from '../../geometry/parallel-g2-connector.ts'
import type { GeometrySegment } from '../../model.ts'
import { T073_LANE_WIDTHS } from './diamond-interchange-templates.ts'

const MOTORWAY_CORE_OFFSET = T073_LANE_WIDTHS.leftShoulder
  + T073_LANE_WIDTHS.inner
  + T073_LANE_WIDTHS.outer

export const T073_LAYOUT = {
  motorwayOuterX: 750,
  motorwayTerminalX: 400,
  eastboundReferenceY: -6,
  westboundReferenceY: 6,
  arterialOuterY: 200,
  arterialJunctionY: 90,
  junctionHalfGap: 30,
  bridgeElevation: 6,
  rampMinimumRadius: 200,
  rampReferenceOffset: MOTORWAY_CORE_OFFSET,
  motorwayTransitionStart: 150,
  motorwayTransitionLength: 100,
  middleShoulderInset: 0.1,
  middleShoulderTransitionLength: 80,
} as const

export type T073RampKey = 'east-off' | 'east-on' | 'west-off' | 'west-on'

export function buildT073RampGeometry(key: T073RampKey): GeometrySegment[] {
  const x = T073_LAYOUT.motorwayTerminalX
  const gap = T073_LAYOUT.junctionHalfGap
  const southY = -T073_LAYOUT.arterialJunctionY
  const northY = T073_LAYOUT.arterialJunctionY
  const eastRampY = T073_LAYOUT.eastboundReferenceY - T073_LAYOUT.rampReferenceOffset
  const westRampY = T073_LAYOUT.westboundReferenceY + T073_LAYOUT.rampReferenceOffset
  const contacts = {
    'east-off': [{ x: -x, y: eastRampY, heading: 0 }, { x: -gap, y: southY, heading: 0 }],
    'east-on': [{ x: gap, y: southY, heading: 0 }, { x, y: eastRampY, heading: 0 }],
    'west-off': [{ x, y: westRampY, heading: Math.PI }, { x: gap, y: northY, heading: Math.PI }],
    'west-on': [{ x: -gap, y: northY, heading: Math.PI }, { x: -x, y: westRampY, heading: Math.PI }],
  } as const
  const [start, end] = contacts[key]
  return solveParallelG2Connector(
    { ...start, curvature: 0 },
    { ...end, curvature: 0 },
    { minRadius: T073_LAYOUT.rampMinimumRadius },
  ).geometry
}
