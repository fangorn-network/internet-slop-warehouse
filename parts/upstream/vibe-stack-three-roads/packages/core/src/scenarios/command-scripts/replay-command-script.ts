import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { applyRoadCommands, createRoadAuthoringSession } from '../../authoring-session/road-authoring-session.ts'
import { compileRoadNetwork } from '../../compiler/compile-road-network.ts'
import { germanRoadPreset } from '../../road-presets/german-road-presets.ts'
import type { CanonicalRoadCommandScript, ReplayedRoadCommandScript } from './command-script-types.ts'

/** Replays only generic authoring commands, then invokes the ordinary automatic solver. */
export function replayRoadCommandScript(script: CanonicalRoadCommandScript): ReplayedRoadCommandScript {
  const presets = [...script.presetIds.map(germanRoadPreset), ...structuredClone(script.presets ?? [])]
  const document = {
    ...createRoadAuthoringDocument({ id: script.id, name: script.name }),
    templates: [...presets.map((preset) => preset.template), ...structuredClone(script.templates ?? [])],
  }
  const session = applyRoadCommands(createRoadAuthoringSession({
    document,
    presetCatalogue: presets,
    automaticResolution: script.automaticResolution ?? false,
  }), script.commands).session
  return { session, compilation: compileRoadNetwork(session.document) }
}

export function assertGenericRoadCommandScript(script: CanonicalRoadCommandScript): void {
  for (const command of script.commands) {
    if (command.type === 'set-junction-template') {
      throw new Error(`Command script ${script.id} injects a complete junction body`)
    }
  }
  if (JSON.stringify(script.commands).includes('connectorGeometry')) {
    throw new Error(`Command script ${script.id} injects connector geometry`)
  }
}
