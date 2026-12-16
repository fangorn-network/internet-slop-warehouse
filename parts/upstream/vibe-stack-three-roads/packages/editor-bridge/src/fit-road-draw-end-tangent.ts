import { solveDesignAlignment, type DrawRoadCommand } from '@three-roads/core'

/** Fits a cubic draw to a snapped end tangent without moving either endpoint. */
export function fitRoadDrawEndTangent(
  command: DrawRoadCommand,
  endHeading: number,
): DrawRoadCommand | undefined {
  const alignment = command.designAlignment
  if (!alignment || !Number.isFinite(endHeading)) return undefined
  const identified = {
    ...alignment,
    id: alignment.id ?? `${command.stroke.id ?? 'preview-road'}|alignment`,
  }
  const solved = solveDesignAlignment(identified)
  if (sameHeading(solved.end.heading, endHeading)) return command
  if (alignment.elements.length !== 1 || alignment.elements[0]?.kind !== 'cubic') return undefined

  const element = alignment.elements[0]
  const control2 = localToWorld(alignment.start, element.control2)
  const end = localToWorld(alignment.start, element.end)
  const tangentLength = Math.hypot(end.x - control2.x, end.y - control2.y)
  if (tangentLength <= 1e-6) return undefined
  const fittedControl2 = {
    x: end.x - Math.cos(endHeading) * tangentLength,
    y: end.y - Math.sin(endHeading) * tangentLength,
  }
  const fittedAlignment = {
    ...alignment,
    elements: [{
      ...element,
      control2: worldToLocal(alignment.start, fittedControl2),
    }],
  }
  try {
    solveDesignAlignment({
      ...fittedAlignment,
      id: fittedAlignment.id ?? `${command.stroke.id ?? 'preview-road'}|alignment`,
    })
  } catch {
    return undefined
  }
  return { ...command, designAlignment: fittedAlignment }
}

function sameHeading(left: number, right: number): boolean {
  const gap = Math.abs(Math.atan2(Math.sin(left - right), Math.cos(left - right)))
  return gap <= 1e-6
}

function localToWorld(
  pose: { x: number; y: number; heading: number },
  point: { x: number; y: number },
): { x: number; y: number } {
  return {
    x: pose.x + point.x * Math.cos(pose.heading) - point.y * Math.sin(pose.heading),
    y: pose.y + point.x * Math.sin(pose.heading) + point.y * Math.cos(pose.heading),
  }
}

function worldToLocal(
  pose: { x: number; y: number; heading: number },
  point: { x: number; y: number },
): { x: number; y: number } {
  const dx = point.x - pose.x
  const dy = point.y - pose.y
  return {
    x: dx * Math.cos(pose.heading) + dy * Math.sin(pose.heading),
    y: -dx * Math.sin(pose.heading) + dy * Math.cos(pose.heading),
  }
}
