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

/** T037: motor traffic is one-way while a dedicated cycle lane runs against it. */
export function buildT037ContraflowBikeDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t037-contraflow-bike",
    name: "T037 one-way street with contraflow bike lane",
  })
  document = addRoadTemplate(
    document,
    contraflowTemplate("t037-contraflow-west")
  )
  document = addRoadTemplate(
    document,
    contraflowTemplate("t037-contraflow-east")
  )
  return addRoadStroke(document, {
    id: "t037-one-way-street",
    geometry: [makeLineSegment(0, 0, 0, 0, 100)],
    templateSpans: [
      { templateId: "t037-contraflow-west", s: 0 },
      { templateId: "t037-contraflow-east", s: 50 },
    ],
  })
}

function contraflowTemplate(id: string): RoadTemplate {
  return {
    id,
    lanes: [
      {
        role: "contraflow-cycle",
        side: "left",
        order: 1,
        type: "biking",
        width: 1.8,
        direction: "standard",
        access: ["bicycle"],
        boundaryMarkings: [
          {
            id: `${id}-cycle-divider`,
            kind: "solid",
            boundary: "inner",
            width: 0.15,
            laneChange: "none",
          },
        ],
      },
      sidewalk("left"),
      {
        role: "one-way-motor",
        side: "right",
        order: 1,
        type: "driving",
        width: 3.2,
        direction: "standard",
        access: ["car", "bus", "emergency"],
      },
      {
        role: "parking",
        side: "right",
        order: 2,
        type: "parking",
        width: 2.1,
        access: ["car"],
      },
      sidewalk("right", 3),
    ],
  }
}

function sidewalk(
  side: "left" | "right",
  order = 2
): RoadTemplate["lanes"][number] {
  return {
    role: `${side}-sidewalk`,
    side,
    order,
    type: "sidewalk",
    width: 2.1,
    direction: "both",
    access: ["pedestrian"],
  }
}
