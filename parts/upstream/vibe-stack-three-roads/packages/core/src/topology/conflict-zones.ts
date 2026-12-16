import type { ConflictZone, Road, RoadNetwork } from '../model.ts'
import { sampleRoadEnvelope } from '../lanes/lane-geometry.ts'
import { polygonArea } from './polygon-clip.ts'
import { intersectPolygons } from './polygon-boolean.ts'

export interface InferredConflictZone extends ConflictZone {
  source: 'inferred'
}

export interface ConflictZoneInferenceOptions {
  step?: number
  minArea?: number
  includeNonJunctionCrossings?: boolean
}

export function inferConflictZones(
  network: RoadNetwork,
  options: ConflictZoneInferenceOptions = {},
): InferredConflictZone[] {
  const step = options.step ?? 4
  const minArea = options.minArea ?? 0.25
  const roadEnvelopes = new Map(network.roads.map((road) => [road.id, sampleRoadEnvelope(road, step).points]))
  const zones: InferredConflictZone[] = []
  for (let i = 0; i < network.roads.length; i++) {
    for (let j = i + 1; j < network.roads.length; j++) {
      const a = network.roads[i]
      const b = network.roads[j]
      if (!options.includeNonJunctionCrossings && !roadsShareJunction(network, a, b)) continue
      const components = intersectPolygons(
        roadEnvelopes.get(a.id) ?? [],
        [roadEnvelopes.get(b.id) ?? []],
      ).filter((component) => Math.abs(polygonArea(component.outer)) >= minArea)
      for (let componentIndex = 0; componentIndex < components.length; componentIndex++) {
        zones.push({
          id: `inferred-conflict-${a.id}-${b.id}${components.length > 1 ? `-${componentIndex}` : ''}`,
          source: 'inferred',
          roadIds: [a.id, b.id],
          polygon: components[componentIndex].outer,
        })
      }
    }
  }
  return zones
}

function roadsShareJunction(network: RoadNetwork, a: Road, b: Road): boolean {
  if (a.junctionId && a.junctionId === b.junctionId) return true
  return network.junctions.some((junction) =>
    (junction.ports?.some((port) => port.roadId === a.id) && junction.ports?.some((port) => port.roadId === b.id))
    || junction.connections.some((connection) => {
      const roadIds = [connection.incomingRoadId, connection.connectingRoadId]
      return roadIds.includes(a.id) && roadIds.includes(b.id)
    }),
  )
}
