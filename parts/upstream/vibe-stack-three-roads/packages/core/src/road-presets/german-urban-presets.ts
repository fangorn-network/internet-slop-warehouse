import type { RoadTemplateLane } from '../authoring-document/document.ts'
import type { RoadPreset } from './road-preset.ts'
import {
  appendUrbanEdge,
  curbLane,
  cycleLane,
  medianLane,
  motorLane,
  parkingLane,
  roadPreset,
  sidewalkLane,
  specialLane,
} from './german-preset-builders.ts'

export const germanUrbanRoadPresets: readonly RoadPreset[] = [
  roadPreset({ id: 'de-urban-two-way', name: 'Urban two-way street', family: 'urban-street', lanes: urbanLanes(), designSpeedKph: 50, minimumHorizontalRadius: 80 }),
  roadPreset({ id: 'de-collector-two-way', name: 'Urban collector street', family: 'urban-street', lanes: urbanLanes(), designSpeedKph: 40, minimumHorizontalRadius: 45 }),
  roadPreset({ id: 'de-residential-two-way', name: 'Residential street', family: 'urban-street', lanes: urbanLanes(), designSpeedKph: 30, minimumHorizontalRadius: 12 }),
  roadPreset({ id: 'de-urban-one-way', name: 'Urban one-way street', family: 'urban-street', lanes: oneWayUrbanLanes(1), designSpeedKph: 50, minimumHorizontalRadius: 55 }),
  roadPreset({ id: 'de-urban-one-way-two-lane', name: 'Urban two-lane one-way street', family: 'urban-street', lanes: oneWayUrbanLanes(2), designSpeedKph: 50, minimumHorizontalRadius: 65 }),
  roadPreset({ id: 'de-urban-four-lane', name: 'Four-lane urban arterial', family: 'urban-street', lanes: urbanMotorLanes(2), designSpeedKph: 60, minimumHorizontalRadius: 140 }),
  roadPreset({ id: 'de-urban-six-lane', name: 'Six-lane urban arterial', family: 'urban-street', lanes: urbanMotorLanes(3), designSpeedKph: 60, minimumHorizontalRadius: 170 }),
  roadPreset({ id: 'de-urban-eight-lane', name: 'Eight-lane urban arterial', family: 'urban-street', lanes: urbanMotorLanes(4), designSpeedKph: 60, minimumHorizontalRadius: 200 }),
  roadPreset({ id: 'de-urban-four-lane-median', name: 'Four-lane urban boulevard with median', family: 'urban-street', lanes: urbanMotorLanes(2, 2.5), designSpeedKph: 60, minimumHorizontalRadius: 150 }),
  roadPreset({ id: 'de-urban-six-lane-median', name: 'Six-lane urban boulevard with median', family: 'urban-street', lanes: urbanMotorLanes(3, 3), designSpeedKph: 60, minimumHorizontalRadius: 180 }),
  roadPreset({ id: 'de-urban-parking', name: 'Urban street with parking lanes', family: 'urban-street', lanes: parkingStreetLanes(), designSpeedKph: 30, minimumHorizontalRadius: 25 }),
  roadPreset({ id: 'de-urban-cycle', name: 'Urban street with cycle tracks', family: 'modal-corridor', lanes: cycleStreetLanes(false), designSpeedKph: 50, minimumHorizontalRadius: 100 }),
  roadPreset({ id: 'de-urban-protected-cycle', name: 'Urban street with protected cycle tracks', family: 'modal-corridor', lanes: cycleStreetLanes(true), designSpeedKph: 50, minimumHorizontalRadius: 100 }),
  roadPreset({ id: 'de-urban-bus-lanes', name: 'Urban arterial with curbside bus lanes', family: 'modal-corridor', lanes: busStreetLanes(), designSpeedKph: 50, minimumHorizontalRadius: 120 }),
  roadPreset({ id: 'de-urban-tram-median', name: 'Urban boulevard with median tramway', family: 'modal-corridor', lanes: tramBoulevardLanes(), designSpeedKph: 50, minimumHorizontalRadius: 120 }),
  roadPreset({ id: 'de-bicycle-street', name: 'Bicycle Street', family: 'modal-corridor', lanes: bicycleStreetLanes(), designSpeedKph: 30, minimumHorizontalRadius: 20 }),
  roadPreset({ id: 'de-shared-space', name: 'Traffic-Calmed Area', family: 'shared-space', lanes: [{ role: 'shared', side: 'right', order: 1, type: 'driving', direction: 'both', width: 5.5, access: ['car', 'bicycle', 'pedestrian', 'emergency'], priorityParticipants: ['pedestrian'] }], designSpeedKph: 10, minimumHorizontalRadius: 12 }),
] as const

function urbanLanes(laneWidth = 3.25, sidewalkWidth = 2.2): RoadTemplateLane[] {
  return [
    motorLane('outbound', 'left', 1, laneWidth),
    curbLane('left-curb', 'left', 2),
    sidewalkLane('left-sidewalk', 'left', 3, sidewalkWidth),
    motorLane('inbound', 'right', 1, laneWidth, 'broken'),
    curbLane('right-curb', 'right', 2),
    sidewalkLane('right-sidewalk', 'right', 3, sidewalkWidth),
  ]
}

function oneWayUrbanLanes(count: number): RoadTemplateLane[] {
  const lanes: RoadTemplateLane[] = [curbLane('left-curb', 'left', 1), sidewalkLane('left-sidewalk', 'left', 2)]
  for (let index = 0; index < count; index++) {
    lanes.push(motorLane(`forward-lane-${index + 1}`, 'right', index + 1, 3.25, index === 0 ? 'edge' : 'broken'))
  }
  appendUrbanEdge(lanes, 'right', count + 1)
  return lanes
}

function urbanMotorLanes(count: number, medianWidth = 0): RoadTemplateLane[] {
  const lanes: RoadTemplateLane[] = []
  for (const side of ['left', 'right'] as const) {
    let order = 1
    if (medianWidth > 0) lanes.push(medianLane(`${side}-median`, side, order++, medianWidth / 2))
    for (let index = 0; index < count; index++) {
      const marking = medianWidth > 0 || index > 0 || side === 'right' ? (index === 0 && medianWidth > 0 ? 'solid' : 'broken') : undefined
      const position = index === 0 ? 'inner' : count === 2 ? 'outer' : `lane-${index + 1}`
      lanes.push(motorLane(`${side === 'left' ? 'outbound' : 'inbound'}-${position}`, side, order++, 3.25, marking))
    }
    appendUrbanEdge(lanes, side, order)
  }
  return lanes
}

function parkingStreetLanes(): RoadTemplateLane[] {
  return [
    motorLane('outbound', 'left', 1, 3),
    parkingLane('left-parking', 'left', 2),
    curbLane('left-curb', 'left', 3),
    sidewalkLane('left-sidewalk', 'left', 4),
    motorLane('inbound', 'right', 1, 3, 'broken'),
    parkingLane('right-parking', 'right', 2),
    curbLane('right-curb', 'right', 3),
    sidewalkLane('right-sidewalk', 'right', 4),
  ]
}

function cycleStreetLanes(protectedTrack: boolean): RoadTemplateLane[] {
  const lanes: RoadTemplateLane[] = []
  for (const side of ['left', 'right'] as const) {
    const direction = side === 'left' ? 'outbound' : 'inbound'
    lanes.push(motorLane(direction, side, 1, 3.25, side === 'right' ? 'broken' : undefined))
    let order = 2
    if (protectedTrack) lanes.push(specialLane(`${side}-cycle-buffer`, side, order++, 'restricted', 0.6, [], 'solid'))
    const cycle = cycleLane(`${side}-cycle`, side, order++, 2)
    if (!protectedTrack) {
      cycle.boundaryMarkings = [{ id: `${side}-cycle-edge`, kind: 'solid', boundary: 'outer', width: 0.12 }]
    }
    lanes.push(cycle)
    appendUrbanEdge(lanes, side, order)
  }
  return lanes
}

function busStreetLanes(): RoadTemplateLane[] {
  const lanes: RoadTemplateLane[] = []
  for (const side of ['left', 'right'] as const) {
    const prefix = side === 'left' ? 'outbound' : 'inbound'
    lanes.push(motorLane(`${prefix}-general`, side, 1, 3.25, side === 'right' ? 'broken' : undefined))
    lanes.push(specialLane(`${prefix}-bus`, side, 2, 'bus', 3.25, ['bus', 'emergency'], 'broken'))
    appendUrbanEdge(lanes, side, 3)
  }
  return lanes
}

function tramBoulevardLanes(): RoadTemplateLane[] {
  const lanes: RoadTemplateLane[] = []
  for (const side of ['left', 'right'] as const) {
    const prefix = side === 'left' ? 'outbound' : 'inbound'
    lanes.push(specialLane(`${prefix}-tram`, side, 1, 'tram', 3, ['tram']))
    lanes.push(motorLane(`${prefix}-car`, side, 2, 3.25, 'solid'))
    appendUrbanEdge(lanes, side, 3)
  }
  return lanes
}

function bicycleStreetLanes(): RoadTemplateLane[] {
  return [
    { ...motorLane('outbound', 'left', 1, 2.75), access: ['bicycle', 'car', 'emergency'], priorityParticipants: ['bicycle'] },
    curbLane('left-curb', 'left', 2),
    sidewalkLane('left-sidewalk', 'left', 3),
    { ...motorLane('inbound', 'right', 1, 2.75, 'broken'), access: ['bicycle', 'car', 'emergency'], priorityParticipants: ['bicycle'] },
    curbLane('right-curb', 'right', 2),
    sidewalkLane('right-sidewalk', 'right', 3),
  ]
}
