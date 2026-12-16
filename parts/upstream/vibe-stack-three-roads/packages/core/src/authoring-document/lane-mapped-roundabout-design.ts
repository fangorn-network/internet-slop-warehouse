import type { RoadAuthoringDocument } from './document.ts'
import {
  resolveRoundaboutRingLaneLayout,
  templateLaneContactLayout,
  type RoundaboutRingLaneLayout,
} from './roundabout-lane-geometry.ts'
import type {
  CreateLaneMappedRoundaboutSpec,
  LaneMappedRoundaboutArmSpec,
} from './lane-mapped-roundabout-types.ts'

export interface LaneMappedRoundaboutDesign {
  ring: RoundaboutRingLaneLayout
  armLaneWidth: number
  armSideWidth: number
  gapAngle: number
  approachLength: number
  approachSetback: number
}

export function resolveLaneMappedRoundaboutDesign(
  document: RoadAuthoringDocument,
  spec: CreateLaneMappedRoundaboutSpec,
  arms: LaneMappedRoundaboutArmSpec[],
): LaneMappedRoundaboutDesign {
  const ring = resolveRoundaboutRingLaneLayout(
    document,
    spec.ringTemplateId,
    spec.ringLaneRoles,
    spec.referenceRadius,
  )
  const armLaneWidth = maximumArmLaneWidth(document, arms)
  const armSideWidth = maximumArmSideWidth(document, arms)
  const halfOpening = armSideWidth + 0.5
  if (halfOpening >= ring.outerRadius) {
    throw new Error('Roundabout outer radius is too small for its approach width')
  }
  const minimumGapAngle = 2 * Math.asin(halfOpening / ring.outerRadius)
  const gapAngle = spec.junctionGapAngle ?? minimumGapAngle
  if (gapAngle + 1e-7 < minimumGapAngle) {
    throw new Error(`Roundabout junction gap ${gapAngle.toFixed(3)} rad is smaller than the lane-width minimum ${minimumGapAngle.toFixed(3)} rad`)
  }
  return {
    ring,
    armLaneWidth,
    armSideWidth,
    gapAngle,
    approachLength: spec.approachLength ?? 60,
    approachSetback: spec.approachSetback ?? Math.max(14, ring.totalWidth + armSideWidth * 2 + 3),
  }
}

function maximumArmLaneWidth(
  document: RoadAuthoringDocument,
  arms: LaneMappedRoundaboutArmSpec[],
): number {
  return Math.max(...arms.flatMap((arm) => [
    ...arm.entries.map((route) =>
      templateLaneContactLayout(document, arm.templateId, route.fromLaneRole).width),
    ...arm.exits.map((route) =>
      templateLaneContactLayout(document, arm.templateId, route.toLaneRole).width),
  ]))
}

function maximumArmSideWidth(
  document: RoadAuthoringDocument,
  arms: LaneMappedRoundaboutArmSpec[],
): number {
  return Math.max(...arms.flatMap((arm) => [
    ...arm.entries.map((route) => {
      const lane = templateLaneContactLayout(document, arm.templateId, route.fromLaneRole)
      return Math.abs(lane.leftBoundaryOffset) + lane.width
    }),
    ...arm.exits.map((route) => {
      const lane = templateLaneContactLayout(document, arm.templateId, route.toLaneRole)
      return Math.abs(lane.leftBoundaryOffset) + lane.width
    }),
  ]))
}
