import type { RoadDesignLimits } from '../model.ts'
import type { RoadTemplate, RoadTemplateLane } from '../authoring-document/document.ts'
import type { UrbanCrossSectionRecipe } from './urban-cross-section-recipe.ts'

export type RoadPresetFamily =
  | 'urban-street'
  | 'shared-space'
  | 'rural-road'
  | 'federal-road'
  | 'motorway'
  | 'ramp'
  | 'modal-corridor'
  | 'service-access'

export interface RoadPreset {
  id: string
  name: string
  family: RoadPresetFamily
  template: RoadTemplate
}

export interface CatalogueRoadPresetBinding {
  strokeId: string
  presetId: string
  overrides: RoadPresetOverrideSpan[]
}

export interface UrbanCrossSectionBinding {
  strokeId: string
  /** Functional/design class retained while the lane composition is customized. */
  basePresetId?: string
  recipe: UrbanCrossSectionRecipe
  designLimits?: RoadDesignLimits
  overrides: RoadPresetOverrideSpan[]
}

export type RoadPresetBinding = CatalogueRoadPresetBinding | UrbanCrossSectionBinding

export interface RoadPresetOverrideSpan {
  id: string
  sStart: number
  sEnd: number
  transitionLength?: number
  entryTransitionLength?: number
  exitTransitionLength?: number
  laneChanges?: RoadPresetLaneChange[]
  designLimits?: Partial<RoadDesignLimits>
}

export type RoadPresetLaneChange =
  | { operation: 'update'; role: string; values: Partial<Omit<RoadTemplateLane, 'role' | 'side' | 'order'>> }
  | { operation: 'add'; lane: RoadTemplateLane }
  | { operation: 'remove'; role: string }
