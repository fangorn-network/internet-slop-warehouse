import { Color, FrontSide, MeshStandardMaterial } from 'three'

const materialColors: Record<string, number> = {
  concrete: 0xd2d4d1,
  steel: 0x747b7e,
  galvanized: 0x92999a,
  guardrail: 0x8d9495,
  reflector: 0xf1eee0,
  rubber: 0x242729,
  sign: 0x175f91,
  'sign-blue': 0xffffff,
  'sign-red': 0xa83b32,
  'sign-white': 0xe7e4d9,
  delineator: 0xe4e2d9,
  vegetation: 0x415342,
  fence: 0x596260,
  gravel: 0x77736a,
  drainage: 0x555c5c,
  earth: 0x74786d,
  'sign-regulatory': 0xffffff,
  'crash-cushion-yellow': 0xe0ad24,
  'utility-cabinet-grey': 0x858b89,
  'rail-steel': 0x4d4f54,
  tactile: 0xd1ccc0,
  ballast: 0x55504a,
  sleeper: 0x8d8d89,
  platform: 0x9fa09d,
}

export class InfrastructureMaterialCache {
  private readonly materials = new Map<string, MeshStandardMaterial>()

  get(materialClass: string): MeshStandardMaterial {
    const cached = this.materials.get(materialClass)
    if (cached) return cached

    const color = selectColor(materialClass)
    const material = new MeshStandardMaterial({
      color: new Color(color),
      metalness: isMetal(materialClass) ? 0.62 : 0,
      roughness: isMetal(materialClass) ? 0.48 : 0.92,
      side: FrontSide,
      vertexColors: true,
    })
    this.materials.set(materialClass, material)
    return material
  }
}

function selectColor(materialClass: string): number {
  const normalized = materialClass.toLowerCase()
  const exact = materialColors[normalized]
  if (exact !== undefined) return exact
  for (const [name, color] of Object.entries(materialColors)) {
    if (normalized.includes(name)) return color
  }
  return 0x6c716f
}

function isMetal(materialClass: string): boolean {
  const normalized = materialClass.toLowerCase()
  return normalized.includes('steel')
    || normalized.includes('metal')
    || normalized.includes('guardrail')
    || normalized.includes('galvanized')
}
