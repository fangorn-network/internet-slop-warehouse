export interface PlanarSample {
  x: number
  y: number
}

export interface NearestPlanarSample<T extends PlanarSample> {
  sample: T
  index: number
  distanceSquared: number
}

export interface PlanarSampleIndex<T extends PlanarSample> {
  samples: readonly T[]
  root?: PlanarSampleIndexNode
}

interface PlanarBounds {
  minimumX: number
  minimumY: number
  maximumX: number
  maximumY: number
}

interface PlanarSampleIndexLeaf extends PlanarBounds {
  kind: 'leaf'
  start: number
  end: number
}

interface PlanarSampleIndexBranch extends PlanarBounds {
  kind: 'branch'
  left: PlanarSampleIndexNode
  right: PlanarSampleIndexNode
}

type PlanarSampleIndexNode = PlanarSampleIndexLeaf | PlanarSampleIndexBranch

const leafCapacity = 8

/** Builds an immutable AABB hierarchy over station-ordered alignment samples. */
export function createPlanarSampleIndex<T extends PlanarSample>(
  samples: readonly T[],
): PlanarSampleIndex<T> {
  return {
    samples,
    root: samples.length > 0 ? buildNode(samples, 0, samples.length) : undefined,
  }
}

/** Returns the exact nearest indexed sample; the hierarchy changes search cost, not the result. */
export function nearestPlanarSample<T extends PlanarSample>(
  index: PlanarSampleIndex<T>,
  x: number,
  y: number,
): NearestPlanarSample<T> | undefined {
  if (!index.root) return undefined
  let nearest: NearestPlanarSample<T> | undefined

  const visit = (node: PlanarSampleIndexNode): void => {
    if (nearest && distanceToBoundsSquared(node, x, y) > nearest.distanceSquared) return
    if (node.kind === 'leaf') {
      for (let sampleIndex = node.start; sampleIndex < node.end; sampleIndex++) {
        const sample = index.samples[sampleIndex]!
        const distanceSquared = (sample.x - x) ** 2 + (sample.y - y) ** 2
        if (
          !nearest
          || distanceSquared < nearest.distanceSquared
          || (distanceSquared === nearest.distanceSquared && sampleIndex < nearest.index)
        ) nearest = { sample, index: sampleIndex, distanceSquared }
      }
      return
    }

    const leftDistance = distanceToBoundsSquared(node.left, x, y)
    const rightDistance = distanceToBoundsSquared(node.right, x, y)
    const first = leftDistance <= rightDistance ? node.left : node.right
    const second = first === node.left ? node.right : node.left
    visit(first)
    visit(second)
  }

  visit(index.root)
  return nearest
}

function buildNode<T extends PlanarSample>(
  samples: readonly T[],
  start: number,
  end: number,
): PlanarSampleIndexNode {
  if (end - start <= leafCapacity) return { kind: 'leaf', start, end, ...sampleBounds(samples, start, end) }
  const middle = start + Math.floor((end - start) * 0.5)
  const left = buildNode(samples, start, middle)
  const right = buildNode(samples, middle, end)
  return {
    kind: 'branch',
    left,
    right,
    minimumX: Math.min(left.minimumX, right.minimumX),
    minimumY: Math.min(left.minimumY, right.minimumY),
    maximumX: Math.max(left.maximumX, right.maximumX),
    maximumY: Math.max(left.maximumY, right.maximumY),
  }
}

function sampleBounds<T extends PlanarSample>(
  samples: readonly T[],
  start: number,
  end: number,
): PlanarBounds {
  let minimumX = Number.POSITIVE_INFINITY
  let minimumY = Number.POSITIVE_INFINITY
  let maximumX = Number.NEGATIVE_INFINITY
  let maximumY = Number.NEGATIVE_INFINITY
  for (let index = start; index < end; index++) {
    const sample = samples[index]!
    minimumX = Math.min(minimumX, sample.x)
    minimumY = Math.min(minimumY, sample.y)
    maximumX = Math.max(maximumX, sample.x)
    maximumY = Math.max(maximumY, sample.y)
  }
  return { minimumX, minimumY, maximumX, maximumY }
}

function distanceToBoundsSquared(bounds: PlanarBounds, x: number, y: number): number {
  const deltaX = x < bounds.minimumX
    ? bounds.minimumX - x
    : x > bounds.maximumX ? x - bounds.maximumX : 0
  const deltaY = y < bounds.minimumY
    ? bounds.minimumY - y
    : y > bounds.maximumY ? y - bounds.maximumY : 0
  return deltaX ** 2 + deltaY ** 2
}
