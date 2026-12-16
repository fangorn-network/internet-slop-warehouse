import type { UrbanCrossSectionRecipe, UrbanCycleTreatment, UrbanTramTreatment } from './urban-cross-section-recipe.ts'

const sides = ['forward', 'opposite'] as const
const cycleTreatments = new Set<UrbanCycleTreatment>(['none', 'lane', 'track'])
const tramTreatments = new Set<UrbanTramTreatment>(['none', 'shared', 'reserved'])

export function validateUrbanCrossSectionRecipe(recipe: UrbanCrossSectionRecipe): void {
  if (recipe.bands) {
    validateBands(recipe.bands)
    return
  }
  validateLaneCount('forwardLanes', recipe.forwardLanes)
  validateLaneCount('oppositeLanes', recipe.oppositeLanes)
  if (recipe.forwardLanes + recipe.oppositeLanes === 0) throw new Error('Urban cross-section requires at least one driving direction')
  if (recipe.drivingLaneWidth !== undefined) validateWidth('drivingLaneWidth', recipe.drivingLaneWidth, 2.5, 4.5)

  if (recipe.median !== undefined && typeof recipe.median !== 'boolean' && typeof recipe.median !== 'object') {
    throw new Error('Urban cross-section median must be boolean or a width specification')
  }
  if (typeof recipe.median === 'object') validatePositiveWidth('median.width', recipe.median.width)
  if (recipe.median && (recipe.forwardLanes === 0 || recipe.oppositeLanes === 0)) {
    throw new Error('Urban cross-section median requires both driving directions')
  }
  if (recipe.tram !== undefined && !tramTreatments.has(recipe.tram)) throw new Error('Urban cross-section tram treatment is invalid')

  for (const side of sides) {
    const cycle = recipe.cycle?.[side]
    if (cycle !== undefined && !cycleTreatments.has(cycle)) {
      throw new Error(`Urban cross-section ${side} cycle treatment must be none, lane, or track`)
    }
    for (const [name, value] of [
      ['parking', recipe.parking?.[side]],
      ['busLanes', recipe.busLanes?.[side]],
      ['sidewalks', recipe.sidewalks?.[side]],
      ['shoulders', recipe.shoulders?.[side]],
    ] as const) {
      if (value !== undefined && typeof value !== 'boolean' && typeof value !== 'number') {
        throw new Error(`Urban cross-section ${side} ${name} must be boolean or a width`)
      }
      if (typeof value === 'number') validatePositiveWidth(`${side}.${name}`, value)
    }
  }
}

function validateBands(bands: NonNullable<UrbanCrossSectionRecipe['bands']>): void {
  if (bands.length === 0) throw new Error('Urban cross-section requires at least one band')
  if (new Set(bands.map(({ id }) => id)).size !== bands.length) throw new Error('Urban cross-section band IDs must be unique')
  const roles = new Set<string>()
  for (const side of ['left', 'right'] as const) {
    const sideBands = bands.filter((band) => band.side === side).sort((a, b) => a.order - b.order)
    sideBands.forEach((band, index) => {
      if (!band.id.trim()) throw new Error('Urban cross-section band ID is required')
      const role = band.role ?? band.id
      if (!role.trim()) throw new Error(`Urban cross-section ${band.id} role is required`)
      if (roles.has(role)) throw new Error(`Urban cross-section lane role ${role} must be unique`)
      roles.add(role)
      if (band.order !== index + 1) throw new Error(`Urban cross-section ${side} band order must be consecutive`)
      validatePositiveWidth(`${band.id}.width`, band.width)
      if (!band.curb) return
      validatePositiveWidth(`${band.id}.curb.width`, band.curb.width)
      validatePositiveWidth(`${band.id}.curb.height`, band.curb.height)
      const curbRole = band.curb.role ?? `${role}|curb`
      if (!curbRole.trim()) throw new Error(`Urban cross-section ${band.id} curb role is required`)
      if (roles.has(curbRole)) throw new Error(`Urban cross-section lane role ${curbRole} must be unique`)
      roles.add(curbRole)
    })
  }
}

function validateLaneCount(name: string, count: number): void {
  if (!Number.isInteger(count) || count < 0 || count > 4) {
    throw new Error(`Urban cross-section ${name} must be an integer from 0 to 4`)
  }
}

function validateWidth(name: string, width: number, minimum: number, maximum: number): void {
  if (!Number.isFinite(width) || width < minimum || width > maximum) {
    throw new Error(`Urban cross-section ${name} must be from ${minimum} to ${maximum} m`)
  }
}

function validatePositiveWidth(name: string, width: number): void {
  if (!Number.isFinite(width) || width <= 0) throw new Error(`Urban cross-section ${name} must be positive`)
}
