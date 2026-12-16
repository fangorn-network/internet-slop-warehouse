import type { RoadNetwork } from '../../model.ts'
import { createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { buildCircularRoundabout } from '../../authoring/roundabout-builder.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { circularPolygon, standardRoundaboutArmLanes } from '../roundabouts/shared-roundabout.ts'

const REF_RADIUS = 5
const LANE_WIDTH = 4.2
const QUADRANT_LENGTH = (REF_RADIUS * Math.PI) / 2
const ARM_INNER_DISTANCE = 11
const ARM_LENGTH = 26
const ARM_NAMES = ['e', 'n', 'w', 's']

export const t057PaintedMiniRoundaboutScenario: RoadScenario = {
  id: 'de-t057-painted-mini-roundabout',
  name: 'T057 painted mini-roundabout inside junction',
  country: 'DE',
  category: 'junction',
  tags: ['t057', 'mini-roundabout', 'painted-center', 'junction'],
  build: buildT057PaintedMiniRoundabout,
}

export const T057 = {
  quadrantLength: QUADRANT_LENGTH,
  armLength: ARM_LENGTH,
  armNames: ARM_NAMES,
}

function buildT057PaintedMiniRoundabout(): RoadNetwork {
  return buildCircularRoundabout(
    createRoadNetwork({ id: 'de-t057-painted-mini-roundabout', name: 'T057 painted mini-roundabout inside junction' }),
    {
    id: 'painted-mini-roundabout',
    center: { x: 0, y: 0 },
    innerRadius: REF_RADIUS,
    circulationLanes: paintedRoundaboutLanes(),
    ringObjects: [{
      id: 'painted-mini-roundabout-disc',
      kind: 'custom',
      s: 0,
      t: 0,
      polygon: circularPolygon(0, 0, 2.4, 32),
    }],
    arms: ARM_NAMES.map((name, index) => ({
      id: `arm-${name}`,
      outwardHeading: index * Math.PI / 2,
      length: ARM_LENGTH,
      portalRadius: 13,
      lanes: standardRoundaboutArmLanes(),
      entryLaneLinks: [{ from: -1, to: -1 }],
      exitLaneLinks: [{ from: -1, to: 1 }],
      markings: [{
        id: `yield-line-${name}`,
        kind: 'yield-line',
        sStart: ARM_LENGTH - 4.6,
        sEnd: ARM_LENGTH - 4.2,
        tOffset: 0,
        tStart: -3.25,
        tEnd: 3.25,
      }],
    })),
    conflictZones: [{
      id: 'painted-mini-roundabout-circulation-zone',
      roadIds: ['quadrant-0', 'quadrant-1', 'quadrant-2', 'quadrant-3', ...ARM_NAMES.map((name) => `arm-${name}`)],
      polygon: circularPolygon(0, 0, 10, 20),
    }],
    },
  ).network
}

function paintedRoundaboutLanes() {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', LANE_WIDTH),
  ], { edges: true })
}
