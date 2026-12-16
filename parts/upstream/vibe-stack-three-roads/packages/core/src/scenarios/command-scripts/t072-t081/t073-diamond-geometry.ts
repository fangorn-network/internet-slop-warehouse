import { makeCubicElevationTransition } from '../../../geometry/elevation-profile.ts'
import { solveParallelG2Connector } from '../../../geometry/parallel-g2-connector.ts'
import type { GeometrySegment } from '../../../model.ts'

export const DIAMOND = {
  motorwayStart: 0,
  splitX: 250,
  centerX: 700,
  mergeX: 1_150,
  motorwayEnd: 1_400,
  eastboundY: 0,
  westboundY: 12,
  southTerminalY: -160,
  northTerminalY: 160,
  junctionHalfWidth: 20,
  junctionHalfHeight: 15,
  arterialEndY: 500,
  bridgeElevation: 8,
} as const

export interface DiamondRamp {
  id: string
  geometry: GeometrySegment[]
  length: number
  elevation: ReturnType<typeof makeCubicElevationTransition>[]
}

export const diamondRamps = {
  eastOff: ramp(
    't073-east-off',
    { x: DIAMOND.splitX, y: -7.5, heading: 0, elevation: 0 },
    { x: DIAMOND.centerX - DIAMOND.junctionHalfWidth, y: DIAMOND.southTerminalY, heading: 0, elevation: DIAMOND.bridgeElevation },
  ),
  eastOn: ramp(
    't073-east-on',
    { x: DIAMOND.centerX + DIAMOND.junctionHalfWidth, y: DIAMOND.southTerminalY, heading: 0, elevation: DIAMOND.bridgeElevation },
    { x: DIAMOND.mergeX, y: -7.5, heading: 0, elevation: 0 },
  ),
  westOff: ramp(
    't073-west-off',
    { x: DIAMOND.mergeX, y: 19.5, heading: Math.PI, elevation: 0 },
    { x: DIAMOND.centerX + DIAMOND.junctionHalfWidth, y: DIAMOND.northTerminalY, heading: Math.PI, elevation: DIAMOND.bridgeElevation },
  ),
  westOn: ramp(
    't073-west-on',
    { x: DIAMOND.centerX - DIAMOND.junctionHalfWidth, y: DIAMOND.northTerminalY, heading: Math.PI, elevation: DIAMOND.bridgeElevation },
    { x: DIAMOND.splitX, y: 19.5, heading: Math.PI, elevation: 0 },
  ),
} as const

function ramp(
  id: string,
  start: { x: number; y: number; heading: number; elevation: number },
  end: { x: number; y: number; heading: number; elevation: number },
): DiamondRamp {
  const connector = solveParallelG2Connector(start, end, { minRadius: 180 })
  return {
    id,
    geometry: connector.geometry,
    length: connector.length,
    elevation: [makeCubicElevationTransition({
      s: 0,
      length: connector.length,
      startElevation: start.elevation,
      endElevation: end.elevation,
    })],
  }
}
