import {
  makeLineSegment,
  type RoadCommand,
  type RoadTemplate,
  type RoadTemplateLane,
} from "../../../index.ts"
import { replayRoadScript } from "./script-support.ts"
import { curbLane, drivingLane, sidewalkLane } from "./template-lanes.ts"

export const T023_CONVERSION_START = 70
export const T023_CONVERSION_LENGTH = 40

const medianTemplate = boulevardTemplate("t023-raised-median", 2.6, false)
const pocketTemplate = boulevardTemplate("t023-painted-turn-pocket", 0.2, true)

export const t023Commands: readonly RoadCommand[] = [
  {
    type: "draw",
    stroke: {
      id: "t023-boulevard",
      geometry: [makeLineSegment(0, 0, 0, 0, 210)],
      templateSpans: [{ templateId: medianTemplate.id, s: 0 }],
    },
  },
  {
    type: "set-preset",
    strokeId: "t023-boulevard",
    templateId: pocketTemplate.id,
    s: T023_CONVERSION_START,
    transitionLength: T023_CONVERSION_LENGTH,
  },
  {
    type: "add-marking",
    marking: {
      id: "t023-median-nose-hatching",
      roadId: "t023-boulevard",
      laneRoles: ["eastbound-left-turn"],
      kind: "hatched-area",
      sStart: T023_CONVERSION_START + 2,
      sEnd: T023_CONVERSION_START + 24,
      width: 0.2,
    },
  },
  {
    type: "add-marking",
    marking: {
      id: "t023-left-turn-arrow",
      roadId: "t023-boulevard",
      laneRole: "eastbound-left-turn",
      kind: "arrow",
      arrow: "left",
      s: 148,
    },
  },
]

export function replayT023() {
  return replayRoadScript(
    "canonical-t023-median-to-turn-lane",
    "T023 raised median becomes painted turn lane",
    [medianTemplate, pocketTemplate],
    t023Commands
  )
}
export const t023Templates = [medianTemplate, pocketTemplate]

function boulevardTemplate(
  id: string,
  medianWidth: number,
  hasTurnPocket: boolean
): RoadTemplate {
  const westbound = drivingLane("westbound-through", "left", 4)
  westbound.boundaryMarkings = [
    { id: `${id}-westbound-edge`, kind: "edge", boundary: "outer", width: 0.15 },
  ]
  const eastbound = drivingLane("eastbound-through", "right", hasTurnPocket ? 2 : 1)
  eastbound.boundaryMarkings = [
    { id: `${id}-eastbound-edge`, kind: "edge", boundary: "outer", width: 0.15 },
  ]
  return {
    id,
    name: hasTurnPocket ? "Boulevard with painted turn pocket" : "Divided boulevard with raised median",
    lanes: [
      ...medianLanes(medianWidth),
      westbound,
      curbLane("north-curb-ramp", "left", 5),
      sidewalkLane("north-sidewalk", "left", 6),
      ...(hasTurnPocket ? [turnPocketLane()] : []),
      eastbound,
      curbLane("south-curb-ramp", "right", hasTurnPocket ? 3 : 2),
      sidewalkLane("south-sidewalk", "right", hasTurnPocket ? 4 : 3),
    ],
  }
}

function medianLanes(coreWidth: number): RoadTemplateLane[] {
  return [
    raisedMedian("raised-median-inner-ramp", 1, 0.2, 0, 0.15),
    raisedMedian("raised-median-core", 2, coreWidth, 0.15, 0.15),
    {
      ...raisedMedian("raised-median-outer-ramp", 3, 0.2, 0.15, 0),
      boundaryMarkings: [
        {
          id: `t023-median-outer-curb-${coreWidth}`,
          kind: "curb",
          boundary: "outer",
          width: 0.15,
        },
      ],
    },
  ]
}

function raisedMedian(
  role: string,
  order: number,
  width: number,
  inner: number,
  outer: number
): RoadTemplateLane {
  return {
    role,
    side: "left",
    order,
    type: "median",
    width,
    heights: [{ sOffset: 0, inner, outer }],
    access: [],
  }
}

function turnPocketLane(): RoadTemplateLane {
  return {
    ...drivingLane("eastbound-left-turn", "right", 1, 3),
    access: ["car", "bus", "emergency"],
    boundaryMarkings: [
      {
        id: "t023-turn-pocket-center",
        kind: "solid",
        boundary: "inner",
        width: 0.15,
        laneChange: "none",
      },
      {
        id: "t023-turn-pocket-divider",
        kind: "broken",
        boundary: "outer",
        width: 0.12,
        laneChange: "both",
      },
    ],
  }
}
