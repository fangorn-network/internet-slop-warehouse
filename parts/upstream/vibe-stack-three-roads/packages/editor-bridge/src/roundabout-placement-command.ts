import type { RoadCommand } from "@three-roads/core"
import type { RoadEditorBridgeState, RoadEditorRoundaboutIntent } from "./types.ts"

export function roundaboutPlacementCommand(
  state: RoadEditorBridgeState,
  intent: RoadEditorRoundaboutIntent,
): RoadCommand {
  if (!Number.isInteger(intent.armCount) || intent.armCount < 3 || intent.armCount > 6) {
    throw new Error("Roundabout arm count must be an integer from 3 to 6")
  }
  if (!Number.isFinite(intent.referenceRadius) || intent.referenceRadius < 10 || intent.referenceRadius > 80) {
    throw new Error("Roundabout reference radius must be from 10 to 80 m")
  }
  const armPresetId = intent.armPresetId ?? "de-urban-two-way"
  const armPreset = state.session.presetCatalogue.find(({ id }) => id === armPresetId)
  const ringPreset = state.session.presetCatalogue.find(({ id }) => id === "de-roundabout-single-ring")
  if (!armPreset || !ringPreset) throw new Error("Roundabout templates are unavailable")
  const inbound = armPreset.template.lanes.find((lane) => lane.side === "right" && lane.type === "driving")
  const outbound = armPreset.template.lanes.find((lane) => lane.side === "left" && lane.type === "driving")
  const ring = ringPreset.template.lanes.find((lane) => lane.type === "driving")
  if (!inbound || !outbound || !ring) throw new Error("Roundabout templates lack required traffic lanes")
  const id = intent.id ?? `${state.session.idPrefix}-roundabout-${state.session.nextId}`
  return {
    type: "create-single-lane-roundabout",
    spec: {
      id,
      center: { x: intent.center.x, y: -intent.center.z },
      referenceRadius: intent.referenceRadius,
      ringTemplateId: ringPreset.template.id,
      ringLaneRole: ring.role,
      arms: Array.from({ length: intent.armCount }, (_, index) => ({
        key: `arm-${index + 1}`,
        roadId: `${id}|arm-${index + 1}`,
        angle: index * Math.PI * 2 / intent.armCount,
        templateId: armPreset.template.id,
        inboundLaneRole: inbound.role,
        outboundLaneRole: outbound.role,
      })),
    },
  }
}
