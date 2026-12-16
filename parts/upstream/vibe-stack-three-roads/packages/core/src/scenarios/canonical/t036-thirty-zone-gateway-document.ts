import {
  addLaneObjectIntent,
  addRoadStroke,
  addRoadTemplate,
  addTrafficRegulationIntent,
} from "../../authoring-document/document-commands.ts"
import { createRoadAuthoringDocument } from "../../authoring-document/document-builder.ts"
import type {
  RoadAuthoringDocument,
  RoadTemplate,
} from "../../authoring-document/document.ts"
import { makeLineSegment } from "../../geometry/reference-line.ts"

export const T036_GATEWAY_START = 42
export const T036_GATEWAY_END = 70
export const T036_TRANSITION_LENGTH = 8
export const T036_ISLAND_HEIGHT = 0.15

/** T036: a raised central island narrows both traffic lanes at a 30-zone gateway. */
export function buildT036ThirtyZoneGatewayDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t036-thirty-zone-gateway",
    name: "T036 30-zone gateway narrowing island",
  })
  document = addRoadTemplate(
    document,
    gatewayTemplate("t036-open-approach", false)
  )
  document = addRoadTemplate(
    document,
    gatewayTemplate("t036-narrowed-gateway", true)
  )
  document = addRoadStroke(document, {
    id: "t036-zone-street",
    geometry: [makeLineSegment(0, 0, 0, 0, 120)],
    templateSpans: [
      { templateId: "t036-open-approach", s: 0 },
      {
        templateId: "t036-narrowed-gateway",
        s: T036_GATEWAY_START,
        transitionLength: T036_TRANSITION_LENGTH,
      },
      {
        templateId: "t036-open-approach",
        s: T036_GATEWAY_END,
        transitionLength: T036_TRANSITION_LENGTH,
      },
    ],
  })
  document = addTrafficRegulationIntent(document, {
    id: "t036-zone-30-limit",
    kind: "maximum-speed",
    roadId: "t036-zone-street",
    laneRoles: ["left-traffic", "right-traffic"],
    sStart: T036_GATEWAY_START + T036_TRANSITION_LENGTH,
    sEnd: 120,
    maximumKph: 30,
  })
  for (const side of ["left", "right"] as const) {
    document = addLaneObjectIntent(document, {
      id: `t036-zone-30-sign-${side}`,
      roadId: "t036-zone-street",
      laneRole: `${side}-sidewalk`,
      anchor: "inner",
      inset: 0.65,
      containment: "lane",
      allowedLaneTypes: ["sidewalk"],
      kind: "traffic-sign",
      regulationIds: ["t036-zone-30-limit"],
      s: T036_GATEWAY_START + T036_TRANSITION_LENGTH + 3,
      length: 0.25,
      width: 0.65,
      height: 2.2,
    })
  }
  return document
}

function gatewayTemplate(id: string, narrowed: boolean): RoadTemplate {
  const medianWidth = narrowed ? 0.6 : 0.1
  const trafficWidth = narrowed ? 2.75 : 3.25
  return {
    id,
    lanes: [
      medianHalf("left", medianWidth, narrowed),
      islandCurbRamp("left", narrowed),
      trafficLane("left", 3, trafficWidth),
      sidewalk("left", 4),
      medianHalf("right", medianWidth, narrowed),
      islandCurbRamp("right", narrowed),
      trafficLane("right", 3, trafficWidth),
      sidewalk("right", 4),
    ],
  }
}

function islandCurbRamp(
  side: "left" | "right",
  raised: boolean
): RoadTemplate["lanes"][number] {
  return {
    role: `${side}-island-curb-ramp`,
    side,
    order: 2,
    type: "border",
    width: 0.2,
    access: [],
    heights: raised
      ? [{ sOffset: 0, inner: T036_ISLAND_HEIGHT, outer: 0 }]
      : undefined,
  }
}

function medianHalf(
  side: "left" | "right",
  width: number,
  raised: boolean
): RoadTemplate["lanes"][number] {
  return {
    role: `${side}-gateway-island-half`,
    side,
    order: 1,
    type: "median",
    width,
    access: [],
    heights: raised
      ? [{ sOffset: 0, inner: T036_ISLAND_HEIGHT, outer: T036_ISLAND_HEIGHT }]
      : undefined,
    boundaryMarkings: [
      {
        id: `t036-${side}-island-curb`,
        kind: "curb",
        boundary: "outer",
        width: 0.15,
        laneChange: "none",
      },
    ],
  }
}

function trafficLane(
  side: "left" | "right",
  order: number,
  width: number
): RoadTemplate["lanes"][number] {
  return {
    role: `${side}-traffic`,
    side,
    order,
    type: "driving",
    width,
    access: ["car", "bus", "bicycle", "emergency"],
  }
}

function sidewalk(
  side: "left" | "right",
  order: number
): RoadTemplate["lanes"][number] {
  return {
    role: `${side}-sidewalk`,
    side,
    order,
    type: "sidewalk",
    width: 2.2,
    direction: "both",
    level: true,
    access: ["pedestrian"],
  }
}
