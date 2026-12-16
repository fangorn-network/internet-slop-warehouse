import {
  compileAuthoringRegion,
  previewRoadCommands,
  type RoadCommand,
} from '@three-roads/core'
import type { RoadEditorBridgeState, RoadEditorPreview } from './types.ts'

/** Previews one atomic editor transaction without mutating committed source intent. */
export function previewRoadEdit(
  state: RoadEditorBridgeState,
  commands: readonly RoadCommand[],
  sampleStep = 5,
  geometryOnly = false,
): RoadEditorPreview {
  const preview = previewRoadCommands(state.session, commands, {
    resolveTopology: !geometryOnly,
  })
  const directlyChangedRoadIds = preview.changeSet.updated
    .filter(({ kind }) => kind === 'stroke')
    .map(({ id }) => id)
  const topology = compileAuthoringRegion(
    preview.session,
    geometryOnly ? directlyChangedRoadIds : preview.changeSet.dirtySourceIds,
    {
      mode: 'preview',
      previewSampleStep: sampleStep,
      dependencyClosure: !geometryOnly,
    },
  ).previewTopology ?? []
  return {
    baseRevision: state.session.revision,
    result: {
      ...preview,
      baseRevision: state.session.revision,
      previewTopology: topology,
    },
    topology,
  }
}
