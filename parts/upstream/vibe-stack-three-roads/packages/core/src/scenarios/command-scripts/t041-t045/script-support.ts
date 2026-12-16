import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { DesignAlignmentElement } from '../../../design-authoring/alignment-types.ts'
import { solveDesignAlignment } from '../../../design-authoring/solve-design-alignment.ts'

export function designLine(
  id: string,
  start: { x: number; y: number },
  end: { x: number; y: number },
): RoadCommand {
  const heading = Math.atan2(end.y - start.y, end.x - start.x)
  return designRoad(id, start, heading, [{ id: `${id}-line`, kind: 'line', length: Math.hypot(end.x - start.x, end.y - start.y) }])
}

export function designRoad(
  id: string,
  start: { x: number; y: number },
  heading: number,
  elements: DesignAlignmentElement[],
): RoadCommand {
  return {
    type: 'draw',
    stroke: { id, templateSpans: [] },
    designAlignment: { id: `${id}-alignment`, start: { ...start, heading }, elements },
  }
}

export function designRoadEndingAt(
  id: string,
  end: { x: number; y: number },
  heading: number,
  elements: DesignAlignmentElement[],
): RoadCommand {
  const provisional = solveDesignAlignment({
    id: `${id}-provisional`,
    start: { x: 0, y: 0, heading },
    elements,
  })
  return designRoad(
    id,
    { x: end.x - provisional.end.x, y: end.y - provisional.end.y },
    heading,
    elements,
  )
}

export function preset(id: string, presetId: string): RoadCommand {
  return { type: 'set-preset', strokeId: id, presetId }
}
