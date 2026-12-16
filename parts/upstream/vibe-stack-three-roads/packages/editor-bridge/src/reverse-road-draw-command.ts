import {
  solveDesignAlignment,
  type DesignAlignmentElement,
  type DesignAlignmentIntent,
  type DrawRoadCommand,
  type ElevationRecord,
  type SuperelevationRecord,
} from '@three-roads/core'

interface AlignmentSlice {
  element: DesignAlignmentElement
  start: DesignAlignmentIntent['start']
  end: DesignAlignmentIntent['start']
}

/** Reorients a drawn road while preserving its world-space alignment and surface. */
export function reverseRoadDrawCommand(command: DrawRoadCommand): DrawRoadCommand {
  const alignment = command.designAlignment
  if (!alignment) throw new Error('An editable road draw needs a design alignment before it can be reversed')
  const identified = {
    ...alignment,
    id: alignment.id ?? `${command.stroke.id ?? 'preview-road'}|alignment`,
  }
  const slices = alignmentSlices(identified)
  const length = slices.reduce((sum, slice) => sum + elementLength(slice), 0)
  const end = slices.at(-1)?.end ?? identified.start
  const reversedAlignment: DesignAlignmentIntent = {
    ...identified,
    start: { x: end.x, y: end.y, heading: end.heading + Math.PI },
    elements: [...slices].reverse().map(reverseElement),
  }
  // Verify the reversed semantic controls before they enter the session.
  solveDesignAlignment(reversedAlignment)
  return {
    ...command,
    stroke: {
      ...command.stroke,
      elevation: reverseElevation(command.stroke.elevation, length),
      superelevation: reverseBanking(command.stroke.superelevation, length),
    },
    designAlignment: reversedAlignment,
  }
}

function alignmentSlices(intent: DesignAlignmentIntent): AlignmentSlice[] {
  const slices: AlignmentSlice[] = []
  let start = intent.start
  for (const element of intent.elements) {
    const solution = solveDesignAlignment({
      id: `${intent.id}|${element.id}|slice`,
      start,
      elements: [element],
      limits: intent.limits,
    })
    slices.push({ element, start, end: solution.end })
    start = solution.end
  }
  return slices
}

function reverseElement(slice: AlignmentSlice): DesignAlignmentElement {
  const element = slice.element
  if (element.kind === 'line') return structuredClone(element)
  if (element.kind === 'turn') return { ...structuredClone(element), deflection: -element.deflection }
  const reverseStart = { ...slice.end, heading: slice.end.heading + Math.PI }
  const first = localToWorld(slice.start, element.control1)
  const second = localToWorld(slice.start, element.control2)
  return {
    ...structuredClone(element),
    control1: worldToLocal(reverseStart, second),
    control2: worldToLocal(reverseStart, first),
    end: worldToLocal(reverseStart, slice.start),
  }
}

function elementLength(slice: AlignmentSlice): number {
  return solveDesignAlignment({
    id: `${slice.element.id}|length`,
    start: slice.start,
    elements: [slice.element],
  }).length
}

function localToWorld(
  pose: DesignAlignmentIntent['start'],
  point: { x: number; y: number },
): { x: number; y: number } {
  return {
    x: pose.x + point.x * Math.cos(pose.heading) - point.y * Math.sin(pose.heading),
    y: pose.y + point.x * Math.sin(pose.heading) + point.y * Math.cos(pose.heading),
  }
}

function worldToLocal(
  pose: DesignAlignmentIntent['start'],
  point: { x: number; y: number },
): { x: number; y: number } {
  const dx = point.x - pose.x
  const dy = point.y - pose.y
  return {
    x: dx * Math.cos(pose.heading) + dy * Math.sin(pose.heading),
    y: -dx * Math.sin(pose.heading) + dy * Math.cos(pose.heading),
  }
}

function reverseElevation(
  records: ElevationRecord[] | undefined,
  length: number,
): ElevationRecord[] | undefined {
  return reverseCubicRecords(records, length, false)
}

function reverseBanking(
  records: SuperelevationRecord[] | undefined,
  length: number,
): SuperelevationRecord[] | undefined {
  return reverseCubicRecords(records, length, true)
}

function reverseCubicRecords<T extends ElevationRecord | SuperelevationRecord>(
  records: T[] | undefined,
  length: number,
  negateValue: boolean,
): T[] | undefined {
  if (!records || records.length === 0) return undefined
  const ordered = [...records].sort((left, right) => left.s - right.s)
  return ordered.map((record, index) => {
    const end = ordered[index + 1]?.s ?? length
    const ds = end - record.s
    const value = record.a + record.b * ds + record.c * ds ** 2 + record.d * ds ** 3
    const derivative = record.b + 2 * record.c * ds + 3 * record.d * ds ** 2
    const sign = negateValue ? -1 : 1
    return {
      ...record,
      s: length - end,
      a: sign * value,
      b: negateValue ? derivative : -derivative,
      c: sign * (record.c + 3 * record.d * ds),
      d: negateValue ? record.d : -record.d,
    }
  }).reverse() as T[]
}
