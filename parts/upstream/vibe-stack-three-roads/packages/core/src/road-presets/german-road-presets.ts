import type { RoadPreset } from './road-preset.ts'
import { germanHighwayRoadPresets } from './german-highway-presets.ts'
import { germanModalRoadPresets } from './german-modal-presets.ts'
import { germanRuralRoadPresets } from './german-rural-presets.ts'
import { germanUrbanRoadPresets } from './german-urban-presets.ts'

export const germanRoadPresets: readonly RoadPreset[] = [
  ...germanUrbanRoadPresets,
  ...germanRuralRoadPresets,
  ...germanHighwayRoadPresets,
  ...germanModalRoadPresets,
] as const

export function germanRoadPreset(id: string): RoadPreset {
  const found = germanRoadPresets.find((preset) => preset.id === id)
  if (!found) throw new Error(`Unknown German road preset ${id}`)
  return structuredClone(found)
}
