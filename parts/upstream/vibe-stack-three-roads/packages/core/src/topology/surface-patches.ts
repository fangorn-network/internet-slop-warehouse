import type { Lane, Point2, RoadNetwork } from '../model.ts'
import { sampleLanePolygons, sampleRoadEnvelope } from '../lanes/lane-geometry.ts'
import { clipConvexPolygon, normalizedPolygon, polygonArea } from './polygon-clip.ts'
import { inferJunctionSurfaces, type JunctionSurface } from './junction-surfaces.ts'
import { junctionSurfacePavementClipPolygons, junctionSurfacesForRoad } from './junction-surface-geometry.ts'

export interface SurfacePatch {
  roadId: string
  outer: Point2[]
  holes: Point2[][]
  cutoutJunctionIds: string[]
}

export interface RoadSurfacePatch extends SurfacePatch {
  kind: 'road'
}

export interface LaneSurfacePatch extends SurfacePatch {
  kind: 'lane'
  sectionId: string
  laneId: number
  laneType: Lane['type']
}

export interface SurfacePatchOptions {
  step?: number
  minHoleArea?: number
  junctionSurfaces?: JunctionSurface[]
  /** Roads whose bands are emitted by a different physical owner, usually a junction. */
  excludedRoadIds?: Iterable<string>
}

export function inferRoadSurfacePatches(
  network: RoadNetwork,
  options: SurfacePatchOptions = {},
): RoadSurfacePatch[] {
  const step = options.step ?? 4
  const junctionSurfaces = options.junctionSurfaces ?? inferJunctionSurfaces(network, { step })
  const excludedRoadIds = new Set(options.excludedRoadIds ?? [])
  return network.roads.filter((road) => !excludedRoadIds.has(road.id)).flatMap((road) => {
    const roadJunctionSurfaces = road.kind === 'connector' && road.junctionId
      ? []
      : junctionSurfacesForRoad(junctionSurfaces, road.id)
    const envelope = sampleRoadEnvelope(road, step)
    if (envelope.points.length < 3) return []
    const cutouts = cutoutHoles(envelope.points, roadJunctionSurfaces, options.minHoleArea)
    return [{
      kind: 'road',
      roadId: road.id,
      outer: normalizedPolygon(envelope.points),
      holes: cutouts.map((cutout) => cutout.hole),
      cutoutJunctionIds: uniqueStrings(cutouts.map((cutout) => cutout.junctionId)),
    }]
  })
}

export function inferLaneSurfacePatches(
  network: RoadNetwork,
  options: SurfacePatchOptions = {},
): LaneSurfacePatch[] {
  const step = options.step ?? 4
  const junctionSurfaces = options.junctionSurfaces ?? inferJunctionSurfaces(network, { step })
  const excludedRoadIds = new Set(options.excludedRoadIds ?? [])
  return network.roads.filter((road) => !excludedRoadIds.has(road.id)).flatMap((road) =>
    sampleLanePolygons(road, step)
      .filter((laneSurface) => laneSurface.points.length >= 3)
      .map((laneSurface) => {
        const roadJunctionSurfaces = road.kind === 'connector' && road.junctionId
          ? []
          : junctionSurfacesForRoad(junctionSurfaces, road.id)
        const cutouts = cutoutHoles(laneSurface.points, roadJunctionSurfaces, options.minHoleArea)
        return {
          kind: 'lane',
          roadId: road.id,
          sectionId: laneSurface.sectionId,
          laneId: laneSurface.laneId,
          laneType: laneSurface.laneType,
          outer: normalizedPolygon(laneSurface.points),
          holes: cutouts.map((cutout) => cutout.hole),
          cutoutJunctionIds: uniqueStrings(cutouts.map((cutout) => cutout.junctionId)),
        }
      }),
  )
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)].sort()
}

function cutoutHoles(
  outer: Point2[],
  junctionSurfaces: JunctionSurface[],
  minHoleArea = 0.05,
): Array<{ junctionId: string; hole: Point2[] }> {
  return junctionSurfacePavementClipPolygons(junctionSurfaces).flatMap((clipPolygon) => {
    const hole = clipConvexPolygon(outer, clipPolygon.polygon)
    if (hole.length < 3 || Math.abs(polygonArea(hole)) < minHoleArea) return []
    return [{ junctionId: clipPolygon.junctionId, hole: normalizedPolygon(hole) }]
  })
}
