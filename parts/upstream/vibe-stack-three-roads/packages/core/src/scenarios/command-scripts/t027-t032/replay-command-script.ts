import {
  applyRoadCommands,
  createRoadAuthoringDocument,
  createRoadAuthoringSession,
  type RoadAuthoringSession,
  type RoadCommand,
  type RoadPreset,
} from '../../../index.ts'

export function replayCommandScript(
  id: string,
  name: string,
  presets: readonly RoadPreset[],
  commands: readonly RoadCommand[],
): RoadAuthoringSession {
  const session = createRoadAuthoringSession({
    document: createRoadAuthoringDocument({ id, name }),
    idPrefix: id,
    presetCatalogue: presets,
  })
  return applyRoadCommands(session, commands).session
}
