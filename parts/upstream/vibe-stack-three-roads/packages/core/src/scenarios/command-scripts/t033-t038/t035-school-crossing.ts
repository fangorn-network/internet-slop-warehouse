import type {
  RoadCommand,
  RoadPreset,
  RoadTemplateLane,
} from "../../../index.ts"
import type { CanonicalRoadCommandScript } from "../command-script-types.ts"
import { replayCommandScript } from "./script-support.ts"

const roadId = "t035-school-street"
const side = (
  sideName: "left" | "right",
  direction: "westbound" | "eastbound",
  edge: "north" | "south"
): RoadTemplateLane[] => [
  {
    role: `${direction}-through`,
    side: sideName,
    order: 1,
    type: "driving",
    width: 3,
    access: ["car", "bus", "bicycle", "emergency"],
    boundaryMarkings: [
      {
        id: `t035-${edge}-centerline`,
        kind: "broken",
        boundary: "inner",
        width: 0.12,
      },
    ],
  },
  {
    role: `${edge}-parking-edge`,
    side: sideName,
    order: 2,
    type: "parking",
    width: 1.8,
    access: ["car"],
  },
  {
    role: `${edge}-curb-ramp`,
    side: sideName,
    order: 3,
    type: "border",
    width: 0.2,
    heights: [{ sOffset: 0, inner: 0, outer: 0.12 }],
    access: [],
    boundaryMarkings: [
      {
        id: `t035-${edge}-curb`,
        kind: "curb",
        boundary: "outer",
        width: 0.15,
        laneChange: "none",
      },
    ],
  },
  {
    role: `${edge}-crossing-buildout`,
    side: sideName,
    order: 4,
    type: "sidewalk",
    width: 0.1,
    level: true,
    heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
    access: ["pedestrian"],
  },
  {
    role: `${edge}-sidewalk`,
    side: sideName,
    order: 5,
    type: "sidewalk",
    width: 2.4,
    level: true,
    heights: [{ sOffset: 0, inner: 0.12, outer: 0.12 }],
    access: ["pedestrian"],
  },
]
export const t035Preset: RoadPreset = {
  id: "t035-school-preset",
  name: "School street",
  family: "urban-street",
  template: {
    id: "t035-school-template",
    lanes: [
      ...side("left", "westbound", "north"),
      ...side("right", "eastbound", "south"),
    ],
  },
}
export const t035Commands: readonly RoadCommand[] = [
  {
    type: "draw",
    stroke: { id: roadId, templateSpans: [] },
    designAlignment: {
      id: "t035-alignment",
      start: { x: 0, y: 0, heading: 0 },
      elements: [{ id: "school-frontage", kind: "line", length: 100 }],
    },
  },
  { type: "set-preset", strokeId: roadId, presetId: t035Preset.id },
  {
    type: "set-override",
    strokeId: roadId,
    override: {
      id: "crossing-buildout",
      sStart: 36,
      sEnd: 56,
      transitionLength: 8,
      laneChanges: ["north", "south"].flatMap((edge) => [
        {
          operation: "update" as const,
          role: `${edge === "north" ? "westbound" : "eastbound"}-through`,
          values: { width: 2.7 },
        },
        {
          operation: "update" as const,
          role: `${edge}-parking-edge`,
          values: { width: 0.2 },
        },
        {
          operation: "update" as const,
          role: `${edge}-crossing-buildout`,
          values: { width: 1.8 },
        },
      ]),
    },
  },
  {
    type: "edit-vertical-profile",
    strokeId: roadId,
    elevation: [
      { s: 0, a: 0, b: 0, c: 0, d: 0 },
      { s: 44, a: 0, b: 0, c: 0.0225, d: -0.00375 },
      { s: 48, a: 0.12, b: 0, c: 0, d: 0 },
      { s: 54, a: 0.12, b: 0, c: -0.0225, d: 0.00375 },
      { s: 58, a: 0, b: 0, c: 0, d: 0 },
    ],
  },
  {
    type: "add-marking",
    marking: {
      id: "t035-school-zebra",
      roadId,
      laneRoles: ["westbound-through", "eastbound-through"],
      kind: "zebra",
      sStart: 49,
      sEnd: 53,
    },
  },
  {
    type: "add-marking",
    marking: {
      id: "t035-eastbound-yield",
      roadId,
      laneRoles: ["eastbound-through"],
      kind: "yield-line",
      sStart: 46,
      sEnd: 46,
      width: 0.4,
    },
  },
  {
    type: "add-marking",
    marking: {
      id: "t035-westbound-yield",
      roadId,
      laneRoles: ["westbound-through"],
      kind: "yield-line",
      sStart: 56,
      sEnd: 56,
      width: 0.4,
    },
  },
  ...(
    [
      ["eastbound", "south-sidewalk", 38],
      ["westbound", "north-sidewalk", 64],
    ] as const
  ).map(([id, laneRole, s]) => ({
    type: "add-object" as const,
    object: {
      id: `t035-${id}-school-sign`,
      roadId,
      laneRole,
      anchor: "inner" as const,
      inset: 0.4,
      containment: "lane" as const,
      allowedLaneTypes: ["sidewalk" as const],
      kind: "traffic-sign" as const,
      s,
      length: 0.4,
      width: 0.4,
    },
  })),
]
export const t035CommandScript: CanonicalRoadCommandScript = {
  id: "command-t035-school-crossing",
  name: "T035 school crossing cluster",
  presetIds: [],
  presets: [t035Preset],
  commands: [...t035Commands],
}
export const replayT035SchoolCrossing = () =>
  replayCommandScript(t035CommandScript)
