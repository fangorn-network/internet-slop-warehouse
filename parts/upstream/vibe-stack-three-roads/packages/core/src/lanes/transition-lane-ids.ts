import type { RoadTemplate, RoadTemplateLane } from "../authoring-document/document.ts"

export interface TransitionLaneAssignment {
  role: string
  laneId: number
  fromLane?: RoadTemplateLane
  toLane?: RoadTemplateLane
}

/** Assigns unique IDs through cascaded band shifts around lane births/deaths. */
export function transitionLaneIdAssignments(
  from: RoadTemplate,
  to: RoadTemplate,
): TransitionLaneAssignment[] {
  const roles = [...new Set([...from.lanes.map(({ role }) => role), ...to.lanes.map(({ role }) => role)])]
  const entries = roles.map((role) => ({
    role,
    fromLane: from.lanes.find((lane) => lane.role === role),
    toLane: to.lanes.find((lane) => lane.role === role),
  }))
  const used = new Set<number>()
  const assignments = new Map<string, number>()

  for (const entry of entries.filter(({ fromLane, toLane }) => !fromLane || !toLane)) {
    const id = templateLaneId(entry.toLane ?? entry.fromLane!)
    if (used.has(id)) throw new Error(`cannot reserve lane ${id} for ${entry.role}`)
    used.add(id)
    assignments.set(entry.role, id)
  }
  const retained = entries.filter((entry) => entry.fromLane && entry.toLane)
    .sort((left, right) => Math.abs(templateLaneId(left.fromLane!)) - Math.abs(templateLaneId(right.fromLane!)))
  for (const entry of retained) {
    const id = [templateLaneId(entry.fromLane!), templateLaneId(entry.toLane!)]
      .find((candidate) => !used.has(candidate))
    if (id === undefined) throw new Error(`cannot assign a unique lane to ${entry.role}`)
    used.add(id)
    assignments.set(entry.role, id)
  }
  return entries.map((entry) => ({ ...entry, laneId: assignments.get(entry.role)! }))
}

export function templateLaneId(lane: RoadTemplateLane): number {
  return lane.side === "left" ? lane.order : -lane.order
}
