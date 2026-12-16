import type { Lane, LaneHeight } from '../model.ts'
import type { UrbanCrossSectionBand, UrbanCrossSectionCurb } from './urban-cross-section-recipe.ts'

interface BoundaryHeight {
  sOffset: number
  height: number
}

export interface ResolvedUrbanBandGeometry {
  curb?: UrbanCrossSectionCurb
  curbHeights?: LaneHeight[]
  heights?: LaneHeight[]
  level?: boolean
  verticalEdges?: Lane['verticalEdges']
}

const ZERO_PROFILE: BoundaryHeight[] = [{ sOffset: 0, height: 0 }]

/** Resolves physical elevation center-out so generated transitions match both neighbors. */
export function resolveUrbanBandGeometries(
  bands: readonly UrbanCrossSectionBand[],
): Map<string, ResolvedUrbanBandGeometry> {
  const result = new Map<string, ResolvedUrbanBandGeometry>()
  for (const side of ['left', 'right'] as const) {
    const sideBands = bands.filter((band) => band.side === side)
      .sort((left, right) => left.order - right.order)
    let inwardProfile = ZERO_PROFILE
    let inwardLevel = false
    let inwardBand: UrbanCrossSectionBand | undefined
    for (const [index, band] of sideBands.entries()) {
      const verticalEdges = resolvedVerticalEdges(band)
      const separatedFromInward = ownsVerticalBoundary(inwardBand, band)
      const incomingProfile = separatedFromInward ? ZERO_PROFILE : inwardProfile
      const incomingLevel = separatedFromInward ? false : inwardLevel
      const directHeights = directBandHeights(band)
      let heights = directHeights
      let targetProfile = directHeights
        ? boundaryProfile(directHeights, 'inner')
        : inheritsInwardHeight(band) ? incomingProfile : ZERO_PROFILE

      if (!heights && isDerivedBorder(band)) {
        const outerTarget = independentTargetProfile(sideBands[index + 1])
        if (outerTarget && !profilesEqual(incomingProfile, outerTarget)) {
          heights = rampHeights(incomingProfile, outerTarget)
          targetProfile = incomingProfile
        } else if (!profileIsZero(incomingProfile)) {
          heights = flatHeights(incomingProfile)
        }
      } else if (!heights && inheritsInwardHeight(band)) {
        targetProfile = incomingProfile
        if (!profileIsZero(incomingProfile)) heights = flatHeights(incomingProfile)
      }

      const curb = resolvedCurb(band, inwardBand, inwardProfile, targetProfile)
      const curbHeights = curb ? rampHeights(inwardProfile, targetProfile) : undefined
      const level = resolvedLevel(band, heights, verticalEdges, incomingLevel)
      result.set(band.id, {
        ...(curb ? { curb, curbHeights } : {}),
        ...(heights ? { heights } : {}),
        ...(level !== undefined ? { level } : {}),
        ...(verticalEdges ? { verticalEdges } : {}),
      })

      inwardProfile = heights ? boundaryProfile(heights, 'outer') : ZERO_PROFILE
      inwardLevel = level ?? false
      inwardBand = band
    }
  }
  return result
}

function directBandHeights(band: UrbanCrossSectionBand): LaneHeight[] | undefined {
  if (band.heights !== undefined) return structuredClone(band.heights)
  // Imported lanes carry a functional kind and may mirror level into `raised` for
  // presentation. Without explicit heights their original zero profile is authoritative.
  if (band.laneType !== undefined) return undefined
  if (band.curb) return flatHeights([{ sOffset: 0, height: band.curb.height }])
  if (band.kind === 'platform') {
    return flatHeights([{ sOffset: 0, height: 0.25 }])
  }
  if (band.raised) return flatHeights([{ sOffset: 0, height: 0.15 }])
  if (band.kind === 'separator' && band.raised !== false) {
    return flatHeights([{ sOffset: 0, height: 0.12 }])
  }
  if (band.kind === 'sidewalk') {
    return flatHeights([{ sOffset: 0, height: 0.15 }])
  }
  return undefined
}

function independentTargetProfile(
  band: UrbanCrossSectionBand | undefined,
): BoundaryHeight[] | undefined {
  if (!band) return undefined
  const heights = directBandHeights(band)
  if (heights) return boundaryProfile(heights, 'inner')
  return inheritsInwardHeight(band) ? undefined : ZERO_PROFILE
}

/** Bands that are commonly laid on an existing pedestrian/curb datum. */
function inheritsInwardHeight(band: UrbanCrossSectionBand): boolean {
  if (band.laneType !== undefined) return false
  return band.kind === 'bicycle'
    || band.kind === 'border'
    || band.kind === 'green'
    || band.kind === 'sidewalk'
    || band.kind === 'platform'
}

function isDerivedBorder(band: UrbanCrossSectionBand): boolean {
  return band.kind === 'border' && band.laneType === undefined
}

function resolvedCurb(
  band: UrbanCrossSectionBand,
  inwardBand: UrbanCrossSectionBand | undefined,
  inwardProfile: BoundaryHeight[],
  targetProfile: BoundaryHeight[],
): UrbanCrossSectionCurb | undefined {
  if (band.curb) {
    if (profilesEqual(inwardProfile, targetProfile)) return undefined
    return { ...band.curb, height: evaluateProfile(targetProfile, 0) }
  }
  // Exact template lanes must round-trip unchanged; their source document already owns
  // any explicit curb transition.
  if (band.laneType !== undefined) return undefined
  if (!inwardBand || inwardBand.kind === 'border') return undefined
  if (ownsVerticalBoundary(inwardBand, band) || profilesEqual(inwardProfile, targetProfile)) return undefined
  return {
    width: band.kind === 'platform' ? 0.25 : 0.2,
    height: evaluateProfile(targetProfile, 0),
  }
}

function resolvedLevel(
  band: UrbanCrossSectionBand,
  heights: LaneHeight[] | undefined,
  verticalEdges: Lane['verticalEdges'],
  inwardLevel: boolean,
): boolean | undefined {
  if (band.level !== undefined) return band.level
  if (band.laneType !== undefined) return undefined
  if (band.heights !== undefined) return undefined
  if (verticalEdges) return undefined
  return heights || inwardLevel ? true : undefined
}

function ownsVerticalBoundary(
  inner: UrbanCrossSectionBand | undefined,
  outer: UrbanCrossSectionBand,
): boolean {
  const innerEdges = inner ? resolvedVerticalEdges(inner) : undefined
  const outerEdges = resolvedVerticalEdges(outer)
  return innerEdges === 'outer' || innerEdges === 'both'
    || outerEdges === 'inner' || outerEdges === 'both'
}

function resolvedVerticalEdges(band: UrbanCrossSectionBand): Lane['verticalEdges'] {
  if (band.verticalEdges !== undefined) return band.verticalEdges
  return (band.kind === 'separator' || band.kind === 'median')
    && band.laneType === undefined ? 'both' : undefined
}

function boundaryProfile(
  heights: readonly LaneHeight[],
  boundary: 'inner' | 'outer',
): BoundaryHeight[] {
  const offsets = [...new Set([0, ...heights.map(({ sOffset }) => sOffset)])].sort((a, b) => a - b)
  return offsets.map((sOffset) => ({ sOffset, height: evaluateLaneHeights(heights, boundary, sOffset) }))
}

function flatHeights(profile: readonly BoundaryHeight[]): LaneHeight[] {
  return profile.map(({ sOffset, height }) => ({ sOffset, inner: height, outer: height }))
}

function rampHeights(
  inner: readonly BoundaryHeight[],
  outer: readonly BoundaryHeight[],
): LaneHeight[] {
  const offsets = [...new Set([0, ...inner.map(({ sOffset }) => sOffset), ...outer.map(({ sOffset }) => sOffset)])]
    .sort((left, right) => left - right)
  return offsets.map((sOffset) => ({
    sOffset,
    inner: evaluateProfile(inner, sOffset),
    outer: evaluateProfile(outer, sOffset),
  }))
}

function profilesEqual(
  left: readonly BoundaryHeight[],
  right: readonly BoundaryHeight[],
): boolean {
  const offsets = [...new Set([...left.map(({ sOffset }) => sOffset), ...right.map(({ sOffset }) => sOffset)])]
  return offsets.every((sOffset) =>
    Math.abs(evaluateProfile(left, sOffset) - evaluateProfile(right, sOffset)) <= 1e-7)
}

function profileIsZero(profile: readonly BoundaryHeight[]): boolean {
  return profile.every(({ height }) => Math.abs(height) <= 1e-7)
}

function evaluateLaneHeights(
  heights: readonly LaneHeight[],
  boundary: 'inner' | 'outer',
  sOffset: number,
): number {
  return evaluateProfile(
    heights.map((height) => ({ sOffset: height.sOffset, height: height[boundary] })),
    sOffset,
  )
}

function evaluateProfile(profile: readonly BoundaryHeight[], sOffset: number): number {
  const sorted = [...profile].sort((left, right) => left.sOffset - right.sOffset)
  let activeIndex = -1
  for (let index = sorted.length - 1; index >= 0; index--) {
    if (sorted[index].sOffset <= sOffset + 1e-7) {
      activeIndex = index
      break
    }
  }
  if (activeIndex < 0) return 0
  const active = sorted[activeIndex]
  const next = sorted[activeIndex + 1]
  if (!next || next.sOffset <= active.sOffset + 1e-9) return active.height
  const ratio = Math.max(0, Math.min(1, (sOffset - active.sOffset) / (next.sOffset - active.sOffset)))
  return active.height + (next.height - active.height) * ratio
}
