import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, twoWayUrbanTemplate } from './script-support.ts'

const arterial = twoWayUrbanTemplate('t009-arterial-template')

export const t009GradeSeparatedOverlapCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t009-grade-separated-plan-overlap',
  name: 'T009 overlapping roads at different z levels',
  presetIds: [],
  templates: [arterial],
  commands: [
    drawLine('t009-upper', -60, 0, 0, 120, arterial.id),
    drawLine('t009-lower', 0, -60, Math.PI / 2, 120, arterial.id),
    {
      type: 'edit-vertical-profile',
      strokeId: 't009-upper',
      elevation: [{ s: 0, a: 7, b: 0, c: 0, d: 0 }],
    },
    {
      type: 'edit-vertical-profile',
      strokeId: 't009-lower',
      elevation: [{ s: 0, a: 0, b: 0, c: 0, d: 0 }],
    },
    {
      type: 'add-road-structure',
      structure: {
        id: 't009-upper-bridge', roadId: 't009-upper', kind: 'bridge',
        sStart: 48, sEnd: 72, deckTMin: -4, deckTMax: 4,
        structuralThickness: 1, minimumLateralClearance: 0.5,
      },
    },
    {
      type: 'add-grade-separation',
      gradeSeparation: {
        id: 't009-grade-separation', structureId: 't009-upper-bridge',
        upperRoad: { roadId: 't009-upper', s: 60 },
        lowerRoad: { roadId: 't009-lower', s: 60 },
        kind: 'bridge', deckThickness: 1, minimumClearance: 5,
        deckExtent: { sStart: 48, sEnd: 72 },
      },
    },
  ],
}
