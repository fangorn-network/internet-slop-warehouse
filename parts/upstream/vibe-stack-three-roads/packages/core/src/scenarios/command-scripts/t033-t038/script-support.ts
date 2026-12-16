import {
  applyRoadCommands,
  createRoadAuthoringDocument,
  createRoadAuthoringSession,
  type RoadAuthoringSession,
} from "../../../index.ts"
import type { CanonicalRoadCommandScript } from "../command-script-types.ts"

export function replayCommandScript(
  script: CanonicalRoadCommandScript
): RoadAuthoringSession {
  const document = createRoadAuthoringDocument({
    id: script.id,
    name: script.name,
  })
  const session = createRoadAuthoringSession({
    document,
    idPrefix: script.id,
    presetCatalogue: script.presets ?? [],
  })
  return applyRoadCommands(session, script.commands).session
}
