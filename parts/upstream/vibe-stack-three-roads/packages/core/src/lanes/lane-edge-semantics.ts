import type { Lane } from '../model.ts'

export type LaneBoundarySide = 'inner' | 'outer'

/** Whether this lane owns a physical vertical face at the selected boundary. */
export function laneHasVerticalEdge(
  lane: Pick<Lane, 'verticalEdges'>,
  boundary: LaneBoundarySide,
): boolean {
  return lane.verticalEdges === 'both' || lane.verticalEdges === boundary
}

/** Whether the shared boundary may deliberately carry two different surface heights. */
export function lanesHaveVerticalSeparation(
  inner: Pick<Lane, 'verticalEdges'>,
  outer: Pick<Lane, 'verticalEdges'>,
): boolean {
  return laneHasVerticalEdge(inner, 'outer') || laneHasVerticalEdge(outer, 'inner')
}
