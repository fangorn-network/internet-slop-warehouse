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
import { evaluateReferenceLine } from "../../geometry/reference-line.ts"
import type { GeometrySegment } from "../../model.ts"

export const T021_TRANSITION_START = 90
export const T021_TRANSITION_LENGTH = 45

/** T021: an overtaking/climbing lane starts while the rural alignment is curved. */
export function buildT021LaneSectionCurveDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t021-lane-section-boundary-inside-curve",
    name: "T021 lane section boundary inside curve",
  })
  document = addRoadTemplate(document, oneLaneRuralTemplate())
  document = addRoadTemplate(document, addedLaneRuralTemplate())
  document = addRoadStroke(document, {
    id: "t021-rural-road",
    geometry: curvedRuralAlignment(),
    templateSpans: [
      { templateId: "t021-rural-two-lane", s: 0 },
      {
        templateId: "t021-rural-added-lane",
        s: T021_TRANSITION_START,
        transitionLength: T021_TRANSITION_LENGTH,
      },
    ],
  })
  return addLaneMarkingIntent(document, {
    id: "t021-added-lane-direction-arrow",
    roadId: "t021-rural-road",
    laneRole: "eastbound-added-lane",
    kind: "arrow",
    arrow: "straight",
    s: 155,
  })
}

function oneLaneRuralTemplate(): RoadTemplate {
  return {
    id: "t021-rural-two-lane",
    name: "Rural road, one lane per direction",
    designLimits: {
      designSpeedKph: 80,
      minimumHorizontalRadius: 180,
      minimumTaperLength: 40,
    },
    lanes: [
      trafficLane("westbound-through", "left", 1),
      shoulderLane("westbound-shoulder", "left", 2),
      trafficLane("eastbound-through", "right", 1),
      shoulderLane("eastbound-shoulder", "right", 2),
    ],
  }
}

function addedLaneRuralTemplate(): RoadTemplate {
  return {
    id: "t021-rural-added-lane",
    name: "Rural road with eastbound added lane",
    designLimits: {
      designSpeedKph: 80,
      minimumHorizontalRadius: 180,
      minimumTaperLength: 40,
    },
    lanes: [
      trafficLane("westbound-through", "left", 1),
      shoulderLane("westbound-shoulder", "left", 2),
      trafficLane("eastbound-through", "right", 1),
      {
        ...trafficLane("eastbound-added-lane", "right", 2),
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
      shoulderLane("eastbound-shoulder", "right", 3),
    ],
  }
}

function trafficLane(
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
    boundaryMarkings:
      order === 1
        ? [
            {
              id: `${role}-center`,
              kind: "broken",
              boundary: "inner",
              width: 0.12,
              laneChange: "none",
            },
          ]
        : undefined,
  }
}

function shoulderLane(
  role: string,
  side: "left" | "right",
  order: number
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order,
    type: "shoulder",
    width: 1,
    access: ["emergency"],
    boundaryMarkings: [
      { id: `${role}-edge`, kind: "edge", boundary: "outer", width: 0.15 },
    ],
  }
}

function curvedRuralAlignment(): GeometrySegment[] {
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
  const arcStart = evaluateReferenceLine({ geometry }, 70)
  geometry.push({
    kind: "arc",
    s: 70,
    x: arcStart.x,
    y: arcStart.y,
    heading: arcStart.heading,
    length: 125,
    curvature: 1 / 220,
  })
  const spiralStart = evaluateReferenceLine({ geometry }, 195)
  geometry.push({
    kind: "spiral",
    s: 195,
    x: spiralStart.x,
    y: spiralStart.y,
    heading: spiralStart.heading,
    length: 35,
    curvatureStart: 1 / 220,
    curvatureEnd: 0,
  })
  const lineStart = evaluateReferenceLine({ geometry }, 230)
  geometry.push({
    kind: "line",
    s: 230,
    x: lineStart.x,
    y: lineStart.y,
    heading: lineStart.heading,
    length: 45,
  })
  return geometry
}
