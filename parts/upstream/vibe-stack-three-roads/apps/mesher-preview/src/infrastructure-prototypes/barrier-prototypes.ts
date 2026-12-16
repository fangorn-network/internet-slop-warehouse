import { BoxGeometry, BufferGeometry } from 'three'
import { colored, mergeParts, prismAlongX, translated } from './geometry-utils.ts'

export function createBarrierPrototype(kind: string): BufferGeometry | undefined {
  if (kind === 'concrete-median-barrier' || kind === 'pier-protection-barrier') {
    return jerseyBarrier()
  }
  if (kind === 'guardrail-segment') return guardrailRail()
  if (kind === 'guardrail-post') return guardrailPost()
  if (kind === 'guardrail-terminal') return guardrailTerminal()
  if (kind === 'crash-cushion') return crashCushion()
  return undefined
}

function jerseyBarrier(): BufferGeometry {
  return prismAlongX([
    [0, 0, -0.5], [0, 0.12, -0.5], [0, 0.58, -0.25], [0, 1, -0.16],
    [0, 1, 0.16], [0, 0.58, 0.25], [0, 0.12, 0.5], [0, 0, 0.5],
  ])
}

function guardrailRail(): BufferGeometry {
  const rail = prismAlongX([
    [0, -0.5, -0.42], [0, -0.42, -0.5], [0, -0.18, -0.28],
    [0, 0, -0.5], [0, 0.18, -0.28], [0, 0.42, -0.5],
    [0, 0.5, -0.42], [0, 0.5, 0.42], [0, 0.42, 0.5],
    [0, 0.18, 0.28], [0, 0, 0.5], [0, -0.18, 0.28],
    [0, -0.42, 0.5], [0, -0.5, 0.42],
  ])
  return rail
}

function guardrailPost(): BufferGeometry {
  const upright = translated(new BoxGeometry(0.62, 1, 0.7), 0, 0.5, 0)
  const flange = translated(new BoxGeometry(1, 0.14, 1), 0, 0.07, 0)
  return mergeParts([upright, flange])
}

function guardrailTerminal(): BufferGeometry {
  const loweredRail = prismAlongX([
    [0, -0.14, -0.34], [0, 0.14, -0.34], [0, 0.14, 0.34], [0, -0.14, 0.34],
  ])
  loweredRail.rotateZ(-0.18)
  loweredRail.translate(0, 0.1, 0)
  const nose = translated(new BoxGeometry(0.12, 0.5, 0.9), 0.45, 0.02, 0)
  const post = translated(new BoxGeometry(0.1, 0.55, 0.25), -0.28, -0.18, 0)
  return mergeParts([loweredRail, nose, post])
}

function crashCushion(): BufferGeometry {
  const parts: BufferGeometry[] = []
  for (let index = 0; index < 4; index += 1) {
    const width = 0.78 - index * 0.1
    const module = translated(new BoxGeometry(0.2, 0.62, width), -0.36 + index * 0.23, 0, 0)
    parts.push(index % 2 === 0 ? module : colored(module, 0x303536))
  }
  parts.push(translated(new BoxGeometry(0.92, 0.12, 0.16), 0, -0.34, -0.34))
  parts.push(translated(new BoxGeometry(0.92, 0.12, 0.16), 0, -0.34, 0.34))
  return mergeParts(parts)
}
