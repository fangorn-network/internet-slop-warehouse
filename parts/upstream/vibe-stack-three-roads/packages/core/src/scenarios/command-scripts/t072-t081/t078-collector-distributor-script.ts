import { solveParallelG2Connector } from '../../../geometry/parallel-g2-connector.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { designRoad, directTerminal, line, motorwayTemplate, rampTemplate, terminalMainlineTemplate } from './script-support.ts'

const main = motorwayTemplate('t078-main-template')
const mainExit = terminalMainlineTemplate('t078-main-exit-template', 'transfer-lane', 'exit')
const mainEntry = terminalMainlineTemplate('t078-main-entry-template', 'transfer-lane', 'entry')
const collectorExchange = terminalMainlineTemplate('t078-collector-exchange-template', 'exchange-lane', 'entry')
const transfer = rampTemplate('t078-transfer-template', 'transfer-ramp')
const firstTransfer = solveParallelG2Connector(
  { x: 200, y: -7.5, heading: 0, curvature: 0 },
  { x: 380, y: -27.5, heading: 0, curvature: 0 },
  { minRadius: 180 },
)
const secondTransfer = solveParallelG2Connector(
  { x: 560, y: -27.5, heading: 0, curvature: 0 },
  { x: 740, y: -7.5, heading: 0, curvature: 0 },
  { minRadius: 180 },
)

export const t078CollectorDistributorScript: CanonicalRoadCommandScript = {
  id: 'command-t078-collector-distributor-road',
  name: 'T078 collector-distributor road',
  presetIds: [],
  templates: [main, mainExit, mainEntry, collectorExchange, transfer],
  commands: [
    ...designRoad('t078-main-in', mainExit.id, { x: 0, y: 0, heading: 0 }, [line('main-in', 200)]),
    ...designRoad('t078-main-middle', main.id, { x: 200, y: 0, heading: 0 }, [line('main-middle', 540)]),
    ...designRoad('t078-main-out', mainEntry.id, { x: 740, y: 0, heading: 0 }, [line('main-out', 200)]),
    ...designRoad('t078-collector-in', main.id, { x: 180, y: -20, heading: 0 }, [line('collector-in', 200)]),
    ...designRoad('t078-collector-middle', collectorExchange.id, { x: 380, y: -20, heading: 0 }, [line('collector-middle', 180)]),
    ...designRoad('t078-collector-out', main.id, { x: 560, y: -20, heading: 0 }, [line('collector-out', 200)]),
    drawTransfer('t078-transfer-out', firstTransfer.geometry),
    drawTransfer('t078-transfer-in', secondTransfer.geometry),
    directTerminal('t078-main-exit', 'split', 't078-main-in', 't078-main-middle', 't078-transfer-out', 'transfer-lane', 'transfer-ramp'),
    directTerminal('t078-collector-entry', 'merge', 't078-collector-in', 't078-collector-middle', 't078-transfer-out', 'exchange-lane', 'transfer-ramp'),
    directTerminal('t078-collector-exit', 'split', 't078-collector-middle', 't078-collector-out', 't078-transfer-in', 'exchange-lane', 'transfer-ramp'),
    directTerminal('t078-main-entry', 'merge', 't078-main-middle', 't078-main-out', 't078-transfer-in', 'transfer-lane', 'transfer-ramp'),
    {
      type: 'add-weaving-section',
      weavingSection: {
        id: 't078-collector-weaving',
        roadId: 't078-collector-middle',
        sStart: 0,
        sEnd: 180,
        throughLaneRole: 'outer-through',
        weavingLaneRole: 'exchange-lane',
        entryJunctionId: 't078-collector-entry',
        entryManeuverId: 't078-collector-entry-ramp',
        exitJunctionId: 't078-collector-exit',
        exitManeuverId: 't078-collector-exit-ramp',
        minimumLength: 150,
      },
    },
  ],
}

function drawTransfer(id: string, geometry: ReturnType<typeof solveParallelG2Connector>['geometry']) {
  return { type: 'draw' as const, stroke: { id, name: id, geometry, templateSpans: [{ templateId: transfer.id, s: 0 }] } }
}
