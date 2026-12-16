import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { drawLine, oneWayTemplate } from './script-support.ts'

const lane = oneWayTemplate('t006-one-way', ['travel'])
const link = oneWayTemplate('t006-short-link-template', ['through', 'branch-flow'])

export const t006ShortLinkCommandScript: CanonicalRoadCommandScript = {
  id: 'command-t006-short-link-between-junctions',
  name: 'T006 8 m link road between two junctions',
  presetIds: [],
  templates: [lane, link],
  commands: [
    drawLine('t006-west-in', -44, 1, 0, 28, lane.id),
    drawLine('t006-short-link', -4, 0, 0, 8, link.id),
    drawLine('t006-east-out', 16, -1, 0, 28, lane.id),
    drawLine('t006-left-branch', -60, 4, 0, 24, lane.id),
    drawLine('t006-right-branch', 36, -4, 0, 24, lane.id),
    {
      type: 'create-lane-mapped-junction',
      spec: {
        id: 't006-left-junction',
        approaches: [
          { key: 'west', roadId: 't006-west-in', contactPoint: 'end' },
          { key: 'link', roadId: 't006-short-link', contactPoint: 'start' },
          { key: 'branch', roadId: 't006-left-branch', contactPoint: 'end' },
        ],
        movements: [
          { id: 't006-west-to-link', fromApproachKey: 'west', fromLaneRole: 'travel', toApproachKey: 'link', toLaneRole: 'through', requiredContinuity: 'g2' },
          { id: 't006-branch-to-link', fromApproachKey: 'branch', fromLaneRole: 'travel', toApproachKey: 'link', toLaneRole: 'branch-flow', requiredContinuity: 'g2', minimumRadius: 5 },
        ],
        control: { kind: 'priority', priorityPortIds: ['west', 'link'], minorControl: 'yield' },
      },
    },
    {
      type: 'create-lane-mapped-junction',
      spec: {
        id: 't006-right-junction',
        approaches: [
          { key: 'link', roadId: 't006-short-link', contactPoint: 'end' },
          { key: 'east', roadId: 't006-east-out', contactPoint: 'start' },
          { key: 'branch', roadId: 't006-right-branch', contactPoint: 'start' },
        ],
        movements: [
          { id: 't006-link-to-east', fromApproachKey: 'link', fromLaneRole: 'through', toApproachKey: 'east', toLaneRole: 'travel', requiredContinuity: 'g2' },
          { id: 't006-link-to-branch', fromApproachKey: 'link', fromLaneRole: 'branch-flow', toApproachKey: 'branch', toLaneRole: 'travel', requiredContinuity: 'g2', minimumRadius: 5 },
        ],
        control: { kind: 'priority', priorityPortIds: ['link', 'east'], minorControl: 'yield' },
      },
    },
  ],
}
