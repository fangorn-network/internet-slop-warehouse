import type { RoadAuthoringDocument } from './document.ts'
import type { LaneMappedRoundaboutDesign } from './lane-mapped-roundabout-design.ts'
import { templateLaneContactLayout } from './roundabout-lane-geometry.ts'
import type {
  CreateLaneMappedRoundaboutSpec,
  LaneMappedRoundaboutArmSpec,
} from './lane-mapped-roundabout-types.ts'
import { solveRoundaboutThroat, type RoundaboutThroat } from './roundabout-throat.ts'

export function solveLaneMappedRoundaboutThroat(
  document: RoadAuthoringDocument,
  spec: CreateLaneMappedRoundaboutSpec,
  arm: LaneMappedRoundaboutArmSpec,
  design: LaneMappedRoundaboutDesign,
): RoundaboutThroat {
  const primaryEntry = [...arm.entries].sort((left, right) =>
    templateLaneContactLayout(document, arm.templateId, left.fromLaneRole).order
    - templateLaneContactLayout(document, arm.templateId, right.fromLaneRole).order)[0]
  const primaryExit = [...arm.exits].sort((left, right) =>
    templateLaneContactLayout(document, arm.templateId, left.toLaneRole).order
    - templateLaneContactLayout(document, arm.templateId, right.toLaneRole).order)[0]
  const primaryEntryLayout = templateLaneContactLayout(document, arm.templateId, primaryEntry.fromLaneRole)
  const primaryExitLayout = templateLaneContactLayout(document, arm.templateId, primaryExit.toLaneRole)
  const throatSpec = {
    center: spec.center,
    armAngle: arm.angle,
    referenceRadius: spec.referenceRadius,
    gapAngle: design.gapAngle,
    approachSetback: design.approachSetback,
    ringLaneWidth: Math.max(
      ...arm.entries.map((route) => design.ring.laneWidth(route.toRingLaneRole)),
      ...arm.exits.map((route) => design.ring.laneWidth(route.fromRingLaneRole)),
    ),
    armLaneWidth: design.armLaneWidth,
    minimumConnectorRadius: Math.max(design.ring.totalWidth, design.armSideWidth) + 0.5,
    entryBoundaryRadius: design.ring.boundaryRadius(primaryEntry.toRingLaneRole),
    exitBoundaryRadius: design.ring.boundaryRadius(primaryExit.fromRingLaneRole),
    ringOuterRadius: design.ring.outerRadius,
    entryMouthOffset: primaryEntryLayout.leftBoundaryOffset,
    exitMouthOffset: primaryExitLayout.leftBoundaryOffset,
    splitterInnerRadius: arm.circulation.length === 0
      ? (spec.centralIslandRadius ?? spec.referenceRadius - 0.25) + 0.25
      : arm.entries.length > 1 || arm.exits.length > 1
        ? design.ring.outerRadius + design.armSideWidth * 2 + 1
        : undefined,
  }
  try {
    return solveRoundaboutThroat(throatSpec)
  } catch (cause) {
    throw new Error(`Roundabout arm ${arm.key} throat failed: ${cause instanceof Error ? cause.message : String(cause)}`)
  }
}
