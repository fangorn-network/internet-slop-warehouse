import type { JunctionIntent } from '../../authoring-document/document.ts'
export const T065_BYPASS_CONTACT_S = 35
export const T065_BYPASS_RADIUS = 70

export function t065BypassDivergeJunction(): JunctionIntent {
  return {
    id: 't065-bypass-diverge',
    name: 'T065 south-arm free-flow diverge',
    kind: 'virtual',
    virtualRange: {
      mainRoadId: 't065-arm-south',
      sStart: T065_BYPASS_CONTACT_S - 1,
      sEnd: T065_BYPASS_CONTACT_S,
      orientation: 'forward',
    },
    ports: [
      { id: 'south-main', roadId: 't065-arm-south', contactPoint: 'end', s: T065_BYPASS_CONTACT_S },
      { id: 'bypass-start', roadId: 't065-bypass-road', contactPoint: 'start' },
    ],
    maneuvers: [{
      id: 'south-to-bypass',
      fromRoadId: 't065-arm-south',
      fromPortId: 'south-main',
      fromLaneRole: 'inbound',
      toRoadId: 't065-bypass-road',
      toPortId: 'bypass-start',
      toLaneRole: 'bypass',
      requiredContinuity: 'g1',
    }],
    trafficStreams: [
      {
        id: 'south-through', roadId: 't065-arm-south', portId: 'south-main',
        laneRole: 'inbound', movement: 'through', contactGroupId: 'south-diverge',
      },
      {
        id: 'bypass-leaving', roadId: 't065-bypass-road', portId: 'bypass-start',
        laneRole: 'bypass', movement: 'leaving', contactGroupId: 'south-diverge',
      },
    ],
    control: { kind: 'priority', priorityPortIds: ['south-main'], minorControl: 'yield' },
  }
}

export function t065BypassMergeJunction(): JunctionIntent {
  return {
    id: 't065-bypass-merge',
    name: 'T065 east-arm free-flow merge',
    kind: 'virtual',
    virtualRange: {
      mainRoadId: 't065-arm-east',
      sStart: T065_BYPASS_CONTACT_S,
      sEnd: T065_BYPASS_CONTACT_S + 1,
      orientation: 'backward',
    },
    ports: [
      { id: 'bypass-end', roadId: 't065-bypass-road', contactPoint: 'end' },
      { id: 'east-main', roadId: 't065-arm-east', contactPoint: 'end', s: T065_BYPASS_CONTACT_S },
    ],
    maneuvers: [{
      id: 'bypass-to-east',
      fromRoadId: 't065-bypass-road',
      fromPortId: 'bypass-end',
      fromLaneRole: 'bypass',
      toRoadId: 't065-arm-east',
      toPortId: 'east-main',
      toLaneRole: 'outbound',
      requiredContinuity: 'g1',
    }],
    trafficStreams: [
      {
        id: 'east-through', roadId: 't065-arm-east', portId: 'east-main',
        laneRole: 'outbound', movement: 'through', contactGroupId: 'east-merge',
      },
      {
        id: 'bypass-entering', roadId: 't065-bypass-road', portId: 'bypass-end',
        laneRole: 'bypass', movement: 'entering', contactGroupId: 'east-merge',
      },
    ],
    control: { kind: 'priority', priorityPortIds: ['east-main'], minorControl: 'yield' },
  }
}
