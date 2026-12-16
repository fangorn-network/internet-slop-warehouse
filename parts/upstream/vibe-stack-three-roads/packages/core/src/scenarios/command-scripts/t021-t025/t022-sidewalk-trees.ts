import {
  makeLineSegment,
  type RoadCommand,
  type RoadTemplate,
} from "../../../index.ts"
import { replayRoadScript } from "./script-support.ts"
import { curbLane, drivingLane, sidewalkLane } from "./template-lanes.ts"

export const T022_TREE_ZONE_START = 36
export const T022_TREE_ZONE_END = 70
export const T022_WIDTH_TRANSITION = 8

const standardTemplate = sidewalkTemplate("t022-standard-sidewalk", 0.8, 2.4)
const constrainedTemplate = sidewalkTemplate("t022-tree-constrained-sidewalk", 1.7, 1.5)

export const t022Commands: readonly RoadCommand[] = [
  {
    type: "draw",
    stroke: {
      id: "t022-urban-street",
      geometry: [makeLineSegment(0, 0, 0, 0, 120)],
      templateSpans: [{ templateId: standardTemplate.id, s: 0 }],
    },
  },
  stationPreset(constrainedTemplate.id, T022_TREE_ZONE_START),
  stationPreset(standardTemplate.id, T022_TREE_ZONE_END),
  {
    type: "add-object",
    object: {
      id: "t022-street-tree-row",
      roadId: "t022-urban-street",
      laneRole: "north-tree-furnishing",
      kind: "custom",
      s: 47,
      length: 1.2,
      width: 1.2,
      height: 4,
      repeat: { count: 3, spacing: 8 },
      anchor: "center",
      containment: "lane",
      allowedLaneTypes: ["border"],
    },
  },
]

export function replayT022() {
  return replayRoadScript(
    "canonical-t022-sidewalk-width-around-trees",
    "T022 sidewalk width varies around trees",
    [standardTemplate, constrainedTemplate],
    t022Commands
  )
}
export const t022Templates = [standardTemplate, constrainedTemplate]

function stationPreset(templateId: string, s: number): RoadCommand {
  return {
    type: "set-preset",
    strokeId: "t022-urban-street",
    templateId,
    s,
    transitionLength: T022_WIDTH_TRANSITION,
  }
}

function sidewalkTemplate(
  id: string,
  furnishingWidth: number,
  clearWidth: number
): RoadTemplate {
  const westbound = drivingLane("westbound-through", "left", 1, 3)
  westbound.boundaryMarkings = [
    { id: `${id}-center`, kind: "broken", boundary: "inner", width: 0.12 },
  ]
  return {
    id,
    name: id === standardTemplateId() ? "Standard urban sidewalk" : "Sidewalk constrained by tree pits",
    lanes: [
      westbound,
      curbLane("north-curb-ramp", "left", 2),
      {
        role: "north-tree-furnishing",
        side: "left",
        order: 3,
        type: "border",
        width: furnishingWidth,
        level: true,
        heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
        access: [],
      },
      sidewalkLane("north-pedestrian-clear-path", "left", 4, clearWidth),
      drivingLane("eastbound-through", "right", 1, 3),
      curbLane("south-curb-ramp", "right", 2),
      sidewalkLane("south-sidewalk", "right", 3),
    ],
  }
}

function standardTemplateId() {
  return "t022-standard-sidewalk"
}
