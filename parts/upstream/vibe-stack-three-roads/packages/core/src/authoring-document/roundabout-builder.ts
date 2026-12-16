import { makeArcSegment, makeLineSegment } from '../geometry/reference-line.ts'
import { addJunctionGroupIntent, addJunctionIntent, addRoadStroke, addRoadTemplate } from './document-commands.ts'
import type { RoadAuthoringDocument, RoadTemplate, RoadTemplateLane } from './document.ts'
import { solveRoundaboutThroat } from './roundabout-throat.ts'

export interface SingleLaneRoundaboutArmSpec {
  key: string
  roadId: string
  /** Radial direction from the roundabout centre to the approach, in radians. */
  angle: number
  templateId: string
  inboundLaneRole: string
  outboundLaneRole: string
  /** Reuses a road already ending at the solved throat instead of creating a radial stub. */
  reuseExistingRoad?: boolean
  contactPoint?: 'start' | 'end'
}

export interface CreateSingleLaneRoundaboutSpec {
  id: string
  name?: string
  center: { x: number; y: number }
  referenceRadius: number
  ringTemplateId: string
  ringLaneRole: string
  arms: SingleLaneRoundaboutArmSpec[]
  approachLength?: number
  approachSetback?: number
  junctionGapAngle?: number
}

/**
 * Authors a counter-clockwise ring as analytic arcs and one common junction per arm.
 * Each arm gets entry, exit, and circulating-through movements without U-turns.
 */
export function createSingleLaneRoundabout(
  document: RoadAuthoringDocument,
  spec: CreateSingleLaneRoundaboutSpec,
): RoadAuthoringDocument {
  validateSpec(document, spec)
  const design = resolveRoundaboutDesign(document, spec)
  const arms = [...spec.arms]
    .map((arm) => ({ ...arm, angle: normalizePositive(arm.angle) }))
    .sort((a, b) => a.angle - b.angle)
  const gap = design.gapAngle
  const approachLength = spec.approachLength ?? 55
  const approachSetback = design.approachSetback
  validateArmSeparation(arms, gap)
  const ringIds = arms.map((_, index) => `${spec.id}__ring-${index}`)
  const junctionIds = arms.map((arm) => `${spec.id}__${arm.key}`)
  let next = document
  const perimeterTemplate = roundaboutPerimeterTemplate(document, spec)
  if (perimeterTemplate) next = addRoadTemplate(next, perimeterTemplate)
  const ringTemplateId = perimeterTemplate?.id ?? spec.ringTemplateId

  for (let index = 0; index < arms.length; index++) {
    const current = arms[index]
    const following = arms[(index + 1) % arms.length]
    const startAngle = current.angle + gap * 0.5
    const endAngle = angleAfter(following.angle - gap * 0.5, startAngle)
    const delta = endAngle - startAngle
    next = addRoadStroke(next, {
      id: ringIds[index],
      name: `${spec.name ?? spec.id} ring ${index + 1}`,
      geometry: [makeArcSegment(
        0,
        spec.center.x + Math.cos(startAngle) * spec.referenceRadius,
        spec.center.y + Math.sin(startAngle) * spec.referenceRadius,
        startAngle + Math.PI / 2,
        spec.referenceRadius * delta,
        1 / spec.referenceRadius,
      )],
      templateSpans: [{ templateId: ringTemplateId, s: 0 }],
    })
  }

  for (const arm of arms) {
    if (arm.reuseExistingRoad) continue
    const endRadius = spec.referenceRadius + approachSetback
    const startRadius = endRadius + approachLength
    next = addRoadStroke(next, {
      id: arm.roadId,
      name: `${spec.name ?? spec.id} ${arm.key} approach`,
      geometry: [makeLineSegment(
        0,
        spec.center.x + Math.cos(arm.angle) * startRadius,
        spec.center.y + Math.sin(arm.angle) * startRadius,
        arm.angle + Math.PI,
        approachLength,
      )],
      templateSpans: [{ templateId: arm.templateId, s: 0 }],
    })
  }

  for (let index = 0; index < arms.length; index++) {
    const arm = arms[index]
    const incomingRingId = ringIds[(index - 1 + arms.length) % arms.length]
    const outgoingRingId = ringIds[index]
    const throat = solveRoundaboutThroat({
      center: spec.center,
      armAngle: arm.angle,
      referenceRadius: spec.referenceRadius,
      gapAngle: gap,
      approachSetback,
      ringLaneWidth: design.ringLaneWidth,
      armLaneWidth: design.armLaneWidth,
    })
    next = addJunctionIntent(next, {
      id: `${spec.id}__${arm.key}`,
      name: `${spec.name ?? spec.id} ${arm.key} terminal`,
      kind: 'common',
      ports: [
        { id: `${arm.key}-ring-in`, roadId: incomingRingId, contactPoint: 'end' },
        { id: `${arm.key}-ring-out`, roadId: outgoingRingId, contactPoint: 'start' },
        { id: `${arm.key}-arm`, roadId: arm.roadId, contactPoint: arm.contactPoint ?? 'end' },
      ],
      maneuvers: [
        {
          id: `${arm.key}-circulate`,
          fromRoadId: incomingRingId,
          fromPortId: `${arm.key}-ring-in`,
          fromLaneRole: spec.ringLaneRole,
          toRoadId: outgoingRingId,
          toPortId: `${arm.key}-ring-out`,
          toLaneRole: spec.ringLaneRole,
          requiredContinuity: 'g2',
          connectorGeometry: circulationArc(spec, arm.angle, gap),
        },
        {
          id: `${arm.key}-entry`,
          fromRoadId: arm.roadId,
          fromPortId: `${arm.key}-arm`,
          fromLaneRole: arm.inboundLaneRole,
          toRoadId: outgoingRingId,
          toPortId: `${arm.key}-ring-out`,
          toLaneRole: spec.ringLaneRole,
          connectorGeometry: throat.entryGeometry,
        },
        {
          id: `${arm.key}-exit`,
          fromRoadId: incomingRingId,
          fromPortId: `${arm.key}-ring-in`,
          fromLaneRole: spec.ringLaneRole,
          toRoadId: arm.roadId,
          toPortId: `${arm.key}-arm`,
          toLaneRole: arm.outboundLaneRole,
          connectorGeometry: throat.exitGeometry,
        },
      ],
      control: {
        kind: 'roundabout',
        circulatingManeuverIds: [`${arm.key}-circulate`],
      },
      objects: [
        ...(index === 0 ? [centralIsland(spec)] : []),
        splitterIsland(spec, arm, throat.splitterPolygon),
      ],
    })
  }
  return addJunctionGroupIntent(next, {
    id: `${spec.id}__group`,
    name: spec.name ?? spec.id,
    kind: 'roundabout',
    junctionIds,
  })
}

const ROUNDABOUT_PERIMETER_TYPES = new Set<RoadTemplateLane['type']>([
  'border',
  'sidewalk',
])

/**
 * Carries a symmetric urban edge around a driving-only ring preset.
 *
 * Approach presets commonly own curb and sidewalk bands while the reusable
 * roundabout preset describes only circulation. Without a corresponding band
 * on each ring quadrant there is nothing for the throat compiler to connect,
 * so every walkway ends abruptly at the roundabout. A local derived template
 * preserves the reusable source preset and gives each throat matching physical
 * bands to continue.
 */
function roundaboutPerimeterTemplate(
  document: RoadAuthoringDocument,
  spec: CreateSingleLaneRoundaboutSpec,
): RoadTemplate | undefined {
  const ringTemplate = templateById(document, spec.ringTemplateId)
  const ringLane = ringTemplate.lanes.find(({ role }) => role === spec.ringLaneRole)
  if (!ringLane) throw new Error(`Template ${ringTemplate.id} has no lane role ${spec.ringLaneRole}`)
  if (ringTemplate.lanes.some((lane) =>
    lane.side === ringLane.side && lane.order > ringLane.order
    && ROUNDABOUT_PERIMETER_TYPES.has(lane.type))) return undefined

  const candidates = spec.arms.flatMap((arm) => {
    const template = templateById(document, arm.templateId)
    return [
      outerPerimeterBands(template, arm.inboundLaneRole),
      outerPerimeterBands(template, arm.outboundLaneRole),
    ]
  })
  const source = candidates[0]
  if (!source || source.length === 0
    || candidates.some((candidate) => !compatiblePerimeterBands(source, candidate))) {
    return undefined
  }

  const id = `${ringTemplate.id}|${spec.id}|perimeter`
  return {
    ...structuredClone(ringTemplate),
    id,
    name: `${ringTemplate.name ?? ringTemplate.id} with approach perimeter`,
    lanes: [
      ...structuredClone(ringTemplate.lanes),
      ...source.map((lane, index): RoadTemplateLane => ({
        ...structuredClone(lane),
        role: `${spec.id}__ring-${lane.type}-${index + 1}`,
        side: ringLane.side,
        order: ringLane.order + index + 1,
        boundaryMarkings: lane.boundaryMarkings?.map((marking) => ({
          ...structuredClone(marking),
          id: `${spec.id}__ring-${marking.id}-${index + 1}`,
        })),
      })),
    ],
  }
}

function outerPerimeterBands(template: RoadTemplate, motorRole: string): RoadTemplateLane[] {
  const motorLane = template.lanes.find(({ role }) => role === motorRole)
  if (!motorLane) throw new Error(`Template ${template.id} has no lane role ${motorRole}`)
  return template.lanes
    .filter((lane) => lane.side === motorLane.side
      && lane.order > motorLane.order
      && ROUNDABOUT_PERIMETER_TYPES.has(lane.type))
    .sort((left, right) => left.order - right.order)
}

function compatiblePerimeterBands(
  expected: readonly RoadTemplateLane[],
  candidate: readonly RoadTemplateLane[],
): boolean {
  return expected.length === candidate.length && expected.every((lane, index) => {
    const other = candidate[index]
    return other !== undefined
      && lane.type === other.type
      && lane.surface === other.surface
      && lane.level === other.level
      && Math.abs(lane.width - other.width) <= 1e-7
      && JSON.stringify(lane.heights ?? []) === JSON.stringify(other.heights ?? [])
      && JSON.stringify(lane.access ?? []) === JSON.stringify(other.access ?? [])
  })
}

function centralIsland(spec: CreateSingleLaneRoundaboutSpec) {
  const radius = Math.max(0.5, spec.referenceRadius - 0.25)
  return {
    id: `${spec.id}__central-island`,
    kind: 'island' as const,
    height: 0.18,
    polygon: Array.from({ length: 64 }, (_, index) => {
      const angle = index * Math.PI * 2 / 64
      return { x: spec.center.x + Math.cos(angle) * radius, y: spec.center.y + Math.sin(angle) * radius }
    }),
  }
}

function splitterIsland(
  spec: CreateSingleLaneRoundaboutSpec,
  arm: SingleLaneRoundaboutArmSpec,
  polygon: Array<{ x: number; y: number }>,
) {
  return {
    id: `${spec.id}__${arm.key}__splitter-island`,
    kind: 'island' as const,
    height: 0.14,
    polygon,
  }
}

function validateSpec(document: RoadAuthoringDocument, spec: CreateSingleLaneRoundaboutSpec): void {
  if (!Number.isFinite(spec.referenceRadius) || spec.referenceRadius <= 0) throw new Error('Roundabout reference radius must be positive')
  if (spec.arms.length < 3) throw new Error('Roundabout needs at least three arms')
  const templateIds = new Set(document.templates.map((template) => template.id))
  if (!templateIds.has(spec.ringTemplateId)) throw new Error(`Document has no ring template ${spec.ringTemplateId}`)
  const keys = new Set<string>()
  const roadIds = new Set<string>()
  for (const arm of spec.arms) {
    if (!templateIds.has(arm.templateId)) throw new Error(`Document has no arm template ${arm.templateId}`)
    if (keys.has(arm.key)) throw new Error(`Duplicate roundabout arm key ${arm.key}`)
    if (roadIds.has(arm.roadId)) throw new Error(`Duplicate roundabout arm road ${arm.roadId}`)
    const existingRoad = document.strokes.find(({ id }) => id === arm.roadId)
    if (arm.reuseExistingRoad && !existingRoad) throw new Error(`Roundabout arm road ${arm.roadId} does not exist`)
    if (!arm.reuseExistingRoad && existingRoad) throw new Error(`Roundabout arm road ${arm.roadId} already exists`)
    keys.add(arm.key)
    roadIds.add(arm.roadId)
  }
}

interface RoundaboutDesign {
  gapAngle: number
  approachSetback: number
  ringLaneWidth: number
  armLaneWidth: number
}

function resolveRoundaboutDesign(
  document: RoadAuthoringDocument,
  spec: CreateSingleLaneRoundaboutSpec,
): RoundaboutDesign {
  const ringTemplate = templateById(document, spec.ringTemplateId)
  const ringLaneWidth = laneWidthByRole(ringTemplate, spec.ringLaneRole)
  const armWidthPairs = spec.arms.map((arm) => {
    const template = templateById(document, arm.templateId)
    return [laneWidthByRole(template, arm.inboundLaneRole), laneWidthByRole(template, arm.outboundLaneRole)]
  })
  const armWidths = armWidthPairs.flat()
  const armLaneWidth = Math.max(...armWidths)
  const halfOpening = ringLaneWidth + armLaneWidth
  if (halfOpening >= spec.referenceRadius) {
    throw new Error('Roundabout radius is too small for its ring and approach lane widths')
  }
  const minimumGapAngle = 2 * Math.asin(halfOpening / spec.referenceRadius)
  const gapAngle = spec.junctionGapAngle ?? minimumGapAngle
  if (gapAngle + 1e-7 < minimumGapAngle) {
    throw new Error(`Roundabout junction gap ${gapAngle.toFixed(3)} rad is smaller than the lane-width minimum ${minimumGapAngle.toFixed(3)} rad`)
  }
  const approachSetback = spec.approachSetback
    ?? Math.max(12, ringLaneWidth + Math.max(...armWidthPairs.map(([inbound, outbound]) => inbound + outbound)) + 3)
  return { gapAngle, approachSetback, ringLaneWidth, armLaneWidth }
}

function circulationArc(
  spec: CreateSingleLaneRoundaboutSpec,
  armAngle: number,
  gapAngle: number,
) {
  const startAngle = armAngle - gapAngle * 0.5
  return [makeArcSegment(
    0,
    spec.center.x + Math.cos(startAngle) * spec.referenceRadius,
    spec.center.y + Math.sin(startAngle) * spec.referenceRadius,
    startAngle + Math.PI / 2,
    spec.referenceRadius * gapAngle,
    1 / spec.referenceRadius,
  )]
}

function templateById(document: RoadAuthoringDocument, id: string): RoadTemplate {
  const template = document.templates.find((candidate) => candidate.id === id)
  if (!template) throw new Error(`Document has no road template ${id}`)
  return template
}

function laneWidthByRole(template: RoadTemplate, role: string): number {
  const lane = template.lanes.find((candidate) => candidate.role === role)
  if (!lane) throw new Error(`Template ${template.id} has no lane role ${role}`)
  return lane.width
}

function validateArmSeparation(
  arms: Array<{ angle: number }>,
  gap: number,
): void {
  const sorted = arms.map((arm) => normalizePositive(arm.angle)).sort((a, b) => a - b)
  for (let index = 0; index < sorted.length; index++) {
    const separation = angleAfter(sorted[(index + 1) % sorted.length], sorted[index]) - sorted[index]
    if (separation <= gap + 1e-6) throw new Error('Roundabout arm separation must exceed the junction gap')
  }
}

function normalizePositive(angle: number): number {
  let normalized = angle % (Math.PI * 2)
  if (normalized < 0) normalized += Math.PI * 2
  return normalized
}

function angleAfter(angle: number, previous: number): number {
  let result = normalizePositive(angle)
  while (result <= previous + 1e-9) result += Math.PI * 2
  return result
}
