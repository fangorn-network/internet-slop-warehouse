import {
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addTrafficManagementPlan,
} from '../../authoring-document/document-commands.ts'
import type { RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { T084_LAYOUT } from './roadworks-contraflow-layout.ts'
import { T084_ACTIVATION } from './roadworks-contraflow-roads.ts'

export function addT084TrafficManagement(document: RoadAuthoringDocument): RoadAuthoringDocument {
  let next = addTrafficManagementPlan(document, {
    id: T084_ACTIVATION.planId,
    name: 'T084 Motorway contraflow works',
    phases: [{
      id: T084_ACTIVATION.phaseId,
      name: 'Active contraflow',
      laneOperations: [
        operation('close-eastbound-work-lane', 't084-eastbound', 'inner-through', T084_LAYOUT.entryStart, T084_LAYOUT.exitEnd, 'closed', 'eastbound-work-zone'),
        operation('close-west-convertible-before', 't084-westbound', 'convertible-lane', 0, T084_LAYOUT.entryEnd, 'closed', 'closed-crossover-buffer'),
        {
          ...operation('reverse-west-convertible', 't084-westbound', 'convertible-lane', T084_LAYOUT.entryEnd, T084_LAYOUT.exitStart, 'open', 'eastbound-contraflow'),
          direction: 'reversed',
        },
        operation('close-west-convertible-after', 't084-westbound', 'convertible-lane', T084_LAYOUT.exitStart, T084_LAYOUT.roadLength, 'closed', 'closed-crossover-buffer'),
      ],
      regulations: [
        speed('t084-speed-eastbound', 't084-eastbound', 100, 1_100),
        speed('t084-speed-westbound', 't084-westbound', 300, 900),
        speed('t084-speed-entry-crossover', 't084-entry-crossover', 0, T084_LAYOUT.entryLength),
        speed('t084-speed-exit-crossover', 't084-exit-crossover', 0, T084_LAYOUT.exitLength),
      ],
    }],
  })

  for (const marking of temporaryMarkings()) next = addLaneMarkingIntent(next, marking)
  next = addLaneObjectIntent(next, {
    id: 't084-stream-separator',
    roadId: 't084-westbound',
    laneRole: 'convertible-lane',
    kind: 'guard-rail',
    s: (T084_LAYOUT.entryEnd + T084_LAYOUT.exitStart) * 0.5,
    anchor: 'outer',
    containment: 'none',
    length: T084_LAYOUT.exitStart - T084_LAYOUT.entryEnd,
    width: 0.3,
    activation: T084_ACTIVATION,
  })
  for (const sign of speedSigns()) next = addLaneObjectIntent(next, sign)
  return next
}

function operation(
  id: string,
  roadId: string,
  laneRole: string,
  sStart: number,
  sEnd: number,
  status: 'open' | 'closed',
  trafficRole: string,
) {
  return { id, roadId, laneRole, sStart, sEnd, status, trafficRole }
}

function speed(id: string, roadId: string, sStart: number, sEnd: number) {
  return { id, kind: 'maximum-speed' as const, roadId, laneRoles: 'all-traffic' as const, sStart, sEnd, maximumKph: 60 }
}

function temporaryMarkings(): NonNullable<RoadAuthoringDocument['markings']> {
  return [
    replacement('t084-yellow-east-work-edge', 't084-eastbound', 'inner-through', 'outer', T084_LAYOUT.entryStart, T084_LAYOUT.exitEnd),
    replacement('t084-yellow-contraflow-left', 't084-westbound', 'convertible-lane', 'inner', T084_LAYOUT.entryEnd, T084_LAYOUT.exitStart),
    replacement('t084-yellow-stream-separator', 't084-westbound', 'convertible-lane', 'outer', T084_LAYOUT.entryEnd, T084_LAYOUT.exitStart),
    arrow('t084-entry-arrow', 't084-entry-crossover', 'eastbound-contraflow', T084_LAYOUT.entryLength * 0.5),
    arrow('t084-contraflow-arrow', 't084-westbound', 'convertible-lane', 600),
    arrow('t084-exit-arrow', 't084-exit-crossover', 'eastbound-contraflow', T084_LAYOUT.exitLength * 0.5),
  ]
}

function replacement(
  id: string,
  roadId: string,
  laneRole: string,
  boundary: 'inner' | 'outer',
  sStart: number,
  sEnd: number,
) {
  return {
    id,
    roadId,
    laneRole,
    kind: 'solid' as const,
    boundary,
    sStart,
    sEnd,
    width: 0.15,
    laneChange: 'none' as const,
    color: 'yellow' as const,
    application: 'replace-base' as const,
    activation: T084_ACTIVATION,
  }
}

function arrow(id: string, roadId: string, laneRole: string, s: number) {
  return {
    id,
    roadId,
    laneRole,
    kind: 'arrow' as const,
    arrow: 'straight' as const,
    s,
    color: 'yellow' as const,
    activation: T084_ACTIVATION,
  }
}

function speedSigns(): NonNullable<RoadAuthoringDocument['objects']> {
  return [
    {
      id: 't084-entry-speed-sign', roadId: 't084-entry-crossover', laneRole: 'eastbound-contraflow',
      kind: 'traffic-sign', s: 18, anchor: 'outer', inset: 0.2, containment: 'none',
      length: 0.3, width: 0.8, regulationIds: ['t084-speed-entry-crossover'], activation: T084_ACTIVATION,
    },
    {
      id: 't084-west-speed-sign', roadId: 't084-westbound', laneRole: 'westbound-through',
      kind: 'traffic-sign', s: 880, anchor: 'outer', inset: 0.2, containment: 'none', heading: Math.PI,
      length: 0.3, width: 0.8, regulationIds: ['t084-speed-westbound'], activation: T084_ACTIVATION,
    },
  ]
}
