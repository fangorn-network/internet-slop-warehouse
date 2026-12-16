import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { designRoad, directTerminal, line, motorwayTemplate, rampTemplate, terminalMainlineTemplate } from './script-support.ts'

const main = motorwayTemplate('t081-main-template')
const exitMain = terminalMainlineTemplate('t081-exit-template', 'service-exit', 'exit')
const entryMain = terminalMainlineTemplate('t081-entry-template', 'service-entry', 'entry')
const offRamp = rampTemplate('t081-off-ramp-template', 'service-ramp')
const onRamp = rampTemplate('t081-on-ramp-template', 'service-ramp')

export const t081ServiceAreaScript: CanonicalRoadCommandScript = {
  id: 'command-t081-motorway-service-area',
  name: 'T081 Motorway service area entrance and exit',
  presetIds: [],
  templates: [main, exitMain, entryMain, offRamp, onRamp],
  commands: [
    ...designRoad('t081-main-in', exitMain.id, { x: 0, y: 0, heading: 0 }, [line('main-in', 180)]),
    ...designRoad('t081-main-middle', main.id, { x: 180, y: 0, heading: 0 }, [line('main-middle', 440)]),
    ...designRoad('t081-main-out', entryMain.id, { x: 620, y: 0, heading: 0 }, [line('main-out', 180)]),
    ...designRoad('t081-off-ramp', offRamp.id, { x: 180, y: -7.5, heading: 0 }, [line('off-ramp', 180)], { routingZone: 't081-service-zone' }),
    ...designRoad('t081-service-road', offRamp.id, { x: 360, y: -7.5, heading: 0 }, [line('service-road', 80)], { routingZone: 't081-service-zone' }),
    ...designRoad('t081-on-ramp', onRamp.id, { x: 440, y: -7.5, heading: 0 }, [line('on-ramp', 180)], { routingZone: 't081-service-zone' }),
    directTerminal('t081-exit', 'split', 't081-main-in', 't081-main-middle', 't081-off-ramp', 'service-exit', 'service-ramp'),
    directTerminal('t081-entry', 'merge', 't081-main-middle', 't081-main-out', 't081-on-ramp', 'service-entry', 'service-ramp'),
    { type: 'connect', firstStrokeId: 't081-off-ramp', firstContactPoint: 'end', secondStrokeId: 't081-service-road', secondContactPoint: 'start', requiredContinuity: 'g2' },
    { type: 'connect', firstStrokeId: 't081-service-road', firstContactPoint: 'end', secondStrokeId: 't081-on-ramp', secondContactPoint: 'start', requiredContinuity: 'g2' },
    ...[20, 40, 60].map((s) => ({
      type: 'add-object' as const,
      object: { id: `t081-facility-${s}`, roadId: 't081-service-road', laneRole: 'right-shoulder', anchor: 'center' as const, containment: 'lane' as const, allowedLaneTypes: ['shoulder' as const], kind: 'custom' as const, s, length: 5, width: 2.6, height: 0.2 },
    })),
  ],
}
