import type { Lane, LaneWidth, RoadNetwork } from '../../model.ts'
import { addRoad, createLane, createRoadNetwork } from '../../authoring/network-builder.ts'
import { makeLineSegment } from '../../geometry/reference-line.ts'
import { applyLaneMarkingProfile } from '../scenario-markings.ts'
import type { RoadScenario } from '../german-road-scenarios.ts'
import { MOTORWAY_LANE_WIDTH, constantWidth, smoothWidth } from './shared-motorway-special.ts'

const LENGTH = 190
const PORTAL_S = 78
const TUNNEL_FULL_S = 94
const OPEN_SHOULDER = 3
const TUNNEL_SHOULDER = 0.75

export const t083TunnelPortalScenario: RoadScenario = {
  id: 'de-t083-tunnel-portal',
  name: 'T083 tunnel portal on Motorway',
  country: 'DE',
  category: 'motorway',
  tags: ['t083', 'tunnel-portal', 'shoulder-change'],
  build: buildT083TunnelPortal,
}

export const T083 = {
  tunnelShoulder: TUNNEL_SHOULDER,
}

function buildT083TunnelPortal(): RoadNetwork {
  let network = createRoadNetwork({ id: 'de-t083-tunnel-portal', name: 'T083 tunnel portal on Motorway' })
  network = addRoad(network, {
    id: 'tunnel-carriageway',
    referenceLine: { geometry: [makeLineSegment(0, -LENGTH / 2, 0, 0, LENGTH)] },
    laneSections: [
      { id: 'open-air-section', s: 0, lanes: tunnelLanes(constantWidth(OPEN_SHOULDER)) },
      { id: 'portal-transition', s: PORTAL_S, lanes: tunnelLanes(smoothWidth(OPEN_SHOULDER, TUNNEL_SHOULDER, TUNNEL_FULL_S - PORTAL_S)) },
      { id: 'inside-tunnel', s: TUNNEL_FULL_S, lanes: tunnelLanes(constantWidth(TUNNEL_SHOULDER)) },
    ],
    objects: [
      { id: 'tunnel-portal-frame', kind: 'custom', s: PORTAL_S, t: -5, length: 3, width: 13, height: 5 },
      { id: 'tunnel-speed-sign', kind: 'traffic-sign', s: PORTAL_S - 18, t: -11.2 },
    ],
  })
  return network
}

function tunnelLanes(shoulderWidths: LaneWidth[]): Lane[] {
  return applyLaneMarkingProfile([
    createLane(0, 'center'),
    createLane(-1, 'driving', MOTORWAY_LANE_WIDTH),
    createLane(-2, 'driving', MOTORWAY_LANE_WIDTH),
    {
      ...createLane(-3, 'shoulder', OPEN_SHOULDER),
      widths: shoulderWidths,
    },
  ], { dividers: true, edges: true })
}
