import type { RoadAuthoringDocument, RoadTemplate } from './document.ts'
import { normalizeRoundaboutAngle, roundaboutAngleAfter } from './lane-mapped-roundabout-angles.ts'
import type {
  CreateLaneMappedRoundaboutSpec,
  LaneMappedRoundaboutArmSpec,
} from './lane-mapped-roundabout-types.ts'

export function validateAndSortRoundaboutArms(
  document: RoadAuthoringDocument,
  spec: CreateLaneMappedRoundaboutSpec,
): LaneMappedRoundaboutArmSpec[] {
  if (!Number.isFinite(spec.referenceRadius) || spec.referenceRadius <= 0) {
    throw new Error('Roundabout reference radius must be positive')
  }
  if (spec.arms.length < 3) throw new Error('Roundabout needs at least three arms')

  const ringRoles = new Set(spec.ringLaneRoles)
  const keys = new Set<string>()
  const roadIds = new Set<string>()
  for (const arm of spec.arms) {
    if (keys.has(arm.key)) throw new Error(`Duplicate roundabout arm key ${arm.key}`)
    if (roadIds.has(arm.roadId)) throw new Error(`Duplicate roundabout arm road ${arm.roadId}`)
    keys.add(arm.key)
    roadIds.add(arm.roadId)
    validateArmTemplate(document, arm, ringRoles)
    validateCirculationPlan(arm, ringRoles)
  }

  return spec.arms
    .map((arm) => ({ ...arm, angle: normalizeRoundaboutAngle(arm.angle) }))
    .sort((left, right) => left.angle - right.angle)
}

export function validateRoundaboutArmSeparation(
  arms: Array<{ angle: number }>,
  gapAngle: number,
): void {
  for (let index = 0; index < arms.length; index++) {
    const nextAngle = arms[(index + 1) % arms.length].angle
    const separation = roundaboutAngleAfter(nextAngle, arms[index].angle) - arms[index].angle
    if (separation <= gapAngle + 1e-6) {
      throw new Error('Roundabout arm separation must exceed the junction gap')
    }
  }
}

function validateArmTemplate(
  document: RoadAuthoringDocument,
  arm: LaneMappedRoundaboutArmSpec,
  ringRoles: Set<string>,
): void {
  const template = document.templates.find((candidate) => candidate.id === arm.templateId)
  if (!template) throw new Error(`Document has no arm template ${arm.templateId}`)
  if (arm.entries.length === 0 || arm.exits.length === 0) {
    throw new Error(`Roundabout arm ${arm.key} needs at least one entry and exit route`)
  }
  for (const route of arm.entries) {
    requireArmLane(template, route.fromLaneRole, 'right')
    if (!ringRoles.has(route.toRingLaneRole)) {
      throw new Error(`Roundabout arm ${arm.key} entry references an unknown ring lane`)
    }
  }
  for (const route of arm.exits) {
    requireArmLane(template, route.toLaneRole, 'left')
    if (!ringRoles.has(route.fromRingLaneRole)) {
      throw new Error(`Roundabout arm ${arm.key} exit references an unknown ring lane`)
    }
  }
}

function requireArmLane(template: RoadTemplate, role: string, side: 'left' | 'right'): void {
  const lane = template.lanes.find((candidate) => candidate.role === role)
  if (!lane) throw new Error(`Template ${template.id} has no lane role ${role}`)
  if (lane.side !== side || lane.type !== 'driving') {
    throw new Error(`Roundabout arm role ${role} must be a ${side} driving lane`)
  }
}

function validateCirculationPlan(
  arm: LaneMappedRoundaboutArmSpec,
  ringRoles: Set<string>,
): void {
  const fromRoles = new Set<string>()
  const toRoles = new Set<string>()
  for (const route of arm.circulation) {
    if (!ringRoles.has(route.fromLaneRole) || !ringRoles.has(route.toLaneRole)) {
      throw new Error(`Roundabout arm ${arm.key} circulation references an unknown ring lane`)
    }
    if (fromRoles.has(route.fromLaneRole)) {
      throw new Error(`Roundabout arm ${arm.key} splits one ring lane into multiple circulation routes`)
    }
    if (toRoles.has(route.toLaneRole)) {
      throw new Error(`Roundabout arm ${arm.key} merges multiple circulation routes into one ring lane`)
    }
    fromRoles.add(route.fromLaneRole)
    toRoles.add(route.toLaneRole)
  }
  validateEntryMappings(arm)
  validateExitMappings(arm)
  for (const role of ringRoles) {
    const hasExit = arm.exits.some((route) => route.fromRingLaneRole === role)
    const hasEntry = arm.entries.some((route) => route.toRingLaneRole === role)
    if (!fromRoles.has(role) && !hasExit) {
      throw new Error(`Roundabout arm ${arm.key} leaves incoming ring lane ${role} without a successor`)
    }
    if (!toRoles.has(role) && !hasEntry) {
      throw new Error(`Roundabout arm ${arm.key} leaves outgoing ring lane ${role} without a predecessor`)
    }
  }
}

function validateEntryMappings(arm: LaneMappedRoundaboutArmSpec): void {
  const fromRoles = new Set<string>()
  const toRoles = new Set<string>()
  for (const route of arm.entries) {
    if (fromRoles.has(route.fromLaneRole) || toRoles.has(route.toRingLaneRole)) {
      throw new Error(`Roundabout arm ${arm.key} has an ambiguous entry lane mapping`)
    }
    fromRoles.add(route.fromLaneRole)
    toRoles.add(route.toRingLaneRole)
  }
}

function validateExitMappings(arm: LaneMappedRoundaboutArmSpec): void {
  const fromRoles = new Set<string>()
  const toRoles = new Set<string>()
  for (const route of arm.exits) {
    if (fromRoles.has(route.fromRingLaneRole) || toRoles.has(route.toLaneRole)) {
      throw new Error(`Roundabout arm ${arm.key} has an ambiguous exit lane mapping`)
    }
    fromRoles.add(route.fromRingLaneRole)
    toRoles.add(route.toLaneRole)
  }
}
