import type { Lane, LaneSection, Road, RoadNetwork } from '../model.ts'
import type { RoadAuthoringDocument, RoadTemplate } from '../authoring-document/document.ts'
import { laneIdForStrokeRoleAtEndpoint, laneRolesAtStrokeEndpoint } from './compile-road.ts'

/** Materializes explicit source-stroke continuity into canonical road and lane links. */
export function compileRoadStrokeLinks(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
  templates: Map<string, RoadTemplate>,
): RoadNetwork {
  let roads = network.roads
  for (const source of document.strokes) {
    const link = source.links?.successor
    if (!link) continue
    const target = document.strokes.find((stroke) => stroke.id === link.roadId)
    if (!target) throw new Error(`Stroke ${source.id} successor ${link.roadId} is unavailable`)
    roads = attachContinuity(roads, source, target, link.contactPoint, templates)
  }
  return { ...network, roads }
}

function attachContinuity(
  roads: Road[],
  source: RoadAuthoringDocument['strokes'][number],
  target: RoadAuthoringDocument['strokes'][number],
  targetContactPoint: 'start' | 'end',
  templates: Map<string, RoadTemplate>,
): Road[] {
  const sourceRoad = requireRoad(roads, source.id)
  const targetRoad = requireRoad(roads, target.id)
  const lanePairs = laneRolesAtStrokeEndpoint(source, 'end', templates).flatMap((role) => {
    const from = laneIdForStrokeRoleAtEndpoint(source, 'end', role, templates)
    const to = laneIdForStrokeRoleAtEndpoint(target, targetContactPoint, role, templates)
    return from === undefined || to === undefined ? [] : [{ from, to }]
  })
  const requiredContinuity = source.links?.successor?.requiredContinuity ?? 'g1'

  return roads.map((road) => {
    if (road.id === sourceRoad.id) {
      return {
        ...road,
        links: { ...road.links, successors: [{ roadId: targetRoad.id, contactPoint: targetContactPoint, requiredContinuity }] },
        laneSections: updateEndpointSection(road, 'end', (lane) => {
          const pair = lanePairs.find((candidate) => candidate.from === lane.id)
          return pair ? { ...lane, links: { ...lane.links, successor: { roadId: targetRoad.id, laneId: pair.to, contactPoint: targetContactPoint } } } : lane
        }),
      }
    }
    if (road.id === targetRoad.id) {
      return {
        ...road,
        links: { ...road.links, predecessors: [{ roadId: sourceRoad.id, contactPoint: 'end', requiredContinuity }] },
        laneSections: updateEndpointSection(road, targetContactPoint, (lane) => {
          const pair = lanePairs.find((candidate) => candidate.to === lane.id)
          return pair ? { ...lane, links: { ...lane.links, predecessor: { roadId: sourceRoad.id, laneId: pair.from, contactPoint: 'end' } } } : lane
        }),
      }
    }
    return road
  })
}

function updateEndpointSection(road: Road, contactPoint: 'start' | 'end', update: (lane: Lane) => Lane): LaneSection[] {
  const sections = [...road.laneSections].sort((a, b) => a.s - b.s)
  const endpoint = contactPoint === 'start' ? sections[0] : sections.at(-1)
  if (!endpoint) throw new Error(`Road ${road.id} has no lane sections`)
  return road.laneSections.map((section) => section.id === endpoint.id ? { ...section, lanes: section.lanes.map(update) } : section)
}

function requireRoad(roads: Road[], roadId: string): Road {
  const road = roads.find((candidate) => candidate.id === roadId)
  if (!road) throw new Error(`Compiled road ${roadId} is unavailable`)
  return road
}
