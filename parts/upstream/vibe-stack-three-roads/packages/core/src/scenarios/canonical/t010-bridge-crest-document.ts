import {
  addRoadStroke,
  addRoadStructureIntent,
  addRoadTemplate,
} from "../../authoring-document/document-commands.ts"
import { createRoadAuthoringDocument } from "../../authoring-document/document-builder.ts"
import type {
  RoadAuthoringDocument,
  RoadTemplate,
} from "../../authoring-document/document.ts"
import { makeCubicElevationTransition } from "../../geometry/elevation-profile.ts"
import { makeLineSegment } from "../../geometry/reference-line.ts"

export const T010_BRIDGE_CREST = {
  roadLength: 200,
  crestStart: 80,
  crestEnd: 120,
  crestStation: 100,
  approachGrade: 0.06,
  springElevation: 4.8,
  crestElevation: 5.4,
  bridgeStart: 70,
  bridgeEnd: 130,
} as const

/** T010: one continuous vertical alignment rises onto a bridge, crests, and descends. */
export function buildT010BridgeCrestDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t010-bridge-ramp-vertical-crest",
    name: "T010 bridge ramp vertical crest",
  })
  document = addRoadTemplate(document, bridgeTemplate())
  document = addRoadStroke(document, {
    id: "t010-bridge-road",
    name: "T010 continuous bridge vertical alignment",
    geometry: [makeLineSegment(0, 0, 0, 0, T010_BRIDGE_CREST.roadLength)],
    templateSpans: [{ templateId: "t010-bridge-template", s: 0 }],
    elevation: [
      { s: 0, a: 0, b: T010_BRIDGE_CREST.approachGrade, c: 0, d: 0 },
      makeCubicElevationTransition({
        s: T010_BRIDGE_CREST.crestStart,
        length: T010_BRIDGE_CREST.crestEnd - T010_BRIDGE_CREST.crestStart,
        startElevation: T010_BRIDGE_CREST.springElevation,
        endElevation: T010_BRIDGE_CREST.springElevation,
        startGrade: T010_BRIDGE_CREST.approachGrade,
        endGrade: -T010_BRIDGE_CREST.approachGrade,
      }),
      {
        s: T010_BRIDGE_CREST.crestEnd,
        a: T010_BRIDGE_CREST.springElevation,
        b: -T010_BRIDGE_CREST.approachGrade,
        c: 0,
        d: 0,
      },
    ],
  })
  return addRoadStructureIntent(document, {
    id: "t010-bridge-deck",
    name: "T010 bridge deck across vertical crest",
    roadId: "t010-bridge-road",
    kind: "bridge",
    sStart: T010_BRIDGE_CREST.bridgeStart,
    sEnd: T010_BRIDGE_CREST.bridgeEnd,
    deckTMin: -4.8,
    deckTMax: 4.8,
    structuralThickness: 0.9,
    minimumLateralClearance: 0.8,
  })
}

function bridgeTemplate(): RoadTemplate {
  return {
    id: "t010-bridge-template",
    name: "T010 two-way bridge deck",
    designLimits: { designSpeedKph: 70, maximumGrade: 0.07 },
    lanes: [
      {
        role: "westbound",
        side: "left",
        order: 1,
        type: "driving",
        width: 3.25,
        boundaryMarkings: [
          {
            id: "t010-west-center",
            kind: "solid",
            boundary: "inner",
            width: 0.12,
          },
        ],
      },
      {
        role: "left-shoulder",
        side: "left",
        order: 2,
        type: "shoulder",
        width: 0.75,
        boundaryMarkings: [
          {
            id: "t010-left-edge",
            kind: "edge",
            boundary: "outer",
            width: 0.15,
          },
        ],
      },
      {
        role: "eastbound",
        side: "right",
        order: 1,
        type: "driving",
        width: 3.25,
        boundaryMarkings: [
          {
            id: "t010-east-center",
            kind: "solid",
            boundary: "inner",
            width: 0.12,
          },
        ],
      },
      {
        role: "right-shoulder",
        side: "right",
        order: 2,
        type: "shoulder",
        width: 0.75,
        boundaryMarkings: [
          {
            id: "t010-right-edge",
            kind: "edge",
            boundary: "outer",
            width: 0.15,
          },
        ],
      },
    ],
  }
}
