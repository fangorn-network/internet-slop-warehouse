import type { JunctionManeuver } from './document.ts'
import type { LaneMappedRoundaboutDesign } from './lane-mapped-roundabout-design.ts'
import { solveRoundaboutCirculationGeometry } from './roundabout-lane-geometry.ts'
import type {
  CreateLaneMappedRoundaboutSpec,
  LaneMappedRoundaboutArmSpec,
  RoundaboutCirculationRoute,
  RoundaboutEntryRoute,
  RoundaboutExitRoute,
} from './lane-mapped-roundabout-types.ts'
import type { RoundaboutThroat } from './roundabout-throat.ts'

export interface LaneMappedRoundaboutManeuvers {
  circulating: JunctionManeuver[]
  entries: JunctionManeuver[]
  exits: JunctionManeuver[]
}

export function createLaneMappedRoundaboutManeuvers(
  spec: CreateLaneMappedRoundaboutSpec,
  arm: LaneMappedRoundaboutArmSpec,
  design: LaneMappedRoundaboutDesign,
  incomingRingId: string,
  outgoingRingId: string,
  throat: RoundaboutThroat,
): LaneMappedRoundaboutManeuvers {
  return {
    circulating: createCirculatingManeuvers(spec, arm, design, incomingRingId, outgoingRingId),
    entries: arm.entries.map((route) => ({
      id: entryId(arm.key, route),
      fromRoadId: arm.roadId,
      fromPortId: `${arm.key}-arm`,
      fromLaneRole: route.fromLaneRole,
      toRoadId: outgoingRingId,
      toPortId: `${arm.key}-ring-out`,
      toLaneRole: route.toRingLaneRole,
      connectorGeometry: arm.entries.length === 1 ? throat.entryGeometry : undefined,
      connectorLaneMarkings: route.connectorLaneMarkings,
    })),
    exits: arm.exits.map((route) => ({
      id: exitId(arm.key, route),
      fromRoadId: incomingRingId,
      fromPortId: `${arm.key}-ring-in`,
      fromLaneRole: route.fromRingLaneRole,
      toRoadId: arm.roadId,
      toPortId: `${arm.key}-arm`,
      toLaneRole: route.toLaneRole,
      connectorGeometry: arm.exits.length === 1 ? throat.exitGeometry : undefined,
      connectorLaneMarkings: route.connectorLaneMarkings,
    })),
  }
}

function createCirculatingManeuvers(
  spec: CreateLaneMappedRoundaboutSpec,
  arm: LaneMappedRoundaboutArmSpec,
  design: LaneMappedRoundaboutDesign,
  incomingRingId: string,
  outgoingRingId: string,
): JunctionManeuver[] {
  return arm.circulation.map((route) => {
    const startRadius = design.ring.boundaryRadius(route.fromLaneRole)
    const endRadius = design.ring.boundaryRadius(route.toLaneRole)
    return {
      id: circulationId(arm.key, route),
      fromRoadId: incomingRingId,
      fromPortId: `${arm.key}-ring-in`,
      fromLaneRole: route.fromLaneRole,
      toRoadId: outgoingRingId,
      toPortId: `${arm.key}-ring-out`,
      toLaneRole: route.toLaneRole,
      requiredContinuity: route.requiredContinuity
        ?? (Math.abs(startRadius - endRadius) < 1e-7 ? 'g2' : 'g1'),
      minimumRadius: route.minimumRadius,
      connectorGeometry: solveRoundaboutCirculationGeometry({
        center: spec.center,
        armAngle: arm.angle,
        gapAngle: design.gapAngle,
        startBoundaryRadius: startRadius,
        endBoundaryRadius: endRadius,
        minimumRadius: route.minimumRadius,
      }),
      connectorLaneMarkings: route.connectorLaneMarkings,
    }
  })
}

function circulationId(armKey: string, route: RoundaboutCirculationRoute): string {
  return `${armKey}-circulate-${route.fromLaneRole}-to-${route.toLaneRole}`
}

function entryId(armKey: string, route: RoundaboutEntryRoute): string {
  return `${armKey}-entry-${route.fromLaneRole}-to-${route.toRingLaneRole}`
}

function exitId(armKey: string, route: RoundaboutExitRoute): string {
  return `${armKey}-exit-${route.fromRingLaneRole}-to-${route.toLaneRole}`
}
