import {
  buildRoadPhysicalTopology,
  createLane,
  makeLineSegment,
  type Road,
  type RoadNetwork,
} from '@three-roads/core'

export function semanticInfrastructureFixture(): {
  network: RoadNetwork
  physicalTopology: ReturnType<typeof buildRoadPhysicalTopology>
} {
  const motorway = oneWayRoad('express-corridor', 400, 0, 130, [
    createLane(-1, 'shoulder', 0.75),
    createLane(-2, 'driving', 3.75),
    createLane(-3, 'driving', 3.75),
    createLane(-4, 'shoulder', 3),
  ])
  const ramp = oneWayRoad('connector-corridor', 120, -20, 70, [
    createLane(-1, 'shoulder', 0.75),
    createLane(-2, 'off-ramp', 3.75),
    createLane(-3, 'shoulder', 2),
  ])
  const network: RoadNetwork = {
    id: 'semantic-infrastructure-fixture',
    units: 'metric',
    roads: [motorway, ramp],
    junctions: [{
      id: 'generic-ramp-node',
      kind: 'common',
      ports: [
        { id: 'priority-port', roadId: motorway.id, contactPoint: 'end' },
        { id: 'minor-port', roadId: ramp.id, contactPoint: 'end' },
      ],
      connections: [],
      control: { kind: 'priority', priorityPortIds: ['priority-port'], minorControl: 'yield' },
    }],
  }
  return { network, physicalTopology: buildRoadPhysicalTopology(network) }
}

function oneWayRoad(
  id: string,
  length: number,
  y: number,
  designSpeedKph: number,
  lanes: Road['laneSections'][number]['lanes'],
): Road {
  return {
    id,
    length,
    referenceLine: { geometry: [makeLineSegment(0, 0, y, 0, length)] },
    designRanges: [{ sStart: 0, sEnd: length, limits: { designSpeedKph } }],
    laneSections: [{ id: `${id}-section`, s: 0, lanes: [createLane(0, 'center'), ...lanes] }],
  }
}
