import type { RoadTemplateLane } from '../authoring-document/document.ts'
import type { RoadPreset } from './road-preset.ts'
import { motorLane, roadPreset, shoulderLane, specialLane } from './german-preset-builders.ts'

export const germanRuralRoadPresets: readonly RoadPreset[] = [
  roadPreset({ id: 'de-rural-two-way', name: 'Rural two-way road', family: 'rural-road', lanes: ruralLanes(3.25, 1.25), designSpeedKph: 80, minimumHorizontalRadius: 180 }),
  roadPreset({ id: 'de-rural-narrow-two-way', name: 'Narrow rural road', family: 'rural-road', lanes: ruralLanes(2.75, 0.75), designSpeedKph: 70, minimumHorizontalRadius: 120 }),
  roadPreset({ id: 'de-country-lane', name: 'Country Lane', family: 'rural-road', lanes: unmarkedTwoWayLanes(2.5, 0.5), designSpeedKph: 50, minimumHorizontalRadius: 40 }),
  roadPreset({ id: 'de-agricultural-track', name: 'Agricultural access track', family: 'service-access', lanes: [{ role: 'agricultural-access', side: 'right', order: 1, type: 'shared', direction: 'both', width: 3.5, access: ['car', 'bicycle', 'pedestrian', 'emergency'] }], designSpeedKph: 30, minimumHorizontalRadius: 18, maximumGrade: 0.12 }),
  roadPreset({ id: 'de-forest-service-road', name: 'Forest service road', family: 'service-access', lanes: [{ role: 'forest-access', side: 'right', order: 1, type: 'restricted', direction: 'both', width: 4, access: ['car', 'bicycle', 'pedestrian', 'emergency'] }], designSpeedKph: 30, minimumHorizontalRadius: 25, maximumGrade: 0.12 }),
  roadPreset({ id: 'de-rural-cycleway', name: 'Rural bidirectional cycleway', family: 'modal-corridor', lanes: [specialLane('cycleway', 'right', 1, 'biking', 3, ['bicycle'], 'edge')], designSpeedKph: 30, minimumHorizontalRadius: 18, maximumGrade: 0.08 }),
  roadPreset({ id: 'de-service-access', name: 'Service and agricultural access', family: 'service-access', lanes: ruralLanes(2.75, 0.5), designSpeedKph: 30, minimumHorizontalRadius: 35 }),
] as const

export function ruralLanes(width: number, shoulderWidth: number): RoadTemplateLane[] {
  return [
    motorLane('outbound', 'left', 1, width),
    shoulderLane('left-shoulder', 'left', 2, shoulderWidth, 'inner'),
    motorLane('inbound', 'right', 1, width, 'broken'),
    shoulderLane('right-shoulder', 'right', 2, shoulderWidth, 'inner'),
  ]
}

function unmarkedTwoWayLanes(width: number, vergeWidth: number): RoadTemplateLane[] {
  return [
    motorLane('outbound', 'left', 1, width),
    { ...shoulderLane('left-verge', 'left', 2, vergeWidth, 'inner'), boundaryMarkings: [] },
    motorLane('inbound', 'right', 1, width),
    { ...shoulderLane('right-verge', 'right', 2, vergeWidth, 'inner'), boundaryMarkings: [] },
  ]
}
