import type { Point2, Road, RoadNetwork, RoadsideDitch, RoadsideRetainingWall } from '../model.ts'
import { findLaneSection, laneOffsetsAt } from '../lanes/lane-geometry.ts'
import { roadToWorld } from './road-frame.ts'

export interface RoadsideDitchCrossSection {
  s: number
  pavementEdgeT: number
  innerTopT: number
  innerBottomT: number
  outerBottomT: number
  outerTopT: number
  depth: number
}

export interface RoadsideDitchPlanGeometry {
  feature: RoadsideDitch
  topPolygon: Point2[]
  innerBottom: Point2[]
  outerBottom: Point2[]
}

export interface RoadsideRetainingWallCrossSection {
  s: number
  pavementEdgeT: number
  innerFaceT: number
  outerFaceT: number
  height: number
}

export interface RoadsideRetainingWallPlanGeometry {
  feature: RoadsideRetainingWall
  footprint: Point2[]
  innerFace: Point2[]
  outerFace: Point2[]
}

export function roadsideDitchCrossSectionAt(
  road: Road,
  feature: RoadsideDitch,
  s: number,
): RoadsideDitchCrossSection {
  const station = Math.max(feature.sStart, Math.min(feature.sEnd, s))
  const section = findLaneSection(road, station)
  const lane = section.lanes.find((candidate) => candidate.sourceRole === feature.laneRole)
  if (!lane || lane.id === 0) throw new Error(`Ditch ${feature.id} cannot resolve lane role ${feature.laneRole} at s=${station}`)
  const pavementEdgeT = laneOffsetsAt(section, lane.id, station - section.s).outer
  const sign = lane.id > 0 ? 1 : -1
  const bankRun = feature.depth * feature.sideSlope
  const innerTopT = pavementEdgeT + sign * feature.gap
  const innerBottomT = innerTopT + sign * bankRun
  const outerBottomT = innerBottomT + sign * feature.bottomWidth
  const outerTopT = outerBottomT + sign * bankRun
  return { s: station, pavementEdgeT, innerTopT, innerBottomT, outerBottomT, outerTopT, depth: feature.depth }
}

export function sampleRoadsideDitchPlan(
  network: RoadNetwork,
  feature: RoadsideDitch,
  step = 2,
): RoadsideDitchPlanGeometry {
  const road = network.roads.find((candidate) => candidate.id === feature.roadId)
  if (!road) throw new Error(`Ditch ${feature.id} has no road ${feature.roadId}`)
  const sections = samples(feature.sStart, feature.sEnd, step).map((s) => roadsideDitchCrossSectionAt(road, feature, s))
  const innerTop = sections.map((section) => point2(roadToWorld(road, section.s, section.innerTopT)))
  const outerTop = sections.map((section) => point2(roadToWorld(road, section.s, section.outerTopT)))
  return {
    feature,
    topPolygon: [...innerTop, ...outerTop.reverse()],
    innerBottom: sections.map((section) => point2(roadToWorld(road, section.s, section.innerBottomT, -section.depth))),
    outerBottom: sections.map((section) => point2(roadToWorld(road, section.s, section.outerBottomT, -section.depth))),
  }
}

export function roadsideRetainingWallCrossSectionAt(
  road: Road,
  feature: RoadsideRetainingWall,
  s: number,
): RoadsideRetainingWallCrossSection {
  const station = Math.max(feature.sStart, Math.min(feature.sEnd, s))
  const section = findLaneSection(road, station)
  const lane = section.lanes.find((candidate) => candidate.sourceRole === feature.laneRole)
  if (!lane || lane.id === 0) throw new Error(`Retaining wall ${feature.id} cannot resolve lane role ${feature.laneRole} at s=${station}`)
  const pavementEdgeT = laneOffsetsAt(section, lane.id, station - section.s).outer
  const sign = lane.id > 0 ? 1 : -1
  const innerFaceT = pavementEdgeT + sign * feature.gap
  const outerFaceT = innerFaceT + sign * feature.thickness
  const ratio = (station - feature.sStart) / (feature.sEnd - feature.sStart)
  const height = feature.heightStart + (feature.heightEnd - feature.heightStart) * ratio
  return { s: station, pavementEdgeT, innerFaceT, outerFaceT, height }
}

export function sampleRoadsideRetainingWallPlan(
  network: RoadNetwork,
  feature: RoadsideRetainingWall,
  step = 2,
): RoadsideRetainingWallPlanGeometry {
  const road = network.roads.find((candidate) => candidate.id === feature.roadId)
  if (!road) throw new Error(`Retaining wall ${feature.id} has no road ${feature.roadId}`)
  const sections = samples(feature.sStart, feature.sEnd, step)
    .map((s) => roadsideRetainingWallCrossSectionAt(road, feature, s))
  const innerFace = sections.map((section) => point2(roadToWorld(road, section.s, section.innerFaceT)))
  const outerFace = sections.map((section) => point2(roadToWorld(road, section.s, section.outerFaceT)))
  return { feature, footprint: [...innerFace, ...[...outerFace].reverse()], innerFace, outerFace }
}

function samples(start: number, end: number, step: number): number[] {
  const count = Math.max(1, Math.ceil((end - start) / Math.max(0.1, step)))
  return Array.from({ length: count + 1 }, (_, index) => start + (end - start) * index / count)
}

function point2(point: { x: number; y: number }): Point2 {
  return { x: point.x, y: point.y }
}
