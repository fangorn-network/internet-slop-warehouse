import type { Point2 } from '../model.ts'
import type { JunctionSurface, JunctionSurfacePatch } from './junction-surfaces.ts'

export interface JunctionSurfaceClipPolygon {
  junctionId: string
  patchId?: string
  kind: JunctionSurfacePatch['kind'] | 'fallback'
  roadIds: string[]
  polygon: Point2[]
  connectionId?: string
  fromLaneId?: number
  toLaneId?: number
  conflictZoneId?: string
}

export function junctionSurfacesForRoad(junctionSurfaces: JunctionSurface[], roadId: string): JunctionSurface[] {
  return junctionSurfaces.flatMap((surface) => {
    const sourcePatches = surface.patches ?? []
    const patches = sourcePatches.filter((patch) => patch.roadIds.includes(roadId))
    if (patches.length > 0) return [{ ...surface, patches }]
    return sourcePatches.length === 0 && surface.roadIds.includes(roadId) ? [{ ...surface, patches: [] }] : []
  })
}

export function junctionSurfaceClipPolygons(junctionSurfaces: JunctionSurface[]): JunctionSurfaceClipPolygon[] {
  return junctionSurfaces.flatMap((surface): JunctionSurfaceClipPolygon[] => {
    const patches = surface.patches ?? []
    if (patches.length === 0) {
      return [{
        junctionId: surface.junctionId,
        kind: 'fallback' as const,
        roadIds: surface.roadIds,
        polygon: surface.polygon,
      }]
    }
    return patches.map((patch) => ({
      junctionId: surface.junctionId,
      patchId: patch.id,
      kind: patch.kind,
      roadIds: patch.roadIds,
      polygon: patch.polygon,
      connectionId: patch.connectionId,
      fromLaneId: patch.fromLaneId,
      toLaneId: patch.toLaneId,
      conflictZoneId: patch.conflictZoneId,
    }))
  })
}

export function junctionSurfacePavementClipPolygons(junctionSurfaces: JunctionSurface[]): JunctionSurfaceClipPolygon[] {
  return junctionSurfaces.flatMap((surface): JunctionSurfaceClipPolygon[] => {
    const patches = surface.patches ?? []
    const connectionPatches = patches.filter((patch) => patch.kind === 'connection')
    if (connectionPatches.length === 0) return junctionSurfaceClipPolygons([surface])
    return junctionSurfaceClipPolygons([{ ...surface, patches: connectionPatches }])
  })
}
