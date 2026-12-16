import { BoxGeometry, BufferGeometry, CylinderGeometry } from 'three'
import { colored, mergeParts, prismAlongX, translated } from './geometry-utils.ts'

const BLUE = 0x1769a3
const WHITE = 0xf4f2e8
const RED = 0xc9362d
const METAL = 0x8b9292

export function createSignPrototype(kind: string): BufferGeometry | undefined {
  if (kind === 'yield-sign') return yieldSign()
  if (kind === 'no-entry-sign') return noEntrySign()
  if (kind === 'direction-board') return blueBoard(false)
  if (kind === 'exit-countdown-board') return blueBoard(true)
  return undefined
}

function signPole(z = 0): BufferGeometry {
  const pole = new CylinderGeometry(0.08, 0.1, 0.86, 10)
  pole.translate(0, -0.07, z)
  return colored(pole, METAL)
}

function boardPost(z: number): BufferGeometry {
  const pole = new CylinderGeometry(0.055, 0.07, 1.12, 10)
  pole.translate(0, -0.25, z)
  return colored(pole, METAL)
}

function yieldSign(): BufferGeometry {
  const outer = colored(prismAlongX([
    [0, 0.5, 0], [0, -0.42, 0.54], [0, -0.42, -0.54],
  ], 0.18), RED)
  const inner = colored(prismAlongX([
    [0, 0.35, 0], [0, -0.3, 0.39], [0, -0.3, -0.39],
  ], 0.2), WHITE)
  outer.translate(0, 0.28, 0)
  inner.translate(-0.015, 0.27, 0)
  return mergeParts([signPole(), outer, inner])
}

function noEntrySign(): BufferGeometry {
  const disk = new CylinderGeometry(0.49, 0.49, 0.18, 24)
  disk.rotateZ(Math.PI / 2)
  disk.translate(0, 0.26, 0)
  const bar = translated(new BoxGeometry(0.2, 0.18, 0.72), -0.105, 0.26, 0)
  return mergeParts([signPole(), colored(disk, RED), colored(bar, WHITE)])
}

function blueBoard(countdown: boolean): BufferGeometry {
  const width = countdown ? 0.82 : 1
  const panel = colored(translated(new BoxGeometry(0.18, 0.56, width), 0, 0.28, 0), BLUE)
  const borderParts = [
    translated(new BoxGeometry(0.2, 0.035, width - 0.05), -0.01, 0.545, 0),
    translated(new BoxGeometry(0.2, 0.035, width - 0.05), -0.01, 0.015, 0),
    translated(new BoxGeometry(0.2, 0.49, 0.035), -0.01, 0.28, -(width / 2 - 0.02)),
    translated(new BoxGeometry(0.2, 0.49, 0.035), -0.01, 0.28, width / 2 - 0.02),
  ].map((part) => colored(part, WHITE))
  const markings: BufferGeometry[] = countdown ? countdownBars() : directionArrow()
  const posts = countdown ? [boardPost(0)] : [boardPost(-0.25), boardPost(0.25)]
  return mergeParts([panel, ...borderParts, ...markings, ...posts])
}

function countdownBars(): BufferGeometry[] {
  return [-0.22, 0, 0.22].map((z) => {
    const bar = colored(new BoxGeometry(0.205, 0.06, 0.28), WHITE)
    bar.rotateX(-0.75)
    bar.translate(-0.11, 0.28, z)
    return bar
  })
}

function directionArrow(): BufferGeometry[] {
  const shaft = colored(translated(new BoxGeometry(0.205, 0.07, 0.52), -0.11, 0.3, -0.08), WHITE)
  const upper = colored(new BoxGeometry(0.205, 0.07, 0.32), WHITE)
  const lower = upper.clone()
  upper.rotateX(0.72)
  lower.rotateX(-0.72)
  upper.translate(-0.11, 0.3, 0.28)
  lower.translate(-0.11, 0.3, 0.28)
  return [shaft, upper, lower]
}
