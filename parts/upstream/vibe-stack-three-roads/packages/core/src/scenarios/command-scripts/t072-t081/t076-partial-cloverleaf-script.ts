import { solveTurnG2Connector } from '../../../geometry/turn-g2-connector.ts'
import type { GeometrySegment } from '../../../model.ts'
import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { designRoad, directTerminal, line, motorwayTemplate, rampTemplate, terminalMainlineTemplate } from './script-support.ts'

const main = motorwayTemplate('t076-main-template')
const split = terminalMainlineTemplate('t076-split-template', 'exit-lane', 'exit')
const merge = terminalMainlineTemplate('t076-merge-template', 'entry-lane', 'entry')
const ramp = rampTemplate('t076-ramp-template', 'ramp-lane')

export const t076PartialCloverleafScript: CanonicalRoadCommandScript = {
  id: 'command-t076-partial-cloverleaf',
  name: 'T076 partial cloverleaf with two loops and two direct ramps',
  presetIds: [],
  templates: [main, split, merge, ramp],
  commands: [
    ...rampSystem('t076-loop-a', 0, 'right'),
    ...rampSystem('t076-loop-b', 2_000, 'right'),
    ...rampSystem('t076-direct-a', 4_000, 'left'),
    ...rampSystem('t076-direct-b', 6_000, 'left'),
    ...designRoad('t076-grade-lower', main.id, { x: 0, y: 8_000, heading: 0 }, [line('grade-lower', 240)]),
    ...designRoad('t076-grade-upper', main.id, { x: 120, y: 7_880, heading: Math.PI / 2 }, [line('grade-upper', 240)], { elevation: 8 }),
    {
      type: 'add-road-structure',
      structure: { id: 't076-overpass', roadId: 't076-grade-upper', kind: 'bridge', sStart: 90, sEnd: 150, deckTMin: -14, deckTMax: 2, structuralThickness: 1, minimumLateralClearance: 0.5 },
    },
    {
      type: 'add-grade-separation',
      gradeSeparation: { id: 't076-grade', structureId: 't076-overpass', upperRoad: { roadId: 't076-grade-upper', s: 120 }, lowerRoad: { roadId: 't076-grade-lower', s: 120 }, kind: 'bridge', deckThickness: 1, minimumClearance: 5, deckExtent: { sStart: 90, sEnd: 150 } },
    },
  ],
}

function rampSystem(prefix: string, yOffset: number, turnDirection: 'left' | 'right'): RoadCommand[] {
  const horizontalContact = { x: 200, y: yOffset, heading: 0 }
  const rampStart = { x: 200, y: yOffset - 7.5, heading: 0 }
  const rampEnd = { x: 607.5, y: yOffset + 360, heading: Math.PI / 2 }
  const verticalReference = { x: 600, y: yOffset + 360, heading: Math.PI / 2 }
  const connector = solveTurnG2Connector(rampStart, rampEnd, {
    minRadius: 180,
    maxRadius: 420,
    transitionLength: 35,
    turn: turnDirection,
  })

  return [
    ...designRoad(`${prefix}-horizontal-in`, split.id, { x: 0, y: yOffset, heading: 0 }, [line(`${prefix}-horizontal-in`, 200)]),
    ...designRoad(`${prefix}-horizontal-out`, main.id, horizontalContact, [line(`${prefix}-horizontal-out`, 220)]),
    { type: 'draw', stroke: { id: `${prefix}-ramp`, geometry: connector.geometry as GeometrySegment[], templateSpans: [{ templateId: ramp.id, s: 0 }] } },
    ...designRoad(`${prefix}-vertical-in`, main.id, { x: 600, y: yOffset + 140, heading: Math.PI / 2 }, [line(`${prefix}-vertical-in`, 220)]),
    ...designRoad(`${prefix}-vertical-out`, merge.id, verticalReference, [line(`${prefix}-vertical-out`, 220)]),
    directTerminal(`${prefix}-split`, 'split', `${prefix}-horizontal-in`, `${prefix}-horizontal-out`, `${prefix}-ramp`, 'exit-lane', 'ramp-lane'),
    directTerminal(`${prefix}-merge`, 'merge', `${prefix}-vertical-in`, `${prefix}-vertical-out`, `${prefix}-ramp`, 'entry-lane', 'ramp-lane'),
  ]
}
