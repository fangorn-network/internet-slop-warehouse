import type { RoadTemplate } from "../authoring-document/document.ts"
import type { RoadPresetOverrideSpan } from "../road-presets/road-preset.ts"
import { resolveUrbanCrossSectionRecipe } from "../road-presets/resolve-urban-cross-section-recipe.ts"
import { diffCrossSectionTemplate } from "./diff-cross-section-template.ts"
import type { RoadStationOperation } from "./station-operation.ts"

/** Converts persistent station intent into the preset override machinery. */
export function materializeStationOperation(
  operation: RoadStationOperation,
  baseTemplate?: RoadTemplate,
): RoadPresetOverrideSpan {
  const span = {
    id: operation.id,
    sStart: operation.sStart,
    sEnd: operation.sEnd,
    transitionLength: operation.transitionLength,
    entryTransitionLength: operation.entryTransitionLength,
    exitTransitionLength: operation.exitTransitionLength,
  }

  switch (operation.kind) {
    case "cross-section-upgrade": {
      if (!baseTemplate) {
        throw new Error(`Cross-section upgrade ${operation.id} requires a base road template`)
      }
      const targetTemplate = resolveUrbanCrossSectionRecipe(operation.recipe)
      return {
        ...span,
        laneChanges: diffCrossSectionTemplate(baseTemplate, targetTemplate),
        designLimits: structuredClone(targetTemplate.designLimits),
      }
    }
    case "lane-add":
    case "turn-pocket":
      return {
        ...span,
        laneChanges: [{
          operation: "add",
          lane: {
            ...structuredClone(operation.lane),
            boundaryMarkings: operation.lane.boundaryMarkings ?? [{
              id: `${operation.id}|separator`,
              kind: "broken",
              boundary: "inner",
              laneChange: "both",
              width: 0.12,
            }],
          },
        }],
      }
    case "lane-drop":
      return {
        ...span,
        laneChanges: [{ operation: "remove", role: operation.laneRole }],
      }
  }
}
