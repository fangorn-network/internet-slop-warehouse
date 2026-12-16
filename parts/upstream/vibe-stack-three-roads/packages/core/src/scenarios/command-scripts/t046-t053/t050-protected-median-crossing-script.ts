import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { line, movement, template } from './script-support.ts'
import { oneWayTemplate, twoWayTemplate } from './templates.ts'

export const t050ProtectedMedianCrossingCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t050-protected-median-crossing', name: 'T050 protected divided-arterial median crossing',
  presetIds: [], templates: [
    oneWayTemplate('t050-eastbound', 'eastbound'), oneWayTemplate('t050-westbound', 'westbound'), twoWayTemplate('t050-side'),
  ],
  commands: [
    line('t050-eastbound-west', { x: -90, y: -10 }, { x: -7, y: -10 }), template('t050-eastbound-west', 't050-eastbound'),
    line('t050-eastbound-east', { x: 7, y: -10 }, { x: 90, y: -10 }), template('t050-eastbound-east', 't050-eastbound'),
    line('t050-westbound-east', { x: 90, y: 10 }, { x: 7, y: 10 }), template('t050-westbound-east', 't050-westbound'),
    line('t050-westbound-west', { x: -7, y: 10 }, { x: -90, y: 10 }), template('t050-westbound-west', 't050-westbound'),
    line('t050-side-south', { x: 0, y: -90 }, { x: 0, y: -17 }), template('t050-side-south', 't050-side'),
    line('t050-median-link', { x: 0, y: -3 }, { x: 0, y: 3 }), template('t050-median-link', 't050-side'),
    line('t050-side-north', { x: 0, y: 17 }, { x: 0, y: 90 }), template('t050-side-north', 't050-side'),
    junction('t050-south-junction', [
      port('main-in', 't050-eastbound-west'), port('main-out', 't050-eastbound-east', 'start'),
      port('side', 't050-side-south'), port('median', 't050-median-link', 'start'),
    ], [
      movement('eastbound-through', 'main-in', 'eastbound', 'main-out', 'eastbound', 'g2'),
      movement('eastbound-to-south', 'main-in', 'eastbound', 'side', 'outbound'),
      movement('eastbound-to-median', 'main-in', 'eastbound', 'median', 'inbound'),
      movement('south-to-eastbound', 'side', 'inbound', 'main-out', 'eastbound'),
      movement('south-to-median', 'side', 'inbound', 'median', 'inbound', 'g2'),
      movement('median-to-eastbound', 'median', 'outbound', 'main-out', 'eastbound'),
      movement('median-to-south', 'median', 'outbound', 'side', 'outbound', 'g2'),
    ]),
    junction('t050-north-junction', [
      port('main-in', 't050-westbound-east'), port('main-out', 't050-westbound-west', 'start'),
      port('median', 't050-median-link'), port('side', 't050-side-north', 'start'),
    ], [
      movement('westbound-through', 'main-in', 'westbound', 'main-out', 'westbound', 'g2'),
      movement('westbound-to-north', 'main-in', 'westbound', 'side', 'inbound'),
      movement('westbound-to-median', 'main-in', 'westbound', 'median', 'outbound'),
      movement('median-to-westbound', 'median', 'inbound', 'main-out', 'westbound'),
      movement('median-to-north', 'median', 'inbound', 'side', 'inbound', 'g2'),
      movement('north-to-westbound', 'side', 'outbound', 'main-out', 'westbound'),
      movement('north-to-median', 'side', 'outbound', 'median', 'outbound', 'g2'),
    ]),
    { type: 'add-object', object: { id: 't050-west-island', roadId: 't050-median-link', laneRole: 'outbound', kind: 'island', s: 1.5, length: 2, width: 1.2, height: 0.18 } },
  ],
}

function port(key: string, roadId: string, contactPoint: 'start' | 'end' = 'end') { return { key, roadId, contactPoint } }
function junction(id: string, approaches: ReturnType<typeof port>[], movements: ReturnType<typeof movement>[]) {
  return { type: 'create-lane-mapped-junction' as const, spec: { id, approaches, movements, control: { kind: 'priority' as const, priorityPortIds: ['main-in', 'main-out'], minorControl: 'yield' as const } } }
}
