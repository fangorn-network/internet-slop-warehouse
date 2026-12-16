import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { designRoad, directTerminal, line, motorwayTemplate, rampTemplate, terminalMainlineTemplate } from './script-support.ts'

const main = motorwayTemplate('t079-main-template')
const acceleration = terminalMainlineTemplate('t079-acceleration-template', 'acceleration-lane', 'entry')
const ramp = rampTemplate('t079-on-ramp-template', 'ramp-lane')

export const t079AccelerationBeforeBridgeScript: CanonicalRoadCommandScript = {
  id: 'command-t079-acceleration-before-bridge',
  name: 'T079 acceleration lane ending before bridge',
  presetIds: [],
  templates: [main, acceleration, ramp],
  commands: [
    ...designRoad('t079-main-in', main.id, { x: 0, y: 0, heading: 0 }, [line('main-in', 180)]),
    ...designRoad('t079-on-ramp', ramp.id, { x: 0, y: -7.5, heading: 0 }, [line('on-ramp', 180)]),
    ...designRoad('t079-main-bridge', acceleration.id, { x: 180, y: 0, heading: 0 }, [line('bridge-road', 520)]),
    directTerminal('t079-lane-add', 'merge', 't079-main-in', 't079-main-bridge', 't079-on-ramp', 'acceleration-lane', 'ramp-lane'),
    { type: 'set-preset', strokeId: 't079-main-bridge', templateId: main.id, s: 80, transitionLength: 200 },
    {
      type: 'add-road-structure',
      structure: { id: 't079-bridge', roadId: 't079-main-bridge', kind: 'bridge', sStart: 320, sEnd: 480, deckTMin: -14, deckTMax: 2, structuralThickness: 1.1, minimumLateralClearance: 0.5 },
    },
  ],
}
