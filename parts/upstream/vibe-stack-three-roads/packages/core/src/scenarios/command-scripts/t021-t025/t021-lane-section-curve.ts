import {
  evaluateReferenceLine,
  type GeometrySegment,
  type RoadCommand,
  type RoadTemplate,
} from "../../../index.ts"
import { replayRoadScript } from "./script-support.ts"
import { drivingLane } from "./template-lanes.ts"

export const T021_TRANSITION_START = 90
export const T021_TRANSITION_LENGTH = 45

const baseTemplate: RoadTemplate = {
  id: "t021-rural-two-lane",
  name: "Rural road, one lane per direction",
  designLimits: {
    designSpeedKph: 80,
    minimumHorizontalRadius: 180,
    minimumTaperLength: 40,
  },
  lanes: [
    centerLane("westbound-through", "left"),
    shoulder("westbound-shoulder", "left", 2),
    centerLane("eastbound-through", "right"),
    shoulder("eastbound-shoulder", "right", 2),
  ],
}

const addedLaneTemplate: RoadTemplate = {
  ...baseTemplate,
  id: "t021-rural-added-lane",
  name: "Rural road with eastbound added lane",
  lanes: [
    centerLane("westbound-through", "left"),
    shoulder("westbound-shoulder", "left", 2),
    centerLane("eastbound-through", "right"),
    {
      ...drivingLane("eastbound-added-lane", "right", 2),
      boundaryMarkings: [
        {
          id: "t021-added-lane-divider",
          kind: "broken",
          boundary: "inner",
          width: 0.12,
          laneChange: "both",
        },
      ],
    },
    shoulder("eastbound-shoulder", "right", 3),
  ],
}

export const t021Commands: readonly RoadCommand[] = [
  {
    type: "draw",
    stroke: {
      id: "t021-rural-road",
      geometry: curvedAlignment(),
      templateSpans: [{ templateId: baseTemplate.id, s: 0 }],
    },
  },
  {
    type: "set-preset",
    strokeId: "t021-rural-road",
    templateId: addedLaneTemplate.id,
    s: T021_TRANSITION_START,
    transitionLength: T021_TRANSITION_LENGTH,
  },
  {
    type: "edit-vertical-profile",
    strokeId: "t021-rural-road",
    elevation: [{ s: 0, a: 0, b: 0, c: 0, d: 0 }],
    superelevation: [{ s: 0, a: 0, b: 0, c: 0, d: 0 }],
  },
  {
    type: "add-marking",
    marking: {
      id: "t021-added-lane-direction-arrow",
      roadId: "t021-rural-road",
      laneRole: "eastbound-added-lane",
      kind: "arrow",
      arrow: "straight",
      s: 155,
    },
  },
]

export function replayT021() {
  return replayRoadScript(
    "canonical-t021-lane-section-boundary-in-curve",
    "T021 lane section boundary inside curve",
    [baseTemplate, addedLaneTemplate],
    t021Commands
  )
}
export const t021Templates = [baseTemplate, addedLaneTemplate]

function centerLane(role: string, side: "left" | "right") {
  return {
    ...drivingLane(role, side, 1),
    boundaryMarkings: [
      {
        id: `${role}-center`,
        kind: "broken" as const,
        boundary: "inner" as const,
        width: 0.12,
        laneChange: "none" as const,
      },
    ],
  }
}

function shoulder(role: string, side: "left" | "right", order: number) {
  return {
    role,
    side,
    order,
    type: "shoulder" as const,
    width: 1,
    access: ["emergency" as const],
    boundaryMarkings: [
      { id: `${role}-edge`, kind: "edge" as const, boundary: "outer" as const, width: 0.15 },
    ],
  }
}

function curvedAlignment(): GeometrySegment[] {
  const geometry: GeometrySegment[] = [
    { kind: "line", s: 0, x: 0, y: 0, heading: 0, length: 35 },
    {
      kind: "spiral",
      s: 35,
      x: 35,
      y: 0,
      heading: 0,
      length: 35,
      curvatureStart: 0,
      curvatureEnd: 1 / 220,
    },
  ]
  appendCurve(geometry, "arc", 70, 125)
  appendCurve(geometry, "spiral", 195, 35)
  const end = evaluateReferenceLine({ geometry }, 230)
  geometry.push({ kind: "line", s: 230, x: end.x, y: end.y, heading: end.heading, length: 45 })
  return geometry
}

function appendCurve(
  geometry: GeometrySegment[],
  kind: "arc" | "spiral",
  s: number,
  length: number
) {
  const pose = evaluateReferenceLine({ geometry }, s)
  geometry.push(
    kind === "arc"
      ? { kind, s, ...pose, length, curvature: 1 / 220 }
      : {
          kind,
          s,
          ...pose,
          length,
          curvatureStart: 1 / 220,
          curvatureEnd: 0,
        }
  )
}
