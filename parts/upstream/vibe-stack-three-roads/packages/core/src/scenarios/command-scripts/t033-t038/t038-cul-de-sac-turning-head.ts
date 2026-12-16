import type { RoadCommand, RoadPreset } from "../../../index.ts"
import type { CanonicalRoadCommandScript } from "../command-script-types.ts"
import { replayCommandScript } from "./script-support.ts"

const roadId = "t038-turning-head-road"
export const t038Preset: RoadPreset = {
  id: "t038-residential-preset",
  name: "Residential cul-de-sac",
  family: "service-access",
  template: {
    id: "t038-residential-road",
    designLimits: {
      designSpeedKph: 20,
      minimumHorizontalRadius: 8,
      minimumSpiralLength: 1,
    },
    lanes: [
      {
        role: "outbound",
        side: "left",
        order: 1,
        type: "shared",
        width: 2.8,
        access: ["car", "bicycle", "pedestrian", "emergency"],
      },
      {
        role: "left-sidewalk",
        side: "left",
        order: 2,
        type: "sidewalk",
        width: 2.1,
        direction: "both",
        access: ["pedestrian"],
      },
      {
        role: "inbound",
        side: "right",
        order: 1,
        type: "shared",
        width: 2.8,
        access: ["car", "bicycle", "pedestrian", "emergency"],
      },
      {
        role: "parking-lane",
        side: "right",
        order: 2,
        type: "parking",
        width: 2.2,
        access: ["car"],
      },
      {
        role: "right-sidewalk",
        side: "right",
        order: 3,
        type: "sidewalk",
        width: 2.1,
        direction: "both",
        access: ["pedestrian"],
      },
    ],
  },
}
export const t038Commands: readonly RoadCommand[] = [
  {
    type: "draw",
    stroke: { id: roadId, templateSpans: [] },
    designAlignment: {
      id: "t038-turning-head-alignment",
      start: { x: 0, y: 0, heading: 0 },
      limits: {
        designSpeedKph: 20,
        minimumHorizontalRadius: 8,
        minimumSpiralLength: 1,
      },
      elements: [
        { id: "approach", kind: "line", length: 64 },
        {
          id: "turning-head",
          kind: "turn",
          deflection: Math.PI,
          radius: 9,
          transitionLength: 1,
        },
        { id: "return-leg", kind: "line", length: 64 },
      ],
    },
  },
  { type: "set-preset", strokeId: roadId, presetId: t038Preset.id },
  {
    type: "set-override",
    strokeId: roadId,
    override: {
      id: "wide-paved-turning-head",
      sStart: 64,
      sEnd: 64 + Math.PI * 9 + 2,
      transitionLength: 4,
      laneChanges: [
        { operation: "update", role: "outbound", values: { width: 4 } },
        { operation: "update", role: "inbound", values: { width: 4 } },
        {
          operation: "update",
          role: "parking-lane",
          values: { width: 0.1, access: [] },
        },
      ],
    },
  },
  {
    type: "add-object",
    object: {
      id: "t038-approach-parking",
      roadId,
      laneRole: "parking-lane",
      anchor: "center",
      containment: "lane",
      allowedLaneTypes: ["parking"],
      kind: "parking-space",
      orientation: "parallel",
      s: 10,
      length: 5.2,
      width: 2,
      repeat: { count: 7, spacing: 6.2 },
    },
  },
  {
    type: "add-object",
    object: {
      id: "t038-dead-end-sign",
      roadId,
      laneRole: "right-sidewalk",
      anchor: "inner",
      inset: 0.6,
      containment: "lane",
      allowedLaneTypes: ["sidewalk"],
      kind: "traffic-sign",
      s: 8,
      width: 0.6,
      height: 2.1,
    },
  },
]
export const t038CommandScript: CanonicalRoadCommandScript = {
  id: "command-t038-cul-de-sac-turning-head",
  name: "T038 cul-de-sac turning head",
  presetIds: [],
  presets: [t038Preset],
  commands: [...t038Commands],
}
export const replayT038CulDeSacTurningHead = () =>
  replayCommandScript(t038CommandScript)
