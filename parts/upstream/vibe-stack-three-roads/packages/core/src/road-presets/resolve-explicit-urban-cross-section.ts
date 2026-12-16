import type { RoadTemplate, RoadTemplateLane } from '../authoring-document/document.ts'
import type {
  UrbanCrossSectionBand,
  UrbanCrossSectionBandKind,
  UrbanCrossSectionRecipe,
} from './urban-cross-section-recipe.ts'
import {
  resolveUrbanBandGeometries,
  type ResolvedUrbanBandGeometry,
} from './resolve-urban-band-geometry.ts'

type ExplicitBands = NonNullable<UrbanCrossSectionRecipe['bands']>

/** Resolves visible bands and their optional generated curb transitions. */
export function resolveExplicitUrbanCrossSection(bands: ExplicitBands): RoadTemplate {
  const ordered = [...bands].sort(compareBandPosition)
  const geometries = resolveUrbanBandGeometries(ordered)
  const lanes = (['left', 'right'] as const).flatMap((side) => {
    let order = 0
    return ordered.filter((band) => band.side === side).flatMap((band) => {
      const result: RoadTemplateLane[] = []
      const geometry = geometries.get(band.id) ?? {}
      if (geometry.curb) result.push(generatedCurbLane(band, geometry, ++order))
      result.push(resolveBand(band, bands, geometry, ++order))
      return result
    })
  })
  if (new Set(lanes.map(({ role }) => role)).size !== lanes.length) {
    throw new Error('Urban cross-section lane roles must remain unique after implicit curb generation')
  }
  return {
    id: `urban-bands|${ordered.map(bandSignature).join('|')}`,
    name: 'Composed urban cross-section',
    lanes,
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 80, maximumGrade: 0.08 },
  }
}

function resolveBand(
  band: UrbanCrossSectionBand,
  bands: ExplicitBands,
  geometry: ResolvedUrbanBandGeometry,
  order: number,
): RoadTemplateLane {
  const exactSource = band.laneType !== undefined
  const markings = resolvedBoundaryMarkings(band, bands, exactSource)
  const access = band.access !== undefined
    ? structuredClone(band.access)
    : exactSource ? undefined : defaultAccess(band.kind)
  const surface = band.surface ?? (exactSource ? undefined : defaultSurface(band.kind))
  return {
    role: band.role ?? band.id,
    side: band.side,
    order,
    type: band.laneType ?? laneTypeForBandKind(band.kind),
    width: band.width,
    direction: laneDirection(band.side, band.direction),
    ...(surface !== undefined ? { surface } : {}),
    ...(geometry.verticalEdges !== undefined ? { verticalEdges: geometry.verticalEdges } : {}),
    ...(geometry.level !== undefined ? { level: geometry.level } : {}),
    ...(geometry.heights !== undefined ? { heights: geometry.heights } : {}),
    ...(access !== undefined ? { access } : {}),
    ...(band.priorityParticipants !== undefined
      ? { priorityParticipants: structuredClone(band.priorityParticipants) }
      : {}),
    ...(markings !== undefined ? { boundaryMarkings: markings } : {}),
  }
}

function generatedCurbLane(
  band: UrbanCrossSectionBand,
  geometry: ResolvedUrbanBandGeometry,
  order: number,
): RoadTemplateLane {
  const curb = geometry.curb!
  return {
    role: curb.role ?? `${band.role ?? band.id}|curb`,
    side: band.side,
    order,
    type: 'border',
    width: curb.width,
    direction: 'both',
    level: true,
    heights: structuredClone(geometry.curbHeights),
  }
}

export function laneTypeForBandKind(kind: UrbanCrossSectionBandKind): RoadTemplateLane['type'] {
  if (kind === 'car') return 'driving'
  if (kind === 'bicycle') return 'biking'
  if (kind === 'platform') return 'sidewalk'
  if (kind === 'green') return 'border'
  if (kind === 'separator') return 'median'
  return kind
}

function laneDirection(
  side: UrbanCrossSectionBand['side'],
  direction: UrbanCrossSectionBand['direction'],
): RoadTemplateLane['direction'] {
  if (direction === 'both') return 'both'
  const defaultDirection = side === 'right' ? 'forward' : 'opposite'
  return direction === defaultDirection ? 'standard' : 'reversed'
}

function defaultAccess(kind: UrbanCrossSectionBandKind): RoadTemplateLane['access'] {
  if (kind === 'car') return ['car', 'bus', 'emergency']
  if (kind === 'bus') return ['bus', 'emergency']
  if (kind === 'bicycle') return ['bicycle']
  if (kind === 'tram') return ['tram', 'emergency']
  if (kind === 'rail') return ['tram']
  if (kind === 'sidewalk' || kind === 'platform') return ['pedestrian']
  if (kind === 'parking') return ['car']
  if (kind === 'median' || kind === 'separator' || kind === 'green' || kind === 'border') return []
  return undefined
}

function defaultSurface(kind: UrbanCrossSectionBandKind): RoadTemplateLane['surface'] {
  if (kind === 'rail') return 'rail-bed'
  if (kind === 'platform') return 'platform'
  if (kind === 'green') return 'grass'
  if (kind === 'separator') return 'concrete'
  return undefined
}

function resolvedBoundaryMarkings(
  band: UrbanCrossSectionBand,
  bands: ExplicitBands,
  exactSource: boolean,
): RoadTemplateLane['boundaryMarkings'] {
  const exact = band.boundaryMarkings === undefined
    ? undefined
    : structuredClone(band.boundaryMarkings)
  if (!band.markings) return exact ?? (exactSource ? undefined : derivedMarkings(band, bands))
  let resolved = exact ?? (exactSource ? [] : derivedMarkings(band, bands))
  for (const boundary of ['inner', 'outer'] as const) {
    const override = band.markings?.[boundary]
    if (override === undefined) continue
    resolved = resolved.filter((marking) => marking.boundary !== boundary)
    if (override === 'none') continue
    resolved.push({
      id: `${band.id}-${boundary}`,
      kind: override,
      boundary,
      width: override === 'edge' ? 0.15 : 0.12,
      ...(override === 'solid' || override === 'edge' ? { laneChange: 'none' as const } : {}),
    })
  }
  return resolved
}

function derivedMarkings(
  band: UrbanCrossSectionBand,
  bands: ExplicitBands,
): NonNullable<RoadTemplateLane['boundaryMarkings']> {
  const inner = bands.find((candidate) => candidate.side === band.side && candidate.order === band.order - 1)
  const outer = bands.find((candidate) => candidate.side === band.side && candidate.order === band.order + 1)
  if (band.kind === 'car') return (!inner && band.side === 'right')
    || inner && (inner.kind === 'car' || inner.kind === 'bus')
    ? [{ id: `${band.id}-inner`, kind: 'broken', boundary: 'inner', width: 0.12 }]
    : []
  if (band.kind === 'bus' || band.kind === 'bicycle') return inner
    && (inner.kind === 'median' || inner.kind === 'separator' || inner.kind === 'shoulder'
      || inner.kind === 'sidewalk' || inner.kind === 'platform')
    ? []
    : [{ id: `${band.id}-inner`, kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' }]
  if (band.kind === 'median' || band.kind === 'separator' || band.kind === 'shoulder') {
    if (outer?.boundaryMarkings?.some((marking) => marking.boundary === 'inner')) return []
    return [{ id: `${band.id}-outer`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' }]
  }
  if (band.kind === 'border' && inner
    && (inner.kind === 'car' || inner.kind === 'bus' || inner.kind === 'bicycle')) {
    return [{ id: `${band.id}-inner`, kind: 'edge', boundary: 'inner', width: 0.15, laneChange: 'none' }]
  }
  return []
}

function compareBandPosition(left: UrbanCrossSectionBand, right: UrbanCrossSectionBand): number {
  return left.side.localeCompare(right.side) || left.order - right.order || left.id.localeCompare(right.id)
}

function bandSignature(band: UrbanCrossSectionBand): string {
  return JSON.stringify({
    id: band.id, role: band.role, kind: band.kind, side: band.side, order: band.order,
    width: band.width, direction: band.direction, laneType: band.laneType, surface: band.surface,
    verticalEdges: band.verticalEdges, level: band.level, heights: band.heights, access: band.access,
    priorityParticipants: band.priorityParticipants, boundaryMarkings: band.boundaryMarkings,
    curb: band.curb, raised: band.raised, markings: band.markings,
  })
}
