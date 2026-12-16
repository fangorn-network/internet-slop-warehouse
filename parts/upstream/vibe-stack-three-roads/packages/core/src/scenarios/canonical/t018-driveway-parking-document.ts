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

export const T018_DRIVEWAY_CLEAR_ZONES = [
  { id: "t018-driveway-west", center: 60, length: 12 },
  { id: "t018-driveway-east", center: 122, length: 14 },
] as const

/** T018: parking is authored as separate object runs with hard gaps at both driveways. */
export function buildT018DrivewayParkingDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t018-parking-bays-interrupted-by-driveways",
    name: "T018 parking bays interrupted by driveways",
  })
  document = addRoadTemplate(document, parkingStreetTemplate())
  document = addRoadStroke(document, {
    id: "t018-parking-street",
    geometry: [makeLineSegment(0, 0, 0, 0, 180)],
    templateSpans: [{ templateId: "t018-parking-street-template", s: 0 }],
  })
  for (const object of parkingRuns())
    document = addLaneObjectIntent(document, object)
  for (const driveway of T018_DRIVEWAY_CLEAR_ZONES) {
    document = addLaneObjectIntent(document, {
      id: driveway.id,
      roadId: "t018-parking-street",
      laneRole: "parking-lane",
      anchor: "center",
      containment: "lane",
      allowedLaneTypes: ["parking"],
      kind: "driveway",
      s: driveway.center,
      length: driveway.length,
      width: 2.3,
    })
  }
  return document
}

function parkingRuns(): LaneObjectIntent[] {
  return [
    parkingRun("t018-parking-before-west-driveway", 10, 7),
    parkingRun("t018-parking-between-driveways", 70, 7),
    parkingRun("t018-parking-after-east-driveway", 133, 7),
  ]
}

function parkingRun(id: string, s: number, count: number): LaneObjectIntent {
  return {
    id,
    roadId: "t018-parking-street",
    laneRole: "parking-lane",
    anchor: "center",
    containment: "lane",
    allowedLaneTypes: ["parking"],
    kind: "parking-space",
    orientation: "parallel",
    s,
    length: 5.5,
    width: 2.2,
    repeat: { count, spacing: 6.5 },
  }
}

function parkingStreetTemplate(): RoadTemplate {
  return {
    id: "t018-parking-street-template",
    lanes: [
      {
        role: "westbound",
        side: "left",
        order: 1,
        type: "driving",
        width: 3.2,
      },
      {
        role: "left-sidewalk",
        side: "left",
        order: 2,
        type: "sidewalk",
        width: 2.2,
      },
      {
        role: "eastbound",
        side: "right",
        order: 1,
        type: "driving",
        width: 3.2,
      },
      {
        role: "parking-lane",
        side: "right",
        order: 2,
        type: "parking",
        width: 2.5,
      },
      {
        role: "right-sidewalk",
        side: "right",
        order: 3,
        type: "sidewalk",
        width: 2.2,
      },
    ],
  }
}
