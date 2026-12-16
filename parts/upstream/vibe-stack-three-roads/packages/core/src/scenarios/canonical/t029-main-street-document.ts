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
import { t029MainStreetTemplate } from "./t029-main-street-template.ts"

/** T029: symmetric dense urban arterial cross-section with source-bound parking rows. */
export function buildT029MainStreetDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t029-main-street-tram-parking-sidewalks",
    name: "T029 Main Street with tram, parking, and sidewalks",
  })
  document = addRoadTemplate(document, t029MainStreetTemplate())
  document = addRoadStroke(document, {
    id: "t029-main-street",
    geometry: [makeLineSegment(0, 0, 0, 0, 160)],
    templateSpans: [{ templateId: "t029-dense-main-street-profile", s: 0 }],
  })
  for (const row of parkingRows()) document = addLaneObjectIntent(document, row)
  return document
}

function parkingRows(): LaneObjectIntent[] {
  return [
    parkingRow("t029-left-parking-row", "left-parking"),
    parkingRow("t029-right-parking-row", "right-parking"),
  ]
}

function parkingRow(id: string, laneRole: string): LaneObjectIntent {
  return {
    id,
    roadId: "t029-main-street",
    laneRole,
    anchor: "center",
    containment: "lane",
    allowedLaneTypes: ["parking"],
    kind: "parking-space",
    orientation: "parallel",
    s: 12,
    length: 5.4,
    width: 2,
    repeat: { count: 19, spacing: 7 },
  }
}
