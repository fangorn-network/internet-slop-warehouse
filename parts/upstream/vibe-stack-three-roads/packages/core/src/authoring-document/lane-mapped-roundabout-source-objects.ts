import type { Point2 } from '../model.ts'
import type { JunctionObjectIntent } from './document.ts'
import type {
  CreateLaneMappedRoundaboutSpec,
  LaneMappedRoundaboutArmSpec,
} from './lane-mapped-roundabout-types.ts'

export function createRoundaboutCentralIsland(
  spec: CreateLaneMappedRoundaboutSpec,
): JunctionObjectIntent {
  const radius = spec.centralIslandRadius ?? Math.max(0.5, spec.referenceRadius - 0.25)
  if (!Number.isFinite(radius) || radius <= 0 || radius >= spec.referenceRadius) {
    throw new Error('Roundabout central island radius must be positive and inside the ring reference')
  }
  return {
    id: `${spec.id}__central-island`,
    kind: 'island',
    height: 0.18,
    polygon: circularPolygon(spec.center, radius),
  }
}

export function createRoundaboutSplitterIsland(
  spec: CreateLaneMappedRoundaboutSpec,
  arm: LaneMappedRoundaboutArmSpec,
  polygon: Point2[],
): JunctionObjectIntent {
  return {
    id: `${spec.id}__${arm.key}__splitter-island`,
    kind: 'island',
    height: 0.14,
    polygon,
  }
}

function circularPolygon(center: Point2, radius: number): Point2[] {
  return Array.from({ length: 96 }, (_, index) => {
    const angle = index * Math.PI * 2 / 96
    return {
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
    }
  })
}
