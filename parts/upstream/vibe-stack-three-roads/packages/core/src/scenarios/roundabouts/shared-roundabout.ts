import type { Junction, Lane, Point2, RoadNetwork } from '../../model.ts'
import { createLane } from '../../authoring/network-builder.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'

export function createRoadScenario(
  id: string,
  name: string,
  category: RoadScenario['category'],
  tags: string[],
  build: () => RoadNetwork,
): RoadScenario {
  return { id, name, country: 'DE', category, tags, build }
}

export function standardRoundaboutArmLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'driving', 3.25),
    createLane(-1, 'driving', 3.25),
  ], { edges: true })
}

export function singleLaneRoundaboutConnections(
  armNames: string[],
  quadrantLength: number,
  armLength: number,
): Junction['connections'] {
  const connections: Junction['connections'] = []
  for (let k = 0; k < 4; k++) {
    const next = (k + 1) % 4
    connections.push({
      id: `quadrant-${k}-to-${next}`,
      incomingRoadId: `quadrant-${k}`,
      connectingRoadId: `quadrant-${next}`,
      incomingS: quadrantLength,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    })
    connections.push({
      id: `quadrant-${k}-exit-${armNames[next]}`,
      incomingRoadId: `quadrant-${k}`,
      connectingRoadId: `arm-${armNames[next]}`,
      incomingS: quadrantLength,
      connectingS: armLength,
      incomingContactPoint: 'end',
      contactPoint: 'end',
      laneLinks: [{ from: -1, to: 1 }],
    })
    connections.push({
      id: `arm-${armNames[k]}-entry-${k}`,
      incomingRoadId: `arm-${armNames[k]}`,
      connectingRoadId: `quadrant-${k}`,
      incomingS: armLength,
      connectingS: 0,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    })
  }
  return connections
}

export function circularPolygon(cx: number, cy: number, radius: number, count: number): Point2[] {
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2
    return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius }
  })
}
