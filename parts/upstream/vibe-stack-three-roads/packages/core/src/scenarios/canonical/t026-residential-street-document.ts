import {
  addJunctionIntent,
  addRoadStroke,
  addRoadTemplate,
} from "../../authoring-document/document-commands.ts"
import { createRoadAuthoringDocument } from "../../authoring-document/document-builder.ts"
import { createSingleLaneFourArmJunctionIntent } from "../../authoring-document/junction-intent-builders.ts"
import type {
  RoadAuthoringDocument,
  RoadTemplate,
} from "../../authoring-document/document.ts"
import { makeLineSegment } from "../../geometry/reference-line.ts"

/** T026: four equal residential approaches meet under statutory right-before-left control. */
export function buildT026ResidentialStreetRechtsVorLinksDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t026-residential-street-right-before-left",
    name: "T026 Residential Street with Right-before-left cross streets",
  })
  document = addRoadTemplate(document, residentialStreetTemplate())
  for (const stroke of approachStrokes())
    document = addRoadStroke(document, stroke)
  return addJunctionIntent(
    document,
    createSingleLaneFourArmJunctionIntent({
      id: "t026-right-before-left-crossing",
      name: "T026 equal-priority residential crossing",
      approaches: [
        approach("west", "t026-west", "end", "forward", "reverse"),
        approach("east", "t026-east", "start", "reverse", "forward"),
        approach("south", "t026-south", "end", "forward", "reverse"),
        approach("north", "t026-north", "start", "reverse", "forward"),
      ],
    })
  )
}

function residentialStreetTemplate(): RoadTemplate {
  return {
    id: "t026-residential-street-approach",
    name: "Narrow two-way Residential Street",
    designLimits: { designSpeedKph: 30, minimumHorizontalRadius: 4 },
    lanes: [
      trafficLane("reverse", "left"),
      curbLane("left-curb-ramp", "left"),
      sidewalkLane("left-sidewalk", "left"),
      trafficLane("forward", "right"),
      curbLane("right-curb-ramp", "right"),
      sidewalkLane("right-sidewalk", "right"),
    ],
  }
}

function trafficLane(
  role: string,
  side: "left" | "right"
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order: 1,
    type: "driving",
    width: 2.65,
    access: ["car", "bicycle", "emergency"],
  }
}

function sidewalkLane(
  role: string,
  side: "left" | "right"
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order: 3,
    type: "sidewalk",
    width: 1.7,
    level: true,
    heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
    access: ["pedestrian"],
  }
}

function curbLane(
  role: string,
  side: "left" | "right"
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order: 2,
    type: "border",
    width: 0.2,
    heights: [{ sOffset: 0, inner: 0, outer: 0.12 }],
    access: [],
    boundaryMarkings: [
      { id: `${role}-face`, kind: "curb", boundary: "outer", width: 0.14 },
    ],
  }
}

function approachStrokes(): RoadAuthoringDocument["strokes"] {
  return [
    stroke("t026-west", -80, 0, 0, 70),
    stroke("t026-east", 10, 0, 0, 70),
    stroke("t026-south", 0, -80, Math.PI / 2, 70),
    stroke("t026-north", 0, 10, Math.PI / 2, 70),
  ]
}

function stroke(
  id: string,
  x: number,
  y: number,
  heading: number,
  length: number
) {
  return {
    id,
    geometry: [makeLineSegment(0, x, y, heading, length)],
    templateSpans: [{ templateId: "t026-residential-street-approach", s: 0 }],
  }
}

function approach(
  key: string,
  roadId: string,
  contactPoint: "start" | "end",
  inboundLaneRole: string,
  outboundLaneRole: string
) {
  return { key, roadId, contactPoint, inboundLaneRole, outboundLaneRole }
}
