import {
  evaluateReferenceLine,
  referenceLineLength,
  solveConnectorCurve,
  type RoadCommand,
  type RoadStroke,
  type RoadTemplate,
} from "@three-roads/core"
import type { RoadEditorBridgeState } from "./types"

export interface RoundaboutConversionIntent {
  junctionId: string
  referenceRadius: number
}

export interface RoundaboutConversionProposal {
  commands: readonly RoadCommand[]
  requestedReferenceRadius: number
  referenceRadius: number
}

interface ArmPlan {
  sourceId: string
  side: "lower" | "upper"
  angle: number
  templateId: string
  inboundLaneRole: string
  outboundLaneRole: string
}

interface ArmDraft extends ArmPlan {
  source: RoadStroke
  centerStation: number
  template: RoadTemplate
}

interface PreparedArm extends ArmDraft {
  cutStation: number
  adapter?: {
    id: string
    geometry: RoadStroke["geometry"]
  }
}

const CURVED_APPROACH_RESERVE = 20

/**
 * Converts an ordinary radial junction using only normal source commands. The
 * conservative straight/radial preflight keeps a failed conversion editable.
 */
export function roundaboutConversionCommands(
  state: RoadEditorBridgeState,
  intent: RoundaboutConversionIntent,
): readonly RoadCommand[] {
  return roundaboutConversionProposal(state, intent).commands
}

/** Fits the ring to the available authored approaches before emitting commands. */
export function roundaboutConversionProposal(
  state: RoadEditorBridgeState,
  intent: RoundaboutConversionIntent,
): RoundaboutConversionProposal {
  const junction = state.session.document.junctions.find(({ id }) => id === intent.junctionId)
  if (!junction) throw new Error("Selected junction no longer exists")
  if (junction.ports.length < 3 || junction.ports.length > 6) {
    throw new Error("Roundabout conversion needs three to six road approaches")
  }
  if (!Number.isFinite(intent.referenceRadius)) throw new Error("Roundabout radius must be finite")
  const requestedReferenceRadius = intent.referenceRadius
  const boundedReferenceRadius = Math.max(10, Math.min(80, requestedReferenceRadius))
  const sourceStrokes = state.session.sourceDocument.strokes
  const center = junctionCenter(state, junction.ports)
  const ringPreset = state.session.presetCatalogue.find(({ id }) => id === "de-roundabout-single-ring")
  const ringLane = ringPreset?.template.lanes.find(({ type }) => type === "driving")
  if (!ringPreset || !ringLane) throw new Error("The single-lane roundabout template is unavailable")

  const armDrafts: ArmDraft[] = junction.ports.map((port) => {
    const source = sourceForResolvedRoad(sourceStrokes, port.roadId)
    if (!source) throw new Error("This automatic approach cannot be traced back to an authored road")
    const centerStation = nearestStation(source, center)
    const resolved = state.session.document.strokes.find(({ id }) => id === port.roadId)
    if (!resolved) throw new Error("A junction approach is missing its resolved road")
    const resolvedLength = referenceLineLength({ geometry: resolved.geometry })
    const interiorStation = port.contactPoint === "start" ? Math.min(5, resolvedLength) : Math.max(0, resolvedLength - 5)
    const interior = evaluateReferenceLine({ geometry: resolved.geometry }, interiorStation)
    const sourceInteriorStation = nearestStation(source, interior)
    const side = sourceInteriorStation < centerStation ? "lower" as const : "upper" as const
    const template = templateAt(state, source, centerStation)
    const roles = approachRoles(template, side === "lower" ? "end" : "start")
    const angle = Math.atan2(interior.y - center.y, interior.x - center.x)
    return { source, sourceId: source.id, centerStation, side, angle, template, templateId: template.id, ...roles }
  })
  const uniqueArms = new Map<string, typeof armDrafts[number]>()
  for (const arm of armDrafts) uniqueArms.set(`${arm.source.id}:${arm.side}`, arm)
  if (uniqueArms.size < 3 || uniqueArms.size > 6) throw new Error("Roundabout conversion needs three to six distinct approaches")
  const drafts = [...uniqueArms.values()]
  const maximumArmPairWidth = Math.max(...drafts.map(({ template, inboundLaneRole, outboundLaneRole }) =>
    laneWidth(template, inboundLaneRole) + laneWidth(template, outboundLaneRole)))
  const approachSetback = Math.max(12, ringLane.width + maximumArmPairWidth + 3)
  const maximumReferenceRadius = Math.min(80, ...drafts.map(({ source, centerStation, side }) => {
    const sourceLength = referenceLineLength({ geometry: source.geometry })
    const availableApproach = side === "lower"
      ? centerStation - 5
      : sourceLength - centerStation - 5
    const adapterReserve = source.geometry.some(({ kind }) => kind !== "line") ? CURVED_APPROACH_RESERVE : 0
    return availableApproach - approachSetback - adapterReserve
  }))
  if (maximumReferenceRadius < 10 - 1e-7) {
    throw new Error("The roundabout needs more room on one approach even at the smallest 10 m radius")
  }
  let referenceRadius = Math.min(boundedReferenceRadius, maximumReferenceRadius)
  const token = safeToken(intent.junctionId)
  let prepared: PreparedArm[] | undefined
  let adapterError: unknown
  for (let candidate = referenceRadius; candidate >= 10 - 1e-7; candidate = Math.max(9, candidate - 1)) {
    try {
      prepared = drafts.map((draft) => prepareArm(draft, center, candidate + approachSetback, token))
      referenceRadius = candidate
      break
    } catch (error) {
      adapterError = error
    }
  }
  if (!prepared) throw adapterError

  const commands: RoadCommand[] = []
  if (state.session.sourceDocument.junctions.some(({ id }) => id === intent.junctionId)) {
    commands.push({ type: "delete", sourceId: intent.junctionId, sourceKind: "junction" })
  }
  for (const ordinary of state.session.sourceDocument.ordinaryNodeIntents ?? []) {
    if (ordinary.contacts.some(({ roadId }) => junction.ports.some((port) => port.roadId === roadId))) {
      commands.push({ type: "delete", sourceId: ordinary.id, sourceKind: "ordinary-node-intent" })
    }
  }

  const arms: ArmPlan[] = []
  const grouped = new Map<string, PreparedArm[]>()
  for (const draft of prepared) grouped.set(draft.source.id, [...(grouped.get(draft.source.id) ?? []), draft])
  for (const [sourceId, sourceArms] of grouped) {
    const source = sourceArms[0]!.source
    const sourceLength = referenceLineLength({ geometry: source.geometry })
    const centerStation = sourceArms[0]!.centerStation
    const lower = sourceArms.find(({ side }) => side === "lower")
    const upper = sourceArms.find(({ side }) => side === "upper")
    const lowerStation = lower?.cutStation ?? centerStation
    const upperStation = upper?.cutStation ?? centerStation
    if (lower && lowerStation < 5) throw new Error("The roundabout needs more room on one approach")
    if (upper && upperStation > sourceLength - 5) throw new Error("The roundabout needs more room on one approach")
    const middleId = `${sourceId}|roundabout-${token}|inner`
    const upperId = `${sourceId}|roundabout-${token}|upper`
    if (lower && upper) {
      commands.push(
        { type: "split", strokeId: sourceId, s: lowerStation, secondStrokeId: middleId },
        { type: "split", strokeId: middleId, s: upperStation - lowerStation, secondStrokeId: upperId },
        { type: "delete", sourceId: middleId, sourceKind: "stroke" },
      )
    } else if (lower) {
      commands.push(
        { type: "split", strokeId: sourceId, s: lowerStation, secondStrokeId: middleId },
        { type: "delete", sourceId: middleId, sourceKind: "stroke" },
      )
    } else if (upper) {
      commands.push(
        { type: "split", strokeId: sourceId, s: upperStation, secondStrokeId: upperId },
        { type: "delete", sourceId, sourceKind: "stroke" },
      )
    }
    if (lower?.adapter) {
      commands.push(
        {
          type: "draw",
          stroke: {
            id: lower.adapter.id,
            geometry: lower.adapter.geometry,
            templateSpans: [{ templateId: lower.templateId, s: 0 }],
          },
        },
        {
          type: "connect",
          firstStrokeId: sourceId,
          firstContactPoint: "end",
          secondStrokeId: lower.adapter.id,
          secondContactPoint: "start",
          requiredContinuity: "g1",
        },
      )
      arms.push(armPlan(lower, lower.adapter.id))
    } else if (lower) arms.push(armPlan(lower, sourceId))
    if (upper?.adapter) {
      commands.push(
        {
          type: "draw",
          stroke: {
            id: upper.adapter.id,
            geometry: upper.adapter.geometry,
            templateSpans: [{ templateId: upper.templateId, s: 0 }],
          },
        },
        {
          type: "connect",
          firstStrokeId: upper.adapter.id,
          firstContactPoint: "end",
          secondStrokeId: upperId,
          secondContactPoint: "start",
          requiredContinuity: "g1",
        },
      )
      arms.push(armPlan(upper, upper.adapter.id))
    } else if (upper) arms.push(armPlan(upper, upperId))
  }
  const id = `${state.session.idPrefix}-roundabout-${state.session.nextId}`
  commands.push({
    type: "create-single-lane-roundabout",
    spec: {
      id,
      name: "Converted roundabout",
      center,
      referenceRadius,
      approachSetback,
      ringTemplateId: ringPreset.template.id,
      ringLaneRole: ringLane.role,
      arms: arms.map((arm, index) => ({
        key: `arm-${index + 1}`,
        roadId: arm.sourceId,
        angle: arm.angle,
        templateId: arm.templateId,
        inboundLaneRole: arm.inboundLaneRole,
        outboundLaneRole: arm.outboundLaneRole,
        reuseExistingRoad: true,
        contactPoint: arm.side === "lower" ? "end" : "start",
      })),
    },
  })
  return { commands, requestedReferenceRadius, referenceRadius }
}

function prepareArm(
  arm: ArmDraft,
  center: { x: number; y: number },
  throatDistance: number,
  token: string,
): PreparedArm {
  if (arm.source.geometry.every(({ kind }) => kind === "line")) {
    return {
      ...arm,
      cutStation: arm.centerStation + (arm.side === "lower" ? -throatDistance : throatDistance),
    }
  }
  const sourceLength = referenceLineLength({ geometry: arm.source.geometry })
  // The connector solver permits a small numerical curvature tolerance; fit
  // with margin so the exact road-design validator still clears the template.
  const minimumRadius = (arm.template.designLimits?.minimumHorizontalRadius ?? 12) * 1.05
  const throat = {
    x: center.x + Math.cos(arm.angle) * throatDistance,
    y: center.y + Math.sin(arm.angle) * throatDistance,
  }
  for (let extra = CURVED_APPROACH_RESERVE; extra <= sourceLength; extra += 5) {
    const cutStation = arm.centerStation + (arm.side === "lower" ? -(throatDistance + extra) : throatDistance + extra)
    if (cutStation < 5 || cutStation > sourceLength - 5) break
    const cut = evaluateReferenceLine({ geometry: arm.source.geometry }, cutStation)
    try {
      const solved = arm.side === "lower"
        ? solveConnectorCurve(
            { x: cut.x, y: cut.y, heading: cut.heading, curvature: cut.curvature },
            { x: throat.x, y: throat.y, heading: arm.angle + Math.PI, curvature: 0 },
            { minRadius: minimumRadius },
          )
        : solveConnectorCurve(
            { x: throat.x, y: throat.y, heading: arm.angle, curvature: 0 },
            { x: cut.x, y: cut.y, heading: cut.heading, curvature: cut.curvature },
            { minRadius: minimumRadius },
          )
      return {
        ...arm,
        cutStation,
        adapter: {
          id: `${arm.sourceId}|roundabout-${token}|${arm.side}-adapter`,
          geometry: [solved.segment],
        },
      }
    } catch {
      // Continue outward until the tangent adapter has enough run.
    }
  }
  throw new Error("The roundabout needs more room to blend one curved approach into the ring")
}

function armPlan(
  arm: ArmDraft,
  sourceId: string,
): ArmPlan {
  return {
    sourceId,
    side: arm.side,
    angle: arm.angle,
    templateId: arm.template.id,
    inboundLaneRole: arm.inboundLaneRole,
    outboundLaneRole: arm.outboundLaneRole,
  }
}

function junctionCenter(
  state: RoadEditorBridgeState,
  ports: readonly { roadId: string; contactPoint: "start" | "end" }[],
): { x: number; y: number } {
  const lines = ports.map((port) => {
    const road = state.session.document.strokes.find(({ id }) => id === port.roadId)
    if (!road) throw new Error("A junction approach is unavailable")
    const length = referenceLineLength({ geometry: road.geometry })
    const s = port.contactPoint === "start" ? 0 : length
    const pose = evaluateReferenceLine({ geometry: road.geometry }, s)
    const heading = port.contactPoint === "start" ? pose.heading : pose.heading + Math.PI
    return { point: pose, direction: { x: Math.cos(heading), y: Math.sin(heading) } }
  })
  const crossings: Array<{ x: number; y: number }> = []
  for (let left = 0; left < lines.length; left++) {
    for (let right = left + 1; right < lines.length; right++) {
      const crossing = lineIntersection(lines[left]!, lines[right]!)
      if (crossing) crossings.push(crossing)
    }
  }
  if (crossings.length === 0) throw new Error("Approach tangents do not resolve a common roundabout centre")
  return average(crossings)
}

function lineIntersection(
  left: { point: { x: number; y: number }; direction: { x: number; y: number } },
  right: { point: { x: number; y: number }; direction: { x: number; y: number } },
) {
  const cross = left.direction.x * right.direction.y - left.direction.y * right.direction.x
  if (Math.abs(cross) < 1e-5) return null
  const dx = right.point.x - left.point.x
  const dy = right.point.y - left.point.y
  const t = (dx * right.direction.y - dy * right.direction.x) / cross
  return { x: left.point.x + left.direction.x * t, y: left.point.y + left.direction.y * t }
}

function sourceForResolvedRoad(strokes: readonly RoadStroke[], resolvedId: string): RoadStroke | undefined {
  return [...strokes]
    .sort((left, right) => right.id.length - left.id.length)
    .find(({ id }) => resolvedId === id || resolvedId.startsWith(`${id}|auto-split|`))
}

function nearestStation(stroke: RoadStroke, point: { x: number; y: number }): number {
  const length = referenceLineLength({ geometry: stroke.geometry })
  let start = 0
  let end = length
  for (let iteration = 0; iteration < 40; iteration++) {
    const first = start + (end - start) / 3
    const second = end - (end - start) / 3
    if (distanceAt(stroke, first, point) < distanceAt(stroke, second, point)) end = second
    else start = first
  }
  return (start + end) * 0.5
}

function distanceAt(stroke: RoadStroke, station: number, point: { x: number; y: number }): number {
  const pose = evaluateReferenceLine({ geometry: stroke.geometry }, station)
  return Math.hypot(pose.x - point.x, pose.y - point.y)
}

function templateAt(state: RoadEditorBridgeState, stroke: RoadStroke, station: number): RoadTemplate {
  const span = [...stroke.templateSpans].filter(({ s }) => s <= station + 1e-7).sort((a, b) => a.s - b.s).at(-1)
  const template = state.session.sourceDocument.templates.find(({ id }) => id === span?.templateId)
  if (!template) throw new Error("An approach has no usable cross-section at the junction")
  return template
}

function approachRoles(template: RoadTemplate, contactPoint: "start" | "end") {
  const traffic = template.lanes.filter(({ type }) => ["driving", "entry", "exit", "bus", "restricted"].includes(type))
  const inbound = traffic.find(({ side }) => side === (contactPoint === "end" ? "right" : "left"))
  const outbound = traffic.find(({ side }) => side === (contactPoint === "end" ? "left" : "right"))
  if (!inbound || !outbound) throw new Error("Roundabout conversion needs one inbound and one outbound lane on every approach")
  return { inboundLaneRole: inbound.role, outboundLaneRole: outbound.role }
}

function laneWidth(template: RoadTemplate, role: string): number {
  return template.lanes.find((lane) => lane.role === role)?.width ?? 0
}

function average(points: readonly { x: number; y: number }[]) {
  return points.reduce((sum, point) => ({ x: sum.x + point.x / points.length, y: sum.y + point.y / points.length }), { x: 0, y: 0 })
}

function safeToken(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(-48)
}
