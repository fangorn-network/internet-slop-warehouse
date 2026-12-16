import type { RoadTemplateLane } from "../authoring-document/document.ts"
import type { UrbanCrossSectionRecipe } from "../road-presets/urban-cross-section-recipe.ts"

interface RoadStationOperationBase {
  id: string
  strokeId: string
  sStart: number
  sEnd: number
  transitionLength?: number
  entryTransitionLength?: number
  exitTransitionLength?: number
}

export interface LaneAddStationOperation extends RoadStationOperationBase {
  kind: "lane-add"
  lane: RoadTemplateLane
}

export interface LaneDropStationOperation extends RoadStationOperationBase {
  kind: "lane-drop"
  laneRole: string
}

export interface TurnPocketStationOperation extends RoadStationOperationBase {
  kind: "turn-pocket"
  lane: RoadTemplateLane
  turn: "left" | "right"
}

/** Replaces a station range with a resolved, parameterized urban cross-section. */
export interface CrossSectionUpgradeStationOperation extends RoadStationOperationBase {
  kind: "cross-section-upgrade"
  recipe: UrbanCrossSectionRecipe
}

export type RoadStationOperation =
  | CrossSectionUpgradeStationOperation
  | LaneAddStationOperation
  | LaneDropStationOperation
  | TurnPocketStationOperation

export type RoadStationOperationInput =
  RoadStationOperation extends infer Operation
    ? Operation extends RoadStationOperation
      ? Omit<Operation, "id"> & { id?: string }
      : never
    : never
