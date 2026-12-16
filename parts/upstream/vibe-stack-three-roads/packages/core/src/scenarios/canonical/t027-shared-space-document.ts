import {
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from "../../authoring-document/document-commands.ts"
import { createRoadAuthoringDocument } from "../../authoring-document/document-builder.ts"
import type {
  LaneObjectIntent,
  RoadAuthoringDocument,
  RoadTemplate,
} from "../../authoring-document/document.ts"
import { makeLineSegment } from "../../geometry/reference-line.ts"

/** T027: all participants use one level, unmarked shared surface. */
export function buildT027TrafficCalmedAreaDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t027-traffic-calmed-area",
    name: "T027 Traffic-Calmed Area shared space",
  })
  document = addRoadTemplate(document, sharedSpaceTemplate())
  document = addRoadStroke(document, {
    id: "t027-shared-space",
    geometry: [makeLineSegment(0, 0, 0, 0, 95)],
    templateSpans: [{ templateId: "t027-level-shared-surface", s: 0 }],
  })
  for (const object of sharedSpaceObjects())
    document = addLaneObjectIntent(document, object)
  return document
}

function sharedSpaceTemplate(): RoadTemplate {
  return {
    id: "t027-level-shared-surface",
    name: "Lane-less level shared surface",
    designLimits: { designSpeedKph: 7 },
    lanes: [
      {
        role: "shared-surface",
        side: "right",
        order: 1,
        type: "shared",
        width: 7,
        direction: "both",
        level: true,
        access: ["pedestrian", "bicycle", "car", "emergency"],
      },
    ],
  }
}

function sharedSpaceObjects(): LaneObjectIntent[] {
  return [
    planter("t027-planter-left", 22, "inner", 1.1),
    planter("t027-planter-right", 48, "outer", 1.1),
    bollard("t027-bollard-left", 12, "inner", 0.45),
    bollard("t027-bollard-right", 72, "outer", 0.45),
  ]
}

function planter(
  id: string,
  s: number,
  anchor: "inner" | "outer",
  inset: number
): LaneObjectIntent {
  return {
    id,
    roadId: "t027-shared-space",
    laneRole: "shared-surface",
    anchor,
    inset,
    containment: "lane",
    allowedLaneTypes: ["shared"],
    kind: "planter",
    s,
    length: 1.8,
    width: 1.1,
    height: 0.65,
  }
}

function bollard(
  id: string,
  s: number,
  anchor: "inner" | "outer",
  inset: number
): LaneObjectIntent {
  return {
    id,
    roadId: "t027-shared-space",
    laneRole: "shared-surface",
    anchor,
    inset,
    containment: "lane",
    allowedLaneTypes: ["shared"],
    kind: "bollard",
    s,
    width: 0.16,
    height: 0.9,
    passableBy: ["pedestrian", "bicycle", "emergency"],
  }
}
