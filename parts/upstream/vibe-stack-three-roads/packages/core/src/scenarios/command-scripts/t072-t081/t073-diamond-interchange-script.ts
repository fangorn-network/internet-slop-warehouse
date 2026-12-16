import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { DIAMOND, diamondRamps, type DiamondRamp } from './t073-diamond-geometry.ts'
import { designRoad, directTerminal, line, motorwayTemplate, rampTemplate, terminalMainlineTemplate } from './script-support.ts'

const main = motorwayTemplate('t073-main-template')
const split = terminalMainlineTemplate('t073-split-template', 'exit-lane', 'exit')
const merge = terminalMainlineTemplate('t073-merge-template', 'entry-lane', 'entry')
const ramp = withPhysicalShoulders(rampTemplate('t073-ramp-template', 'ramp-lane'))
const arterial = arterialTemplate()
const bridgeStartY = DIAMOND.southTerminalY + DIAMOND.junctionHalfHeight
const bridgeEndY = DIAMOND.northTerminalY - DIAMOND.junctionHalfHeight
const bridgeLength = bridgeEndY - bridgeStartY
const crossingS = -bridgeStartY
const bridgeDeck = { start: crossingS - 30, end: crossingS + 30 }

export const t073DiamondInterchangeScript: CanonicalRoadCommandScript = {
  id: 'command-t073-simple-diamond-interchange',
  name: 'T073 simple diamond interchange',
  presetIds: [],
  templates: [main, split, merge, ramp, arterial],
  commands: [
    ...eastboundRoads(),
    ...westboundRoads(),
    ...arterialRoads(),
    directTerminal('t073-east-off-terminal', 'split', 't073-east-in', 't073-east-middle', 't073-east-off', 'exit-lane', 'ramp-lane'),
    directTerminal('t073-east-on-terminal', 'merge', 't073-east-middle', 't073-east-out', 't073-east-on', 'entry-lane', 'ramp-lane'),
    directTerminal('t073-west-off-terminal', 'split', 't073-west-in', 't073-west-middle', 't073-west-off', 'exit-lane', 'ramp-lane'),
    directTerminal('t073-west-on-terminal', 'merge', 't073-west-middle', 't073-west-out', 't073-west-on', 'entry-lane', 'ramp-lane'),
    arterialTerminal('t073-south-terminal', 'south', ['t073-east-off', 't073-east-on']),
    arterialTerminal('t073-north-terminal', 'north', ['t073-west-off', 't073-west-on']),
    shoulderContinuations('t073-south-terminal', 'south'),
    shoulderContinuations('t073-north-terminal', 'north'),
    {
      type: 'add-road-structure',
      structure: {
        id: 't073-bridge', roadId: 't073-arterial-bridge', kind: 'bridge',
        sStart: bridgeDeck.start, sEnd: bridgeDeck.end,
        deckTMin: -5, deckTMax: 5, structuralThickness: 1, minimumLateralClearance: 0.5,
      },
    },
    grade('t073-east-grade', 't073-east-middle', crossingS),
    grade('t073-west-grade', 't073-west-middle', crossingS + DIAMOND.westboundY),
  ],
}

function shoulderContinuations(junctionId: string, terminal: 'south' | 'north'): RoadCommand {
  const outerPort = terminal
  const offPort = 'off-ramp'
  const onPort = 'on-ramp'
  const continuations = terminal === 'south'
    ? [
        continuation('southwest-outer', offPort, 'right-shoulder', outerPort, 'left-shoulder'),
        continuation('southeast-outer', outerPort, 'right-shoulder', onPort, 'right-shoulder'),
        continuation('northwest-inner', offPort, 'left-shoulder', 'bridge', 'left-shoulder'),
        continuation('northeast-inner', 'bridge', 'right-shoulder', onPort, 'left-shoulder'),
      ]
    : [
        continuation('southwest-inner', 'bridge', 'left-shoulder', onPort, 'left-shoulder'),
        continuation('northwest-outer', onPort, 'right-shoulder', outerPort, 'left-shoulder'),
        continuation('southeast-inner', 'bridge', 'right-shoulder', offPort, 'left-shoulder'),
        continuation('northeast-outer', offPort, 'right-shoulder', outerPort, 'right-shoulder'),
      ]
  return { type: 'add-junction-lane-continuations', junctionId, continuations }
}

function continuation(id: string, fromPortId: string, fromLaneRole: string, toPortId: string, toLaneRole: string) {
  return { id, fromPortId, fromLaneRole, toPortId, toLaneRole, minimumRadius: 2 }
}

function eastboundRoads(): RoadCommand[] {
  return [
    ...designRoad('t073-east-in', split.id, { x: DIAMOND.motorwayStart, y: DIAMOND.eastboundY, heading: 0 }, [line('east-in', DIAMOND.splitX)]),
    ...drawRamp(diamondRamps.eastOff),
    ...designRoad('t073-east-middle', main.id, { x: DIAMOND.splitX, y: DIAMOND.eastboundY, heading: 0 }, [line('east-middle', DIAMOND.mergeX - DIAMOND.splitX)]),
    ...drawRamp(diamondRamps.eastOn),
    ...designRoad('t073-east-out', merge.id, { x: DIAMOND.mergeX, y: DIAMOND.eastboundY, heading: 0 }, [line('east-out', DIAMOND.motorwayEnd - DIAMOND.mergeX)]),
  ]
}

function westboundRoads(): RoadCommand[] {
  return [
    ...designRoad('t073-west-in', split.id, { x: DIAMOND.motorwayEnd, y: DIAMOND.westboundY, heading: Math.PI }, [line('west-in', DIAMOND.motorwayEnd - DIAMOND.mergeX)]),
    ...drawRamp(diamondRamps.westOff),
    ...designRoad('t073-west-middle', main.id, { x: DIAMOND.mergeX, y: DIAMOND.westboundY, heading: Math.PI }, [line('west-middle', DIAMOND.mergeX - DIAMOND.splitX)]),
    ...drawRamp(diamondRamps.westOn),
    ...designRoad('t073-west-out', merge.id, { x: DIAMOND.splitX, y: DIAMOND.westboundY, heading: Math.PI }, [line('west-out', DIAMOND.splitX)]),
  ]
}

function arterialRoads(): RoadCommand[] {
  const southPortalY = DIAMOND.southTerminalY - DIAMOND.junctionHalfHeight
  const northPortalY = DIAMOND.northTerminalY + DIAMOND.junctionHalfHeight
  return [
    ...designRoad('t073-arterial-south', arterial.id, { x: DIAMOND.centerX, y: -DIAMOND.arterialEndY, heading: Math.PI / 2 }, [line('south', southPortalY + DIAMOND.arterialEndY)], { elevation: DIAMOND.bridgeElevation }),
    ...designRoad('t073-arterial-bridge', arterial.id, { x: DIAMOND.centerX, y: bridgeStartY, heading: Math.PI / 2 }, [line('bridge', bridgeLength)], { elevation: DIAMOND.bridgeElevation }),
    ...designRoad('t073-arterial-north', arterial.id, { x: DIAMOND.centerX, y: northPortalY, heading: Math.PI / 2 }, [line('north', DIAMOND.arterialEndY - northPortalY)], { elevation: DIAMOND.bridgeElevation }),
  ]
}

function arterialTerminal(id: string, terminal: 'south' | 'north', rampIds: [string, string]): RoadCommand {
  const outerRoad = terminal === 'south' ? 't073-arterial-south' : 't073-arterial-north'
  const outerContact = terminal === 'south' ? 'end' as const : 'start' as const
  const bridgeContact = terminal === 'south' ? 'start' as const : 'end' as const
  const outerKey = terminal === 'south' ? 'south' : 'north'
  return {
    type: 'create-lane-mapped-junction',
    spec: {
      id,
      approaches: [
        { key: outerKey, roadId: outerRoad, contactPoint: outerContact },
        { key: 'bridge', roadId: 't073-arterial-bridge', contactPoint: bridgeContact },
        { key: 'off-ramp', roadId: rampIds[0], contactPoint: 'end' },
        { key: 'on-ramp', roadId: rampIds[1], contactPoint: 'start' },
      ],
      movements: terminalMovements(id, terminal, outerKey),
      control: { kind: 'priority', priorityPortIds: [outerKey, 'bridge'], minorControl: 'yield' },
    },
  }
}

function terminalMovements(id: string, terminal: 'south' | 'north', outerKey: string) {
  const towardNorth = terminal === 'south' ? 'bridge' : outerKey
  const towardSouth = terminal === 'south' ? outerKey : 'bridge'
  return [
    movement(`${id}-northbound-through`, terminal === 'south' ? outerKey : 'bridge', 'northbound', towardNorth, 'northbound'),
    movement(`${id}-southbound-through`, terminal === 'south' ? 'bridge' : outerKey, 'southbound', towardSouth, 'southbound'),
    movement(`${id}-off-to-north`, 'off-ramp', 'ramp-lane', towardNorth, 'northbound'),
    movement(`${id}-off-to-south`, 'off-ramp', 'ramp-lane', towardSouth, 'southbound'),
    movement(`${id}-north-to-on`, terminal === 'south' ? outerKey : 'bridge', 'northbound', 'on-ramp', 'ramp-lane'),
    movement(`${id}-south-to-on`, terminal === 'south' ? 'bridge' : outerKey, 'southbound', 'on-ramp', 'ramp-lane'),
  ]
}

function movement(id: string, fromApproachKey: string, fromLaneRole: string, toApproachKey: string, toLaneRole: string) {
  return { id, fromApproachKey, fromLaneRole, toApproachKey, toLaneRole, requiredContinuity: 'g1' as const, minimumRadius: 12 }
}

function grade(id: string, lowerRoadId: string, upperS: number): RoadCommand {
  return {
    type: 'add-grade-separation',
    gradeSeparation: {
      id,
      structureId: 't073-bridge',
      upperRoad: { roadId: 't073-arterial-bridge', s: upperS },
      lowerRoad: { roadId: lowerRoadId, s: DIAMOND.centerX - DIAMOND.splitX },
      kind: 'bridge', deckThickness: 1, minimumClearance: 5,
      deckExtent: { sStart: bridgeDeck.start, sEnd: bridgeDeck.end },
    },
  }
}

function drawRamp(rampDefinition: DiamondRamp): RoadCommand[] {
  return [
    { type: 'draw', stroke: { id: rampDefinition.id, name: rampDefinition.id, geometry: rampDefinition.geometry, templateSpans: [{ templateId: ramp.id, s: 0 }] } },
    { type: 'edit-vertical-profile', strokeId: rampDefinition.id, elevation: rampDefinition.elevation },
  ]
}

function arterialTemplate(): RoadTemplate {
  return {
    id: 't073-arterial-template',
    name: 'Two-way overpass arterial',
    designLimits: { designSpeedKph: 60, minimumHorizontalRadius: 80, maximumGrade: 0.06 },
    lanes: [
      { role: 'southbound', side: 'left', order: 1, type: 'driving', width: 3.5, access: ['car', 'bus', 'emergency'], boundaryMarkings: [{ id: 'southbound-center', kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' }] },
      { role: 'left-shoulder', side: 'left', order: 2, type: 'shoulder', width: 1, direction: 'both', access: ['emergency'], boundaryMarkings: [{ id: 'left-edge', kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }] },
      { role: 'northbound', side: 'right', order: 1, type: 'driving', width: 3.5, access: ['car', 'bus', 'emergency'], boundaryMarkings: [{ id: 'northbound-center', kind: 'solid', boundary: 'inner', width: 0.15, laneChange: 'none' }] },
      { role: 'right-shoulder', side: 'right', order: 2, type: 'shoulder', width: 1, direction: 'both', access: ['emergency'], boundaryMarkings: [{ id: 'right-edge', kind: 'edge', boundary: 'outer', width: 0.2, laneChange: 'none' }] },
    ],
  }
}

function withPhysicalShoulders(template: RoadTemplate): RoadTemplate {
  return {
    ...template,
    lanes: template.lanes.map((lane) => lane.type === 'shoulder' ? { ...lane, direction: 'both' as const } : lane),
  }
}
