import {
  addRoadTemplate,
  applyRoadCommands,
  createRoadAuthoringDocument,
  createRoadAuthoringSession,
  type RoadAuthoringSession,
  type RoadCommand,
  type RoadTemplate,
} from "../../../index.ts"

export function replayRoadScript(
  id: string,
  name: string,
  templates: readonly RoadTemplate[],
  commands: readonly RoadCommand[]
): RoadAuthoringSession {
  let document = createRoadAuthoringDocument({ id, name })
  for (const template of templates) document = addRoadTemplate(document, template)
  return applyRoadCommands(createRoadAuthoringSession(document), commands).session
}
