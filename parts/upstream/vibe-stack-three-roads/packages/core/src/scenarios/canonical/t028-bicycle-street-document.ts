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

/** T028: bicycle-priority lanes permit local motor traffic without becoming driving lanes. */
export function buildT028BicycleStreetDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t028-bicycle-street-car-access",
    name: "T028 Bicycle Street with car access",
  })
  document = addRoadTemplate(document, bicycleStreetTemplate())
  document = addRoadStroke(document, {
    id: "t028-bicycle-street",
    geometry: [makeLineSegment(0, 0, 0, 0, 120)],
    templateSpans: [{ templateId: "t028-bicycle-priority-profile", s: 0 }],
  })
  for (const sign of accessSigns())
    document = addLaneObjectIntent(document, sign)
  return document
}

function bicycleStreetTemplate(): RoadTemplate {
  return {
    id: "t028-bicycle-priority-profile",
    name: "Bicycle street with permitted local cars",
    designLimits: { designSpeedKph: 30 },
    lanes: [
      bicyclePriorityLane("westbound-bicycle-priority", "left"),
      curbLane("left-curb-ramp", "left"),
      sidewalkLane("left-sidewalk", "left"),
      bicyclePriorityLane("eastbound-bicycle-priority", "right"),
      curbLane("right-curb-ramp", "right"),
      sidewalkLane("right-sidewalk", "right"),
    ],
  }
}

function bicyclePriorityLane(
  role: string,
  side: "left" | "right"
): RoadTemplate["lanes"][number] {
  return {
    role,
    side,
    order: 1,
    type: "biking",
    width: 2.4,
    access: ["bicycle", "car", "emergency"],
    priorityParticipants: ["bicycle"],
    boundaryMarkings: [
      { id: `${role}-center`, kind: "broken", boundary: "inner", width: 0.1 },
    ],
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
    width: 2.1,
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

function accessSigns(): LaneObjectIntent[] {
  return [
    sign("t028-bicycle-street-sign", 8),
    sign("t028-local-cars-permitted-sign", 11),
  ]
}

function sign(id: string, s: number): LaneObjectIntent {
  return {
    id,
    roadId: "t028-bicycle-street",
    laneRole: "left-sidewalk",
    anchor: "inner",
    inset: 0.4,
    containment: "lane",
    allowedLaneTypes: ["sidewalk"],
    kind: "traffic-sign",
    s,
    width: 0.5,
    height: 2.2,
  }
}
