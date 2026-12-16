import type { Point2, RoadNetwork } from '../../model.ts'
import { addRoad, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeArcSegment, makeLineSegment, referenceLineLength } from '../../geometry/reference-line.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { ruralMainLanes } from './shared-rural-special.ts'

const ENTRY_LENGTH = 35
const RADIUS = 12
const ARC_LENGTH = Math.PI * RADIUS
const EXIT_LENGTH = 35

export const t090HairpinMountainRoadScenario: RoadScenario = {
  id: 'de-t090-hairpin-mountain-road',
  name: 'T090 hairpin mountain road',
  country: 'DE',
  category: 'country-lane',
  tags: ['t090', 'hairpin', 'mountain-road', 'retaining-wall'],
  build: buildT090HairpinMountainRoad,
}

export const T090 = {
  entryLength: ENTRY_LENGTH,
  radius: RADIUS,
  arcLength: ARC_LENGTH,
  exitLength: EXIT_LENGTH,
}

function buildT090HairpinMountainRoad(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t090-hairpin-mountain-road', name: 'T090 hairpin mountain road' })
  network = addRoad(network, {
    id: 'hairpin-road',
    referenceLine: {
      geometry: [
        makeLineSegment(0, -50, -20, 0, ENTRY_LENGTH),
        makeArcSegment(ENTRY_LENGTH, -15, -20, 0, ARC_LENGTH, 1 / RADIUS),
        makeLineSegment(ENTRY_LENGTH + ARC_LENGTH, -15, 4, Math.PI, EXIT_LENGTH),
      ],
    },
    laneSections: [{ id: 'hairpin-section', s: 0, lanes: ruralMainLanes() }],
    objects: [
      { id: 'outer-retaining-wall', kind: 'guard-rail', s: 0, t: 0, height: 1.1, polygon: retainingWallPolygon() },
      { id: 'hairpin-warning-chevron', kind: 'traffic-sign', s: ENTRY_LENGTH + ARC_LENGTH * 0.5, t: -8.4 },
    ],
  })
  return network
}

export function t090ReferenceLength(): number {
  return referenceLineLength({
    geometry: [
      makeLineSegment(0, -50, -20, 0, ENTRY_LENGTH),
      makeArcSegment(ENTRY_LENGTH, -15, -20, 0, ARC_LENGTH, 1 / RADIUS),
      makeLineSegment(ENTRY_LENGTH + ARC_LENGTH, -15, 4, Math.PI, EXIT_LENGTH),
    ],
  })
}

function retainingWallPolygon(): Point2[] {
  return [
    { x: -52, y: -25.5 },
    { x: -12, y: -25.5 },
    { x: 0, y: -19 },
    { x: 2.5, y: -8 },
    { x: 0, y: 3 },
    { x: -12, y: 9.5 },
    { x: -52, y: 9.5 },
    { x: -52, y: 6.2 },
    { x: -15, y: 6.2 },
    { x: -4.2, y: 0.8 },
    { x: -2.2, y: -8 },
    { x: -4.2, y: -16.8 },
    { x: -15, y: -22.2 },
    { x: -52, y: -22.2 },
  ]
}
