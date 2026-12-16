import {
  makeLineSegment,
  type LaneOperationIntent,
  type RoadCommand,
  type RoadTemplate,
} from "../../../index.ts"
import { replayRoadScript } from "./script-support.ts"

export const T024_LENGTH = 240
export const T024_OPEN_START = 70
export const T024_RUNNING_START = 90
export const T024_RUNNING_END = 170
export const T024_OPEN_END = 190
export const T024_PLAN_ID = "t024-shoulder-control"

const templateIds = [
  "t024-closed-before",
  "t024-opening-zone",
  "t024-running-zone",
  "t024-closing-zone",
  "t024-closed-after",
] as const
const templates = templateIds.map(motorwayTemplate)

export const t024Commands: readonly RoadCommand[] = [
  {
    type: "draw",
    stroke: {
      id: "t024-eastbound-carriageway",
      geometry: [makeLineSegment(0, 0, 0, 0, T024_LENGTH)],
      templateSpans: [{ templateId: templateIds[0], s: 0 }],
    },
  },
  stationPreset(templateIds[1], T024_OPEN_START),
  stationPreset(templateIds[2], T024_RUNNING_START),
  stationPreset(templateIds[3], T024_RUNNING_END),
  stationPreset(templateIds[4], T024_OPEN_END),
  {
    type: "add-marking",
    marking: {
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
    },
  },
  phaseArrow("t024-enter-shoulder-arrow", 80, "straight-right"),
  phaseArrow("t024-leave-shoulder-arrow", 178, "merge-left"),
  shoulderSignal("running", "t024-green-arrow-signals"),
  shoulderSignal("closed", "t024-red-cross-signals"),
  {
    type: "add-traffic-management-plan",
    plan: {
      id: T024_PLAN_ID,
      name: "Dynamic hard-shoulder operation",
      phases: [
        {
          id: "closed",
          name: "Hard shoulder closed to general traffic",
          laneOperations: [shoulderOperation("t024-close-entire-shoulder", 0, T024_LENGTH, "closed")],
        },
        {
          id: "running",
          name: "Hard shoulder open as a running lane",
          laneOperations: [
            shoulderOperation("t024-close-before-open-gate", 0, T024_OPEN_START, "closed"),
            {
              ...shoulderOperation("t024-open-running-shoulder", T024_OPEN_START, T024_OPEN_END, "open"),
              direction: "standard",
              trafficRole: "eastbound-running-lane",
              access: ["car", "bus", "emergency"],
            },
            shoulderOperation("t024-close-after-open-gate", T024_OPEN_END, T024_LENGTH, "closed"),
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
    },
  },
]

export function replayT024() {
  return replayRoadScript(
    "canonical-t024-operational-shoulder-running",
    "T024 operational shoulder-running lane",
    templates,
    t024Commands
  )
}
export const t024Templates = templates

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
          { id: `${id}-median-edge`, kind: "edge", boundary: "inner", width: 0.2 },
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
          { id: `${id}-outer-edge`, kind: "edge", boundary: "outer", width: 0.2 },
        ],
      },
    ],
  }
}

function stationPreset(templateId: string, s: number): RoadCommand {
  return { type: "set-preset", strokeId: "t024-eastbound-carriageway", templateId, s }
}

function phaseArrow(id: string, s: number, arrow: "straight-right" | "merge-left"): RoadCommand {
  return {
    type: "add-marking",
    marking: {
      id,
      roadId: "t024-eastbound-carriageway",
      laneRole: "hard-shoulder",
      kind: "arrow",
      arrow,
      s,
      activation: { planId: T024_PLAN_ID, phaseId: "running" },
    },
  }
}

function shoulderSignal(phaseId: "running" | "closed", id: string): RoadCommand {
  return {
    type: "add-object",
    object: {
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
    },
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
