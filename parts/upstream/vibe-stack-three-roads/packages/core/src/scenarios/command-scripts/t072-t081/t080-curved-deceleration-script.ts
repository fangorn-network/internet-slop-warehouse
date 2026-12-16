import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { solveDesignAlignment } from '../../../design-authoring/solve-design-alignment.ts'
import { designRoad, directTerminal, line, motorwayTemplate, rampTemplate, terminalMainlineTemplate, turn } from './script-support.ts'

const main = motorwayTemplate('t080-main-template')
const deceleration = terminalMainlineTemplate('t080-deceleration-template', 'deceleration-lane', 'exit')
const ramp = rampTemplate('t080-off-ramp-template', 'ramp-lane')
const mainElements = [line('lead', 90), turn('main-curve', 0.28, 1_500, 70), line('terminal-tangent', 120)]
const mainSolution = solveDesignAlignment({ id: 't080-main-probe', start: { x: 0, y: 0, heading: 0 }, elements: mainElements })

export const t080CurvedDecelerationScript: CanonicalRoadCommandScript = {
  id: 'command-t080-deceleration-inside-curve',
  name: 'T080 deceleration lane starts inside curve',
  presetIds: [],
  templates: [main, deceleration, ramp],
  commands: [
    ...designRoad('t080-curved-main-in', main.id, { x: 0, y: 0, heading: 0 }, mainElements),
    ...designRoad('t080-main-out', main.id, terminalPose(false), [line('main-out', 240)]),
    ...designRoad('t080-off-ramp', ramp.id, terminalPose(true), [line('ramp-contact', 45), turn('ramp-curve', -0.45, 260, 35), line('ramp-out', 120)]),
    { type: 'set-preset', strokeId: 't080-curved-main-in', templateId: deceleration.id, s: 100, transitionLength: 220 },
    directTerminal('t080-curved-split', 'split', 't080-curved-main-in', 't080-main-out', 't080-off-ramp', 'deceleration-lane', 'ramp-lane'),
  ],
}

function terminalPose(rampOffset: boolean) {
  const { x, y, heading } = mainSolution.end
  const shift = rampOffset ? 7.5 : 0
  return { x: x + Math.sin(heading) * shift, y: y - Math.cos(heading) * shift, heading }
}
