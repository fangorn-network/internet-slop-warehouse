import type { RoadTemplateLane } from '../authoring-document/document.ts'
import type { RoadPreset } from './road-preset.ts'
import { motorLane, roadPreset, shoulderLane } from './german-preset-builders.ts'
import { ruralLanes } from './german-rural-presets.ts'

export const germanHighwayRoadPresets: readonly RoadPreset[] = [
  roadPreset({ id: 'de-federal-road', name: 'Federal Road', family: 'federal-road', lanes: ruralLanes(3.5, 1.75), designSpeedKph: 100, minimumHorizontalRadius: 320 }),
  roadPreset({ id: 'de-federal-road-2-plus-1', name: 'Federal Road 2+1', family: 'federal-road', lanes: twoPlusOneLanes(), designSpeedKph: 100, minimumHorizontalRadius: 350 }),
  roadPreset({ id: 'de-federal-road-2x2', name: 'Divided Federal Road 2x2', family: 'federal-road', lanes: dividedLanes(2, 3.5, 1.75), designSpeedKph: 100, minimumHorizontalRadius: 450 }),
  roadPreset({ id: 'de-expressway-2x2', name: 'Expressway 2x2', family: 'federal-road', lanes: dividedLanes(2, 3.5, 1.5), designSpeedKph: 100, minimumHorizontalRadius: 450 }),
  roadPreset({ id: 'de-motorway-two-lane', name: 'Two-lane Motorway carriageway', family: 'motorway', lanes: carriagewayLanes(2), designSpeedKph: 130, minimumHorizontalRadius: 900 }),
  roadPreset({ id: 'de-motorway-three-lane-carriageway', name: 'Three-lane Motorway carriageway', family: 'motorway', lanes: carriagewayLanes(3), designSpeedKph: 130, minimumHorizontalRadius: 900 }),
  roadPreset({ id: 'de-motorway-four-lane-carriageway', name: 'Four-lane Motorway carriageway', family: 'motorway', lanes: carriagewayLanes(4), designSpeedKph: 130, minimumHorizontalRadius: 1000 }),
  roadPreset({ id: 'de-motorway-2x2', name: 'Motorway 2x2', family: 'motorway', lanes: dividedLanes(2, 3.75, 3), designSpeedKph: 130, minimumHorizontalRadius: 900 }),
  roadPreset({ id: 'de-motorway-2x3', name: 'Motorway 2x3', family: 'motorway', lanes: dividedLanes(3, 3.75, 3), designSpeedKph: 130, minimumHorizontalRadius: 900 }),
  roadPreset({ id: 'de-motorway-2x4', name: 'Motorway 2x4', family: 'motorway', lanes: dividedLanes(4, 3.75, 3), designSpeedKph: 130, minimumHorizontalRadius: 1000 }),
  roadPreset({ id: 'de-ramp-one-lane', name: 'One-lane motorway ramp', family: 'ramp', lanes: rampLanes(1), designSpeedKph: 80, minimumHorizontalRadius: 250 }),
  roadPreset({ id: 'de-ramp-two-lane', name: 'Two-lane motorway ramp', family: 'ramp', lanes: rampLanes(2), designSpeedKph: 80, minimumHorizontalRadius: 280 }),
  roadPreset({ id: 'de-ramp-tight-one-lane', name: 'Tight one-lane motorway ramp', family: 'ramp', lanes: rampLanes(1, 3.75, 1), designSpeedKph: 50, minimumHorizontalRadius: 80, maximumGrade: 0.06 }),
  roadPreset({ id: 'de-ramp-terminal-two-way', name: 'Two-way ramp terminal road', family: 'ramp', lanes: ruralLanes(3.5, 1), designSpeedKph: 60, minimumHorizontalRadius: 120, maximumGrade: 0.06 }),
] as const

function twoPlusOneLanes(): RoadTemplateLane[] {
  return [
    motorLane('single-direction', 'left', 1, 3.5),
    shoulderLane('left-shoulder', 'left', 2, 1.5, 'inner'),
    motorLane('passing-direction-inner', 'right', 1, 3.5, 'solid-solid'),
    motorLane('passing-direction-outer', 'right', 2, 3.5, 'broken'),
    shoulderLane('right-shoulder', 'right', 3, 1.5, 'inner'),
  ]
}

function carriagewayLanes(count: number): RoadTemplateLane[] {
  const lanes: RoadTemplateLane[] = [shoulderLane('median-shoulder', 'right', 1, 0.75, 'outer')]
  for (let index = 0; index < count; index++) {
    lanes.push(motorLane(index === 0 ? 'left-through' : index === count - 1 ? 'right-through' : `middle-through-${index}`, 'right', index + 2, 3.75, index === 0 ? undefined : 'broken'))
  }
  lanes.push(shoulderLane('outside-shoulder', 'right', count + 2, 3, 'inner'))
  return lanes
}

function dividedLanes(count: number, laneWidth: number, outsideShoulderWidth: number): RoadTemplateLane[] {
  return (['left', 'right'] as const).flatMap((side) => {
    const prefix = side === 'left' ? 'opposite' : 'forward'
    const lanes: RoadTemplateLane[] = [shoulderLane(`${prefix}-median-shoulder`, side, 1, 0.75, 'outer')]
    for (let index = 0; index < count; index++) {
      lanes.push(motorLane(`${prefix}-lane-${index + 1}`, side, index + 2, laneWidth, index === 0 ? undefined : 'broken'))
    }
    lanes.push(shoulderLane(`${prefix}-outside-shoulder`, side, count + 2, outsideShoulderWidth, 'inner'))
    return lanes
  })
}

function rampLanes(count: number, laneWidth = 4, outsideShoulderWidth = 1.5): RoadTemplateLane[] {
  const lanes: RoadTemplateLane[] = [shoulderLane('left-shoulder', 'right', 1, 0.5, 'outer')]
  for (let index = 0; index < count; index++) {
    const lane = motorLane(index === 0 ? 'ramp' : `ramp-${index + 1}`, 'right', index + 2, laneWidth, index === 0 ? undefined : 'broken')
    lanes.push({ ...lane, type: 'on-ramp' })
  }
  lanes.push(shoulderLane('right-shoulder', 'right', count + 2, outsideShoulderWidth, 'inner'))
  return lanes
}
