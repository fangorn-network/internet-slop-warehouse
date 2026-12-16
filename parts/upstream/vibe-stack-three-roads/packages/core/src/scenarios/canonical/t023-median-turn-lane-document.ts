import {
  addLaneMarkingIntent,
  addRoadStroke,
  addRoadTemplate,
} from "../../authoring-document/document-commands.ts"
import { createRoadAuthoringDocument } from "../../authoring-document/document-builder.ts"
import type {
  RoadAuthoringDocument,
  RoadTemplate,
} from "../../authoring-document/document.ts"
import { makeLineSegment } from "../../geometry/reference-line.ts"

export const T023_CONVERSION_START = 70
export const T023_CONVERSION_LENGTH = 40

/** T023: raised median width is transferred into a painted eastbound left-turn lane. */
export function buildT023MedianTurnLaneDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t023-median-to-turn-lane",
    name: "T023 raised median becomes painted turn lane",
  })
  document = addRoadTemplate(document, dividedBoulevardTemplate())
  document = addRoadTemplate(document, turnPocketBoulevardTemplate())
  document = addRoadStroke(document, {
    id: "t023-boulevard",
    geometry: [makeLineSegment(0, 0, 0, 0, 210)],
    templateSpans: [
      { templateId: "t023-raised-median", s: 0 },
      {
        templateId: "t023-painted-turn-pocket",
        s: T023_CONVERSION_START,
        transitionLength: T023_CONVERSION_LENGTH,
      },
    ],
  })
  document = addLaneMarkingIntent(document, {
    id: "t023-median-nose-hatching",
    roadId: "t023-boulevard",
    laneRoles: ["eastbound-left-turn"],
    kind: "hatched-area",
    sStart: T023_CONVERSION_START + 2,
    sEnd: T023_CONVERSION_START + 24,
    width: 0.2,
  })
  return addLaneMarkingIntent(document, {
    id: "t023-left-turn-arrow",
    roadId: "t023-boulevard",
    laneRole: "eastbound-left-turn",
    kind: "arrow",
    arrow: "left",
    s: 148,
  })
}

function dividedBoulevardTemplate(): RoadTemplate {
  return {
    id: "t023-raised-median",
    name: "Divided boulevard with raised median",
    lanes: [
      ...raisedMedianLanes(2.6),
      throughLane("westbound-through", "left", 4),
      curbRampLane("north-curb-ramp", "left", 5),
      sidewalkLane("north-sidewalk", "left", 6),
      throughLane("eastbound-through", "right", 1),
      curbRampLane("south-curb-ramp", "right", 2),
      sidewalkLane("south-sidewalk", "right", 3),
    ],
  }
}

function turnPocketBoulevardTemplate(): RoadTemplate {
  return {
    id: "t023-painted-turn-pocket",
    name: "Boulevard with residual median and painted turn pocket",
    lanes: [
      ...raisedMedianLanes(0.2),
      throughLane("westbound-through", "left", 4),
      curbRampLane("north-curb-ramp", "left", 5),
      sidewalkLane("north-sidewalk", "left", 6),
      {
        role: "eastbound-left-turn",
        side: "right",
        order: 1,
        type: "driving",
        width: 3,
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
      },
      throughLane("eastbound-through", "right", 2),
      curbRampLane("south-curb-ramp", "right", 3),
      sidewalkLane("south-sidewalk", "right", 4),
    ],
  }
}

function raisedMedianLanes(coreWidth: number): RoadTemplate["lanes"] {
  return [
    {
      role: "raised-median-inner-ramp",
      side: "left",
      order: 1,
      type: "median",
      width: 0.2,
      heights: [{ sOffset: 0, inner: 0, outer: 0.15 }],
      access: [],
    },
    {
      role: "raised-median-core",
      side: "left",
      order: 2,
      type: "median",
      width: coreWidth,
      heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }],
      access: [],
    },
    {
      role: "raised-median-outer-ramp",
      side: "left",
      order: 3,
      type: "median",
      width: 0.2,
      heights: [{ sOffset: 0, inner: 0.15, outer: 0 }],
      access: [],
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

function throughLane(
  role: string,
  side: "left" | "right",
  order: number
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order,
    type: "driving",
    width: 3.25,
    access: ["car", "bus", "bicycle", "emergency"],
    boundaryMarkings: [
      { id: `${role}-edge`, kind: "edge", boundary: "outer", width: 0.15 },
    ],
  }
}

function sidewalkLane(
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
    level: true,
    heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
    access: ["pedestrian"],
  }
}

function curbRampLane(
  role: string,
  side: "left" | "right",
  order: number
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order,
    type: "border",
    width: 0.2,
    heights: [{ sOffset: 0, inner: 0, outer: 0.12 }],
    access: [],
    boundaryMarkings: [
      { id: `${role}-curb`, kind: "curb", boundary: "outer", width: 0.15 },
    ],
  }
}
