import { sampleRoadsideDitchPlan, sampleRoadsideRetainingWallPlan } from '../geometry/roadside-feature.ts'
import type { Point2, RoadNetwork, RoadsideFeature } from '../model.ts'

export interface RoadsideFeatureEvidence {
  feature: RoadsideFeature
  polygon: Point2[]
  detailLines: Point2[][]
}

export function buildRoadsideFeatureEvidence(
  network: RoadNetwork,
  features: RoadsideFeature[],
  step: number,
): RoadsideFeatureEvidence[] {
  return features.map((feature) => {
    if (feature.kind === 'ditch') {
      const geometry = sampleRoadsideDitchPlan(network, feature, step)
      return { feature, polygon: geometry.topPolygon, detailLines: [geometry.innerBottom, geometry.outerBottom] }
    }
    const geometry = sampleRoadsideRetainingWallPlan(network, feature, step)
    return { feature, polygon: geometry.footprint, detailLines: [geometry.innerFace, geometry.outerFace] }
  })
}
