import {
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from "../../authoring-document/document-commands.ts"
import { createRoadAuthoringDocument } from "../../authoring-document/document-builder.ts"
import type {
  LaneObjectIntent,
  RoadAuthoringDocument,
} from "../../authoring-document/document.ts"
import { makeLineSegment } from "../../geometry/reference-line.ts"
import {
  t030LeftParkingTemplate,
  t030RightParkingTemplate,
} from "./t030-alternating-parking-templates.ts"

export const T030_FIRST_SWITCH = 50
export const T030_SECOND_SWITCH = 112
export const T030_SWITCH_LENGTH = 14

/** T030: parking changes curb through opposing physical tapers at each block boundary. */
export function buildT030AlternatingParkingDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t030-collector-street-alternating-parking",
    name: "T030 Collector Street with alternating parking",
  })
  document = addRoadTemplate(document, t030LeftParkingTemplate())
  document = addRoadTemplate(document, t030RightParkingTemplate())
  document = addRoadStroke(document, {
    id: "t030-collector-street",
    geometry: [makeLineSegment(0, 0, 0, 0, 180)],
    templateSpans: [
      { templateId: "t030-left-parking-profile", s: 0 },
      {
        templateId: "t030-right-parking-profile",
        s: T030_FIRST_SWITCH,
        transitionLength: T030_SWITCH_LENGTH,
      },
      {
        templateId: "t030-left-parking-profile",
        s: T030_SECOND_SWITCH,
        transitionLength: T030_SWITCH_LENGTH,
      },
    ],
  })
  for (const row of parkingRows()) document = addLaneObjectIntent(document, row)
  return document
}

function parkingRows(): LaneObjectIntent[] {
  return [
    parkingRow("t030-first-left-block", "left-parking", 8, 6),
    parkingRow("t030-middle-right-block", "right-parking", 72, 5),
    parkingRow("t030-final-left-block", "left-parking", 136, 5),
  ]
}

function parkingRow(
  id: string,
  laneRole: string,
  s: number,
  count: number
): LaneObjectIntent {
  return {
    id,
    roadId: "t030-collector-street",
    laneRole,
    anchor: "center",
    containment: "lane",
    allowedLaneTypes: ["parking"],
    kind: "parking-space",
    orientation: "parallel",
    s,
    length: 5.4,
    width: 2,
    repeat: { count, spacing: 7 },
  }
}
