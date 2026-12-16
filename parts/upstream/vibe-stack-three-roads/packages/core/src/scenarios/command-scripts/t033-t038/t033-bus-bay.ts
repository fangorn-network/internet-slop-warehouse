import type {
  RoadCommand,
  RoadPreset,
  RoadTemplateLane,
} from "../../../index.ts"
import type { CanonicalRoadCommandScript } from "../command-script-types.ts"
import { replayCommandScript } from "./script-support.ts"

const roadId = "t033-urban-corridor"
const lanes: RoadTemplateLane[] = [
  {
    role: "westbound-through",
    side: "left",
    order: 1,
    type: "driving",
    width: 3.25,
    access: ["car", "bus", "bicycle", "emergency"],
    boundaryMarkings: [
      { id: "t033-centerline", kind: "broken", boundary: "inner", width: 0.12 },
    ],
  },
  {
    role: "north-sidewalk",
    side: "left",
    order: 2,
    type: "sidewalk",
    width: 2.3,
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
        id: "t033-curb-edge",
        kind: "edge",
        boundary: "outer",
        width: 0.15,
        laneChange: "none",
      },
    ],
  },
  {
    role: "south-sidewalk",
    side: "right",
    order: 2,
    type: "sidewalk",
    width: 2.3,
    access: ["pedestrian"],
  },
]

export const t033Preset: RoadPreset = {
  id: "t033-curb-street-preset",
  name: "Urban street with optional stopping bay",
  family: "urban-street",
  template: { id: "t033-curb-street", name: "Urban curb street", lanes },
}

export const t033Commands: readonly RoadCommand[] = [
  {
    type: "draw",
    stroke: { id: roadId, templateSpans: [] },
    designAlignment: {
      id: "t033-alignment",
      start: { x: 0, y: 0, heading: 0 },
      elements: [{ id: "corridor", kind: "line", length: 160 }],
    },
  },
  { type: "set-preset", strokeId: roadId, presetId: t033Preset.id },
  {
    type: "set-override",
    strokeId: roadId,
    override: {
      id: "bus-bay",
      sStart: 40,
      sEnd: 100,
      transitionLength: 15,
      laneChanges: [
        {
          operation: "update",
          role: "eastbound-through",
          values: {
            boundaryMarkings: [
              {
                id: "t033-bay-access",
                kind: "broken",
                boundary: "outer",
                width: 0.15,
                laneChange: "both",
              },
            ],
          },
        },
        { operation: "remove", role: "south-sidewalk" },
        {
          operation: "add",
          lane: {
            role: "eastbound-bus-bay",
            side: "right",
            order: 2,
            type: "stop",
            width: 3,
            access: ["bus", "emergency"],
            boundaryMarkings: [
              {
                id: "t033-bay-curb",
                kind: "edge",
                boundary: "outer",
                width: 0.15,
                laneChange: "none",
              },
            ],
          },
        },
        {
          operation: "add",
          lane: {
            role: "south-sidewalk",
            side: "right",
            order: 3,
            type: "sidewalk",
            width: 2.3,
            access: ["pedestrian"],
          },
        },
      ],
    },
  },
  {
    type: "add-object",
    object: {
      id: "t033-boarding-platform",
      roadId,
      laneRole: "south-sidewalk",
      anchor: "inner",
      inset: 0.8,
      containment: "lane",
      allowedLaneTypes: ["sidewalk"],
      kind: "platform",
      s: 77.5,
      length: 25,
      width: 1.5,
      height: 0.16,
    },
  },
  {
    type: "add-object",
    object: {
      id: "t033-bus-stop-sign",
      roadId,
      laneRole: "south-sidewalk",
      anchor: "inner",
      inset: 0.35,
      containment: "lane",
      allowedLaneTypes: ["sidewalk"],
      kind: "traffic-sign",
      s: 65,
      length: 0.35,
      width: 0.35,
    },
  },
]

export const t033CommandScript: CanonicalRoadCommandScript = {
  id: "command-t033-bus-bay",
  name: "T033 bus bay diverge and rejoin",
  presetIds: [],
  presets: [t033Preset],
  commands: [...t033Commands],
}
export const replayT033BusBay = () => replayCommandScript(t033CommandScript)
