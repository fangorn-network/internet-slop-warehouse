import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { t021Commands, t021Templates } from './t021-lane-section-curve.ts'
import { t022Commands, t022Templates } from './t022-sidewalk-trees.ts'
import { t023Commands, t023Templates } from './t023-median-turn-lane.ts'
import { t024Commands, t024Templates } from './t024-shoulder-running.ts'
import { t025Commands, t025Templates } from './t025-reversible-center-lane.ts'

export const t021T025CommandScripts: CanonicalRoadCommandScript[] = [
  { id: 'command-t021-lane-section-curve', name: 'T021 lane section in curve', presetIds: [], templates: t021Templates, commands: [...t021Commands] },
  { id: 'command-t022-sidewalk-trees', name: 'T022 sidewalk around trees', presetIds: [], templates: t022Templates, commands: [...t022Commands] },
  { id: 'command-t023-median-turn-lane', name: 'T023 median to turn lane', presetIds: [], templates: t023Templates, commands: [...t023Commands] },
  { id: 'command-t024-shoulder-running', name: 'T024 shoulder running', presetIds: [], templates: t024Templates, commands: [...t024Commands] },
  { id: 'command-t025-reversible-center', name: 'T025 reversible center lane', presetIds: [], templates: t025Templates, commands: [...t025Commands] },
]
