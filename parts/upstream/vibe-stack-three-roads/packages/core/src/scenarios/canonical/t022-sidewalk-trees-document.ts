import {
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from "../../authoring-document/document-commands.ts"
import { createRoadAuthoringDocument } from "../../authoring-document/document-builder.ts"
import type {
  RoadAuthoringDocument,
  RoadTemplate,
} from "../../authoring-document/document.ts"
import { makeLineSegment } from "../../geometry/reference-line.ts"

const TREE_ZONE_START = 36
const TREE_ZONE_END = 70
const WIDTH_TRANSITION = 8

/** T022: a pedestrian clear path narrows locally where the furnishing zone contains trees. */
export function buildT022SidewalkTreesDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t022-sidewalk-width-around-trees",
    name: "T022 sidewalk width varies around trees",
  })
  document = addRoadTemplate(
    document,
    sidewalkTemplate("t022-standard-sidewalk", 0.8, 2.4)
  )
  document = addRoadTemplate(
    document,
    sidewalkTemplate("t022-tree-constrained-sidewalk", 1.7, 1.5)
  )
  document = addRoadStroke(document, {
    id: "t022-urban-street",
    geometry: [makeLineSegment(0, 0, 0, 0, 120)],
    templateSpans: [
      { templateId: "t022-standard-sidewalk", s: 0 },
      {
        templateId: "t022-tree-constrained-sidewalk",
        s: TREE_ZONE_START,
        transitionLength: WIDTH_TRANSITION,
      },
      {
        templateId: "t022-standard-sidewalk",
        s: TREE_ZONE_END,
        transitionLength: WIDTH_TRANSITION,
      },
    ],
  })
  return addLaneObjectIntent(document, {
    id: "t022-street-tree-row",
    roadId: "t022-urban-street",
    laneRole: "north-tree-furnishing",
    kind: "custom",
    s: 47,
    length: 1.2,
    width: 1.2,
    height: 4,
    repeat: { count: 3, spacing: 8 },
    anchor: "center",
    containment: "lane",
    allowedLaneTypes: ["border"],
  })
}

function sidewalkTemplate(
  id: string,
  furnishingWidth: number,
  clearWidth: number
): RoadTemplate {
  return {
    id,
    name:
      id === "t022-standard-sidewalk"
        ? "Standard urban sidewalk"
        : "Sidewalk constrained by tree pits",
    lanes: [
      {
        role: "westbound-through",
        side: "left",
        order: 1,
        type: "driving",
        width: 3,
        access: ["car", "bus", "bicycle", "emergency"],
        boundaryMarkings: [
          {
            id: `${id}-center`,
            kind: "broken",
            boundary: "inner",
            width: 0.12,
          },
        ],
      },
      {
        role: "north-curb-ramp",
        side: "left",
        order: 2,
        type: "border",
        width: 0.2,
        heights: [{ sOffset: 0, inner: 0, outer: 0.12 }],
        access: [],
        boundaryMarkings: [
          {
            id: `${id}-north-curb`,
            kind: "curb",
            boundary: "outer",
            width: 0.15,
          },
        ],
      },
      {
        role: "north-tree-furnishing",
        side: "left",
        order: 3,
        type: "border",
        width: furnishingWidth,
        level: true,
        heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
        access: [],
      },
      {
        role: "north-pedestrian-clear-path",
        side: "left",
        order: 4,
        type: "sidewalk",
        width: clearWidth,
        level: true,
        heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
        access: ["pedestrian"],
      },
      {
        role: "eastbound-through",
        side: "right",
        order: 1,
        type: "driving",
        width: 3,
        access: ["car", "bus", "bicycle", "emergency"],
      },
      {
        role: "south-curb-ramp",
        side: "right",
        order: 2,
        type: "border",
        width: 0.2,
        heights: [{ sOffset: 0, inner: 0, outer: 0.12 }],
        access: [],
        boundaryMarkings: [
          {
            id: `${id}-south-curb`,
            kind: "curb",
            boundary: "outer",
            width: 0.15,
          },
        ],
      },
      {
        role: "south-sidewalk",
        side: "right",
        order: 3,
        type: "sidewalk",
        width: 2.2,
        level: true,
        heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
        access: ["pedestrian"],
      },
    ],
  }
}
