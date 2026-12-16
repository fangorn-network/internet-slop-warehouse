import type { JunctionControlPlan, JunctionSurfaceElevation, Lane, Point2 } from '../model.ts'
import type { JunctionIntent, JunctionPort, JunctionTrafficStreamIntent } from './document.ts'

export interface CrossingStreamJunctionSpec {
  id: string
  name?: string
  ports: Array<Required<Pick<JunctionPort, 'id' | 'roadId' | 'contactPoint'>> & Pick<JunctionPort, 's'>>
  streams: JunctionTrafficStreamIntent[]
  priorityRoadIds?: string[]
  control?: JunctionControlPlan
  surfacePolygon?: Point2[]
  surfaceLaneType?: Lane['type']
  surfaceElevation?: JunctionSurfaceElevation
}

/** Creates a typed crossing node from continuous participant streams, without turn connectors. */
export function createCrossingJunctionIntent(spec: CrossingStreamJunctionSpec): JunctionIntent {
  if (!spec.id || spec.ports.length < 2 || spec.streams.length < 2) throw new Error('Crossing junction needs an ID, two ports, and two streams')
  const portIds = new Set<string>()
  for (const port of spec.ports) {
    if (!port.id || !port.roadId || portIds.has(port.id)) throw new Error(`Invalid or duplicate crossing port ${port.id}`)
    portIds.add(port.id)
  }
  const streamIds = new Set<string>()
  for (const stream of spec.streams) {
    const port = spec.ports.find((candidate) => candidate.id === stream.portId)
    if (!stream.id || streamIds.has(stream.id) || !port || port.roadId !== stream.roadId || !stream.laneRole) {
      throw new Error(`Invalid crossing stream ${stream.id}`)
    }
    streamIds.add(stream.id)
  }
  for (const roadId of spec.priorityRoadIds ?? []) {
    if (!spec.ports.some((port) => port.roadId === roadId)) throw new Error(`Crossing priority road ${roadId} has no port`)
  }
  return {
    id: spec.id,
    name: spec.name,
    kind: 'crossing',
    ports: structuredClone(spec.ports),
    maneuvers: [],
    trafficStreams: structuredClone(spec.streams),
    priorityRoadIds: structuredClone(spec.priorityRoadIds),
    control: structuredClone(spec.control),
    surfacePolygon: structuredClone(spec.surfacePolygon),
    surfaceLaneType: spec.surfaceLaneType,
    surfaceElevation: structuredClone(spec.surfaceElevation),
  }
}
