import type { Lane } from '../model.ts'

const PHYSICAL_CONTINUATION_TYPES = new Set<Lane['type']>([
  'border',
  'sidewalk',
  'shoulder',
  'median',
])

/** Bands that may cross junction pavement without becoming participant maneuvers. */
export function isPhysicalLaneContinuationType(type: Lane['type']): boolean {
  return PHYSICAL_CONTINUATION_TYPES.has(type)
}
