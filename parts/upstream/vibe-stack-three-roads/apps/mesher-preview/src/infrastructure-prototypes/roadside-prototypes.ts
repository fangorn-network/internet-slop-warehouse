import { BoxGeometry, BufferGeometry, CylinderGeometry } from 'three'
import { colored, mergeParts, translated } from './geometry-utils.ts'

export function createRoadsidePrototype(kind: string): BufferGeometry | undefined {
  if (kind === 'delineator-post') return delineator()
  if (kind === 'wildlife-fence-panel') return wildlifeFence()
  if (kind === 'utility-cabinet') return utilityCabinet()
  return undefined
}

function delineator(): BufferGeometry {
  const body = colored(translated(new BoxGeometry(0.82, 0.86, 0.72), 0, 0.43, 0), 0xf4f3ea)
  const cap = colored(translated(new BoxGeometry(0.86, 0.24, 0.76), 0, 0.78, 0), 0x202426)
  const reflector = colored(translated(new BoxGeometry(0.9, 0.13, 0.12), 0, 0.78, -0.42), 0xfff6c7)
  return mergeParts([body, cap, reflector])
}

function wildlifeFence(): BufferGeometry {
  const parts: BufferGeometry[] = []
  for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) {
    parts.push(translated(new BoxGeometry(0.016, 1, 0.5), x, 0, 0))
  }
  for (const y of [-0.5, -0.25, 0, 0.25, 0.5]) {
    parts.push(translated(new BoxGeometry(1, 0.016, 0.5), 0, y, 0))
  }
  parts.push(translated(new BoxGeometry(0.045, 1.08, 0.8), -0.49, 0, 0))
  parts.push(translated(new BoxGeometry(0.045, 1.08, 0.8), 0.49, 0, 0))
  return mergeParts(parts)
}

function utilityCabinet(): BufferGeometry {
  const body = translated(new BoxGeometry(1, 0.9, 1), 0, 0.47, 0)
  const roof = translated(new BoxGeometry(1.08, 0.08, 1.08), 0, 0.96, 0)
  const handle = new CylinderGeometry(0.035, 0.035, 0.18, 8)
  handle.rotateZ(Math.PI / 2)
  handle.translate(-0.51, 0.55, -0.28)
  return mergeParts([body, roof, handle])
}
