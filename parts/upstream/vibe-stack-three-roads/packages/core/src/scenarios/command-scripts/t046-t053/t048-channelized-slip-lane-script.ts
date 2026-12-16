import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { line, movement, template, turn } from './script-support.ts'
import { oneWayTemplate, twoWayTemplate } from './templates.ts'

const crossingS = 18

export const t048ChannelizedSlipLaneCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t048-channelized-slip-lane',
  name: 'T048 channelized right-turn slip lane',
  presetIds: [],
  templates: [twoWayTemplate('t048-two-way'), oneWayTemplate('t048-slip', 'slip-car'), oneWayTemplate('t048-pedestrian', 'pedestrian', 'sidewalk')],
  commands: [
    line('t048-west-upstream', { x: -94, y: 0 }, { x: -40, y: 0 }), template('t048-west-upstream', 't048-two-way'),
    line('t048-west-center', { x: -26, y: 0 }, { x: -12, y: 0 }), template('t048-west-center', 't048-two-way'),
    line('t048-east', { x: 82, y: 0 }, { x: 12, y: 0 }), template('t048-east', 't048-two-way'),
    line('t048-south-downstream', { x: 0, y: -94 }, { x: 0, y: -40 }), template('t048-south-downstream', 't048-two-way'),
    line('t048-south-center', { x: 0, y: -26 }, { x: 0, y: -12 }), template('t048-south-center', 't048-two-way'),
    turn('t048-slip-road', { x: -28, y: -4 }, 0, -Math.PI / 2, 24), template('t048-slip-road', 't048-slip'),
    line('t048-pedestrian-path', { x: -17.25, y: -16.61 }, { x: -5.52, y: -2.95 }), template('t048-pedestrian-path', 't048-pedestrian'),
    {
      type: 'create-lane-mapped-junction', spec: {
        id: 't048-slip-diverge',
        approaches: [port('upstream', 't048-west-upstream'), port('center', 't048-west-center', 'start'), port('slip', 't048-slip-road', 'start')],
        movements: [
          movement('west-continue', 'upstream', 'inbound', 'center', 'inbound', 'g2'),
          movement('west-to-slip', 'upstream', 'inbound', 'slip', 'slip-car'),
          movement('center-to-west', 'center', 'outbound', 'upstream', 'outbound', 'g2'),
        ], control: { kind: 'priority', priorityPortIds: ['upstream', 'center'], minorControl: 'yield' },
      },
    },
    {
      type: 'create-lane-mapped-junction', spec: {
        id: 't048-main-junction',
        approaches: [port('west', 't048-west-center'), port('east', 't048-east'), port('south', 't048-south-center')],
        movements: [
          movement('west-through-east', 'west', 'inbound', 'east', 'outbound', 'g2'),
          movement('east-through-west', 'east', 'inbound', 'west', 'outbound', 'g2'),
          movement('east-to-south', 'east', 'inbound', 'south', 'outbound'),
          movement('south-to-east', 'south', 'inbound', 'east', 'outbound'),
          movement('south-to-west', 'south', 'inbound', 'west', 'outbound'),
        ],
      },
    },
    {
      type: 'set-junction-control', junctionId: 't048-main-junction',
      control: { kind: 'signal', controllerId: 't048-controller', groups: [
        { id: 'west', participantIds: ['west-through-east'] },
        { id: 'east', participantIds: ['east-through-west', 'east-to-south'] },
        { id: 'south', participantIds: ['south-to-east', 'south-to-west'] },
      ], phases: [
        { id: 'west-phase', greenGroupIds: ['west'] }, { id: 'east-phase', greenGroupIds: ['east'] }, { id: 'south-phase', greenGroupIds: ['south'] },
      ] },
    },
    {
      type: 'create-lane-mapped-junction', spec: {
        id: 't048-slip-merge',
        approaches: [port('downstream', 't048-south-downstream'), port('center', 't048-south-center', 'start'), port('slip', 't048-slip-road')],
        movements: [
          movement('south-to-center', 'downstream', 'inbound', 'center', 'inbound', 'g2'),
          movement('center-to-south', 'center', 'outbound', 'downstream', 'outbound', 'g2'),
          movement('slip-to-south', 'slip', 'slip-car', 'downstream', 'outbound'),
        ], control: { kind: 'priority', priorityPortIds: ['downstream', 'center'], minorControl: 'yield' },
      },
    },
    {
      type: 'create-crossing-junction', spec: {
        id: 't048-pedestrian-crossing',
        ports: [{ id: 'slip', roadId: 't048-slip-road', contactPoint: 'end', s: crossingS }, { id: 'pedestrian', roadId: 't048-pedestrian-path', contactPoint: 'end', s: 9 }],
        streams: [
          { id: 'slip-stream', roadId: 't048-slip-road', portId: 'slip', laneRole: 'slip-car', movement: 'through' },
          { id: 'pedestrian-stream', roadId: 't048-pedestrian-path', portId: 'pedestrian', laneRole: 'pedestrian', movement: 'through' },
        ], control: { kind: 'priority', priorityPortIds: ['pedestrian'], minorControl: 'yield' },
      },
    },
    { type: 'add-marking', marking: { id: 't048-zebra', roadId: 't048-slip-road', laneRoles: ['slip-car'], kind: 'zebra', sStart: crossingS - 2, sEnd: crossingS + 2 } },
    { type: 'add-marking', marking: { id: 't048-yield', roadId: 't048-slip-road', laneRoles: ['slip-car'], kind: 'yield-line', sStart: crossingS - 4.5, sEnd: crossingS - 4, width: 0.5 } },
  ],
}

function port(key: string, roadId: string, contactPoint: 'start' | 'end' = 'end') { return { key, roadId, contactPoint } }
