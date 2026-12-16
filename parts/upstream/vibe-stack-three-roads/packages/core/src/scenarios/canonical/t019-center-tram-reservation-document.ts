import {
  addRoadStroke,
  addRoadTemplate,
} from "../../authoring-document/document-commands.ts"
import { createRoadAuthoringDocument } from "../../authoring-document/document-builder.ts"
import type {
  RoadAuthoringDocument,
  RoadTemplate,
} from "../../authoring-document/document.ts"
import { makeLineSegment } from "../../geometry/reference-line.ts"

/** T019: paired tram tracks occupy a protected reservation in the road center. */
export function buildT019CenterTramReservationDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t019-center-tram-reservation",
    name: "T019 center tram reservation",
  })
  document = addRoadTemplate(document, centerTramTemplate())
  return addRoadStroke(document, {
    id: "t019-transit-avenue",
    geometry: [makeLineSegment(0, 0, 0, 0, 240)],
    templateSpans: [{ templateId: "t019-center-tram-template", s: 0 }],
  })
}

function centerTramTemplate(): RoadTemplate {
  return {
    id: "t019-center-tram-template",
    name: "T019 protected center-running tram reservation",
    lanes: [
      {
        role: "westbound-tram",
        side: "left",
        order: 1,
        type: "tram",
        width: 1.65,
        access: ["tram"],
        boundaryMarkings: [
          {
            id: "t019-left-track-center",
            kind: "solid",
            boundary: "inner",
            width: 0.12,
          },
        ],
      },
      {
        role: "left-reservation-separator",
        side: "left",
        order: 2,
        type: "median",
        width: 0.85,
        direction: "both",
        boundaryMarkings: [
          {
            id: "t019-left-reservation-edge",
            kind: "curb",
            boundary: "outer",
            width: 0.15,
          },
        ],
      },
      {
        role: "westbound-traffic",
        side: "left",
        order: 3,
        type: "driving",
        width: 3.25,
        access: ["car", "bus", "emergency"],
        boundaryMarkings: [
          {
            id: "t019-left-road-edge",
            kind: "edge",
            boundary: "outer",
            width: 0.15,
          },
        ],
      },
      {
        role: "eastbound-tram",
        side: "right",
        order: 1,
        type: "tram",
        width: 1.65,
        access: ["tram"],
        boundaryMarkings: [
          {
            id: "t019-right-track-center",
            kind: "solid",
            boundary: "inner",
            width: 0.12,
          },
        ],
      },
      {
        role: "right-reservation-separator",
        side: "right",
        order: 2,
        type: "median",
        width: 0.85,
        direction: "both",
        boundaryMarkings: [
          {
            id: "t019-right-reservation-edge",
            kind: "curb",
            boundary: "outer",
            width: 0.15,
          },
        ],
      },
      {
        role: "eastbound-traffic",
        side: "right",
        order: 3,
        type: "driving",
        width: 3.25,
        access: ["car", "bus", "emergency"],
        boundaryMarkings: [
          {
            id: "t019-right-road-edge",
            kind: "edge",
            boundary: "outer",
            width: 0.15,
          },
        ],
      },
    ],
  }
}
