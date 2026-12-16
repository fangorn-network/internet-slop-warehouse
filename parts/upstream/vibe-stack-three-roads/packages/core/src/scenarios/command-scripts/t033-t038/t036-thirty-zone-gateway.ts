import type {
  RoadCommand,
  RoadPreset,
  RoadTemplateLane,
} from "../../../index.ts"
import type { CanonicalRoadCommandScript } from "../command-script-types.ts"
import { replayCommandScript } from "./script-support.ts"

const roadId = "t036-zone-street"
const side = (laneSide: "left" | "right"): RoadTemplateLane[] => [
  {
    role: `${laneSide}-gateway-island-half`,
    side: laneSide,
    order: 1,
    type: "median",
    width: 0.1,
    access: [],
    boundaryMarkings: [
      {
        id: `t036-${laneSide}-island-curb`,
        kind: "curb",
        boundary: "outer",
        width: 0.15,
        laneChange: "none",
      },
    ],
  },
  {
    role: `${laneSide}-island-curb-ramp`,
    side: laneSide,
    order: 2,
    type: "border",
    width: 0.2,
    access: [],
  },
  {
    role: `${laneSide}-traffic`,
    side: laneSide,
    order: 3,
    type: "driving",
    width: 3.25,
    access: ["car", "bus", "bicycle", "emergency"],
  },
  {
    role: `${laneSide}-sidewalk`,
    side: laneSide,
    order: 4,
    type: "sidewalk",
    width: 2.2,
    direction: "both",
    level: true,
    access: ["pedestrian"],
  },
]
export const t036Preset: RoadPreset = {
  id: "t036-gateway-preset",
  name: "30-zone gateway street",
  family: "urban-street",
  template: {
    id: "t036-open-gateway",
    lanes: [...side("left"), ...side("right")],
  },
}
export const t036Commands: readonly RoadCommand[] = [
  {
    type: "draw",
    stroke: { id: roadId, templateSpans: [] },
    designAlignment: {
      id: "t036-alignment",
      start: { x: 0, y: 0, heading: 0 },
      elements: [{ id: "zone-street", kind: "line", length: 120 }],
    },
  },
  { type: "set-preset", strokeId: roadId, presetId: t036Preset.id },
  {
    type: "set-override",
    strokeId: roadId,
    override: {
      id: "raised-gateway",
      sStart: 42,
      sEnd: 70,
      transitionLength: 8,
      laneChanges: (["left", "right"] as const).flatMap((laneSide) => [
        {
          operation: "update" as const,
          role: `${laneSide}-gateway-island-half`,
          values: {
            width: 0.6,
            heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }],
          },
        },
        {
          operation: "update" as const,
          role: `${laneSide}-island-curb-ramp`,
          values: { heights: [{ sOffset: 0, inner: 0.15, outer: 0 }] },
        },
        {
          operation: "update" as const,
          role: `${laneSide}-traffic`,
          values: { width: 2.75 },
        },
      ]),
    },
  },
  {
    type: "add-regulation",
    regulation: {
      id: "t036-zone-30-limit",
      kind: "maximum-speed",
      roadId,
      laneRoles: ["left-traffic", "right-traffic"],
      sStart: 50,
      sEnd: 120,
      maximumKph: 30,
    },
  },
  ...(["left", "right"] as const).map((laneSide) => ({
    type: "add-object" as const,
    object: {
      id: `t036-zone-sign-${laneSide}`,
      roadId,
      laneRole: `${laneSide}-sidewalk`,
      anchor: "inner" as const,
      inset: 0.65,
      containment: "lane" as const,
      allowedLaneTypes: ["sidewalk" as const],
      kind: "traffic-sign" as const,
      regulationIds: ["t036-zone-30-limit"],
      s: 53,
      length: 0.25,
      width: 0.65,
      height: 2.2,
    },
  })),
]
export const t036CommandScript: CanonicalRoadCommandScript = {
  id: "command-t036-thirty-zone-gateway",
  name: "T036 30-zone gateway narrowing island",
  presetIds: [],
  presets: [t036Preset],
  commands: [...t036Commands],
}
export const replayT036ThirtyZoneGateway = () =>
  replayCommandScript(t036CommandScript)
