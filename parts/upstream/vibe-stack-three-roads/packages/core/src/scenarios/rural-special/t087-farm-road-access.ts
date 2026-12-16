import type { Junction, Lane, RoadNetwork } from '../../model.ts'
import { addRoad, createJunction, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { ruralMainLanes } from './shared-rural-special.ts'

const MAIN_LENGTH = 140
const ACCESS_LENGTH = 35
const ACCESS_X = 8
const ACCESS_CONTACT_S = MAIN_LENGTH / 2 + ACCESS_X

export const t087FarmRoadAccessScenario: RoadScenario = {
  id: 'de-t087-farm-road-access',
  name: 'T087 Rural Road with farm road access',
  country: 'DE',
  category: 'country-lane',
  tags: ['t087', 'rural-road', 'farm-access', 'unmarked-access'],
  build: buildT087FarmRoadAccess,
}

export const T087 = {
  mainLength: MAIN_LENGTH,
  accessLength: ACCESS_LENGTH,
  accessContactS: ACCESS_CONTACT_S,
}

function buildT087FarmRoadAccess(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t087-farm-road-access', name: 'T087 Rural Road with farm road access' })
  network = addRoad(network, {
    id: 'rural-road',
    junctionId: 'farm-access-junction',
    referenceLine: { geometry: [makeLineSegment(0, -MAIN_LENGTH / 2, 0, 0, MAIN_LENGTH)] },
    laneSections: [{ id: 'rural-road-section', s: 0, lanes: ruralMainLanes() }],
  })
  network = addRoad(network, {
    id: 'farm-track',
    junctionId: 'farm-access-junction',
    referenceLine: { geometry: [makeLineSegment(0, ACCESS_X, -ACCESS_LENGTH, Math.PI / 2, ACCESS_LENGTH)] },
    laneSections: [{ id: 'farm-track-section', s: 0, lanes: unmarkedFarmTrackLanes() }],
  })

  return createJunction(network, {
    id: 'farm-access-junction',
    kind: 'direct',
    connections: farmAccessConnections(),
    conflictZones: [{
      id: 'farm-access-mouth',
      roadIds: ['rural-road', 'farm-track'],
      polygon: [
        { x: ACCESS_X - 5, y: -4.5 },
        { x: ACCESS_X + 5, y: -4.5 },
        { x: ACCESS_X + 5, y: 3.4 },
        { x: ACCESS_X - 5, y: 3.4 },
      ],
      priorityRoadId: 'rural-road',
    }],
  })
}

function unmarkedFarmTrackLanes(): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(1, 'shared', 2.3),
    createLane(-1, 'shared', 2.3),
  ], { center: 'none' })
}

function farmAccessConnections(): Junction['connections'] {
  return [
    {
      id: 'farm-track-to-rural-road-eastbound',
      incomingRoadId: 'farm-track',
      connectingRoadId: 'rural-road',
      incomingS: ACCESS_LENGTH,
      connectingS: ACCESS_CONTACT_S,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: -1, to: -1 }],
    },
    {
      id: 'farm-track-to-rural-road-westbound',
      incomingRoadId: 'farm-track',
      connectingRoadId: 'rural-road',
      incomingS: ACCESS_LENGTH,
      connectingS: ACCESS_CONTACT_S,
      incomingContactPoint: 'end',
      contactPoint: 'start',
      laneLinks: [{ from: 1, to: 1 }],
    },
  ]
}
