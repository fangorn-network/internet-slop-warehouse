import type { Junction, Lane, Road, RoadNetwork, RoadPhysicalTopology } from '@three-roads/core'

const TRAFFIC_LANE_TYPES = new Set<Lane['type']>([
  'driving', 'entry', 'exit', 'on-ramp', 'off-ramp', 'bus', 'shared',
])

export interface InfrastructureRoadSemantics {
  road: Road
  trafficLaneCount: number
  oneWay: boolean
  motorwayLike: boolean
  rampLike: boolean
}

export function classifyInfrastructureRoads(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
): Map<string, InfrastructureRoadSemantics> {
  const initial = new Map(network.roads.map((road) => [road.id, baseSemantics(road)]))
  const motorwayIds = new Set([...initial.values()].filter((item) => item.motorwayLike).map((item) => item.road.id))
  const adjacency = roadAdjacency(network)

  for (const item of initial.values()) {
    const explicitRampLane = item.road.laneSections.some((section) => section.lanes.some((lane) =>
      lane.type === 'entry' || lane.type === 'exit' || lane.type === 'on-ramp' || lane.type === 'off-ramp'))
    const connectedToMotorway = [...(adjacency.get(item.road.id) ?? [])].some((id) => motorwayIds.has(id))
    const designSpeed = maximumDesignSpeed(item.road)
    item.rampLike = item.oneWay
      && item.trafficLaneCount <= 2
      && !item.motorwayLike
      && (explicitRampLane || (connectedToMotorway && designSpeed >= 40 && designSpeed <= 100))
  }

  for (const corridor of physicalTopology.corridors) {
    if (!initial.has(corridor.roadId)) throw new Error(`Infrastructure corridor ${corridor.roadId} has no road`)
  }
  return initial
}

export function trafficLanes(road: Road): Lane[] {
  return road.laneSections.flatMap((section) => section.lanes.filter((lane) => TRAFFIC_LANE_TYPES.has(lane.type)))
}

export function junctionRoadIds(junction: Junction): Set<string> {
  return new Set([
    ...(junction.ports ?? []).map((port) => port.roadId),
    ...junction.connections.flatMap((connection) => [connection.incomingRoadId, connection.connectingRoadId]),
  ])
}

function baseSemantics(road: Road): InfrastructureRoadSemantics {
  const sectionCounts = road.laneSections.map((section) => section.lanes.filter((lane) => TRAFFIC_LANE_TYPES.has(lane.type)).length)
  const lanes = trafficLanes(road)
  const directions = new Set(lanes.map(travelDirection))
  directions.delete(0)
  const oneWay = lanes.length > 0 && directions.size === 1 && !lanes.some((lane) => lane.direction === 'both')
  const trafficLaneCount = Math.max(0, ...sectionCounts)
  const designSpeed = maximumDesignSpeed(road)
  const motorwayLike = oneWay
    ? trafficLaneCount >= 2 && designSpeed >= 100
    : trafficLaneCount >= 4 && designSpeed > 100
  return {
    road,
    trafficLaneCount,
    oneWay,
    motorwayLike,
    rampLike: false,
  }
}

function travelDirection(lane: Lane): -1 | 0 | 1 {
  if (lane.direction === 'both') return 0
  const standard = lane.id < 0 ? 1 : -1
  return (lane.direction === 'reversed' ? -standard : standard) as -1 | 1
}

function maximumDesignSpeed(road: Road): number {
  return Math.max(0, ...(road.designRanges ?? []).map((range) => range.limits.designSpeedKph ?? 0))
}

function roadAdjacency(network: RoadNetwork): Map<string, Set<string>> {
  const adjacency = new Map(network.roads.map((road) => [road.id, new Set<string>()]))
  const connectGroup = (ids: Iterable<string>) => {
    const values = [...new Set(ids)]
    for (const source of values) for (const target of values) if (source !== target) adjacency.get(source)?.add(target)
  }
  for (const junction of network.junctions) connectGroup(junctionRoadIds(junction))
  for (const road of network.roads) {
    for (const link of [...(road.links?.predecessors ?? []), ...(road.links?.successors ?? [])]) {
      if (link.roadId) connectGroup([road.id, link.roadId])
    }
  }
  return adjacency
}
