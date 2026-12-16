import {
  evaluateReferenceLine,
  referenceLineLength,
  solveDesignAlignment,
  type ElevationRecord,
} from "@three-roads/core"
import { roadDrawCommands } from "./road-draw-commands"
import type { RoadEditorBridgeState, RoadEditorDrawIntent, RoadEditorPoint } from "./types"

const MAX_POINTER_PREVIEW_INTERVALS = 512

/**
 * Samples the exact horizontal alignment emitted by the draw command without
 * cloning a session, resolving the network, rebuilding dependencies, or
 * compiling dependency-closed topology. Intended for pointer-rate feedback.
 */
export function sampleRoadDrawPreview(
  state: RoadEditorBridgeState,
  intent: RoadEditorDrawIntent,
  sampleStep = 8,
  maximumIntervals = MAX_POINTER_PREVIEW_INTERVALS,
): RoadEditorPoint[] {
  if (!Number.isFinite(sampleStep) || sampleStep <= 0) {
    throw new Error("Road draw preview sample step must be positive")
  }
  if (
    !Number.isFinite(maximumIntervals)
    || maximumIntervals < 1
    || !Number.isInteger(maximumIntervals)
  ) {
    throw new Error("Road draw preview interval limit must be a positive integer")
  }
  const draw = roadDrawCommands(state, intent).find((command) => command.type === "draw")
  if (!draw) throw new Error("Road draw preview did not produce a draw command")
  const geometry = draw.designAlignment
    ? solveDesignAlignment({ ...draw.designAlignment, id: draw.designAlignment.id ?? "pointer-preview" }).geometry
    : draw.stroke.geometry
  if (!geometry) throw new Error("Road draw preview did not produce an alignment")
  const referenceLine = { geometry }
  const length = referenceLineLength(referenceLine)
  if (!Number.isFinite(length)) throw new Error("Road draw preview length must be finite")
  const intervals = Math.max(
    1,
    Math.min(maximumIntervals, Math.ceil(length / sampleStep)),
  )
  const elevation = sortedElevation(draw.stroke.elevation)
  return Array.from({ length: intervals + 1 }, (_, index) => {
    const station = length * index / intervals
    const pose = evaluateReferenceLine(referenceLine, station)
    return {
      x: pose.x,
      y: elevationAt(elevation, station),
      z: Math.abs(pose.y) < 1e-12 ? 0 : -pose.y,
    }
  })
}

function sortedElevation(records: ElevationRecord[] | undefined): ElevationRecord[] {
  return [...(records ?? [])].sort((left, right) => left.s - right.s)
}

function elevationAt(records: readonly ElevationRecord[], station: number): number {
  let record: ElevationRecord | undefined
  for (const candidate of records) {
    if (candidate.s > station + 1e-7) break
    record = candidate
  }
  if (!record) return 0
  const offset = station - record.s
  return record.a + record.b * offset + record.c * offset ** 2 + record.d * offset ** 3
}
