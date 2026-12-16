import type { Lane, Point2, RoadNetwork, RoadObject } from '../model.ts'
import { roadToWorld } from '../geometry/road-frame.ts'
import { sampleLanePolygons } from '../lanes/lane-geometry.ts'
import type { JunctionMovementSurface } from './junction-movement-surfaces.ts'
import { inferJunctionMovementSurfaces } from './junction-movement-surfaces.ts'
import type { JunctionPortal } from './junction-portals.ts'
import { inferJunctionSurfaces, type JunctionSurface } from './junction-surfaces.ts'
import { normalizedPolygon, polygonArea } from './polygon-clip.ts'
import { pointInPolygon } from './path-clipping.ts'
import { subtractPolygons, unionPolygons, type PolygonWithHoles } from './polygon-boolean.ts'

export interface JunctionLanePatch {
  roadId: string
  sectionId: string
  laneId: number
  laneType: Lane['type']
  surface?: Lane['surface']
  surfacePatchId?: string
  polygon: Point2[]
}

export interface JunctionAssemblyHole {
  id: string
  roadId: string
  objectKind: RoadObject['kind']
  polygon: Point2[]
}

export interface JunctionAssemblyBoundaryEdge {
  id: string
  kind: 'portal' | 'movement' | 'lane-patch' | 'hole' | 'outer'
  points: Point2[]
  roadId?: string
  laneId?: number
  movementId?: string
  objectId?: string
}

export interface JunctionAssemblySurfacePart {
  id: string
  kind: 'lane-patch' | 'movement' | 'lane-continuation'
  laneType: Lane['type']
  surface?: Lane['surface']
  polygon: Point2[]
  holes: JunctionAssemblyHole[]
  roadId?: string
  sectionId?: string
  laneId?: number
  surfacePatchId?: string
  movementId?: string
}

export interface JunctionAssemblyLaneTypeSurface {
  laneType: Lane['type']
  surface?: Lane['surface']
  components: PolygonWithHoles[]
}

export interface JunctionAssemblySurface {
  junctionId: string
  components: PolygonWithHoles[]
  outer: Point2[]
  holes: JunctionAssemblyHole[]
  surfaceParts: JunctionAssemblySurfacePart[]
  laneTypeSurfaces: JunctionAssemblyLaneTypeSurface[]
  lanePatches: JunctionLanePatch[]
  movementSurfaces: JunctionMovementSurface[]
  boundaryEdges: JunctionAssemblyBoundaryEdge[]
  fallbackSurface: JunctionSurface
}

export interface JunctionAssemblySurfaceOptions {
  step?: number
  minPatchArea?: number
  junctionSurfaces?: JunctionSurface[]
  junctionPortals?: JunctionPortal[]
  movementSurfaces?: JunctionMovementSurface[]
}

export function inferJunctionAssemblySurfaces(
  network: RoadNetwork,
  options: JunctionAssemblySurfaceOptions = {},
): JunctionAssemblySurface[] {
  const step = options.step ?? 2
  const minPatchArea = options.minPatchArea ?? 0.01
  const junctionSurfaces = options.junctionSurfaces ?? inferJunctionSurfaces(network, { step })
  const movementSurfaces = options.movementSurfaces ?? inferJunctionMovementSurfaces(network, { step, junctionSurfaces })

  return junctionSurfaces.flatMap((surface) => {
    const lanePatches = connectorLanePatches(network, surface.junctionId, step, minPatchArea)
    const holes = assemblyHoles(network, surface, minPatchArea)
    const authoredPavement = surface.patches
      .filter((patch) => patch.kind === 'authored')
      .map((patch) => patch.polygon)
    const sourcePolygons = lanePatches.length > 0 || authoredPavement.length > 0
      ? [...authoredPavement, ...lanePatches.map((patch) => patch.polygon)]
      : surface.components.map((component) => component.outer)
    const union = unionPolygons(sourcePolygons)
    const components = cutAssemblyHoles(union, holes)
    if (components.length === 0) return []
    const largest = [...components].sort((a, b) => componentArea(b) - componentArea(a))[0]
    const surfaceParts = lanePatches.map((patch): JunctionAssemblySurfacePart => ({
      id: `lane-patch|${surface.junctionId}|${patch.roadId}|${patch.sectionId}|${patch.laneId}`,
      kind: 'lane-patch',
      roadId: patch.roadId,
      sectionId: patch.sectionId,
      laneId: patch.laneId,
      laneType: patch.laneType,
      ...(patch.surface !== undefined ? { surface: patch.surface } : {}),
      polygon: patch.polygon,
      holes: holes.filter((hole) => pointInPolygon(centroid(hole.polygon), patch.polygon, true)),
    }))
    const laneTypeSurfaces = groupedLaneTypeSurfaces([
      ...lanePatches,
      ...surface.patches.flatMap((patch) => patch.kind === 'authored' && patch.laneType
        ? [{ laneType: patch.laneType, surface: patch.surface, polygon: patch.polygon }]
        : []),
    ], holes)

    return [{
      junctionId: surface.junctionId,
      components,
      outer: largest.outer,
      holes,
      surfaceParts,
      laneTypeSurfaces,
      lanePatches,
      movementSurfaces: movementSurfaces.filter((movement) => movement.junctionId === surface.junctionId),
      boundaryEdges: assemblyBoundaryEdges(surface.junctionId, components, lanePatches, holes),
      fallbackSurface: surface,
    }]
  })
}

function groupedLaneTypeSurfaces(
  patches: Array<{ laneType: Lane['type']; surface?: Lane['surface']; polygon: Point2[] }>,
  holes: JunctionAssemblyHole[],
): JunctionAssemblyLaneTypeSurface[] {
  const groups = groupedSurfacePatches(patches)
  return groups.map((group) => ({
    laneType: group.laneType,
    ...(group.surface !== undefined ? { surface: group.surface } : {}),
    components: unionPolygons(group.polygons)
      .flatMap((component) => subtractPolygons(component.outer, [
        ...component.holes,
        ...holes.map((hole) => hole.polygon),
      ])),
  }))
}

function connectorLanePatches(
  network: RoadNetwork,
  junctionId: string,
  step: number,
  minPatchArea: number,
): JunctionLanePatch[] {
  return network.roads
    .filter((road) => road.kind === 'connector' && road.junctionId === junctionId)
    .flatMap((road) => sampleLanePolygons(road, step).flatMap((laneSurface) => {
      if (Math.abs(polygonArea(laneSurface.points)) < minPatchArea) return []
      const lane = road.laneSections.find((section) => section.id === laneSurface.sectionId)
        ?.lanes.find((candidate) => candidate.id === laneSurface.laneId)
      return [{
        roadId: road.id,
        sectionId: laneSurface.sectionId,
        laneId: laneSurface.laneId,
        laneType: laneSurface.laneType,
        ...(lane?.surface !== undefined ? { surface: lane.surface } : {}),
        polygon: normalizedPolygon(laneSurface.points),
      }]
    }))
}

function groupedSurfacePatches(
  patches: Array<{ laneType: Lane['type']; surface?: Lane['surface']; polygon: Point2[] }>,
): Array<{ laneType: Lane['type']; surface?: Lane['surface']; polygons: Point2[][] }> {
  const groups = new Map<string, { laneType: Lane['type']; surface?: Lane['surface']; polygons: Point2[][] }>()
  for (const patch of patches) {
    const key = `${patch.laneType}\u0000${patch.surface ?? ''}`
    const group = groups.get(key) ?? { laneType: patch.laneType, surface: patch.surface, polygons: [] }
    group.polygons.push(patch.polygon)
    groups.set(key, group)
  }
  return [...groups.values()]
}

function cutAssemblyHoles(
  components: PolygonWithHoles[],
  holes: JunctionAssemblyHole[],
): PolygonWithHoles[] {
  return components.flatMap((component) => subtractPolygons(
    component.outer,
    [...component.holes, ...holes.map((hole) => hole.polygon)],
  ))
}

function assemblyHoles(
  network: RoadNetwork,
  surface: JunctionSurface,
  minPatchArea: number,
): JunctionAssemblyHole[] {
  const roadIds = new Set(surface.roadIds)
  const roadHoles = network.roads
    .filter((road) => roadIds.has(road.id) || road.junctionId === surface.junctionId)
    .flatMap((road) => (road.objects ?? []).flatMap((object) => {
      if (object.kind !== 'island' && object.kind !== 'platform') return []
      const polygon = object.polygon ?? objectFootprint(road, object)
      if (!polygon || polygon.length < 3 || Math.abs(polygonArea(polygon)) < minPatchArea) return []
      return [{
        id: object.id,
        roadId: road.id,
        objectKind: object.kind,
        polygon: normalizedPolygon(polygon),
      }]
    }))
  const junctionHoles = (network.objects ?? []).flatMap((object) => {
    if (object.junctionId !== surface.junctionId || (object.kind !== 'island' && object.kind !== 'platform')) return []
    const polygon = object.polygon
    if (!polygon || polygon.length < 3 || Math.abs(polygonArea(polygon)) < minPatchArea) return []
    return [{
      id: object.id,
      roadId: `junction:${surface.junctionId}`,
      objectKind: object.kind,
      polygon: normalizedPolygon(polygon),
    }]
  })
  return [...roadHoles, ...junctionHoles]
}

function assemblyBoundaryEdges(
  junctionId: string,
  components: PolygonWithHoles[],
  lanePatches: JunctionLanePatch[],
  holes: JunctionAssemblyHole[],
): JunctionAssemblyBoundaryEdge[] {
  return [
    ...components.flatMap((component, index): JunctionAssemblyBoundaryEdge[] => [
      { id: `outer|${junctionId}|${index}`, kind: 'outer', points: component.outer },
      ...component.holes.map((hole, holeIndex) => ({
        id: `component-hole|${junctionId}|${index}|${holeIndex}`,
        kind: 'hole' as const,
        points: hole,
      })),
    ]),
    ...lanePatches.map((patch): JunctionAssemblyBoundaryEdge => ({
      id: `lane-patch|${junctionId}|${patch.roadId}|${patch.sectionId}|${patch.laneId}`,
      kind: 'lane-patch',
      roadId: patch.roadId,
      laneId: patch.laneId,
      points: patch.polygon,
    })),
    ...holes.map((hole): JunctionAssemblyBoundaryEdge => ({
      id: `hole|${junctionId}|${hole.roadId}|${hole.id}`,
      kind: 'hole',
      roadId: hole.roadId,
      objectId: hole.id,
      points: hole.polygon,
    })),
  ]
}

function objectFootprint(road: RoadNetwork['roads'][number], object: RoadObject): Point2[] | undefined {
  if (!object.length || !object.width) return undefined
  const corners: Point2[] = []
  for (const [along, across] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const point = roadToWorld(
      road,
      object.s + (object.length / 2) * along,
      object.t + (object.width / 2) * across,
      object.height ?? 0,
    )
    corners.push({ x: point.x, y: point.y })
  }
  return corners
}

function componentArea(component: PolygonWithHoles): number {
  return Math.abs(polygonArea(component.outer))
    - component.holes.reduce((sum, hole) => sum + Math.abs(polygonArea(hole)), 0)
}

function centroid(polygon: Point2[]): Point2 {
  const sum = polygon.reduce((acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y }), { x: 0, y: 0 })
  return { x: sum.x / polygon.length, y: sum.y / polygon.length }
}
