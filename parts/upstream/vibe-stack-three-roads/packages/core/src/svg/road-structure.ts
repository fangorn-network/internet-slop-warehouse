import { sampleAdaptivePolyline } from '../geometry/adaptive-sampling.ts'
import { roadToWorld } from '../geometry/road-frame.ts'
import type { Point2, RoadNetwork, RoadStructure } from '../model.ts'

export interface RoadStructureEvidence {
  roadStructure: RoadStructure
  polygon: Point2[]
}

export function buildRoadStructureEvidence(
  network: RoadNetwork,
  structures: RoadStructure[],
  step: number,
): RoadStructureEvidence[] {
  return structures.map((roadStructure) => {
    const road = network.roads.find((candidate) => candidate.id === roadStructure.roadId)
    if (!road) throw new Error(`Road structure ${roadStructure.id} has no road ${roadStructure.roadId}`)
    const positive = boundary(road, roadStructure.sStart, roadStructure.sEnd, roadStructure.deckTMax, step)
    const negative = boundary(road, roadStructure.sStart, roadStructure.sEnd, roadStructure.deckTMin, step)
    return { roadStructure, polygon: [...positive, ...negative.reverse()] }
  })
}

function boundary(
  road: RoadNetwork['roads'][number],
  sStart: number,
  sEnd: number,
  t: number,
  step: number,
): Point2[] {
  return sampleAdaptivePolyline(
    sStart,
    sEnd,
    (s) => {
      const point = roadToWorld(road, s, t)
      return { x: point.x, y: point.y }
    },
    { maxSegmentLength: step, maxChordError: 0.01 },
  ).map((sample) => sample.point)
}
