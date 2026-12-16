import type { RoadCommand, RoadPreset } from "../../../index.ts"
import type { CanonicalRoadCommandScript } from "../command-script-types.ts"
import { replayCommandScript } from "./script-support.ts"

const roadId = "t037-one-way-street"
export const t037Preset: RoadPreset = {
  id: "t037-contraflow-preset",
  name: "One-way street with contraflow cycle lane",
  family: "modal-corridor",
  template: {
    id: "t037-contraflow-street",
    lanes: [
      {
        role: "contraflow-cycle",
        side: "left",
        order: 1,
        type: "biking",
        width: 1.8,
        direction: "standard",
        access: ["bicycle"],
        boundaryMarkings: [
          {
            id: "t037-cycle-divider",
            kind: "solid",
            boundary: "inner",
            width: 0.15,
            laneChange: "none",
          },
        ],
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
        role: "one-way-motor",
        side: "right",
        order: 1,
        type: "driving",
        width: 3.2,
        direction: "standard",
        access: ["car", "bus", "emergency"],
      },
      {
        role: "parking",
        side: "right",
        order: 2,
        type: "parking",
        width: 2.1,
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
export const t037Commands: readonly RoadCommand[] = [
  {
    type: "draw",
    stroke: { id: roadId, templateSpans: [] },
    designAlignment: {
      id: "t037-alignment",
      start: { x: 0, y: 0, heading: 0 },
      elements: [{ id: "one-way-street", kind: "line", length: 100 }],
    },
  },
  { type: "set-preset", strokeId: roadId, presetId: t037Preset.id },
  {
    type: "add-marking",
    marking: {
      id: "t037-cycle-direction",
      roadId,
      laneRole: "contraflow-cycle",
      kind: "arrow",
      arrow: "straight",
      s: 30,
    },
  },
  {
    type: "add-marking",
    marking: {
      id: "t037-motor-direction",
      roadId,
      laneRole: "one-way-motor",
      kind: "arrow",
      arrow: "straight",
      s: 68,
    },
  },
]
export const t037CommandScript: CanonicalRoadCommandScript = {
  id: "command-t037-contraflow-bike",
  name: "T037 one-way street with contraflow bicycle lane",
  presetIds: [],
  presets: [t037Preset],
  commands: [...t037Commands],
}
export const replayT037ContraflowBike = () =>
  replayCommandScript(t037CommandScript)
