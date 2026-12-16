import { makeLineSegment } from '../geometry/reference-line.ts'
import { addJunctionGroupIntent, addJunctionIntent, addRoadStroke } from './document-commands.ts'
import type { RoadAuthoringDocument } from './document.ts'
import { planBasicTurboRoundabout } from './turbo-roundabout-plan.ts'
import type { CreateBasicTurboRoundaboutSpec } from './turbo-roundabout-types.ts'

/** Authors a four-arm, two-axis basic turbo roundabout from exact turbo-block arcs. */
export function createBasicTurboRoundabout(
  document: RoadAuthoringDocument,
  spec: CreateBasicTurboRoundaboutSpec,
): RoadAuthoringDocument {
  const plan = planBasicTurboRoundabout(document, spec)
  const [innerRole, outerRole] = spec.ringLanes.map((lane) => lane.role)
  let next = document

  for (const ring of plan.ringSegments) {
    next = addRoadStroke(next, {
      id: ring.id,
      name: `${spec.name ?? spec.id} circulation`,
      geometry: ring.geometry,
      templateSpans: [{ templateId: spec.ringTemplateId, s: 0 }],
    })
  }
  for (const arm of plan.arms) {
    const start = polarPoint(spec.center, plan.mouthRadius + plan.approachLength, arm.angle)
    next = addRoadStroke(next, {
      id: arm.roadId,
      name: `${spec.name ?? spec.id} ${arm.key} approach`,
      geometry: [makeLineSegment(0, start.x, start.y, arm.angle + Math.PI, plan.approachLength)],
      templateSpans: [{ templateId: arm.templateId, s: 0 }],
    })
  }

  for (const junctionPlan of plan.armJunctions) {
    const circulationManeuvers = junctionPlan.circulation.map((movement) => ({
      id: movement.id,
      fromRoadId: junctionPlan.incomingRingId,
      fromPortId: `${junctionPlan.arm.key}-ring-in`,
      fromLaneRole: movement.fromLaneRole,
      toRoadId: junctionPlan.outgoingRingId,
      toPortId: `${junctionPlan.arm.key}-ring-out`,
      toLaneRole: movement.toLaneRole,
      requiredContinuity: junctionPlan.circulationCorridorGeometry ? 'g2' as const : 'g1' as const,
      connectorGeometry: movement.geometry,
      connectorLaneMarkings: movement.boundaryLineage.map((lineage) => lineage.marking),
    }))
    const entryManeuvers = junctionPlan.entries.map((entry) => ({
      id: entry.id,
      fromRoadId: junctionPlan.arm.roadId,
      fromPortId: `${junctionPlan.arm.key}-arm`,
      fromLaneRole: entry.fromLaneRole,
      toRoadId: junctionPlan.outgoingRingId,
      toPortId: `${junctionPlan.arm.key}-ring-out`,
      toLaneRole: entry.toLaneRole,
      requiredContinuity: 'g1' as const,
      connectorLaneMarkings: entry.boundaryLineage.map((lineage) => lineage.marking),
    }))
    const exitId = `${junctionPlan.arm.key}-exit`
    next = addJunctionIntent(next, {
      id: junctionPlan.junctionId,
      name: `${spec.name ?? spec.id} ${junctionPlan.arm.key} throat`,
      kind: 'common',
      ports: [
        { id: `${junctionPlan.arm.key}-ring-in`, roadId: junctionPlan.incomingRingId, contactPoint: 'end' },
        { id: `${junctionPlan.arm.key}-ring-out`, roadId: junctionPlan.outgoingRingId, contactPoint: 'start' },
        { id: `${junctionPlan.arm.key}-arm`, roadId: junctionPlan.arm.roadId, contactPoint: 'end' },
      ],
      maneuvers: [
        ...circulationManeuvers,
        ...entryManeuvers,
        {
          id: exitId,
          fromRoadId: junctionPlan.incomingRingId,
          fromPortId: `${junctionPlan.arm.key}-ring-in`,
          fromLaneRole: outerRole,
          toRoadId: junctionPlan.arm.roadId,
          toPortId: `${junctionPlan.arm.key}-arm`,
          toLaneRole: junctionPlan.arm.outboundLane.role,
          connectorGeometry: junctionPlan.exitGeometry,
          connectorLaneMarkings: junctionPlan.exitBoundaryLineage.map((lineage) => lineage.marking),
        },
      ],
      connectorCorridors: [
        ...(junctionPlan.circulationCorridorGeometry ? [{
          id: `${junctionPlan.arm.key}-circulation`,
          maneuverIds: circulationManeuvers.map((movement) => movement.id),
          geometry: junctionPlan.circulationCorridorGeometry,
          requiredContinuity: 'g2',
        } as const] : []),
        {
          id: `${junctionPlan.arm.key}-entry`,
          maneuverIds: entryManeuvers.map((movement) => movement.id),
          geometry: junctionPlan.entryGeometry,
          requiredContinuity: 'g1',
        },
      ],
      control: {
        kind: 'roundabout',
        circulatingManeuverIds: circulationManeuvers.map((movement) => movement.id),
      },
      objects: [
        ...(junctionPlan.index === 0 ? [centralIsland(spec, plan.centralIslandPolygon)] : []),
        {
          id: `${spec.id}__${junctionPlan.arm.key}__splitter-island`,
          kind: 'island',
          height: 0.14,
          polygon: junctionPlan.splitterPolygon,
        },
      ],
    })
  }

  return addJunctionGroupIntent(next, {
    id: `${spec.id}__group`,
    name: spec.name ?? spec.id,
    kind: 'roundabout',
    junctionIds: plan.armJunctions.map((junction) => junction.junctionId),
  })
}

function centralIsland(spec: CreateBasicTurboRoundaboutSpec, polygon: Array<{ x: number; y: number }>) {
  return {
    id: `${spec.id}__central-island`,
    kind: 'island' as const,
    height: 0.18,
    polygon,
  }
}

function polarPoint(center: { x: number; y: number }, radius: number, angle: number) {
  return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius }
}
