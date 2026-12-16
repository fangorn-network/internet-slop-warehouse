import { Color, MeshStandardMaterial, type Material } from 'three'

const surfaceColors: Record<string, number> = {
  road: 0x30353b,
  shoulder: 0x4c5155,
  sidewalk: 0x8b8d8d,
  cycleway: 0x8e3434,
  median: 0x596451,
}

const markingColors: Record<string, number> = {
  'marking-white': 0xf3f1e8,
  'marking-yellow': 0xe6bd3c,
  'marking-blue': 0x4389bd,
  'marking-red': 0xb83d38,
  'marking-none': 0x30353b,
}

export function roadMaterial(materialClass: string): Material {
  const color = markingColors[materialClass] ?? surfaceColors[materialClass] ?? 0x62676a
  const isMarking = materialClass.startsWith('marking-')
  return new MeshStandardMaterial({
    color: new Color(color),
    roughness: isMarking ? 0.72 : 0.94,
    metalness: 0,
    polygonOffset: isMarking,
    polygonOffsetFactor: isMarking ? -2 : 0,
    polygonOffsetUnits: isMarking ? -2 : 0,
  })
}
