import {
  addJunctionIntent,
  addLaneMarkingIntent,
  addRoadStroke,
  addRoadTemplate,
} from '../../authoring-document/document-commands.ts'
import { createRoadAuthoringDocument } from '../../authoring-document/document-builder.ts'
import { createLaneMappedJunctionIntent, type LaneMappedJunctionMovement } from '../../authoring-document/lane-mapped-junction-builder.ts'
import type { JunctionIntent, RoadAuthoringDocument } from '../../authoring-document/document.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import {
  T048_CROSSING_S,
  T048_ISLAND_HEIGHT,
  t048IslandPolygon,
  t048PedestrianGeometry,
  t048SlipGeometry,
} from './t048-channelized-slip-lane-layout.ts'
import {
  t048PedestrianTemplate,
  t048SlipTemplate,
  t048TwoWayTemplate,
} from './t048-channelized-slip-lane-templates.ts'

/** T048: a free right turn bypasses the signal and crosses a pedestrian-priority path. */
export function buildT048ChannelizedSlipLaneDocument(): RoadAuthoringDocument {
  let document = createRoadAuthoringDocument({
    id: 'canonical-t048-channelized-slip-lane',
    name: 'T048 signal-bypassing right-turn slip lane with pedestrian island',
  })
  for (const template of [t048TwoWayTemplate(), t048SlipTemplate(), t048PedestrianTemplate()]) {
    document = addRoadTemplate(document, template)
  }
  for (const stroke of t048RoadStrokes()) document = addRoadStroke(document, stroke)
  for (const junction of [t048Diverge(), t048SignalJunction(), t048Merge(), t048Crossing()]) {
    document = addJunctionIntent(document, junction)
  }
  document = addLaneMarkingIntent(document, {
    id: 't048-slip-zebra', roadId: 't048-slip-road', laneRoles: ['slip-car'], kind: 'zebra',
    sStart: T048_CROSSING_S - 2, sEnd: T048_CROSSING_S + 2,
  })
  return addLaneMarkingIntent(document, {
    id: 't048-slip-yield-line', roadId: 't048-slip-road', laneRoles: ['slip-car'], kind: 'yield-line',
    sStart: T048_CROSSING_S - 4.5, sEnd: T048_CROSSING_S - 4.5, width: 0.5,
  })
}

function t048RoadStrokes(): RoadAuthoringDocument['strokes'] {
  return [
    line('t048-west-upstream', -94, 0, 0, 54),
    line('t048-west-center', -26, 0, 0, 14),
    line('t048-east', 82, 0, Math.PI, 70),
    line('t048-south-downstream', 0, -94, Math.PI / 2, 54),
    line('t048-south-center', 0, -26, Math.PI / 2, 14),
    { id: 't048-slip-road', geometry: t048SlipGeometry(), templateSpans: [{ templateId: 't048-slip', s: 0 }] },
    { id: 't048-pedestrian-path', geometry: t048PedestrianGeometry(), templateSpans: [{ templateId: 't048-pedestrian-path', s: 0 }] },
  ]
}

function line(id: string, x: number, y: number, heading: number, length: number): RoadAuthoringDocument['strokes'][number] {
  return { id, geometry: [makeLineSegment(0, x, y, heading, length)], templateSpans: [{ templateId: 't048-two-way', s: 0 }] }
}

function t048Diverge(): JunctionIntent {
  return createLaneMappedJunctionIntent({
    id: 't048-slip-diverge',
    approaches: [
      { key: 'upstream', roadId: 't048-west-upstream', contactPoint: 'end' },
      { key: 'center', roadId: 't048-west-center', contactPoint: 'start' },
      { key: 'slip', roadId: 't048-slip-road', contactPoint: 'start' },
    ],
    movements: [
      movement('west-continue', 'upstream', 'inbound', 'center', 'inbound', 'g2'),
      movement('west-to-slip', 'upstream', 'inbound', 'slip', 'slip-car', 'g1'),
      movement('center-to-west', 'center', 'outbound', 'upstream', 'outbound', 'g2'),
    ],
    control: { kind: 'priority', priorityPortIds: ['upstream', 'center'], minorControl: 'yield' },
  })
}

function t048Merge(): JunctionIntent {
  return createLaneMappedJunctionIntent({
    id: 't048-slip-merge',
    approaches: [
      { key: 'downstream', roadId: 't048-south-downstream', contactPoint: 'end' },
      { key: 'center', roadId: 't048-south-center', contactPoint: 'start' },
      { key: 'slip', roadId: 't048-slip-road', contactPoint: 'end' },
    ],
    movements: [
      movement('south-to-center', 'downstream', 'inbound', 'center', 'inbound', 'g2'),
      movement('center-to-south', 'center', 'outbound', 'downstream', 'outbound', 'g2'),
      movement('slip-to-south', 'slip', 'slip-car', 'downstream', 'outbound', 'g1'),
    ],
    control: { kind: 'priority', priorityPortIds: ['downstream', 'center'], minorControl: 'yield' },
  })
}

function t048SignalJunction(): JunctionIntent {
  const junction = createLaneMappedJunctionIntent({
    id: 't048-signal-junction',
    approaches: [
      { key: 'west', roadId: 't048-west-center', contactPoint: 'end' },
      { key: 'east', roadId: 't048-east', contactPoint: 'end' },
      { key: 'south', roadId: 't048-south-center', contactPoint: 'end' },
    ],
    movements: [
      movement('west-through-east', 'west', 'inbound', 'east', 'outbound', 'g2'),
      movement('east-through-west', 'east', 'inbound', 'west', 'outbound', 'g2'),
      movement('east-to-south', 'east', 'inbound', 'south', 'outbound', 'g1'),
      movement('south-to-east', 'south', 'inbound', 'east', 'outbound', 'g1'),
      movement('south-to-west', 'south', 'inbound', 'west', 'outbound', 'g1'),
    ],
  })
  junction.control = {
    kind: 'signal', controllerId: 't048-main-controller',
    groups: [
      { id: 't048-west-group', participantIds: ['west-through-east'] },
      { id: 't048-east-group', participantIds: ['east-through-west', 'east-to-south'] },
      { id: 't048-south-group', participantIds: ['south-to-east', 'south-to-west'] },
    ],
    phases: [
      { id: 't048-west-phase', greenGroupIds: ['t048-west-group'] },
      { id: 't048-east-phase', greenGroupIds: ['t048-east-group'] },
      { id: 't048-south-phase', greenGroupIds: ['t048-south-group'] },
    ],
  }
  junction.objects = [{
    id: 't048-pedestrian-island', kind: 'island', height: T048_ISLAND_HEIGHT,
    polygon: t048IslandPolygon(),
  }]
  return junction
}

function t048Crossing(): JunctionIntent {
  return {
    id: 't048-pedestrian-crossing', kind: 'crossing',
    ports: [
      { id: 'slip', roadId: 't048-slip-road', contactPoint: 'end', s: T048_CROSSING_S },
      { id: 'pedestrian', roadId: 't048-pedestrian-path', contactPoint: 'end', s: 9 },
    ],
    maneuvers: [],
    trafficStreams: [
      { id: 't048-slip-stream', roadId: 't048-slip-road', portId: 'slip', laneRole: 'slip-car', movement: 'through' },
      { id: 't048-pedestrian-stream', roadId: 't048-pedestrian-path', portId: 'pedestrian', laneRole: 'pedestrian', movement: 'through' },
    ],
    control: { kind: 'priority', priorityPortIds: ['pedestrian'], minorControl: 'yield' },
  }
}

function movement(
  id: string,
  fromApproachKey: string,
  fromLaneRole: string,
  toApproachKey: string,
  toLaneRole: string,
  requiredContinuity: 'g1' | 'g2',
): LaneMappedJunctionMovement {
  return { id, fromApproachKey, fromLaneRole, toApproachKey, toLaneRole, requiredContinuity, minimumRadius: requiredContinuity === 'g2' ? 10 : 3.5 }
}
