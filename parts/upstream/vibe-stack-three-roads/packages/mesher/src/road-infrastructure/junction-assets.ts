import type { Junction, Road, RoadNetwork } from '@three-roads/core'
import { roadLateralExtentAt } from '@three-roads/core'
import { InfrastructureInstanceCollector } from './instance-batches.ts'
import type { InfrastructureRoadSemantics } from './road-semantics.ts'
import { junctionRoadIds } from './road-semantics.ts'
import { roadPoint, roadTransform, yawQuaternion } from './road-sampling.ts'

export function addJunctionInfrastructure(
  network: RoadNetwork,
  semantics: Map<string, InfrastructureRoadSemantics>,
  collector: InfrastructureInstanceCollector,
): void {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  for (const junction of network.junctions) {
    addTerminalProtections(junction, roads, collector)
    const roadIds = junctionRoadIds(junction)
    const motorwayRoads = [...roadIds].flatMap((id) => semantics.get(id)?.motorwayLike ? [roads.get(id)!] : [])
    const rampRoads = [...roadIds].flatMap((id) => semantics.get(id)?.rampLike ? [roads.get(id)!] : [])
    if (junction.kind === 'direct' && motorwayRoads.length > 0 && rampRoads.length > 0) {
      addMotorwayExitAssets(junction, motorwayRoads, rampRoads, collector)
    }
    if (junction.kind === 'common' && rampRoads.length > 0) {
      addRampJunctionAssets(junction, rampRoads, roads, collector)
    }
  }
}

function addMotorwayExitAssets(
  junction: Junction,
  motorwayRoads: Road[],
  rampRoads: Road[],
  collector: InfrastructureInstanceCollector,
): void {
  const rampRoadIds = new Set(rampRoads.map((road) => road.id))
  const exitApproaches = motorwayRoads.filter((road) => junction.connections.some((connection) =>
    connection.incomingRoadId === road.id && rampRoadIds.has(connection.connectingRoadId)))
  for (const road of exitApproaches) {
    const contact = contactStation(junction, road)
    const inwardDirection = contact <= road.length / 2 ? 1 : -1
    const extent = roadLateralExtentAt(road, contact)
    const signT = Math.abs(extent.minimumT) > Math.abs(extent.maximumT) ? -1 : 1
    const outerT = signT < 0 ? extent.minimumT : extent.maximumT
    for (const distance of [300, 200, 100]) {
      const s = contact + inwardDirection * Math.min(distance, Math.max(15, road.length * distance / 400))
      if (s <= 5 || s >= road.length - 5) continue
      collector.add('exit-countdown-board', 'sign-blue', {
        id: `${junction.id}|exit-countdown|${road.id}|${distance}`,
        transform: roadTransform(road, s, outerT + signT * 2, { x: 0.3, y: 1.4, z: 2.2 }, 1.1),
        provenance: { sourceId: junction.id, ownerId: junction.id, roadId: road.id, junctionId: junction.id, station: s, rule: 'motorway-exit-countdown' },
      })
    }
    const advanceDistance = Math.min(150, road.length * 0.5)
    const s = Math.max(5, Math.min(road.length - 5, contact + inwardDirection * advanceDistance))
    collector.add('direction-board', 'sign-blue', {
      id: `${junction.id}|direction-board|${road.id}`,
      transform: roadTransform(road, s, outerT + signT * 2.5, { x: 0.35, y: 3.5, z: 2.5 }, 1.25),
      provenance: { sourceId: junction.id, ownerId: junction.id, roadId: road.id, junctionId: junction.id, station: s, rule: 'motorway-exit-direction-board' },
    })
  }
}

function addTerminalProtections(
  junction: Junction,
  roads: Map<string, Road>,
  collector: InfrastructureInstanceCollector,
): void {
  for (const protection of junction.terminalProtections ?? []) {
    const road = roads.get(protection.roadId)
    if (!road) continue
    const station = contactStation(junction, road)
    const marking = junction.areaMarkings?.find(({ id }) => id === protection.areaMarkingId)
    const transform = marking && marking.polygon.length === 4
      ? goreProtectionTransform(marking.polygon, roadPoint(road, station, 0).z)
      : roadTransform(road, station, 0, { x: 3, y: 0.8, z: 0.8 }, 0.1)
    collector.add(
      protection.kind,
      protection.kind === 'crash-cushion' ? 'crash-cushion-yellow' : 'guardrail',
      {
        id: protection.id,
        transform,
        provenance: {
          sourceId: protection.id,
          ownerId: junction.id,
          roadId: road.id,
          junctionId: junction.id,
          station,
          rule: 'authored-terminal-protection',
        },
      },
    )
  }
}

function goreProtectionTransform(
  polygon: Array<{ x: number; y: number }>,
  elevation: number,
) {
  const edges = polygon.map((point, index) => {
    const next = polygon[(index + 1) % polygon.length]!
    return {
      index,
      length: Math.hypot(next.x - point.x, next.y - point.y),
      midpoint: { x: (point.x + next.x) * 0.5, y: (point.y + next.y) * 0.5 },
    }
  })
  const nose = [...edges].sort((left, right) => left.length - right.length)[0]!
  const far = edges[(nose.index + 2) % edges.length]!
  return {
    position: { x: nose.midpoint.x, y: nose.midpoint.y, z: elevation + 0.1 },
    rotation: yawQuaternion(Math.atan2(far.midpoint.y - nose.midpoint.y, far.midpoint.x - nose.midpoint.x)),
    scale: { x: 3, y: 0.8, z: 0.8 },
  }
}

function addRampJunctionAssets(
  junction: Junction,
  rampRoads: Road[],
  roads: Map<string, Road>,
  collector: InfrastructureInstanceCollector,
): void {
  const priorityPorts = new Set(junction.control?.kind === 'priority' ? junction.control.priorityPortIds : [])
  for (const road of rampRoads) {
    const port = junction.ports?.find((candidate) => candidate.roadId === road.id)
    const contact = port?.s ?? (port?.contactPoint === 'start' ? 0 : road.length)
    const inside = contact <= road.length / 2 ? Math.min(8, road.length * 0.15) : Math.max(0, road.length - Math.min(8, road.length * 0.15))
    const extent = roadLateralExtentAt(road, inside)
    const outerT = Math.abs(extent.minimumT) > Math.abs(extent.maximumT) ? extent.minimumT - 1 : extent.maximumT + 1
    if (!port || !priorityPorts.has(port.id)) {
      collector.add('yield-sign', 'sign-regulatory', {
        id: `${junction.id}|yield|${road.id}`,
        transform: roadTransform(road, inside, outerT, { x: 0.12, y: 0.9, z: 2.2 }, 1.1),
        provenance: { sourceId: junction.id, ownerId: junction.id, roadId: road.id, junctionId: junction.id, station: inside, rule: 'minor-ramp-priority-control' },
      })
    }
    collector.add('no-entry-sign', 'sign-regulatory', {
      id: `${junction.id}|no-entry|${road.id}`,
      transform: roadTransform(road, inside, -outerT * 0.5, { x: 0.12, y: 0.7, z: 2.1 }, 1.05, Math.PI),
      provenance: { sourceId: junction.id, ownerId: junction.id, roadId: road.id, junctionId: junction.id, station: inside, rule: 'one-way-ramp-wrong-way-control' },
    })
  }

  const ports = junction.ports ?? []
  for (const [index, port] of ports.entries()) {
    const road = roads.get(port.roadId)
    if (!road) continue
    const s = port.s ?? (port.contactPoint === 'start' ? 0 : road.length)
    const extent = roadLateralExtentAt(road, s)
    const t = index % 2 === 0 ? extent.maximumT + 2 : extent.minimumT - 2
    collector.add('lighting-pole', 'lighting-galvanized', {
      id: `${junction.id}|lighting-pole|${port.id}`,
      transform: roadTransform(road, s, t, { x: 0.18, y: 0.18, z: 9 }),
      provenance: { sourceId: junction.id, ownerId: junction.id, roadId: road.id, junctionId: junction.id, station: s, rule: 'ramp-junction-lighting' },
    })
  }
  const anchor = rampRoads[0]
  if (!anchor) return
  const s = contactStation(junction, anchor)
  const extent = roadLateralExtentAt(anchor, s)
  collector.add('sensor-pole', 'sensor-galvanized', {
    id: `${junction.id}|sensor-pole`,
    transform: roadTransform(anchor, s, extent.maximumT + 3, { x: 0.12, y: 0.12, z: 6 }),
    provenance: { sourceId: junction.id, ownerId: junction.id, roadId: anchor.id, junctionId: junction.id, station: s, rule: 'ramp-junction-traffic-sensor' },
  })
  collector.add('utility-cabinet', 'utility-cabinet-grey', {
    id: `${junction.id}|utility-cabinet`,
    transform: roadTransform(anchor, s, extent.maximumT + 4, { x: 0.8, y: 0.5, z: 1.4 }),
    provenance: { sourceId: junction.id, ownerId: junction.id, roadId: anchor.id, junctionId: junction.id, station: s, rule: 'ramp-junction-utility-cabinet' },
  })
}

function contactStation(junction: Junction, road: Road): number {
  const port = junction.ports?.find((candidate) => candidate.roadId === road.id)
  if (port?.s !== undefined) return port.s
  if (port) return port.contactPoint === 'start' ? 0 : road.length
  const connection = junction.connections.find((candidate) => candidate.incomingRoadId === road.id || candidate.connectingRoadId === road.id)
  if (!connection) return road.length / 2
  if (connection.incomingRoadId === road.id) return connection.incomingS ?? (connection.incomingContactPoint === 'start' ? 0 : road.length)
  return connection.connectingS ?? (connection.contactPoint === 'start' ? 0 : road.length)
}
