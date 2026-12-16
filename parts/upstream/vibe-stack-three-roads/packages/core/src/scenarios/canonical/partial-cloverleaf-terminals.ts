import { createDirectRampTerminalIntent } from '../../authoring-document/direct-ramp-terminal-builder.ts'

const CORE_ROLES = ['left-shoulder', 'inner-through', 'outer-through']

export const T076_TERMINALS = [
  terminal('t076-eastbound-direct-split', 'split', 'eastbound-in', 'eastbound-middle', 'east-to-south-direct'),
  terminal('t076-eastbound-loop-split', 'split', 'eastbound-middle', 'eastbound-out', 'east-to-north-loop'),
  terminal('t076-westbound-direct-split', 'split', 'westbound-in', 'westbound-middle', 'west-to-north-direct'),
  terminal('t076-westbound-loop-split', 'split', 'westbound-middle', 'westbound-out', 'west-to-south-loop'),
  terminal('t076-northbound-loop-merge', 'merge', 'northbound-in', 'northbound-middle', 'east-to-north-loop'),
  terminal('t076-northbound-direct-merge', 'merge', 'northbound-middle', 'northbound-out', 'west-to-north-direct'),
  terminal('t076-southbound-loop-merge', 'merge', 'southbound-in', 'southbound-middle', 'west-to-south-loop'),
  terminal('t076-southbound-direct-merge', 'merge', 'southbound-middle', 'southbound-out', 'east-to-south-direct'),
] as const

function terminal(
  id: string,
  kind: 'split' | 'merge',
  upstreamMainlineRoadId: string,
  downstreamMainlineRoadId: string,
  rampRoadId: string,
) {
  return createDirectRampTerminalIntent({
    id,
    name: id.replaceAll('-', ' '),
    kind,
    upstreamMainlineRoadId,
    downstreamMainlineRoadId,
    rampRoadId,
    coreLaneRoleMappings: CORE_ROLES,
    auxiliaryMainlineRole: 'auxiliary',
    rampRole: 'ramp',
    shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
  })
}
