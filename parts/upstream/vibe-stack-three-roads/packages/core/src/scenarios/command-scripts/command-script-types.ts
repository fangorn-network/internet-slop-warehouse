import type { RoadCommand, RoadAuthoringSession } from '../../authoring-session/session-types.ts'
import type { RoadNetworkCompilation } from '../../compiler/compile-road-network.ts'
import type { ResolveAutomaticNetworkOptions } from '../../automatic-network/automatic-node-types.ts'
import type { RoadTemplate } from '../../authoring-document/document.ts'
import type { RoadPreset } from '../../road-presets/road-preset.ts'

export interface CanonicalRoadCommandScript {
  id: string
  name: string
  commands: RoadCommand[]
  presetIds: string[]
  templates?: RoadTemplate[]
  presets?: RoadPreset[]
  automaticResolution?: ResolveAutomaticNetworkOptions
}

export interface ReplayedRoadCommandScript {
  session: RoadAuthoringSession
  compilation: RoadNetworkCompilation
}
