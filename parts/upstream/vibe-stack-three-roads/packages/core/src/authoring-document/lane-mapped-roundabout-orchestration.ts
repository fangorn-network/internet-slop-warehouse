import { addJunctionGroupIntent } from './document-commands.ts'
import type { RoadAuthoringDocument } from './document.ts'
import { resolveLaneMappedRoundaboutDesign } from './lane-mapped-roundabout-design.ts'
import { addLaneMappedRoundaboutJunctions } from './lane-mapped-roundabout-junctions.ts'
import { addLaneMappedRoundaboutRoads } from './lane-mapped-roundabout-roads.ts'
import type { CreateLaneMappedRoundaboutSpec } from './lane-mapped-roundabout-types.ts'
import {
  validateAndSortRoundaboutArms,
  validateRoundaboutArmSeparation,
} from './lane-mapped-roundabout-validation.ts'

/** Authors one common junction per throat and groups them as one roundabout. */
export function createLaneMappedRoundabout(
  document: RoadAuthoringDocument,
  spec: CreateLaneMappedRoundaboutSpec,
): RoadAuthoringDocument {
  const arms = validateAndSortRoundaboutArms(document, spec)
  const design = resolveLaneMappedRoundaboutDesign(document, spec, arms)
  validateRoundaboutArmSeparation(arms, design.gapAngle)

  const ringIds = arms.map((_, index) => `${spec.id}__ring-${index}`)
  const junctionIds = arms.map((arm) => `${spec.id}__${arm.key}`)
  let next = addLaneMappedRoundaboutRoads(document, spec, arms, design, ringIds)
  next = addLaneMappedRoundaboutJunctions(next, spec, arms, design, { ringIds, junctionIds })

  return addJunctionGroupIntent(next, {
    id: `${spec.id}__group`,
    name: spec.name ?? spec.id,
    kind: 'roundabout',
    junctionIds,
  })
}
