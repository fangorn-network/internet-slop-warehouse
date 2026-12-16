import { BoxGeometry, BufferGeometry } from 'three'
import { mergeParts, prismAlongX, translated } from './geometry-utils.ts'

export function createDrainagePrototype(kind: string): BufferGeometry | undefined {
  if (kind === 'catch-basin') return catchBasin()
  if (kind === 'drainage-gutter') return drainageGutter()
  if (kind === 'expansion-joint') return expansionJoint()
  return undefined
}

function catchBasin(): BufferGeometry {
  const parts: BufferGeometry[] = [translated(new BoxGeometry(1, 0.18, 1), 0, -0.09, 0)]
  parts.push(translated(new BoxGeometry(1, 0.08, 0.1), 0, 0, -0.45))
  parts.push(translated(new BoxGeometry(1, 0.08, 0.1), 0, 0, 0.45))
  for (const x of [-0.42, -0.21, 0, 0.21, 0.42]) {
    parts.push(translated(new BoxGeometry(0.09, 0.09, 0.82), x, 0.02, 0))
  }
  return mergeParts(parts)
}

function drainageGutter(): BufferGeometry {
  return prismAlongX([
    [0, -0.5, -0.5], [0, -0.5, 0.5], [0, 0.5, 0.5],
    [0, 0.12, 0.2], [0, 0.12, -0.2], [0, 0.5, -0.5],
  ])
}

function expansionJoint(): BufferGeometry {
  const parts: BufferGeometry[] = []
  for (const x of [-0.38, -0.13, 0.13, 0.38]) {
    parts.push(translated(new BoxGeometry(0.12, 1, 1), x, 0, 0))
  }
  return mergeParts(parts)
}
