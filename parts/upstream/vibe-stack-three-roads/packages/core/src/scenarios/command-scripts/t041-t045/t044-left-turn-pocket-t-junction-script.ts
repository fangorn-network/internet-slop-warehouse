import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { designLine, preset } from './script-support.ts'

const presetId = 'de-rural-two-way'
const arterialId = 't044-arterial'

const pocketOverride: RoadCommand = {
  type: 'set-override',
  strokeId: arterialId,
  override: {
    id: 't044-left-turn-pocket-profile',
    sStart: 42,
    sEnd: 72,
    transitionLength: 10,
    laneChanges: [
      {
        operation: 'update',
        role: 'right-shoulder',
        values: {
          type: 'driving', width: 3.25,
          access: ['car', 'bus', 'emergency'],
          boundaryMarkings: [
            { id: 't044-pocket-entry', kind: 'broken', boundary: 'inner', width: 0.12, laneChange: 'both' },
            { id: 't044-pocket-divider', kind: 'broken', boundary: 'outer', width: 0.12, laneChange: 'both' },
          ],
        },
      },
      {
        operation: 'add',
        lane: {
          role: 'pocket-right-shoulder', side: 'right', order: 3, type: 'shoulder', width: 1.25,
          access: ['emergency'],
          boundaryMarkings: [{ id: 't044-pocket-edge', kind: 'edge', boundary: 'outer', width: 0.15 }],
        },
      },
    ],
  },
}

export const t044LeftTurnPocketTJunctionCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t044-left-turn-pocket-t-junction',
  name: 'T044 T-junction with left-turn pocket',
  presetIds: [presetId],
  automaticResolution: { splitInteriorCrossings: true, junctionPortalSetback: 8 },
  commands: [
    designLine(arterialId, { x: -100, y: 0 }, { x: 100, y: 0 }),
    preset(arterialId, presetId),
    pocketOverride,
    {
      type: 'add-marking',
      marking: {
        id: 't044-pocket-change-boundary', roadId: arterialId, laneRole: 'inbound',
        kind: 'broken', boundary: 'outer', sStart: 42, sEnd: 72, width: 0.12,
        laneChange: 'both', application: 'replace-base',
      },
    },
    designLine('t044-side-road', { x: 0, y: -66 }, { x: 0, y: 0 }),
    preset('t044-side-road', presetId),
  ],
}
