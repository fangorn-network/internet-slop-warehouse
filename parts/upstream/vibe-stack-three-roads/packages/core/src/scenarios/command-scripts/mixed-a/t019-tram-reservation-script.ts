import { makeLineSegment } from '../../../geometry/reference-line.ts'
import type { RoadTemplateLane } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

export const t019TramReservationScript: CanonicalRoadCommandScript = {
  id: 'command-t019-center-tram-reservation',
  name: 'T019 center tram reservation',
  presetIds: [],
  templates: [{
    id: 't019-center-tram-template',
    name: 'T019 protected center-running tram reservation',
    lanes: [
      tramLane('westbound-tram', 'left'),
      separatorLane('left-reservation-separator', 'left'),
      trafficLane('westbound-traffic', 'left'),
      tramLane('eastbound-tram', 'right'),
      separatorLane('right-reservation-separator', 'right'),
      trafficLane('eastbound-traffic', 'right'),
    ],
  }],
  commands: [{
    type: 'draw',
    stroke: {
      id: 't019-transit-avenue',
      geometry: [makeLineSegment(0, 0, 0, 0, 240)],
      templateSpans: [{ templateId: 't019-center-tram-template', s: 0 }],
    },
  }],
}

function tramLane(role: string, side: 'left' | 'right'): RoadTemplateLane {
  return {
    role, side, order: 1, type: 'tram', width: 1.65, access: ['tram'],
    boundaryMarkings: [{
      id: `t019-${side}-track-center`, kind: 'solid' as const, boundary: 'inner' as const, width: 0.12,
    }],
  }
}

function separatorLane(role: string, side: 'left' | 'right'): RoadTemplateLane {
  return {
    role, side, order: 2, type: 'median' as const, width: 0.85, direction: 'both' as const,
    boundaryMarkings: [{
      id: `t019-${side}-reservation-edge`, kind: 'curb' as const, boundary: 'outer' as const, width: 0.15,
    }],
  }
}

function trafficLane(role: string, side: 'left' | 'right'): RoadTemplateLane {
  return {
    role,
    side,
    order: 3,
    type: 'driving' as const,
    width: 3.25,
    access: ['car', 'bus', 'emergency'],
    boundaryMarkings: [{
      id: `t019-${side}-road-edge`, kind: 'edge' as const, boundary: 'outer' as const, width: 0.15,
    }],
  }
}
