import { solveParallelG2Connector } from '../../geometry/parallel-g2-connector.ts'
import type { GeometrySegment } from '../../model.ts'
import { T081_LANE_WIDTHS } from './service-area-templates.ts'

const MAINLINE_CORE_OFFSET = T081_LANE_WIDTHS.leftShoulder
  + T081_LANE_WIDTHS.innerThrough
  + T081_LANE_WIDTHS.outerThrough

export const T081_LAYOUT = {
  entranceTerminalX: 300,
  exitTerminalX: 1000,
  mainlineInLength: 300,
  mainlineMiddleLength: 700,
  mainlineOutLength: 300,
  rampRun: 220,
  serviceRoadStartX: 520,
  serviceRoadLength: 260,
  serviceRoadOffset: 35,
  mainlineTerminalOffset: MAINLINE_CORE_OFFSET,
  motorwayTaperLength: 250,
  decelerationStart: 20,
  decelerationFullWidthStart: 270,
  accelerationPlateau: 30,
  accelerationEnd: 280,
  goreShoulderInset: 50,
  goreShoulderTaperLength: 250,
  middleShoulderFullStart: 300,
  middleShoulderCloseStart: 400,
  middleShoulderClosed: 650,
  serviceParkingOpen: 30,
  serviceParkingTaperLength: 60,
  serviceParkingFullStart: 90,
  serviceParkingCloseStart: 170,
  serviceParkingClosed: 230,
  rampMinimumRadius: 200,
} as const

export interface T081RampGeometry {
  entrance: GeometrySegment[]
  exit: GeometrySegment[]
}

export function buildT081RampGeometry(): T081RampGeometry {
  const terminalY = -T081_LAYOUT.mainlineTerminalOffset
  const serviceY = -T081_LAYOUT.serviceRoadOffset
  return {
    entrance: solveParallelG2Connector(
      { x: T081_LAYOUT.entranceTerminalX, y: terminalY, heading: 0, curvature: 0 },
      { x: T081_LAYOUT.serviceRoadStartX, y: serviceY, heading: 0, curvature: 0 },
      { minRadius: T081_LAYOUT.rampMinimumRadius },
    ).geometry,
    exit: solveParallelG2Connector(
      {
        x: T081_LAYOUT.serviceRoadStartX + T081_LAYOUT.serviceRoadLength,
        y: serviceY,
        heading: 0,
        curvature: 0,
      },
      { x: T081_LAYOUT.exitTerminalX, y: terminalY, heading: 0, curvature: 0 },
      { minRadius: T081_LAYOUT.rampMinimumRadius },
    ).geometry,
  }
}
