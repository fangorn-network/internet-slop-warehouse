import { sampleLanePolygons } from '../lanes/lane-geometry.ts'
import type { Point2, RoadNetwork, TrafficManagementProvenance } from '../model.ts'

export interface ClosedLaneEvidence {
  roadId: string
  sectionId: string
  laneId: number
  polygon: Point2[]
  provenance: TrafficManagementProvenance
}

export interface TemporaryRoadEvidence {
  roadId: string
  polygon: Point2[]
  provenance: TrafficManagementProvenance
}

export interface TrafficManagementEvidence {
  closedLanes: ClosedLaneEvidence[]
  temporaryRoads: TemporaryRoadEvidence[]
}

export function buildTrafficManagementEvidence(
  network: RoadNetwork,
  step: number,
): TrafficManagementEvidence {
  const closedLanes: ClosedLaneEvidence[] = []
  const temporaryRoads: TemporaryRoadEvidence[] = []

  for (const road of network.roads) {
    const polygons = sampleLanePolygons(road, step)
    if (road.operational) {
      for (const polygon of polygons) {
        temporaryRoads.push({ roadId: road.id, polygon: polygon.points, provenance: road.operational })
      }
    }
    for (const polygon of polygons) {
      const section = road.laneSections.find((candidate) => candidate.id === polygon.sectionId)
      const lane = section?.lanes.find((candidate) => candidate.id === polygon.laneId)
      if (lane?.operational?.status !== 'closed') continue
      closedLanes.push({
        roadId: road.id,
        sectionId: polygon.sectionId,
        laneId: polygon.laneId,
        polygon: polygon.points,
        provenance: lane.operational,
      })
    }
  }

  return { closedLanes, temporaryRoads }
}
