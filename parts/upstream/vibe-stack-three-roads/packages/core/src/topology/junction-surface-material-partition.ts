import type { Lane, Point2 } from '../model.ts'
import type {
  JunctionAssemblyHole,
  JunctionAssemblyLaneTypeSurface,
} from './junction-assembly-surfaces.ts'
import type { JunctionSurfacePatch } from './junction-surfaces.ts'
import {
  MINIMUM_POLYGON_COMPONENT_AREA,
  polygonComponentsArea,
  subtractPolygonComponents,
  subtractPolygons,
  unionPolygons,
  type PolygonWithHoles,
} from './polygon-boolean.ts'

const PERIMETER_LANE_TYPES = new Set<Lane['type']>(['shoulder', 'border'])
const CROSS_SECTION_MORPH_LANE_TYPES = new Set<Lane['type']>(['shoulder', 'median'])
const FALLBACK_RESIDUAL_LANE_TYPES = new Set<Lane['type']>(['border', 'sidewalk'])

export interface JunctionConnectorMaterialBand {
  laneType: Lane['type']
  surface?: Lane['surface']
  polygon: Point2[]
}

interface MaterialPolygon extends JunctionConnectorMaterialBand {
  key: string
  isFallback?: boolean
}

interface MaterialGroup {
  key: string
  laneType: Lane['type']
  surface?: Lane['surface']
  polygons: Point2[][]
}

/**
 * Partitions a junction assembly into non-overlapping material regions.
 *
 * Connector bands are authoritative source geometry. Travelled connector
 * bands win over perimeter bands, perimeter bands win over the generic
 * fallback hull, and ordinary authored/derived pavement retains the previous
 * precedence over curb and shoulder bands. This lets a shoulder taper carve
 * an asphalt fallback without allowing it to paint over an explicit driving
 * connector where their numerical envelopes overlap.
 */
export function partitionJunctionSurfaceMaterials(
  connectorBands: readonly JunctionConnectorMaterialBand[],
  patches: readonly JunctionSurfacePatch[],
  holes: readonly JunctionAssemblyHole[],
  assemblyComponents: readonly PolygonWithHoles[],
): JunctionAssemblyLaneTypeSurface[] {
  const crossSectionMorph = connectorBands.some((band) =>
    CROSS_SECTION_MORPH_LANE_TYPES.has(band.laneType))
  const mixedOrdinaryFallback = patches.some((patch) => patch.id.startsWith('surface-fallback|'))
    && connectorBands.some((band) => FALLBACK_RESIDUAL_LANE_TYPES.has(band.laneType))
  if (!crossSectionMorph && !mixedOrdinaryFallback) {
    return partitionLegacyJunctionMaterials(connectorBands, patches, holes, assemblyComponents)
  }

  const explicitPolygons = [
    ...connectorBands.map((band): MaterialPolygon => ({
      ...band,
      key: materialKey(band),
    })),
    ...patches.flatMap((patch): MaterialPolygon[] => {
      if (!patch.laneType
        || patch.id.startsWith('movement-band|')
        || patch.id.startsWith('surface-fallback|')) return []
      const band = {
        laneType: patch.laneType,
        ...(patch.surface !== undefined ? { surface: patch.surface } : {}),
        polygon: patch.polygon,
      }
      return [{
        ...band,
        key: materialKey(band),
      }]
    }),
  ]
  const fallbackPolygons = patches.flatMap((patch): MaterialPolygon[] => {
    if (!patch.laneType || !patch.id.startsWith('surface-fallback|')) return []
    const band = {
      laneType: patch.laneType,
      ...(patch.surface !== undefined ? { surface: patch.surface } : {}),
      polygon: patch.polygon,
    }
    return [{ ...band, key: materialKey(band) }]
  })
  const orderedGroups = groupedMaterialPolygons([...explicitPolygons, ...fallbackPolygons])
  if (orderedGroups.length === 1
    && holes.length === 0
    && !PERIMETER_LANE_TYPES.has(orderedGroups[0]!.laneType)) {
    return [{
      laneType: orderedGroups[0]!.laneType,
      ...(orderedGroups[0]!.surface !== undefined ? { surface: orderedGroups[0]!.surface } : {}),
      components: [...assemblyComponents],
    }]
  }

  const holePolygons = holes.map((hole) => hole.polygon)
  const nonPerimeterPolygons = explicitPolygons
    .filter((surface) => !PERIMETER_LANE_TYPES.has(surface.laneType))
    .map((surface) => surface.polygon)
  const explicitGroups = groupedMaterialPolygons(explicitPolygons)
  const visibleExplicit = new Map(explicitGroups.map((group) => [
    group.key,
    significantComponents(
      unionPolygons(group.polygons).flatMap((component) => subtractPolygons(component.outer, [
        ...component.holes,
        ...holePolygons,
        ...(PERIMETER_LANE_TYPES.has(group.laneType) ? nonPerimeterPolygons : []),
      ])),
    ),
  ]))
  const componentsByKey = new Map(visibleExplicit)

  for (const fallbackGroup of groupedMaterialPolygons(fallbackPolygons)) {
    const sameKeyExplicit = explicitGroups.find((group) => group.key === fallbackGroup.key)?.polygons ?? []
    const visibleOtherMaterials = [...visibleExplicit.entries()]
      .filter(([key]) => key !== fallbackGroup.key)
      .flatMap(([, components]) => components)
    const clips: PolygonWithHoles[] = [
      ...holes.map((hole) => ({ outer: hole.polygon, holes: [] })),
      ...visibleOtherMaterials,
    ]
    const components = unionPolygons([...fallbackGroup.polygons, ...sameKeyExplicit])
      .flatMap((component) => subtractPolygonComponents(component.outer, [
        ...component.holes.map((hole) => ({ outer: hole, holes: [] })),
        ...clips,
      ]))
    componentsByKey.set(fallbackGroup.key, components)
  }

  return orderedGroups.flatMap((group): JunctionAssemblyLaneTypeSurface[] => {
    const components = componentsByKey.get(group.key) ?? []
    if (components.length === 0) return []
    return [{
      laneType: group.laneType,
      ...(group.surface !== undefined ? { surface: group.surface } : {}),
      components,
    }]
  })
}

/**
 * Preserves the original junction material construction for ordinary nodes.
 *
 * Exact border and sidewalk connector polygons already fit the authored
 * pavement envelope and do not need the residual-fill carving used by
 * motorway transitions. Mixed-material nodes with an active recovery hull are
 * routed through the residual path above; driving-only compact nodes stay here.
 */
function partitionLegacyJunctionMaterials(
  connectorBands: readonly JunctionConnectorMaterialBand[],
  patches: readonly JunctionSurfacePatch[],
  holes: readonly JunctionAssemblyHole[],
  assemblyComponents: readonly PolygonWithHoles[],
): JunctionAssemblyLaneTypeSurface[] {
  const typedPolygons = [
    ...connectorBands.map((band): MaterialPolygon => ({
      ...band,
      key: materialKey(band),
    })),
    ...patches.flatMap((patch): MaterialPolygon[] => {
      // Connector bands already carry every movement patch into this
      // partition. Re-adding their mirrored patch records doubles the polygon
      // union workload without adding any surface area.
      if (!patch.laneType || patch.id.startsWith('movement-band|')) return []
      const band = {
        laneType: patch.laneType,
        ...(patch.surface !== undefined ? { surface: patch.surface } : {}),
        polygon: patch.polygon,
      }
      return [{
        ...band,
        key: materialKey(band),
        isFallback: patch.id.startsWith('surface-fallback|'),
      }]
    }),
  ]
  const groups = groupedMaterialPolygons(typedPolygons)
  if (groups.length === 1
    && holes.length === 0
    && !PERIMETER_LANE_TYPES.has(groups[0]!.laneType)) {
    return [{
      laneType: groups[0]!.laneType,
      ...(groups[0]!.surface !== undefined ? { surface: groups[0]!.surface } : {}),
      components: [...assemblyComponents],
    }]
  }

  const occupiedPavement = typedPolygons
    .filter((surface) => !surface.isFallback && !PERIMETER_LANE_TYPES.has(surface.laneType))
    .map((surface) => surface.polygon)
  return groups.flatMap((group): JunctionAssemblyLaneTypeSurface[] => {
    const components = unionPolygons(group.polygons)
      .flatMap((component) => subtractPolygons(component.outer, [
        ...component.holes,
        ...holes.map((hole) => hole.polygon),
        ...(PERIMETER_LANE_TYPES.has(group.laneType) ? occupiedPavement : []),
      ]))
    if (components.length === 0) return []
    return [{
      laneType: group.laneType,
      ...(group.surface !== undefined ? { surface: group.surface } : {}),
      components,
    }]
  })
}

function groupedMaterialPolygons(polygons: readonly MaterialPolygon[]): MaterialGroup[] {
  const groups = new Map<string, MaterialGroup>()
  for (const polygon of polygons) {
    const group = groups.get(polygon.key) ?? {
      key: polygon.key,
      laneType: polygon.laneType,
      ...(polygon.surface !== undefined ? { surface: polygon.surface } : {}),
      polygons: [],
    }
    group.polygons.push(polygon.polygon)
    groups.set(polygon.key, group)
  }
  return [...groups.values()]
}

function materialKey(surface: Pick<JunctionConnectorMaterialBand, 'laneType' | 'surface'>): string {
  return `${surface.laneType}\u0000${surface.surface ?? ''}`
}

function significantComponents(components: PolygonWithHoles[]): PolygonWithHoles[] {
  return components.filter((component) =>
    polygonComponentsArea([component]) > MINIMUM_POLYGON_COMPONENT_AREA)
}
