import type { RoadCommand, RoadPreset } from "../../../index.ts"
import type { CanonicalRoadCommandScript } from "../command-script-types.ts"
import { replayCommandScript } from "./script-support.ts"

const roadId = "t034-urban-collector"
export const t034Preset: RoadPreset = {
  id: "t034-curbside-stop-preset",
  name: "Urban curbside bus stop",
  family: "urban-street",
  template: {
    id: "t034-curbside-stop-street",
    lanes: [
      {
        role: "westbound-through",
        side: "left",
        order: 1,
        type: "driving",
        width: 3.25,
        access: ["car", "bus", "bicycle", "emergency"],
        boundaryMarkings: [
          {
            id: "t034-centerline",
            kind: "broken",
            boundary: "inner",
            width: 0.12,
          },
        ],
      },
      {
        role: "north-sidewalk",
        side: "left",
        order: 2,
        type: "sidewalk",
        width: 2.4,
        access: ["pedestrian"],
      },
      {
        role: "eastbound-through",
        side: "right",
        order: 1,
        type: "driving",
        width: 3.25,
        access: ["car", "bus", "bicycle", "emergency"],
        boundaryMarkings: [
          {
            id: "t034-curb-edge",
            kind: "edge",
            boundary: "outer",
            width: 0.14,
            laneChange: "none",
          },
        ],
      },
      {
        role: "south-sidewalk",
        side: "right",
        order: 2,
        type: "sidewalk",
        width: 2.4,
        access: ["pedestrian"],
      },
    ],
  },
}
export const t034Commands: readonly RoadCommand[] = [
  {
    type: "draw",
    stroke: { id: roadId, templateSpans: [] },
    designAlignment: {
      id: "t034-alignment",
      start: { x: 0, y: 0, heading: 0 },
      elements: [{ id: "collector", kind: "line", length: 110 }],
    },
  },
  { type: "set-preset", strokeId: roadId, presetId: t034Preset.id },
  {
    type: "add-marking",
    marking: {
      id: "t034-bus-stop-curb-line",
      roadId,
      laneRole: "eastbound-through",
      kind: "solid",
      boundary: "outer",
      sStart: 49,
      sEnd: 67,
      width: 0.14,
      laneChange: "none",
      application: "replace-base",
    },
  },
  {
    type: "add-object",
    object: {
      id: "t034-boarding-platform",
      roadId,
      laneRole: "south-sidewalk",
      anchor: "inner",
      inset: 0.8,
      containment: "lane",
      allowedLaneTypes: ["sidewalk"],
      kind: "platform",
      s: 58,
      length: 18,
      width: 1.4,
      height: 0.16,
    },
  },
  {
    type: "add-object",
    object: {
      id: "t034-bus-stop-sign",
      roadId,
      laneRole: "south-sidewalk",
      anchor: "inner",
      inset: 0.35,
      containment: "lane",
      allowedLaneTypes: ["sidewalk"],
      kind: "traffic-sign",
      s: 49,
      length: 0.35,
      width: 0.35,
    },
  },
]
export const t034CommandScript: CanonicalRoadCommandScript = {
  id: "command-t034-curbside-bus-stop",
  name: "T034 curbside bus stop",
  presetIds: [],
  presets: [t034Preset],
  commands: [...t034Commands],
}
export const replayT034CurbsideBusStop = () =>
  replayCommandScript(t034CommandScript)
