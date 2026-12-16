import {
  makeLineSegment,
  type RoadCommand,
  type RoadTemplate,
  type TrafficManagementPhaseIntent,
} from "../../../index.ts"
import { replayRoadScript } from "./script-support.ts"
import { drivingLane } from "./template-lanes.ts"

export const T025_LENGTH = 180
export const T025_PLAN_ID = "t025-reversible-lane-control"

const template: RoadTemplate = {
  id: "t025-five-lane-arterial",
  name: "Urban arterial with reversible center lane",
  lanes: [
    {
      ...drivingLane("reversible-center", "left", 1, 3.2),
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
    drivingLane("westbound-through", "left", 2),
    atGradeSidewalk("north-sidewalk", "left", 3),
    {
      ...drivingLane("eastbound-through", "right", 1),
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
    atGradeSidewalk("south-sidewalk", "right", 2),
  ],
}

export const t025Commands: readonly RoadCommand[] = [
  {
    type: "draw",
    stroke: {
      id: "t025-urban-arterial",
      geometry: [makeLineSegment(0, 0, 0, 0, T025_LENGTH)],
      templateSpans: [{ templateId: template.id, s: 0 }],
    },
  },
  phaseArrow("eastbound-peak", "t025-eastbound-arrow", 45),
  phaseSignal("eastbound-peak", "t025-eastbound-signals"),
  phaseArrow("westbound-peak", "t025-westbound-arrow", 135),
  phaseSignal("westbound-peak", "t025-westbound-signals"),
  phaseSignal("changeover-closed", "t025-changeover-red-cross-signals"),
  {
    type: "add-traffic-management-plan",
    plan: {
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
    },
  },
]

export function replayT025() {
  return replayRoadScript(
    "canonical-t025-reversible-center-lane",
    "T025 reversible center lane",
    [template],
    t025Commands
  )
}
export const t025Templates = [template]

function atGradeSidewalk(
  role: string,
  side: "left" | "right",
  order: number
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order,
    type: "sidewalk",
    width: 2.2,
    direction: "both",
    access: ["pedestrian"],
  }
}

function directionalPhase(
  id: "eastbound-peak" | "westbound-peak",
  direction: "standard" | "reversed",
  trafficRole: string
): TrafficManagementPhaseIntent {
  return {
    id,
    name: id === "eastbound-peak" ? "Center lane assigned eastbound" : "Center lane assigned westbound",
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

function phaseArrow(
  phaseId: "eastbound-peak" | "westbound-peak",
  id: string,
  s: number
): RoadCommand {
  return {
    type: "add-marking",
    marking: {
      id,
      roadId: "t025-urban-arterial",
      laneRole: "reversible-center",
      kind: "arrow",
      arrow: "straight",
      s,
      activation: { planId: T025_PLAN_ID, phaseId },
    },
  }
}

function phaseSignal(
  phaseId: "eastbound-peak" | "westbound-peak" | "changeover-closed",
  id: string
): RoadCommand {
  return {
    type: "add-object",
    object: {
      id,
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
    },
  }
}
