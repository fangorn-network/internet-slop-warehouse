import {
  editDesignAlignmentControl,
  evaluateReferenceLine,
  referenceLineLength,
  sliceReferenceLine,
  solveDesignAlignment,
} from "@three-roads/core"
import type { RoadEditorAlignmentControlIntent, RoadEditorBridgeState, RoadEditorPoint } from "./types"

const MAX_PREVIEW_INTERVALS = 512

/** Pointer-rate alignment preview with no session clone, dependency diff, or topology pass. */
export function sampleRoadAlignmentControlPreview(
  state: RoadEditorBridgeState,
  controls: readonly RoadEditorAlignmentControlIntent[],
  sampleStep = 8,
): RoadEditorPoint[][] {
  const byStroke = new Map<string, RoadEditorAlignmentControlIntent[]>()
  for (const control of controls) {
    const grouped = byStroke.get(control.strokeId)
    if (grouped) grouped.push(control)
    else byStroke.set(control.strokeId, [control])
  }
  return [...byStroke].map(([strokeId, strokeControls]) => {
    const binding = state.session.designAlignments.find((candidate) => candidate.strokeId === strokeId)
    const stroke = state.session.sourceDocument.strokes.find((candidate) => candidate.id === strokeId)
    if (!binding || !stroke) throw new Error(`Road ${strokeId} has no editable alignment`)
    const intent = strokeControls.reduce((current, control) => editDesignAlignmentControl(
      current,
      control.controlId,
      control.values,
      control.preserveWorldShape,
    ), binding.intent)
    const solved = solveDesignAlignment(intent)
    const geometry = binding.sStart !== undefined || binding.sEnd !== undefined
      ? sliceReferenceLine({ geometry: solved.geometry }, binding.sStart ?? 0, binding.sEnd ?? solved.length).geometry
      : solved.geometry
    const length = referenceLineLength({ geometry })
    const previousLength = referenceLineLength({ geometry: stroke.geometry })
    const intervals = Math.max(1, Math.min(MAX_PREVIEW_INTERVALS, Math.ceil(length / sampleStep)))
    return Array.from({ length: intervals + 1 }, (_, index) => {
      const station = length * index / intervals
      const pose = evaluateReferenceLine({ geometry }, station)
      return {
        x: pose.x,
        y: elevationAt(stroke.elevation, previousLength > 1e-7 && length > 1e-7 ? station / length * previousLength : 0),
        z: -pose.y,
      }
    })
  })
}

function elevationAt(
  records: readonly { s: number; a: number; b: number; c: number; d: number }[] | undefined,
  station: number,
): number {
  const record = [...(records ?? [])].sort((left, right) => left.s - right.s)
    .filter((candidate) => candidate.s <= station + 1e-7).at(-1)
  if (!record) return 0
  const offset = station - record.s
  return record.a + record.b * offset + record.c * offset ** 2 + record.d * offset ** 3
}
