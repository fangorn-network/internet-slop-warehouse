import type { RoadTemplate } from '../../authoring-document/document.ts'
import { T094_LAYOUT } from './bus-gate-layout.ts'

export function t094OpenTemplate(): RoadTemplate {
  return template('t094-open-street', ['car', 'bus', 'bicycle', 'emergency'])
}

export function t094BusGateTemplate(): RoadTemplate {
  return template('t094-bus-gate', ['bus', 'emergency'])
}

function template(id: string, access: Array<'car' | 'bus' | 'bicycle' | 'emergency'>): RoadTemplate {
  return {
    id,
    lanes: [{
      role: 'shared-street', side: 'right', order: 1, type: 'shared', width: T094_LAYOUT.laneWidth,
      direction: 'both', access,
      boundaryMarkings: [{ id: `${id}-edge`, kind: 'edge', boundary: 'outer', width: 0.12, laneChange: 'none' }],
    }],
  }
}
