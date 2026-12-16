import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, port } from './script-support.ts'
import { motorwayTemplate } from './templates.ts'

const normal = motorwayTemplate('t084-normal-carriageway', ['inner', 'outer'])
const crossover = motorwayTemplate('t084-crossover-template', ['contraflow'])
const planId = 't084-roadworks-plan'

export const t084MotorwayContraflowScript: CanonicalRoadCommandScript = {
  id: 'command-t084-motorway-contraflow',
  name: 'T084 Motorway Roadworks contraflow',
  presetIds: [], templates: [normal, crossover],
  commands: [
    drawLine('t084-east-before', { x: -180, y: -6 }, { x: -80, y: -6 }, normal.id),
    drawLine('t084-entry-crossover', { x: -68, y: -6 }, { x: -38, y: 6 }, crossover.id),
    drawLine('t084-contraflow', { x: -26, y: 6 }, { x: 26, y: 6 }, crossover.id),
    drawLine('t084-exit-crossover', { x: 38, y: 6 }, { x: 68, y: -6 }, crossover.id),
    drawLine('t084-east-after', { x: 80, y: -6 }, { x: 180, y: -6 }, normal.id),
    terminal('t084-entry', 't084-east-before', 'outer', 't084-entry-crossover', 'contraflow'),
    terminal('t084-entry-contact', 't084-entry-crossover', 'contraflow', 't084-contraflow', 'contraflow'),
    terminal('t084-exit-contact', 't084-contraflow', 'contraflow', 't084-exit-crossover', 'contraflow'),
    terminal('t084-exit', 't084-exit-crossover', 'contraflow', 't084-east-after', 'outer'),
    {
      type: 'add-traffic-management-plan', plan: {
        id: planId, name: 'Active contraflow roadworks', phases: [{
          id: 'active', name: 'Traffic diverted across median',
          laneOperations: [
            operation('entry', 't084-entry-crossover'), operation('shared', 't084-contraflow'), operation('exit', 't084-exit-crossover'),
            { id: 't084-close-inner', roadId: 't084-east-before', laneRole: 'inner', sStart: 0, sEnd: 100, status: 'closed', trafficRole: 'work-zone' },
          ],
          regulations: [
            speed('t084-entry-speed', 't084-entry-crossover', Math.hypot(30, 12)),
            speed('t084-shared-speed', 't084-contraflow', 52),
            speed('t084-exit-speed', 't084-exit-crossover', Math.hypot(30, 12)),
          ],
        }],
      },
    },
    ...['t084-entry-crossover', 't084-contraflow', 't084-exit-crossover'].map((roadId) => ({
      type: 'add-marking' as const,
      marking: {
        id: `${roadId}-yellow-edge`, roadId, laneRole: 'contraflow', kind: 'solid' as const,
        boundary: 'outer' as const, sStart: 0, sEnd: roadId === 't084-contraflow' ? 52 : Math.hypot(30, 12),
        width: 0.18, color: 'yellow' as const, laneChange: 'none' as const,
        application: 'replace-base' as const, activation: { planId, phaseId: 'active' },
      },
    })),
  ],
}

function terminal(id: string, fromRoadId: string, fromLaneRole: string, toRoadId: string, toLaneRole: string) {
  return {
    type: 'create-lane-mapped-junction' as const,
    spec: {
      id, approaches: [port('from', fromRoadId), port('to', toRoadId, 'start')],
      movements: [{ id: `${id}-movement`, fromApproachKey: 'from', fromLaneRole, toApproachKey: 'to', toLaneRole, requiredContinuity: 'g1' as const, minimumRadius: 5 }],
    },
  }
}

function operation(id: string, roadId: string) {
  const sEnd = roadId === 't084-contraflow' ? 52 : Math.hypot(30, 12)
  return { id: `t084-${id}-operation`, roadId, laneRole: 'contraflow', sStart: 0, sEnd, status: 'open' as const, direction: 'standard' as const, trafficRole: 'eastbound-contraflow', access: ['car', 'bus', 'emergency'] as Array<'car' | 'bus' | 'emergency'> }
}

function speed(id: string, roadId: string, sEnd: number) {
  return { id, kind: 'maximum-speed' as const, roadId, laneRoles: ['contraflow'], sStart: 0, sEnd, maximumKph: 60 }
}
