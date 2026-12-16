import { BoxGeometry, BufferGeometry, CylinderGeometry, SphereGeometry } from 'three'
import { mergeParts, translated } from './geometry-utils.ts'

export function createPolePrototype(kind: string): BufferGeometry | undefined {
  if (kind === 'lighting-pole') return lightingPole()
  if (kind === 'sensor-pole') return sensorPole()
  return undefined
}

function taperedPole(): BufferGeometry {
  const shaft = new CylinderGeometry(0.15, 0.34, 0.86, 12)
  shaft.translate(0, 0.48, 0)
  const base = translated(new CylinderGeometry(0.42, 0.48, 0.08, 12), 0, 0.04, 0)
  return mergeParts([shaft, base])
}

function lightingPole(): BufferGeometry {
  const shaft = taperedPole()
  const arm = new CylinderGeometry(0.11, 0.11, 0.38, 10)
  arm.rotateX(Math.PI / 2)
  arm.translate(0, 0.9, -0.15)
  const luminaire = translated(new BoxGeometry(0.34, 0.07, 0.3), 0, 0.91, -0.34)
  return mergeParts([shaft, arm, luminaire])
}

function sensorPole(): BufferGeometry {
  const shaft = taperedPole()
  const crossArm = new CylinderGeometry(0.1, 0.1, 0.62, 10)
  crossArm.rotateZ(Math.PI / 2)
  crossArm.translate(0, 0.85, 0)
  const camera = translated(new BoxGeometry(0.28, 0.16, 0.22), -0.29, 0.84, 0)
  const lens = translated(new SphereGeometry(0.1, 10, 6), -0.42, 0.84, 0)
  return mergeParts([shaft, crossArm, camera, lens])
}
