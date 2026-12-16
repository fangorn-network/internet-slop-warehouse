import type { RoadNetwork } from '../model.ts'
import { sampleLanePolygons } from '../lanes/lane-geometry.ts'
import { intersectPolygons, polygonComponentsArea } from '../topology/polygon-boolean.ts'

export interface ConnectorObjectClearanceViolation {
  roadId: string
  junctionId: string
  objectId: string
  overlapArea: number
}

/** Raised or excluded junction objects may not occupy a connector lane envelope. */
export function connectorObjectClearanceViolations(
  network: RoadNetwork,
  step = 0.5,
  minimumArea = 0.005,
): ConnectorObjectClearanceViolation[] {
  const blockingObjects = (network.objects ?? []).filter((object) =>
    object.junctionId
    && object.polygon
    && object.polygon.length >= 3
    && (object.kind === 'island' || object.kind === 'platform'),
  )

  return blockingObjects.flatMap((object) => network.roads
    .filter((road) => road.kind === 'connector' && road.junctionId === object.junctionId)
    .flatMap((road) => sampleLanePolygons(road, step).flatMap((laneSurface) => {
      const overlapArea = polygonComponentsArea(intersectPolygons(laneSurface.points, [object.polygon!]))
      if (overlapArea <= minimumArea) return []
      return [{
        roadId: road.id,
        junctionId: object.junctionId!,
        objectId: object.id,
        overlapArea,
      }]
    })))
}
