import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { buildTrumpetInterchangeDocument } from '../../canonical/trumpet-interchange-document.ts'
import { directTerminal } from './script-support.ts'

/*
 * Keep the public-command replay on the same surveyed alignments, profiles, and
 * templates as the canonical trumpet source. The former three-road sketch made
 * the "loop" cross a through carriageway at grade and could not represent the
 * four system ramps or the two directions of either motorway.
 */
const source = buildTrumpetInterchangeDocument()

export const t075TrumpetInterchangeScript: CanonicalRoadCommandScript = {
  id: 'command-t075-trumpet-interchange',
  name: 'T075 trumpet interchange',
  presetIds: [],
  templates: structuredClone(source.templates),
  commands: [
    ...source.strokes.map((stroke): RoadCommand => ({
      type: 'draw',
      stroke: structuredClone(stroke),
    })),
    directTerminal(
      't075-eastbound-off-split',
      'split',
      'eastbound-in',
      'eastbound-middle',
      'east-to-north-direct',
      'auxiliary',
      'ramp',
    ),
    directTerminal(
      't075-eastbound-on-merge',
      'merge',
      'eastbound-middle',
      'eastbound-out',
      'south-to-east-loop',
      'auxiliary',
      'ramp',
    ),
    directTerminal(
      't075-westbound-off-split',
      'split',
      'westbound-in',
      'westbound-middle',
      'west-to-north-direct',
      'auxiliary',
      'ramp',
    ),
    directTerminal(
      't075-westbound-on-merge',
      'merge',
      'westbound-middle',
      'westbound-out',
      'south-to-west-direct',
      'auxiliary',
      'ramp',
    ),
    terminalFork('t075-southbound-terminal-split', 'split', 'southbound-terminal', [
      {
        roadId: 'south-to-east-loop',
        roleMappings: [
          { trunkRole: 'inner-through', branchRole: 'ramp' },
          { trunkRole: 'branch-separator', branchRole: 'right-shoulder' },
        ],
      },
      {
        roadId: 'south-to-west-direct',
        roleMappings: [
          { trunkRole: 'outer-through', branchRole: 'ramp' },
          { trunkRole: 'right-shoulder', branchRole: 'right-shoulder' },
        ],
      },
    ]),
    terminalFork('t075-northbound-terminal-merge', 'merge', 'northbound-terminal', [
      {
        roadId: 'east-to-north-direct',
        roleMappings: [
          { trunkRole: 'inner-through', branchRole: 'ramp' },
          { trunkRole: 'branch-separator', branchRole: 'right-shoulder' },
        ],
      },
      {
        roadId: 'west-to-north-direct',
        roleMappings: [
          { trunkRole: 'outer-through', branchRole: 'ramp' },
          { trunkRole: 'right-shoulder', branchRole: 'right-shoulder' },
        ],
      },
    ]),
    ...(source.markings ?? []).map((marking): RoadCommand => ({
      type: 'add-marking',
      marking: structuredClone(marking),
    })),
    ...(source.objects ?? []).map((object): RoadCommand => ({
      type: 'add-object',
      object: structuredClone(object),
    })),
    ...(source.gradeSeparations ?? []).map((gradeSeparation): RoadCommand => ({
      type: 'add-grade-separation',
      gradeSeparation: structuredClone(gradeSeparation),
    })),
  ],
}

function terminalFork(
  id: string,
  kind: 'split' | 'merge',
  trunkRoadId: string,
  branches: Array<{
    roadId: string
    roleMappings: Array<{ trunkRole: string; branchRole: string }>
  }>,
): RoadCommand {
  return {
    type: 'create-direct-lane-fork',
    spec: { id, kind, trunkRoadId, branches, requiredContinuity: 'g2' },
  }
}
