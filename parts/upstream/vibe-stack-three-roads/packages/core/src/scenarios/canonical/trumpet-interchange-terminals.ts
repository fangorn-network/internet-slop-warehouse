import { createDirectLaneForkIntent } from '../../authoring-document/direct-lane-fork-builder.ts'
import { createDirectRampTerminalIntent } from '../../authoring-document/direct-ramp-terminal-builder.ts'

const CORE_ROLES = ['left-shoulder', 'inner-through', 'outer-through']

export function createT075MainlineTerminal(spec: {
  id: string
  name: string
  kind: 'split' | 'merge'
  upstreamMainlineRoadId: string
  downstreamMainlineRoadId: string
  rampRoadId: string
}) {
  return createDirectRampTerminalIntent({
    ...spec,
    coreLaneRoleMappings: CORE_ROLES,
    auxiliaryMainlineRole: 'auxiliary',
    rampRole: 'ramp',
    shoulderRoleMapping: { mainlineRole: 'right-shoulder', rampRole: 'right-shoulder' },
  })
}

export function createT075SouthboundSplit() {
  return createDirectLaneForkIntent({
    id: 't075-southbound-terminal-split',
    name: 'T075 terminating-highway outbound split',
    kind: 'split',
    trunkRoadId: 'southbound-terminal',
    branches: [
      {
        roadId: 'south-to-east-loop',
        roleMappings: [
          { trunkRole: 'inner-through', branchRole: 'ramp' },
          { trunkRole: 'branch-separator', branchRole: 'right-shoulder' },
        ],
      },
      {
        roadId: 'south-to-west-direct',
        roleMappings: [
          { trunkRole: 'outer-through', branchRole: 'ramp' },
          { trunkRole: 'right-shoulder', branchRole: 'right-shoulder' },
        ],
      },
    ],
  })
}

export function createT075NorthboundMerge() {
  return createDirectLaneForkIntent({
    id: 't075-northbound-terminal-merge',
    name: 'T075 terminating-highway inbound merge',
    kind: 'merge',
    trunkRoadId: 'northbound-terminal',
    branches: [
      {
        roadId: 'east-to-north-direct',
        roleMappings: [
          { trunkRole: 'inner-through', branchRole: 'ramp' },
          { trunkRole: 'branch-separator', branchRole: 'right-shoulder' },
        ],
      },
      {
        roadId: 'west-to-north-direct',
        roleMappings: [
          { trunkRole: 'outer-through', branchRole: 'ramp' },
          { trunkRole: 'right-shoulder', branchRole: 'right-shoulder' },
        ],
      },
    ],
  })
}
