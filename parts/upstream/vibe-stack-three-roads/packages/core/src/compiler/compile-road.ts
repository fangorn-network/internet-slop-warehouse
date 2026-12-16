import type { Lane, LaneSection, LaneWidth, Road } from '../model.ts'
import { referenceLineLength } from '../geometry/reference-line.ts'
import type { RoadStroke, RoadTemplate, RoadTemplateLane } from '../authoring-document/document.ts'
import { activationProvenance } from './traffic-management.ts'
import { transitionLaneIdAssignments } from '../lanes/transition-lane-ids.ts'

export interface CompiledStroke {
  road: Road
  templateAtStart: RoadTemplate
  templateAtEnd: RoadTemplate
}

export function compileRoadStroke(
  stroke: RoadStroke,
  templates: Map<string, RoadTemplate>,
): CompiledStroke {
  const spans = [...stroke.templateSpans].sort((a, b) => a.s - b.s)
  const resolved = spans.map((span) => {
    const template = templates.get(span.templateId)
    if (!template) throw new Error(`Stroke ${stroke.id} references missing template ${span.templateId}`)
    return { ...span, template }
  })
  const length = referenceLineLength({ geometry: stroke.geometry })
  const sections: LaneSection[] = [staticSection(stroke.id, 0, resolved[0].template)]

  for (let index = 1; index < resolved.length; index++) {
    const previous = resolved[index - 1]
    const next = resolved[index]
    const transitionLength = next.transitionLength ?? 0
    if (transitionLength > 0) {
      sections.push(transitionSection(stroke.id, next.s, transitionLength, previous.template, next.template))
      sections.push(staticSection(stroke.id, next.s + transitionLength, next.template))
    } else {
      sections.push(staticSection(stroke.id, next.s, next.template))
    }
  }

  return {
    road: {
      id: stroke.id,
      name: stroke.name,
      kind: 'road',
      routing: structuredClone(stroke.routing),
      ...(stroke.earthworkPolicy ? { earthworkPolicy: stroke.earthworkPolicy } : {}),
      operational: activationProvenance(stroke.activation, stroke.id),
      length,
      referenceLine: { geometry: structuredClone(stroke.geometry) },
      elevation: structuredClone(stroke.elevation),
      superelevation: structuredClone(stroke.superelevation),
      designRanges: compileDesignRanges(resolved, length),
      laneSections: bindLaneMarkingsToSections(sections, length),
    },
    templateAtStart: resolved[0].template,
    templateAtEnd: resolved.at(-1)?.template ?? resolved[0].template,
  }
}

function compileDesignRanges(
  resolved: Array<RoadStroke['templateSpans'][number] & { template: RoadTemplate }>,
  roadLength: number,
): Road['designRanges'] {
  const ranges = resolved.flatMap((span, index) => span.template.designLimits
    ? [{
      sStart: span.s,
      sEnd: resolved[index + 1]?.s ?? roadLength,
      limits: structuredClone(span.template.designLimits),
    }]
    : [])
  return ranges.length > 0 ? ranges : undefined
}

function bindLaneMarkingsToSections(sections: LaneSection[], roadLength: number): LaneSection[] {
  return sections.map((section, index) => {
    const sectionEnd = sections[index + 1]?.s ?? roadLength
    return {
      ...section,
      lanes: section.lanes.map((lane) => ({
        ...lane,
        markings: lane.markings
          ?.map((marking) => ({
            ...marking,
            sStart: Math.max(section.s, marking.sStart ?? section.s),
            sEnd: Math.min(sectionEnd, marking.sEnd ?? sectionEnd),
          }))
          .filter((marking) => marking.sEnd > marking.sStart),
      })),
    }
  })
}

export function laneIdForTemplateRole(template: RoadTemplate, role: string): number | undefined {
  const lane = template.lanes.find((candidate) => candidate.role === role)
  return lane ? laneId(lane) : undefined
}

export function laneRolesAtStrokeEndpoint(
  stroke: RoadStroke,
  contactPoint: 'start' | 'end',
  templates: Map<string, RoadTemplate>,
): string[] {
  const station = contactPoint === 'start' ? 0 : referenceLineLength({ geometry: stroke.geometry })
  const spans = [...stroke.templateSpans].sort((a, b) => a.s - b.s)
  const span = [...spans].filter((candidate) => candidate.s <= station + 1e-7).at(-1)
  const template = span ? templates.get(span.templateId) : undefined
  if (!template) throw new Error(`Stroke ${stroke.id} has no template at ${contactPoint}`)
  return template.lanes.map((lane) => lane.role)
}

export function laneIdForStrokeRoleAtEndpoint(
  stroke: RoadStroke,
  contactPoint: 'start' | 'end',
  role: string,
  templates: Map<string, RoadTemplate>,
): number | undefined {
  const station = contactPoint === 'start' ? 0 : referenceLineLength({ geometry: stroke.geometry })
  return laneIdForStrokeRoleAtStation(stroke, station, role, templates)
}

/** Resolves a source lane role at a station, including roles that only exist during a taper. */
export function laneIdForStrokeRoleAtStation(
  stroke: RoadStroke,
  s: number,
  role: string,
  templates: Map<string, RoadTemplate>,
): number | undefined {
  const spans = [...stroke.templateSpans].sort((a, b) => a.s - b.s)
  let currentIndex = -1
  for (let index = 0; index < spans.length; index++) {
    if (spans[index].s <= s + 1e-7) currentIndex = index
  }
  if (currentIndex < 0) return undefined
  const current = spans[currentIndex]
  const currentTemplate = templates.get(current.templateId)
  if (!currentTemplate) return undefined
  const transitionEnd = current.s + (current.transitionLength ?? 0)
  if (currentIndex > 0 && current.transitionLength && s < transitionEnd - 1e-7) {
    const previousTemplate = templates.get(spans[currentIndex - 1].templateId)
    return laneIdForTemplateRole(currentTemplate, role) ?? (previousTemplate ? laneIdForTemplateRole(previousTemplate, role) : undefined)
  }
  return laneIdForTemplateRole(currentTemplate, role)
}

export function laneDirectionForStrokeRoleAtStation(
  stroke: RoadStroke,
  s: number,
  role: string,
  templates: Map<string, RoadTemplate>,
): RoadTemplate['lanes'][number]['direction'] | undefined {
  const spans = [...stroke.templateSpans].sort((a, b) => a.s - b.s)
  let currentIndex = -1
  for (let index = 0; index < spans.length; index++) {
    if (spans[index]!.s <= s + 1e-7) currentIndex = index
  }
  if (currentIndex < 0) return undefined
  const current = spans[currentIndex]!
  const currentLane = templates.get(current.templateId)?.lanes.find((lane) => lane.role === role)
  if (currentLane) return currentLane.direction
  if (currentIndex > 0 && current.transitionLength && s < current.s + current.transitionLength - 1e-7) {
    return templates.get(spans[currentIndex - 1]!.templateId)?.lanes
      .find((lane) => lane.role === role)?.direction
  }
  return undefined
}

function staticSection(strokeId: string, s: number, template: RoadTemplate): LaneSection {
  return {
    id: `${strokeId}__s${stationId(s)}`,
    s,
    lanes: [centerLane(), ...template.lanes.map((lane) => compiledLane(lane, lane.width))].sort((a, b) => b.id - a.id),
  }
}

function transitionSection(
  strokeId: string,
  s: number,
  length: number,
  from: RoadTemplate,
  to: RoadTemplate,
): LaneSection {
  const lanes = transitionLaneIdAssignments(from, to).map(({ role, laneId: id, fromLane, toLane }) => {
    const lane = toLane ?? fromLane
    if (!lane) throw new Error(`Transition on ${strokeId} has no lane for role ${role}`)
    const fromWidth = fromLane?.width ?? 0
    const toWidth = toLane?.width ?? 0
    return {
      id,
      type: (toLane ?? fromLane)?.type ?? 'driving',
      surface: (toLane ?? fromLane)?.surface,
      verticalEdges: (toLane ?? fromLane)?.verticalEdges,
      sourceRole: role,
      direction: compiledLaneDirection(toLane ?? fromLane),
      level: (toLane ?? fromLane)?.level,
      heights: structuredClone((toLane ?? fromLane)?.heights),
      access: structuredClone((toLane ?? fromLane)?.access),
      priorityParticipants: structuredClone((toLane ?? fromLane)?.priorityParticipants),
      markings: transitionLaneMarkings(from, to, fromLane, toLane),
      widths: smoothTransitionWidths(fromWidth, toWidth, length),
    } satisfies Lane
  })
  ensureUniqueLaneIds(strokeId, lanes)
  return {
    id: `${strokeId}__s${stationId(s)}__transition`,
    s,
    lanes: [centerLane(), ...lanes].sort((a, b) => b.id - a.id),
  }
}

function transitionLaneMarkings(
  from: RoadTemplate,
  to: RoadTemplate,
  fromLane: RoadTemplateLane | undefined,
  toLane: RoadTemplateLane | undefined,
): Lane['markings'] {
  if (!fromLane) return structuredClone(toLane?.boundaryMarkings)
  if (!toLane) return structuredClone(fromLane.boundaryMarkings)
  const markings = structuredClone(fromLane.boundaryMarkings ?? [])
  for (const boundary of ['inner', 'outer'] as const) {
    const toNeighbor = adjacentTemplateLane(to, toLane, boundary)
    const neighborAppears = toNeighbor
      && !from.lanes.some((candidate) => candidate.role === toNeighbor.role)
    if (!neighborAppears) continue
    const destination = structuredClone((toLane.boundaryMarkings ?? [])
      .filter((marking) => marking.boundary === boundary))
    for (let index = markings.length - 1; index >= 0; index--) {
      if (markings[index].boundary === boundary) markings.splice(index, 1)
    }
    markings.push(...destination)
  }
  return markings
}

function adjacentTemplateLane(
  template: RoadTemplate,
  lane: RoadTemplateLane,
  boundary: 'inner' | 'outer',
): RoadTemplateLane | undefined {
  const adjacentOrder = boundary === 'inner' ? lane.order - 1 : lane.order + 1
  if (adjacentOrder === 0) return undefined
  return template.lanes.find((candidate) => candidate.side === lane.side && candidate.order === adjacentOrder)
}

function compiledLane(lane: RoadTemplateLane, width: number): Lane {
  return {
    id: laneId(lane),
    type: lane.type,
    surface: lane.surface,
    verticalEdges: lane.verticalEdges,
    sourceRole: lane.role,
    direction: compiledLaneDirection(lane),
    level: lane.level,
    heights: structuredClone(lane.heights),
    access: structuredClone(lane.access),
    priorityParticipants: structuredClone(lane.priorityParticipants),
    markings: structuredClone(lane.boundaryMarkings),
    widths: [{ sOffset: 0, a: width, b: 0, c: 0, d: 0 }],
  }
}

function compiledLaneDirection(lane: RoadTemplateLane | undefined): Lane['direction'] {
  if (!lane) return undefined
  if (lane.direction) return lane.direction
  return lane.type === 'border' || lane.type === 'sidewalk' || lane.type === 'median'
    ? 'both'
    : undefined
}

function laneId(lane: RoadTemplateLane): number {
  return lane.side === 'left' ? lane.order : -lane.order
}

function centerLane(): Lane {
  return { id: 0, type: 'center', widths: [] }
}

function smoothTransitionWidths(start: number, end: number, length: number): LaneWidth[] {
  const delta = end - start
  const interval = length / 3
  const jerk = delta / (6 * interval ** 3)
  return [
    { sOffset: 0, a: start, b: 0, c: 0, d: jerk },
    {
      sOffset: interval,
      a: start + jerk * interval ** 3,
      b: 3 * jerk * interval ** 2,
      c: 3 * jerk * interval,
      d: -2 * jerk,
    },
    {
      sOffset: 2 * interval,
      a: start + 5 * jerk * interval ** 3,
      b: 3 * jerk * interval ** 2,
      c: -3 * jerk * interval,
      d: jerk,
    },
  ]
}

function ensureUniqueLaneIds(strokeId: string, lanes: Lane[]): void {
  const ids = new Set<number>()
  for (const lane of lanes) {
    if (ids.has(lane.id)) throw new Error(`Stroke ${strokeId} transition maps multiple roles to lane ${lane.id}`)
    ids.add(lane.id)
  }
}

function stationId(s: number): string {
  return String(s).replaceAll('.', '_').replaceAll('-', 'm')
}
