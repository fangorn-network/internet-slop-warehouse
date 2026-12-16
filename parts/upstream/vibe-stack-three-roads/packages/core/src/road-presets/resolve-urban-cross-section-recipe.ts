import type { RoadTemplate, RoadTemplateLane, TemplateLaneSide } from '../authoring-document/document.ts'
import type { UrbanCrossSectionRecipe, UrbanCrossSectionSide, UrbanCycleTreatment, UrbanTramTreatment } from './urban-cross-section-recipe.ts'
import { resolveExplicitUrbanCrossSection } from './resolve-explicit-urban-cross-section.ts'
import { validateUrbanCrossSectionRecipe } from './validate-urban-cross-section-recipe.ts'

const DEFAULT_MEDIAN_WIDTH = 2
const drivingAccess = ['car', 'bus', 'emergency'] as const

/** Resolves recipe intent into an ordinary compiler-compatible road template. */
export function resolveUrbanCrossSectionRecipe(recipe: UrbanCrossSectionRecipe): RoadTemplate {
  validateUrbanCrossSectionRecipe(recipe)
  if (recipe.bands) return resolveExplicitUrbanCrossSection(recipe.bands)
  const normalized = normalizeRecipe(recipe)

  return {
    id: templateId(normalized),
    name: 'Parameterized urban cross-section',
    lanes: [
      ...resolveSide('opposite', 'left', normalized),
      ...resolveSide('forward', 'right', normalized),
    ],
    designLimits: { designSpeedKph: 50, minimumHorizontalRadius: 80, maximumGrade: 0.08 },
  }
}

interface NormalizedRecipe {
  forwardLanes: number
  oppositeLanes: number
  drivingLaneWidth: number
  medianWidth: number
  forwardCycle: UrbanCycleTreatment
  oppositeCycle: UrbanCycleTreatment
  forwardParking: boolean
  oppositeParking: boolean
  forwardBus: boolean
  oppositeBus: boolean
  forwardShoulder: number
  oppositeShoulder: number
  forwardSidewalk: number
  oppositeSidewalk: number
  tram: UrbanTramTreatment
}

function normalizeRecipe(recipe: UrbanCrossSectionRecipe): NormalizedRecipe {
  const medianWidth = recipe.median
    ? typeof recipe.median === 'object' ? recipe.median.width : DEFAULT_MEDIAN_WIDTH
    : 0
  return {
    forwardLanes: recipe.forwardLanes,
    oppositeLanes: recipe.oppositeLanes,
    drivingLaneWidth: recipe.drivingLaneWidth ?? 3.25,
    medianWidth,
    forwardCycle: recipe.cycle?.forward ?? 'none',
    oppositeCycle: recipe.cycle?.opposite ?? 'none',
    forwardParking: recipe.parking?.forward ?? false,
    oppositeParking: recipe.parking?.opposite ?? false,
    forwardBus: recipe.busLanes?.forward ?? false,
    oppositeBus: recipe.busLanes?.opposite ?? false,
    forwardShoulder: bandWidth(recipe.shoulders?.forward, 1.5),
    oppositeShoulder: bandWidth(recipe.shoulders?.opposite, 1.5),
    forwardSidewalk: bandWidth(recipe.sidewalks?.forward, 2.2),
    oppositeSidewalk: bandWidth(recipe.sidewalks?.opposite, 2.2),
    tram: recipe.tram ?? 'none',
  }
}

function resolveSide(
  direction: UrbanCrossSectionSide,
  side: TemplateLaneSide,
  recipe: NormalizedRecipe,
): RoadTemplateLane[] {
  const lanes: Array<Omit<RoadTemplateLane, 'side' | 'order'>> = []
  if (recipe.medianWidth > 0) lanes.push(medianLane(direction, recipe.medianWidth / 2))

  const laneCount = direction === 'forward' ? recipe.forwardLanes : recipe.oppositeLanes
  for (let index = 1; index <= laneCount; index++) {
    lanes.push(drivingLane(direction, index, recipe.medianWidth > 0, recipe.drivingLaneWidth, recipe.tram))
  }
  if (recipe[`${direction}Bus`]) lanes.push(busLane(direction))

  const cycle = recipe[`${direction}Cycle`]
  const hasParking = recipe[`${direction}Parking`]
  if (cycle === 'lane') lanes.push(cycleLane(direction, cycle))
  if (hasParking) lanes.push(parkingLane(direction))
  if (cycle === 'track') lanes.push(cycleBufferLane(direction), cycleLane(direction, cycle))
  const shoulderWidth = recipe[`${direction}Shoulder`]
  if (shoulderWidth > 0) lanes.push(shoulderLane(direction, shoulderWidth))
  const sidewalkWidth = recipe[`${direction}Sidewalk`]
  if (sidewalkWidth > 0) lanes.push(curbLane(direction), sidewalkLane(direction, sidewalkWidth))

  return lanes.map((lane, index) => ({ ...lane, side, order: index + 1 }))
}

function drivingLane(
  direction: UrbanCrossSectionSide,
  index: number,
  hasMedian: boolean,
  width: number,
  tram: UrbanTramTreatment,
): Omit<RoadTemplateLane, 'side' | 'order'> {
  const role = `${direction}-lane-${index}`
  return {
    role, type: tram === 'reserved' && index === 1 ? 'tram' : 'driving', width,
    access: tram === 'reserved' && index === 1 ? ['tram', 'emergency'] : [...drivingAccess, ...(tram === 'shared' ? ['tram' as const] : [])],
    boundaryMarkings: index === 1 && hasMedian
      ? []
      : [{ id: `${role}-inner`, kind: 'broken', boundary: 'inner', width: 0.12 }],
  }
}

function medianLane(direction: UrbanCrossSectionSide, width: number): Omit<RoadTemplateLane, 'side' | 'order'> {
  const role = `${direction}-median`
  return {
    role, type: 'median', direction: 'both', width,
    boundaryMarkings: [{ id: `${role}-edge`, kind: 'edge', boundary: 'outer', width: 0.15, laneChange: 'none' }],
  }
}

function busLane(direction: UrbanCrossSectionSide): Omit<RoadTemplateLane, 'side' | 'order'> {
  const role = `${direction}-bus`
  return {
    role, type: 'bus', width: 3.25, access: ['bus', 'emergency'],
    boundaryMarkings: [{ id: `${role}-inner`, kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' }],
  }
}

function cycleLane(direction: UrbanCrossSectionSide, treatment: Exclude<UrbanCycleTreatment, 'none'>): Omit<RoadTemplateLane, 'side' | 'order'> {
  const role = `${direction}-cycle`
  return {
    role, type: 'biking', width: treatment === 'track' ? 2 : 1.85, access: ['bicycle'],
    level: treatment === 'track',
    boundaryMarkings: [{ id: `${role}-inner`, kind: treatment === 'track' ? 'edge' : 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' }],
  }
}

function cycleBufferLane(direction: UrbanCrossSectionSide): Omit<RoadTemplateLane, 'side' | 'order'> {
  return {
    role: `${direction}-cycle-buffer`,
    type: 'border',
    width: 0.75,
    direction: 'both',
  }
}

function parkingLane(direction: UrbanCrossSectionSide): Omit<RoadTemplateLane, 'side' | 'order'> {
  return { role: `${direction}-parking`, type: 'parking', width: 2.2, access: ['car'] }
}

function curbLane(direction: UrbanCrossSectionSide): Omit<RoadTemplateLane, 'side' | 'order'> {
  return {
    role: `${direction}-curb`, type: 'border', direction: 'both', width: 0.2, level: true,
    heights: [{ sOffset: 0, inner: 0, outer: 0.15 }],
  }
}

function shoulderLane(direction: UrbanCrossSectionSide, width: number): Omit<RoadTemplateLane, 'side' | 'order'> {
  return { role: `${direction}-shoulder`, type: 'shoulder', direction: 'both', width }
}

function sidewalkLane(direction: UrbanCrossSectionSide, width: number): Omit<RoadTemplateLane, 'side' | 'order'> {
  return {
    role: `${direction}-sidewalk`, type: 'sidewalk', direction: 'both', width, level: true,
    heights: [{ sOffset: 0, inner: 0.15, outer: 0.15 }], access: ['pedestrian'],
  }
}

function bandWidth(value: boolean | number | undefined, defaultWidth: number): number {
  return typeof value === 'number' ? value : value ? defaultWidth : 0
}

function templateId(recipe: NormalizedRecipe): string {
  const number = (value: number) => value.toString().replace('.', 'p')
  return [
    'urban-cross-section', `f${recipe.forwardLanes}`, `o${recipe.oppositeLanes}`, `w${number(recipe.drivingLaneWidth)}`,
    `m${number(recipe.medianWidth)}`, `fc-${recipe.forwardCycle}`, `oc-${recipe.oppositeCycle}`,
    `fp${+recipe.forwardParking}`, `op${+recipe.oppositeParking}`,
    `fb${+recipe.forwardBus}`, `ob${+recipe.oppositeBus}`,
    `fsh${number(recipe.forwardShoulder)}`, `osh${number(recipe.oppositeShoulder)}`,
    `fs${number(recipe.forwardSidewalk)}`, `os${number(recipe.oppositeSidewalk)}`, `tr-${recipe.tram}`,
  ].join('|')
}
