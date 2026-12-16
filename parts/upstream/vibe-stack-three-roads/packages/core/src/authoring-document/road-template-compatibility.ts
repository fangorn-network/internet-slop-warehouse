import type { RoadTemplate, RoadTemplateLane } from './document.ts'

/** Direct road links require complete lane-role coverage at both contacts. */
export function roadTemplatesHaveCompatibleLaneRoles(
  first: RoadTemplate,
  second: RoadTemplate,
): boolean {
  const firstRoles = new Set(first.lanes.map(({ role }) => role))
  const secondRoles = new Set(second.lanes.map(({ role }) => role))
  return firstRoles.size === secondRoles.size
    && [...firstRoles].every((role) => secondRoles.has(role))
}

/**
 * A direct source link makes two strokes compile into one continuous road: no
 * node, no connectors, no morphing bands. That is only truthful when both
 * cross-sections are the same shape. Sharing every lane role is not enough —
 * a collector and a residential street share their roles and differ by a metre
 * of carriageway, and linking those steps the pavement sideways where a profile
 * transition belongs.
 */
export function roadTemplatesHaveIdenticalCrossSection(
  first: RoadTemplate,
  second: RoadTemplate,
): boolean {
  if (first.id === second.id) return true
  if (first.lanes.length !== second.lanes.length) return false
  const secondByRole = new Map(second.lanes.map((lane) => [lane.role, lane]))
  return first.lanes.every((lane) => {
    const other = secondByRole.get(lane.role)
    return other !== undefined
      && other.side === lane.side
      && other.order === lane.order
      && other.type === lane.type
      && other.direction === lane.direction
      && other.level === lane.level
      && Math.abs(other.width - lane.width) <= 1e-6
      && identicalLaneHeights(lane, other)
  })
}

function identicalLaneHeights(first: RoadTemplateLane, second: RoadTemplateLane): boolean {
  const firstHeights = first.heights ?? []
  const secondHeights = second.heights ?? []
  return firstHeights.length === secondHeights.length
    && firstHeights.every((height, index) => {
      const other = secondHeights[index]!
      return Math.abs(other.sOffset - height.sOffset) <= 1e-6
        && Math.abs(other.inner - height.inner) <= 1e-6
        && Math.abs(other.outer - height.outer) <= 1e-6
    })
}
