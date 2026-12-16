import {
  addLaneMarkingIntent,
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

export const T040_PLAZA_START = 40
export const T040_PLAZA_END = 76
export const T040_TRANSITION_LENGTH = 8

/** T040: an ordinary street becomes a pedestrian-priority access-only shared plaza. */
export function buildT040PedestrianPlazaDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t040-pedestrian-plaza",
    name: "T040 access-only pedestrian plaza shared surface",
  })
  document = addRoadTemplate(document, ordinaryStreetTemplate())
  document = addRoadTemplate(document, plazaTemplate())
  document = addRoadStroke(document, {
    id: "t040-plaza-street",
    geometry: [makeLineSegment(0, 0, 0, 0, 120)],
    templateSpans: [
      { templateId: "t040-ordinary-street", s: 0 },
      {
        templateId: "t040-shared-plaza",
        s: T040_PLAZA_START,
        transitionLength: T040_TRANSITION_LENGTH,
      },
      {
        templateId: "t040-ordinary-street",
        s: T040_PLAZA_END,
        transitionLength: T040_TRANSITION_LENGTH,
      },
    ],
  })
  document = addLaneMarkingIntent(document, {
    id: "t040-plaza-entry-crossing",
    roadId: "t040-plaza-street",
    laneRoles: ["left-corridor", "right-corridor"],
    kind: "crosswalk",
    sStart: T040_PLAZA_START + 3,
    sEnd: T040_PLAZA_START + 6,
  })
  for (const side of ["left", "right"] as const) {
    document = addLaneObjectIntent(document, {
      id: `t040-${side}-access-bollard`,
      roadId: "t040-plaza-street",
      laneRole: `${side}-corridor`,
      anchor: "center",
      containment: "lane",
      allowedLaneTypes: ["shared"],
      kind: "bollard",
      s: T040_PLAZA_START + T040_TRANSITION_LENGTH + 2,
      length: 0.25,
      width: 0.25,
      height: 0.8,
      passableBy: ["pedestrian", "bicycle", "emergency"],
    })
  }
  return document
}

function ordinaryStreetTemplate(): RoadTemplate {
  return {
    id: "t040-ordinary-street",
    lanes: [
      ordinaryLane("left"),
      sidewalk("left"),
      ordinaryLane("right"),
      sidewalk("right"),
    ],
  }
}

function plazaTemplate(): RoadTemplate {
  return {
    id: "t040-shared-plaza",
    lanes: [sharedLane("left"), sharedLane("right")],
  }
}

function ordinaryLane(side: "left" | "right"): RoadTemplate["lanes"][number] {
  return {
    role: `${side}-corridor`,
    side,
    order: 1,
    type: "driving",
    width: 3.2,
    access: ["car", "bus", "bicycle", "emergency"],
  }
}

function sharedLane(side: "left" | "right"): RoadTemplate["lanes"][number] {
  return {
    role: `${side}-corridor`,
    side,
    order: 1,
    type: "shared",
    width: 5.2,
    direction: "both",
    level: true,
    access: ["pedestrian", "bicycle", "emergency"],
  }
}

function sidewalk(side: "left" | "right"): RoadTemplate["lanes"][number] {
  return {
    role: `${side}-sidewalk`,
    side,
    order: 2,
    type: "sidewalk",
    width: 2,
    direction: "both",
    level: true,
    access: ["pedestrian"],
  }
}
