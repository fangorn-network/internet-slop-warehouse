import {
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
  addTrafficManagementPlan,
} from "../../authoring-document/document-commands.ts"
import { createRoadAuthoringDocument } from "../../authoring-document/document-builder.ts"
import type {
  LaneOperationIntent,
  RoadAuthoringDocument,
  RoadTemplate,
} from "../../authoring-document/document.ts"
import { makeLineSegment } from "../../geometry/reference-line.ts"

export const T024_LENGTH = 240
export const T024_OPEN_START = 70
export const T024_RUNNING_START = 90
export const T024_RUNNING_END = 170
export const T024_OPEN_END = 190
export const T024_PLAN_ID = "t024-shoulder-control"

/** T024: a hard shoulder is an actual phase-controlled running lane over a bounded range. */
export function buildT024ShoulderRunningDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t024-operational-shoulder-running",
    name: "T024 operational shoulder-running lane",
  })
  for (const id of [
    "t024-closed-before",
    "t024-opening-zone",
    "t024-running-zone",
    "t024-closing-zone",
    "t024-closed-after",
  ])
    document = addRoadTemplate(document, motorwayTemplate(id))
  document = addRoadStroke(document, {
    id: "t024-eastbound-carriageway",
    geometry: [makeLineSegment(0, 0, 0, 0, T024_LENGTH)],
    templateSpans: [
      { templateId: "t024-closed-before", s: 0 },
      { templateId: "t024-opening-zone", s: T024_OPEN_START },
      { templateId: "t024-running-zone", s: T024_RUNNING_START },
      { templateId: "t024-closing-zone", s: T024_RUNNING_END },
      { templateId: "t024-closed-after", s: T024_OPEN_END },
    ],
  })
  document = addLaneMarkingIntent(document, {
    id: "t024-open-shoulder-divider",
    roadId: "t024-eastbound-carriageway",
    laneRole: "outer-through",
    kind: "broken",
    boundary: "outer",
    sStart: T024_OPEN_START,
    sEnd: T024_OPEN_END,
    width: 0.15,
    laneChange: "both",
    application: "replace-base",
    activation: { planId: T024_PLAN_ID, phaseId: "running" },
  })
  for (const [id, s, arrow] of [
    ["t024-enter-shoulder-arrow", 80, "straight-right"],
    ["t024-leave-shoulder-arrow", 178, "merge-left"],
  ] as const) {
    document = addLaneMarkingIntent(document, {
      id,
      roadId: "t024-eastbound-carriageway",
      laneRole: "hard-shoulder",
      kind: "arrow",
      arrow,
      s,
      activation: { planId: T024_PLAN_ID, phaseId: "running" },
    })
  }
  document = addShoulderSignals(document, "running", "t024-green-arrow-signals")
  document = addShoulderSignals(document, "closed", "t024-red-cross-signals")
  return addTrafficManagementPlan(document, {
    id: T024_PLAN_ID,
    name: "Dynamic hard-shoulder operation",
    phases: [
      {
        id: "closed",
        name: "Hard shoulder closed to general traffic",
        laneOperations: [
          {
            id: "t024-close-entire-shoulder",
            roadId: "t024-eastbound-carriageway",
            laneRole: "hard-shoulder",
            sStart: 0,
            sEnd: T024_LENGTH,
            status: "closed",
            trafficRole: "emergency-hard-shoulder",
            access: ["emergency"],
          },
        ],
      },
      {
        id: "running",
        name: "Hard shoulder open as a running lane",
        laneOperations: [
          shoulderOperation(
            "t024-close-before-open-gate",
            0,
            T024_OPEN_START,
            "closed"
          ),
          {
            ...shoulderOperation(
              "t024-open-running-shoulder",
              T024_OPEN_START,
              T024_OPEN_END,
              "open"
            ),
            direction: "standard",
            trafficRole: "eastbound-running-lane",
            access: ["car", "bus", "emergency"],
          },
          shoulderOperation(
            "t024-close-after-open-gate",
            T024_OPEN_END,
            T024_LENGTH,
            "closed"
          ),
        ],
        regulations: [
          {
            id: "t024-running-speed-limit",
            kind: "maximum-speed",
            roadId: "t024-eastbound-carriageway",
            laneRoles: ["inner-through", "outer-through", "hard-shoulder"],
            sStart: T024_OPEN_START,
            sEnd: T024_OPEN_END,
            maximumKph: 100,
          },
        ],
      },
    ],
  })
}

function motorwayTemplate(id: string): RoadTemplate {
  return {
    id,
    name: "Two-lane motorway with full-width hard shoulder",
    lanes: [
      {
        role: "inner-through",
        side: "right",
        order: 1,
        type: "driving",
        width: 3.75,
        access: ["car", "bus", "emergency"],
        boundaryMarkings: [
          {
            id: `${id}-median-edge`,
            kind: "edge",
            boundary: "inner",
            width: 0.2,
          },
        ],
      },
      {
        role: "outer-through",
        side: "right",
        order: 2,
        type: "driving",
        width: 3.75,
        access: ["car", "bus", "emergency"],
        boundaryMarkings: [
          {
            id: `${id}-lane-divider`,
            kind: "broken",
            boundary: "inner",
            width: 0.15,
            laneChange: "both",
          },
          {
            id: `${id}-shoulder-separator`,
            kind: "solid",
            boundary: "outer",
            width: 0.2,
            laneChange: "none",
          },
        ],
      },
      {
        role: "hard-shoulder",
        side: "right",
        order: 3,
        type: "shoulder",
        width: 3,
        access: ["emergency"],
        boundaryMarkings: [
          {
            id: `${id}-outer-edge`,
            kind: "edge",
            boundary: "outer",
            width: 0.2,
          },
        ],
      },
    ],
  }
}

function shoulderOperation(
  id: string,
  sStart: number,
  sEnd: number,
  status: "open" | "closed"
): LaneOperationIntent {
  return {
    id,
    roadId: "t024-eastbound-carriageway",
    laneRole: "hard-shoulder",
    sStart,
    sEnd,
    status,
    trafficRole: "emergency-hard-shoulder",
    access: ["emergency"],
  }
}

function addShoulderSignals(
  document: RoadAuthoringDocument,
  phaseId: "running" | "closed",
  id: string
): RoadAuthoringDocument {
  return addLaneObjectIntent(document, {
    id,
    roadId: "t024-eastbound-carriageway",
    laneRole: "hard-shoulder",
    kind: "traffic-sign",
    s: 55,
    width: 0.8,
    height: 1,
    repeat: { count: 3, spacing: 65 },
    anchor: "center",
    containment: "none",
    activation: { planId: T024_PLAN_ID, phaseId },
  })
}
