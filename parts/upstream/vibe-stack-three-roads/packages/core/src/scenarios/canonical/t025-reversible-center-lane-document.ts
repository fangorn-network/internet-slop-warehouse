import {
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
  addTrafficManagementPlan,
} from "../../authoring-document/document-commands.ts"
import { createRoadAuthoringDocument } from "../../authoring-document/document-builder.ts"
import type {
  RoadAuthoringDocument,
  RoadTemplate,
  TrafficManagementPhaseIntent,
} from "../../authoring-document/document.ts"
import { makeLineSegment } from "../../geometry/reference-line.ts"

export const T025_LENGTH = 180
export const T025_PLAN_ID = "t025-reversible-lane-control"

/** T025: lane-control phases change the center lane's true travel direction or close it. */
export function buildT025ReversibleCenterLaneDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t025-reversible-center-lane",
    name: "T025 reversible center lane",
  })
  document = addRoadTemplate(document, reversibleArterialTemplate())
  document = addRoadStroke(document, {
    id: "t025-urban-arterial",
    geometry: [makeLineSegment(0, 0, 0, 0, T025_LENGTH)],
    templateSpans: [{ templateId: "t025-five-lane-arterial", s: 0 }],
  })
  document = addPhaseAssets(
    document,
    "eastbound-peak",
    "t025-eastbound-arrow",
    "t025-eastbound-signals"
  )
  document = addPhaseAssets(
    document,
    "westbound-peak",
    "t025-westbound-arrow",
    "t025-westbound-signals"
  )
  document = addLaneObjectIntent(document, {
    id: "t025-changeover-red-cross-signals",
    roadId: "t025-urban-arterial",
    laneRole: "reversible-center",
    kind: "traffic-light",
    s: 25,
    width: 0.8,
    height: 1,
    repeat: { count: 3, spacing: 65 },
    anchor: "center",
    containment: "none",
    activation: { planId: T025_PLAN_ID, phaseId: "changeover-closed" },
  })
  return addTrafficManagementPlan(document, {
    id: T025_PLAN_ID,
    name: "Reversible center-lane schedule",
    phases: [
      directionalPhase("eastbound-peak", "reversed", "eastbound-reversible"),
      directionalPhase("westbound-peak", "standard", "westbound-reversible"),
      {
        id: "changeover-closed",
        name: "Direction-change clearance interval",
        laneOperations: [
          {
            id: "t025-close-for-changeover",
            roadId: "t025-urban-arterial",
            laneRole: "reversible-center",
            sStart: 0,
            sEnd: T025_LENGTH,
            status: "closed",
            trafficRole: "reversible-changeover-clearance",
            access: ["emergency"],
          },
        ],
      },
    ],
  })
}

function reversibleArterialTemplate(): RoadTemplate {
  return {
    id: "t025-five-lane-arterial",
    name: "Urban arterial with reversible center lane",
    lanes: [
      {
        role: "reversible-center",
        side: "left",
        order: 1,
        type: "driving",
        width: 3.2,
        direction: "both",
        access: ["car", "bus", "emergency"],
        boundaryMarkings: [
          {
            id: "t025-reversible-west-boundary",
            kind: "broken-solid",
            boundary: "outer",
            color: "yellow",
            width: 0.15,
            laneChange: "none",
          },
        ],
      },
      {
        role: "westbound-through",
        side: "left",
        order: 2,
        type: "driving",
        width: 3.25,
        access: ["car", "bus", "bicycle", "emergency"],
      },
      {
        role: "north-sidewalk",
        side: "left",
        order: 3,
        type: "sidewalk",
        width: 2.2,
        direction: "both",
        access: ["pedestrian"],
      },
      {
        role: "eastbound-through",
        side: "right",
        order: 1,
        type: "driving",
        width: 3.25,
        access: ["car", "bus", "bicycle", "emergency"],
        boundaryMarkings: [
          {
            id: "t025-reversible-east-boundary",
            kind: "solid-broken",
            boundary: "inner",
            color: "yellow",
            width: 0.15,
            laneChange: "none",
          },
        ],
      },
      {
        role: "south-sidewalk",
        side: "right",
        order: 2,
        type: "sidewalk",
        width: 2.2,
        direction: "both",
        access: ["pedestrian"],
      },
    ],
  }
}

function directionalPhase(
  id: "eastbound-peak" | "westbound-peak",
  direction: "standard" | "reversed",
  trafficRole: string
): TrafficManagementPhaseIntent {
  return {
    id,
    name:
      id === "eastbound-peak"
        ? "Center lane assigned eastbound"
        : "Center lane assigned westbound",
    laneOperations: [
      {
        id: `t025-${id}-operation`,
        roadId: "t025-urban-arterial",
        laneRole: "reversible-center",
        sStart: 0,
        sEnd: T025_LENGTH,
        status: "open",
        direction,
        trafficRole,
        access: ["car", "bus", "emergency"],
      },
    ],
    regulations: [
      {
        id: `t025-${id}-speed`,
        kind: "maximum-speed",
        roadId: "t025-urban-arterial",
        laneRoles: ["reversible-center"],
        sStart: 0,
        sEnd: T025_LENGTH,
        maximumKph: 50,
      },
    ],
  }
}

function addPhaseAssets(
  document: RoadAuthoringDocument,
  phaseId: "eastbound-peak" | "westbound-peak",
  arrowId: string,
  signalId: string
): RoadAuthoringDocument {
  let next = addLaneMarkingIntent(document, {
    id: arrowId,
    roadId: "t025-urban-arterial",
    laneRole: "reversible-center",
    kind: "arrow",
    arrow: "straight",
    s: phaseId === "eastbound-peak" ? 45 : 135,
    activation: { planId: T025_PLAN_ID, phaseId },
  })
  next = addLaneObjectIntent(next, {
    id: signalId,
    roadId: "t025-urban-arterial",
    laneRole: "reversible-center",
    kind: "traffic-light",
    s: 25,
    width: 0.8,
    height: 1,
    repeat: { count: 3, spacing: 65 },
    anchor: "center",
    containment: "none",
    activation: { planId: T025_PLAN_ID, phaseId },
  })
  return next
}
