import {
  addJunctionIntent,
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
} from "../../authoring-document/document-commands.ts"
import { createRoadAuthoringDocument } from "../../authoring-document/document-builder.ts"
import type {
  RoadAuthoringDocument,
  RoadTemplate,
} from "../../authoring-document/document.ts"
import { solveConnectorCurve } from "../../geometry/connector-curve.ts"
import { makeLineSegment } from "../../geometry/reference-line.ts"

export const T039_VIRTUAL_START = 60
export const T039_VIRTUAL_END = 64

/** T039: a destination-only alley meets an uninterrupted arterial through a dropped curb. */
export function buildT039ServiceAlleyDocument(): RoadAuthoringDocument {
  const alleyContact = solveConnectorCurve(
    { x: 30, y: -22, heading: 0.35, curvature: 0 },
    { x: T039_VIRTUAL_START, y: 0, heading: 0, curvature: 0 },
    { minRadius: 8 }
  )
  let document = createRoadAuthoringDocument({
    id: "canonical-t039-service-alley-dropped-curb",
    name: "T039 service alley via dropped-curb virtual junction",
  })
  document = addRoadTemplate(document, arterialTemplate())
  document = addRoadTemplate(document, serviceAlleyTemplate())
  document = addRoadStroke(document, {
    id: "t039-arterial",
    geometry: [makeLineSegment(0, 0, 0, 0, 120)],
    templateSpans: [{ templateId: "t039-arterial-template", s: 0 }],
  })
  document = addRoadStroke(document, {
    id: "t039-service-alley",
    routing: {
      throughTraffic: "destination-only",
      destinationZoneId: "t039-service-access-zone",
    },
    geometry: [alleyContact.segment],
    templateSpans: [{ templateId: "t039-service-alley-template", s: 0 }],
  })
  document = addJunctionIntent(document, droppedCurbJunction())
  return addLaneObjectIntent(document, {
    id: "t039-dropped-curb-apron",
    roadId: "t039-service-alley",
    laneRole: "service-access",
    anchor: "center",
    containment: "lane",
    allowedLaneTypes: ["shared"],
    kind: "driveway",
    s: alleyContact.length - 2,
    length: 4,
    width: 3.2,
  })
}

function droppedCurbJunction(): RoadAuthoringDocument["junctions"][number] {
  return {
    id: "t039-dropped-curb-virtual-access",
    name: "Dropped-curb service access",
    kind: "virtual",
    virtualRange: {
      mainRoadId: "t039-arterial",
      sStart: T039_VIRTUAL_START,
      sEnd: T039_VIRTUAL_END,
      orientation: "both",
    },
    ports: [
      {
        id: "arterial-contact",
        roadId: "t039-arterial",
        contactPoint: "end",
        s: T039_VIRTUAL_START,
      },
      {
        id: "alley-contact",
        roadId: "t039-service-alley",
        contactPoint: "end",
      },
    ],
    maneuvers: [
      {
        id: "alley-to-eastbound",
        fromRoadId: "t039-service-alley",
        fromPortId: "alley-contact",
        fromLaneRole: "service-access",
        toRoadId: "t039-arterial",
        toPortId: "arterial-contact",
        toLaneRole: "eastbound",
      },
      {
        id: "eastbound-to-alley",
        fromRoadId: "t039-arterial",
        fromPortId: "arterial-contact",
        fromLaneRole: "eastbound",
        toRoadId: "t039-service-alley",
        toPortId: "alley-contact",
        toLaneRole: "service-access",
      },
    ],
    trafficStreams: [
      {
        id: "arterial-merge-through",
        roadId: "t039-arterial",
        portId: "arterial-contact",
        laneRole: "eastbound",
        movement: "through",
        contactGroupId: "alley-merge",
      },
      {
        id: "alley-entering",
        roadId: "t039-service-alley",
        portId: "alley-contact",
        laneRole: "service-access",
        movement: "entering",
        contactGroupId: "alley-merge",
      },
    ],
    control: {
      kind: "priority",
      priorityPortIds: ["arterial-contact"],
      minorControl: "yield",
    },
  }
}

function arterialTemplate(): RoadTemplate {
  return {
    id: "t039-arterial-template",
    lanes: [
      trafficLane("westbound", "left"),
      sidewalk("left"),
      trafficLane("eastbound", "right"),
      sidewalk("right"),
    ],
  }
}

function serviceAlleyTemplate(): RoadTemplate {
  return {
    id: "t039-service-alley-template",
    lanes: [
      {
        role: "service-access",
        side: "right",
        order: 1,
        type: "shared",
        width: 3.25,
        direction: "both",
        access: ["car", "bicycle", "emergency"],
      },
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
    width: 3.25,
    access: ["car", "bus", "bicycle", "emergency"],
  }
}

function sidewalk(side: "left" | "right"): RoadTemplate["lanes"][number] {
  return {
    role: `${side}-sidewalk`,
    side,
    order: 2,
    type: "sidewalk",
    width: 2.25,
    direction: "both",
    access: ["pedestrian"],
  }
}
