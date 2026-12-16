import {
  addJunctionIntent,
  addLaneMarkingIntent,
  addRoadStroke,
  addRoadTemplate,
} from "../../authoring-document/document-commands.ts"
import { createRoadAuthoringDocument } from "../../authoring-document/document-builder.ts"
import { createDirectLaneForkIntent } from "../../authoring-document/direct-lane-fork-builder.ts"
import { createLaneMappedJunctionIntent } from "../../authoring-document/lane-mapped-junction-builder.ts"
import type {
  RoadAuthoringDocument,
  RoadTemplate,
} from "../../authoring-document/document.ts"
import { solveConnectorCurve } from "../../geometry/connector-curve.ts"
import { makeLineSegment } from "../../geometry/reference-line.ts"

export const T014_SLIP_LANE = {
  splitX: -30,
  junctionWestX: -5,
  junctionSouthY: -5,
  mergeY: -30,
  laneWidth: 3.5,
} as const

/** T014: the outer approach lane becomes a separate right-turn road before the junction. */
export function buildT014SlipLaneDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: "canonical-t014-right-turn-slip-lane",
    name: "T014 right-turn slip lane peeling before junction",
  })
  document = addRoadTemplate(
    document,
    twoLaneTemplate("t014-approach", "through-lane", "slip-lane")
  )
  document = addRoadTemplate(
    document,
    twoLaneTemplate("t014-receiving", "junction-lane", "slip-lane")
  )
  document = addRoadTemplate(document, singleLaneTemplate())
  for (const stroke of roadStrokes()) document = addRoadStroke(document, stroke)

  document = addJunctionIntent(
    document,
    createDirectLaneForkIntent({
      id: "t014-slip-split",
      name: "T014 pre-junction slip split",
      kind: "split",
      trunkRoadId: "t014-west-approach",
      requiredContinuity: "g1",
      branches: [
        {
          roadId: "t014-west-junction-leg",
          roleMappings: [{ trunkRole: "through-lane", branchRole: "lane" }],
        },
        {
          roadId: "t014-slip-road",
          roleMappings: [{ trunkRole: "slip-lane", branchRole: "lane" }],
        },
      ],
    })
  )
  document = addJunctionIntent(
    document,
    createLaneMappedJunctionIntent({
      id: "t014-main-junction",
      name: "T014 junction bypassed by slip movement",
      approaches: [
        { key: "west", roadId: "t014-west-junction-leg", contactPoint: "end" },
        { key: "north", roadId: "t014-north-in", contactPoint: "end" },
        { key: "east", roadId: "t014-east-out", contactPoint: "start" },
        {
          key: "south",
          roadId: "t014-south-junction-leg",
          contactPoint: "start",
        },
      ],
      movements: [
        {
          id: "t014-west-through",
          fromApproachKey: "west",
          fromLaneRole: "lane",
          toApproachKey: "east",
          toLaneRole: "lane",
        },
        {
          id: "t014-north-through",
          fromApproachKey: "north",
          fromLaneRole: "lane",
          toApproachKey: "south",
          toLaneRole: "lane",
        },
        {
          id: "t014-north-left",
          fromApproachKey: "north",
          fromLaneRole: "lane",
          toApproachKey: "east",
          toLaneRole: "lane",
        },
      ],
      control: {
        kind: "priority",
        priorityPortIds: ["west"],
        minorControl: "yield",
      },
    })
  )
  document = addJunctionIntent(
    document,
    createDirectLaneForkIntent({
      id: "t014-slip-merge",
      name: "T014 downstream slip merge",
      kind: "merge",
      trunkRoadId: "t014-south-out",
      requiredContinuity: "g1",
      branches: [
        {
          roadId: "t014-south-junction-leg",
          roleMappings: [{ trunkRole: "junction-lane", branchRole: "lane" }],
        },
        {
          roadId: "t014-slip-road",
          roleMappings: [{ trunkRole: "slip-lane", branchRole: "lane" }],
        },
      ],
    })
  )
  for (const marking of [
    { id: "t014-upstream-through-arrow", roadId: "t014-west-approach", laneRole: "through-lane", kind: "arrow" as const, arrow: "straight" as const, s: 58 },
    { id: "t014-upstream-slip-arrow", roadId: "t014-west-approach", laneRole: "slip-lane", kind: "arrow" as const, arrow: "right" as const, s: 58 },
    { id: "t014-north-lane-arrow", roadId: "t014-north-in", laneRole: "lane", kind: "arrow" as const, arrow: "straight-left" as const, s: 16 },
  ]) document = addLaneMarkingIntent(document, marking)
  return document
}

function roadStrokes(): RoadAuthoringDocument["strokes"] {
  const width = T014_SLIP_LANE.laneWidth
  const slip = solveConnectorCurve(
    { x: T014_SLIP_LANE.splitX, y: -width, heading: 0, curvature: 0 },
    {
      x: -width,
      y: T014_SLIP_LANE.mergeY,
      heading: -Math.PI / 2,
      curvature: 0,
    },
    { minRadius: 8 }
  )
  return [
    stroke(
      "t014-west-approach",
      [makeLineSegment(0, -100, 0, 0, 70)],
      "t014-approach"
    ),
    stroke(
      "t014-west-junction-leg",
      [makeLineSegment(0, -30, 0, 0, 25)],
      "t014-single-lane"
    ),
    stroke("t014-slip-road", [slip.segment], "t014-single-lane"),
    stroke(
      "t014-north-in",
      [makeLineSegment(0, 0, 30, -Math.PI / 2, 25)],
      "t014-single-lane"
    ),
    stroke(
      "t014-east-out",
      [makeLineSegment(0, 5, 0, 0, 60)],
      "t014-single-lane"
    ),
    stroke(
      "t014-south-junction-leg",
      [makeLineSegment(0, 0, -5, -Math.PI / 2, 25)],
      "t014-single-lane"
    ),
    stroke(
      "t014-south-out",
      [makeLineSegment(0, 0, -30, -Math.PI / 2, 70)],
      "t014-receiving"
    ),
  ]
}

function stroke(
  id: string,
  geometry: RoadAuthoringDocument["strokes"][number]["geometry"],
  templateId: string
): RoadAuthoringDocument["strokes"][number] {
  return { id, geometry, templateSpans: [{ templateId, s: 0 }] }
}

function singleLaneTemplate(): RoadTemplate {
  return {
    id: "t014-single-lane",
    lanes: [
      {
        role: "lane",
        side: "right",
        order: 1,
        type: "driving",
        width: T014_SLIP_LANE.laneWidth,
        boundaryMarkings: [
          {
            id: "t014-single-inner-edge",
            kind: "edge",
            boundary: "inner",
            width: 0.15,
          },
          {
            id: "t014-single-outer-edge",
            kind: "edge",
            boundary: "outer",
            width: 0.15,
          },
        ],
      },
    ],
  }
}

function twoLaneTemplate(
  id: string,
  innerRole: string,
  outerRole: string
): RoadTemplate {
  return {
    id,
    lanes: [
      {
        role: innerRole,
        side: "right",
        order: 1,
        type: "driving",
        width: T014_SLIP_LANE.laneWidth,
        boundaryMarkings: [
          {
            id: `${id}-inner-edge`,
            kind: "edge",
            boundary: "inner",
            width: 0.15,
          },
          {
            id: `${id}-divider`,
            kind: "broken",
            boundary: "outer",
            width: 0.12,
          },
        ],
      },
      {
        role: outerRole,
        side: "right",
        order: 2,
        type: "driving",
        width: T014_SLIP_LANE.laneWidth,
        boundaryMarkings: [
          {
            id: `${id}-outer-edge`,
            kind: "edge",
            boundary: "outer",
            width: 0.15,
          },
        ],
      },
    ],
  }
}
