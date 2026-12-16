import type { SvgLayerOptions, SvgRenderOptions } from './svg-renderer.ts'

export type SvgRenderPreset =
  | 'full'
  | 'base'
  | 'topology'
  | 'movements'
  | 'conflicts'

export const SVG_RENDER_PRESETS: SvgRenderPreset[] = ['full', 'base', 'topology', 'movements', 'conflicts']

export const SVG_RENDER_PRESET_LABELS: Record<SvgRenderPreset, string> = {
  full: 'Full debug',
  base: 'Base surface',
  topology: 'Topology graph',
  movements: 'Junction movements',
  conflicts: 'Conflict zones',
}

export function svgRenderPresetOptions(preset: SvgRenderPreset): SvgRenderOptions {
  if (preset === 'full') return {}
  if (preset === 'base') {
    return withLayers({
      referenceLines: false,
      laneBoundaries: false,
      connectorRoads: false,
      laneLinks: false,
      laneCenterlines: false,
      laneSurfaces: true,
      roadSurfaces: true,
      junctionSurfaces: false,
      junctionAssemblies: true,
      junctionAssemblyDetails: false,
      junctionMovementSurfaces: false,
      junctionPortals: false,
      junctionStreams: false,
      conflictZones: false,
      markings: true,
      islands: true,
      objects: true,
      elevationLabels: false,
      gradeSeparations: true,
      weavingSections: false,
      roadStructures: true,
      roadsideFeatures: true,
    }, { inferConflictZones: false, surfaceOutlines: false, surfacePalette: 'material' })
  }
  if (preset === 'topology') {
    return withLayers({
      referenceLines: true,
      laneBoundaries: true,
      connectorRoads: true,
      laneLinks: true,
      laneCenterlines: true,
      laneSurfaces: false,
      roadSurfaces: false,
      junctionSurfaces: true,
      junctionAssemblies: false,
      junctionMovementSurfaces: false,
      junctionPortals: true,
      junctionStreams: true,
      conflictZones: false,
      markings: false,
      islands: true,
      objects: true,
      elevationLabels: false,
      gradeSeparations: true,
      weavingSections: true,
      roadStructures: true,
      roadsideFeatures: true,
    }, { inferConflictZones: false })
  }
  if (preset === 'movements') {
    return withLayers({
      referenceLines: false,
      laneBoundaries: false,
      connectorRoads: false,
      laneLinks: true,
      laneCenterlines: false,
      laneSurfaces: false,
      roadSurfaces: true,
      junctionSurfaces: true,
      junctionAssemblies: true,
      junctionAssemblyDetails: false,
      junctionMovementSurfaces: true,
      junctionPortals: true,
      junctionStreams: true,
      conflictZones: false,
      markings: false,
      islands: true,
      objects: false,
      elevationLabels: false,
      gradeSeparations: false,
      weavingSections: true,
      roadStructures: false,
      roadsideFeatures: false,
    }, { inferConflictZones: false, surfaceOutlines: false })
  }
  return withLayers({
    referenceLines: false,
    laneBoundaries: false,
    connectorRoads: false,
    laneLinks: false,
    laneCenterlines: false,
    laneSurfaces: true,
    roadSurfaces: true,
    junctionSurfaces: true,
    junctionAssemblies: true,
    junctionAssemblyDetails: false,
    junctionMovementSurfaces: false,
    junctionPortals: false,
    junctionStreams: true,
    conflictZones: true,
    markings: false,
    islands: true,
    objects: false,
    elevationLabels: false,
    gradeSeparations: false,
    weavingSections: true,
    roadStructures: false,
    roadsideFeatures: false,
  }, { inferConflictZones: false, surfaceOutlines: false })
}

function withLayers(layers: SvgLayerOptions, options: Omit<SvgRenderOptions, 'layers' | 'preset'> = {}): SvgRenderOptions {
  return { ...options, layers }
}
