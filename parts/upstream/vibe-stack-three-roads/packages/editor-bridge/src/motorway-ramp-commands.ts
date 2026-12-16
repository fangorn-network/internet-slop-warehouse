import {
  solveDesignAlignment,
  evaluateReferenceLine,
  referenceLineLength,
  type RoadCommand,
  type DesignAlignmentIntent,
  type GeometrySegment,
  type RoadTemplate,
} from "@three-roads/core"
import type { RoadEditorBridgeState } from "./types.ts"
import {
  roadContactProfile,
  roadSurfacePointAtOffset,
  type RoadContactProfile,
} from "./road-contact-profile.ts"
import { roadEditorSourcePreset } from "./road-editor-source-preset.ts"

export interface MotorwayRampExitIntent {
  id?: string
  mainlineRoadId: string
  station: number
  /** Ramp cross-section selected by the author. Defaults to the one-lane ramp. */
  rampPresetId?: string
  auxiliaryLength?: number
  taperLength?: number
  rampRadius?: number
  rampDeflection?: number
  terminalProtection?: "crash-cushion" | "guardrail-terminal" | "none"
  /** Selects travel with (+s) or against (-s) the mainline reference line. */
  carriageway?: "forward" | "opposite"
  /** User-authored free ramp endpoint and optional curve guide in road-plan coordinates. */
  rampPath?: {
    freeEnd: { x: number; y: number; elevation?: number }
    bend?: { x: number; y: number }
  }
}

export interface MotorwayRampIntent extends MotorwayRampExitIntent {
  kind: "entry" | "exit"
}

const TERMINAL_INNER_SHOULDER_WIDTH = 0.01
const TERMINAL_TANGENT_LENGTH = 25
const MAINLINE_SHOULDER_TRANSITION_LENGTH = 70
const GORE_BOUNDARY_SAMPLE_STEP = 5
const GORE_MARKING_EDGE_INSET = 0.15
const RAMP_LANE_ACCESS: NonNullable<
  RoadTemplate["lanes"][number]["access"]
> = ["car", "bus", "emergency"]

export function motorwayRampCommands(
  state: RoadEditorBridgeState,
  intent: MotorwayRampIntent
): readonly RoadCommand[] {
  const sharedTerminal = sharedMotorwayTerminal(state, intent)
  if (sharedTerminal)
    return motorwayRampAtSharedTerminalCommands(state, intent, sharedTerminal)
  return intent.kind === "exit"
    ? motorwayRampExitCommands(state, intent)
    : motorwayRampEntryCommands(state, intent)
}

interface SharedMotorwayTerminal {
  junction: RoadEditorBridgeState["session"]["sourceDocument"]["junctions"][number]
  upstreamStroke: RoadEditorBridgeState["session"]["sourceDocument"]["strokes"][number]
  downstreamStroke: RoadEditorBridgeState["session"]["sourceDocument"]["strokes"][number]
}

function sharedMotorwayTerminal(
  state: RoadEditorBridgeState,
  intent: MotorwayRampIntent
): SharedMotorwayTerminal | null {
  const selected = state.session.sourceDocument.strokes.find(
    ({ id }) => id === intent.mainlineRoadId
  )
  if (!selected) return null
  const length = referenceLineLength({ geometry: selected.geometry })
  const contactPoint =
    intent.station <= 1e-3
      ? "start"
      : intent.station >= length - 1e-3
        ? "end"
        : null
  if (!contactPoint) return null
  const junction = state.session.sourceDocument.junctions.find(
    ({ kind, ports }) =>
      kind === "direct" &&
      ports.some(
        (port) =>
          port.roadId === selected.id && port.contactPoint === contactPoint
      ) &&
      ports.some((port) => isRampStroke(state, port.roadId))
  )
  if (!junction) return null
  const upstreamPort = junction.ports.find(
    (port) =>
      port.contactPoint === "end" &&
      roadEditorSourcePreset(state, port.roadId)?.family === "motorway"
  )
  const downstreamPort = junction.ports.find(
    (port) =>
      port.contactPoint === "start" &&
      roadEditorSourcePreset(state, port.roadId)?.family === "motorway"
  )
  const upstreamStroke = state.session.sourceDocument.strokes.find(
    ({ id }) => id === upstreamPort?.roadId
  )
  const downstreamStroke = state.session.sourceDocument.strokes.find(
    ({ id }) => id === downstreamPort?.roadId
  )
  return upstreamStroke && downstreamStroke
    ? { junction, upstreamStroke, downstreamStroke }
    : null
}

function isRampStroke(state: RoadEditorBridgeState, strokeId: string): boolean {
  const stroke = state.session.sourceDocument.strokes.find(
    ({ id }) => id === strokeId
  )
  if (!stroke) return false
  return stroke.templateSpans.some(({ templateId }) =>
    state.session.sourceDocument.templates
      .find(({ id }) => id === templateId)
      ?.lanes.some(({ type }) => type === "on-ramp" || type === "off-ramp")
  )
}

export function motorwayRampExitCommands(
  state: RoadEditorBridgeState,
  intent: MotorwayRampExitIntent
): readonly RoadCommand[] {
  const stroke = state.session.sourceDocument.strokes.find(
    ({ id }) => id === intent.mainlineRoadId
  )
  if (!stroke) throw new Error(`Road ${intent.mainlineRoadId} no longer exists`)
  const preset = roadEditorSourcePreset(state, stroke.id)
  if (preset?.family !== "motorway")
    throw new Error("Ramp exits require a motorway preset road")
  const length = referenceLineLength({ geometry: stroke.geometry })
  const auxiliaryLength = intent.auxiliaryLength ?? 180
  const taperLength = intent.taperLength ?? 70
  const carriageway = carriagewayFrame(intent.carriageway)
  assertTerminalSpace(
    "exit",
    intent.station,
    length,
    auxiliaryLength,
    taperLength,
    carriageway
  )
  const template = templateAtStation(state, stroke.id, intent.station)
  const selectedTraffic = template.lanes.filter(
    (lane) => lane.side === carriageway.laneSide && isTrafficLane(lane.type)
  )
  const outsideShoulder = [...template.lanes]
    .filter(
      (lane) => lane.side === carriageway.laneSide && lane.type === "shoulder"
    )
    .sort((left, right) => right.order - left.order)[0]
  if (selectedTraffic.length === 0 || !outsideShoulder)
    throw new Error(
      `Motorway requires ${carriageway.name} traffic lanes and an outside shoulder`
    )
  const rampPreset = motorwayRampPreset(state, intent.rampPresetId)
  const rampLane = rampPreset.template.lanes.find(
    (lane) => lane.type === "on-ramp"
  )
  const rampTrafficLanes = rampLane
    ? rampPreset.template.lanes
        .filter(
          (lane) =>
            lane.side === rampLane.side && isTrafficLane(lane.type)
        )
        .sort((left, right) => left.order - right.order)
    : []
  const rampInnerShoulder = [...rampPreset.template.lanes]
    .filter(
      (lane) => lane.type === "shoulder" && lane.order < (rampLane?.order ?? 0)
    )
    .sort((left, right) => right.order - left.order)[0]
  const rampShoulder = [...rampPreset.template.lanes]
    .filter((lane) => lane.type === "shoulder")
    .sort((a, b) => b.order - a.order)[0]
  if (
    !rampLane ||
    rampTrafficLanes.length === 0 ||
    !rampInnerShoulder ||
    !rampShoulder
  )
    throw new Error("Ramp preset lacks lane or shoulder")

  const id = intent.id ?? availableId(state, `${stroke.id}|exit`)
  const downstreamId = `${id}|mainline-downstream`
  const rampId = `${id}|ramp`
  const reusableEntry = reusableEntryLaneAtExit(
    state,
    stroke.id,
    carriageway,
    intent.station,
    auxiliaryLength
  )
  const auxiliaryRoles = rampTrafficLanes.map((_, index) =>
    index === 0
      ? reusableEntry?.operation.lane.role ?? `${id}|deceleration-lane`
      : `${id}|deceleration-lane-${index + 1}`
  )
  const auxiliaryRole = auxiliaryRoles[0]!
  const operationId = `${id}|auxiliary-operation`
  const rampTemplateId = `${id}|ramp-template`
  const terminalTemplateId = `${id}|ramp-terminal-template`
  const mainlineTerminalTemplateId = `${id}|mainline-terminal-template`
  const pose = evaluateReferenceLine(
    { geometry: stroke.geometry },
    intent.station
  )
  const mainlineContact = roadContactProfile(stroke, intent.station)
  const rampRadius =
    intent.rampRadius ??
    Math.max(
      250,
      rampPreset.template.designLimits?.minimumHorizontalRadius ?? 0
    )
  const travelHeading = pose.heading + carriageway.headingOffset
  const rampDeflection = -Math.abs(intent.rampDeflection ?? 0.55)
  const innerMainlineWidth = template.lanes
    .filter(
      (lane) =>
        lane.side === carriageway.laneSide && lane.order < outsideShoulder.order
    )
    .reduce((sum, lane) => sum + lane.width, 0)
  const innerRampWidth = rampPreset.template.lanes
    .filter((lane) => lane.side === "right" && lane.order < rampLane.order)
    .reduce(
      (sum, lane) =>
        sum +
        (lane.role === rampInnerShoulder.role
          ? TERMINAL_INNER_SHOULDER_WIDTH
          : lane.width),
      0
    )
  const rampReferenceOffset = innerMainlineWidth - innerRampWidth
  const rampReferenceContact = rampReferenceContactPoint(
    pose,
    mainlineContact,
    rampReferenceOffset,
    carriageway
  )
  const rampContact = rampContactProfile(
    mainlineContact,
    rampReferenceContact.elevation,
    carriageway
  )
  const rampStart = {
    x: rampReferenceContact.x,
    y: rampReferenceContact.y,
  }
  const rampAlignment = intent.rampPath
    ? authoredRampAlignment(
        rampId,
        "exit",
        intent.rampPath,
        rampStart,
        travelHeading
      )
    : editableRampAlignment({
        id: `${rampId}|alignment`,
        start: { x: rampStart.x, y: rampStart.y, heading: travelHeading },
        elements: [
          {
            id: "terminal-tangent",
            kind: "line" as const,
            length: TERMINAL_TANGENT_LENGTH,
          },
          {
            id: "exit-turn",
            kind: "turn" as const,
            radius: rampRadius,
            deflection: rampDeflection,
            transitionLength: 35,
          },
          { id: "ramp-tail", kind: "line" as const, length: 90 },
        ],
        limits: rampPreset.template.designLimits,
      } satisfies DesignAlignmentIntent)
  const rampSolution = solveDesignAlignment(rampAlignment)
  const gore = terminalGorePolygon({
    kind: "exit",
    mainlineGeometry: stroke.geometry,
    mainlineTerminalStation: intent.station,
    mainlineInnerWidth: innerMainlineWidth,
    mainlineShoulderWidth: outsideShoulder.width,
    mainlineOutwardSign: carriageway.referenceOutwardSign,
    rampGeometry: rampSolution.geometry,
    rampLength: rampSolution.length,
    rampInnerOffset: -innerRampWidth,
    travelStationDirection: carriageway.stationDirection,
  })
  const rampTemplate: RoadTemplate = {
    ...structuredClone(rampPreset.template),
    id: rampTemplateId,
    name: `${id} exit ramp cross-section`,
    designLimits: editableRampDesignLimits(rampPreset.template),
    lanes: rampPreset.template.lanes.map((lane) =>
      isTrafficLane(lane.type) ? { ...lane, type: "off-ramp" } : lane
    ),
  }
  const terminalTemplate: RoadTemplate = {
    ...structuredClone(rampTemplate),
    id: terminalTemplateId,
    name: `${id} terminal ramp cross-section`,
    lanes: rampTemplate.lanes.map((lane) =>
      lane.role === rampInnerShoulder.role
        ? { ...lane, width: TERMINAL_INNER_SHOULDER_WIDTH }
        : lane.role === rampLane.role
          ? { ...lane, width: rampLane.width }
          : lane.role === rampShoulder.role
            ? { ...lane, width: outsideShoulder.width }
            : lane
    ),
  }
  const mainlineTerminalTemplate = narrowOutsideShoulderTemplate(
    template,
    mainlineTerminalTemplateId,
    outsideShoulder.role
  )
  const crossingCorridor = splitOppositeAuxiliaryCorridor(
    state,
    stroke.id,
    downstreamId,
    intent.station,
    carriageway.laneSide,
    `${id}|terminal`
  )
  const coreLaneRoleMappings = template.lanes
    .filter(
      ({ role }) =>
        role !== outsideShoulder.role && !auxiliaryRoles.includes(role)
    )
    .map((lane) => ({
      upstreamRole: lane.role,
      downstreamRole: lane.role,
      travelDirection: laneTravelDirection(lane),
    }))
    .concat(
      crossingCorridor.laneRoleMappings.filter(
        ({ upstreamRole }) =>
          !template.lanes.some(({ role }) => role === upstreamRole)
      )
    )

  return [
    { type: "ensure-road-template", template: rampTemplate },
    { type: "ensure-road-template", template: terminalTemplate },
    { type: "ensure-road-template", template: mainlineTerminalTemplate },
    ...crossingCorridor.removeCommands,
    {
      type: "split",
      strokeId: stroke.id,
      s: intent.station,
      secondStrokeId: downstreamId,
    },
    ...splitRoadStructureCommands(
      state,
      stroke.id,
      downstreamId,
      intent.station
    ),
    ...mainlineShoulderTransitionCommands({
      kind: "exit",
      carriageway,
      firstStrokeId: stroke.id,
      firstStrokeLength: intent.station,
      firstContactSpace: templateContactSpace(stroke, intent.station, "end"),
      secondStrokeId: downstreamId,
      secondStrokeLength: length - intent.station,
      secondContactSpace: templateContactSpace(stroke, intent.station, "start"),
      baseTemplateId: template.id,
      terminalTemplateId: mainlineTerminalTemplateId,
    }),
    ...crossingCorridor.restoreOperationCommands,
    ...rampTrafficLanes.map((lane, index) => ({
      type: "set-station-operation" as const,
      operation: {
        id:
          index === 0
            ? reusableEntry?.operation.id ?? operationId
            : `${operationId}-${index + 1}`,
        kind: "lane-add" as const,
        ...(index === 0 && reusableEntry
          ? sharedEntryExitSpan(
              reusableEntry.operation,
              stroke.id,
              downstreamId,
              intent.station,
              carriageway
            )
          : exitAuxiliarySpan(
              stroke.id,
              downstreamId,
              intent.station,
              auxiliaryLength,
              taperLength,
              carriageway
            )),
        lane:
          index === 0 && reusableEntry
            ? reusableEntry.operation.lane
            : {
                role: auxiliaryRoles[index]!,
                side: carriageway.laneSide,
                order:
                  outsideShoulder.order +
                  index -
                  (reusableEntry ? 1 : 0),
                type: "exit" as const,
                width: lane.width,
                access: [...RAMP_LANE_ACCESS],
              },
      },
    })),
    {
      type: "draw",
      stroke: {
        id: rampId,
        templateSpans: [
          { templateId: terminalTemplateId, s: 0 },
          { templateId: rampTemplateId, s: 60, transitionLength: 30 },
        ],
        elevation: [
          { s: 0, a: rampContact.elevation, b: rampContact.grade, c: 0, d: 0 },
        ],
        superelevation: [{ s: 0, a: rampContact.roll, b: 0, c: 0, d: 0 }],
      },
      designAlignment: rampAlignment,
    },
    {
      type: "create-direct-ramp-terminal",
      spec: {
        id: `${id}|terminal`,
        kind: "split",
        upstreamMainlineRoadId: stroke.id,
        downstreamMainlineRoadId: downstreamId,
        rampRoadId: rampId,
        coreLaneRoleMappings,
        mainlineTravelDirection:
          carriageway.stationDirection === 1
            ? "with-reference"
            : "against-reference",
        auxiliaryMainlineRole: auxiliaryRole,
        rampRole: rampLane.role,
        additionalRampLaneRoleMappings: rampTrafficLanes
          .slice(1)
          .map((lane, index) => ({
            auxiliaryMainlineRole: auxiliaryRoles[index + 1]!,
            rampRole: lane.role,
          })),
        shoulderRoleMapping: {
          mainlineRole: outsideShoulder.role,
          rampRole: rampShoulder.role,
        },
        requiredContinuity: "g1",
        surfacePolygon: gore.surface,
        surfaceLaneType: "driving",
        areaMarkings: [
          {
            id: `${id}|gore-hatching`,
            kind: "hatched",
            polygon: gore.marking,
            stripeHeading: travelHeading + Math.PI / 4,
            stripeWidth: 0.5,
            stripeGap: 1.5,
          },
        ],
        terminalProtections:
          intent.terminalProtection === "none"
            ? []
            : [
                {
                  id: `${id}|terminal-protection`,
                  kind: intent.terminalProtection ?? "crash-cushion",
                  roadId: rampId,
                  areaMarkingId: `${id}|gore-hatching`,
                },
        ],
      },
    },
    ...crossingCorridor.restoreWeavingCommands,
    ...(reusableEntry && carriageway.stationDirection === 1
      ? [
          {
            type: "add-weaving-section" as const,
            weavingSection: {
              id: `${id}|weaving-section`,
              name: `${id} shared entry-exit lane`,
              roadId: stroke.id,
              sStart: 0,
              sEnd: intent.station,
              throughLaneRole: adjacentThroughLaneRole(
                template,
                auxiliaryRole,
                carriageway.laneSide
              ),
              weavingLaneRole: auxiliaryRole,
              entryJunctionId: reusableEntry.junctionId,
              entryManeuverId: reusableEntry.maneuverId,
              exitJunctionId: `${id}|terminal`,
              exitManeuverId: `${id}|terminal-ramp`,
            },
          },
        ]
      : []),
    rampVerticalProfileCommand(
      "exit",
      rampId,
      rampSolution.length,
      rampContact,
      intent.rampPath?.freeEnd.elevation
    ),
  ]
}

export function motorwayRampEntryCommands(
  state: RoadEditorBridgeState,
  intent: MotorwayRampExitIntent
): readonly RoadCommand[] {
  const stroke = state.session.sourceDocument.strokes.find(
    ({ id }) => id === intent.mainlineRoadId
  )
  if (!stroke) throw new Error(`Road ${intent.mainlineRoadId} no longer exists`)
  const preset = roadEditorSourcePreset(state, stroke.id)
  if (preset?.family !== "motorway")
    throw new Error("Ramp entries require a motorway preset road")

  const length = referenceLineLength({ geometry: stroke.geometry })
  const auxiliaryLength = intent.auxiliaryLength ?? 180
  const taperLength = intent.taperLength ?? 70
  const carriageway = carriagewayFrame(intent.carriageway)
  assertTerminalSpace(
    "entry",
    intent.station,
    length,
    auxiliaryLength,
    taperLength,
    carriageway
  )

  const template = templateAtStation(state, stroke.id, intent.station)
  const outsideShoulder = [...template.lanes]
    .filter(
      (lane) => lane.side === carriageway.laneSide && lane.type === "shoulder"
    )
    .sort((left, right) => right.order - left.order)[0]
  const selectedTraffic = template.lanes.filter(
    (lane) => lane.side === carriageway.laneSide && isTrafficLane(lane.type)
  )
  if (selectedTraffic.length === 0 || !outsideShoulder)
    throw new Error(
      `Motorway requires ${carriageway.name} traffic lanes and an outside shoulder`
    )

  const rampPreset = motorwayRampPreset(state, intent.rampPresetId)
  const rampLane = rampPreset.template.lanes.find(
    (lane) => lane.type === "on-ramp"
  )
  const rampTrafficLanes = rampLane
    ? rampPreset.template.lanes
        .filter(
          (lane) =>
            lane.side === rampLane.side && isTrafficLane(lane.type)
        )
        .sort((left, right) => left.order - right.order)
    : []
  const rampInnerShoulder = [...rampPreset.template.lanes]
    .filter(
      (lane) => lane.type === "shoulder" && lane.order < (rampLane?.order ?? 0)
    )
    .sort((left, right) => right.order - left.order)[0]
  const rampShoulder = [...rampPreset.template.lanes]
    .filter((lane) => lane.type === "shoulder")
    .sort((left, right) => right.order - left.order)[0]
  if (
    !rampLane ||
    rampTrafficLanes.length === 0 ||
    !rampInnerShoulder ||
    !rampShoulder
  )
    throw new Error("Ramp preset lacks lane or shoulder")

  const id = intent.id ?? availableId(state, `${stroke.id}|entry`)
  const downstreamId = `${id}|mainline-downstream`
  const rampId = `${id}|ramp`
  const auxiliaryRoles = rampTrafficLanes.map((_, index) =>
    index === 0
      ? `${id}|acceleration-lane`
      : `${id}|acceleration-lane-${index + 1}`
  )
  const auxiliaryRole = auxiliaryRoles[0]!
  const rampTemplateId = `${id}|ramp-template`
  const terminalTemplateId = `${id}|ramp-terminal-template`
  const mainlineTerminalTemplateId = `${id}|mainline-terminal-template`
  const pose = evaluateReferenceLine(
    { geometry: stroke.geometry },
    intent.station
  )
  const mainlineContact = roadContactProfile(stroke, intent.station)
  const rampRadius =
    intent.rampRadius ??
    Math.max(
      250,
      rampPreset.template.designLimits?.minimumHorizontalRadius ?? 0
    )
  const rampDeflection = Math.abs(intent.rampDeflection ?? 0.55)
  const travelHeading = pose.heading + carriageway.headingOffset
  const innerMainlineWidth = template.lanes
    .filter(
      (lane) =>
        lane.side === carriageway.laneSide && lane.order < outsideShoulder.order
    )
    .reduce((sum, lane) => sum + lane.width, 0)
  const innerRampWidth = rampPreset.template.lanes
    .filter((lane) => lane.side === "right" && lane.order < rampLane.order)
    .reduce(
      (sum, lane) =>
        sum +
        (lane.role === rampInnerShoulder.role
          ? TERMINAL_INNER_SHOULDER_WIDTH
          : lane.width),
      0
    )
  const rampReferenceOffset = innerMainlineWidth - innerRampWidth
  const rampReferenceContact = rampReferenceContactPoint(
    pose,
    mainlineContact,
    rampReferenceOffset,
    carriageway
  )
  const rampContact = rampContactProfile(
    mainlineContact,
    rampReferenceContact.elevation,
    carriageway
  )
  const terminal = {
    x: rampReferenceContact.x,
    y: rampReferenceContact.y,
  }
  const reverseStart = {
    x: terminal.x,
    y: terminal.y,
    heading: travelHeading + Math.PI,
  }
  const reverseElements = [
    {
      id: "terminal-tangent",
      kind: "line" as const,
      length: TERMINAL_TANGENT_LENGTH,
    },
    {
      id: "entry-turn",
      kind: "turn" as const,
      radius: rampRadius,
      deflection: rampDeflection,
      transitionLength: 35,
    },
    { id: "ramp-tail", kind: "line" as const, length: 90 },
  ]
  const reverseSolution = solveDesignAlignment({
    id: `${rampId}|reverse-construction`,
    start: reverseStart,
    elements: reverseElements,
    limits: rampPreset.template.designLimits,
  })
  const remotePose = reverseSolution.end
  const forwardAlignment = intent.rampPath
    ? authoredRampAlignment(
        rampId,
        "entry",
        intent.rampPath,
        terminal,
        travelHeading
      )
    : editableRampAlignment({
        id: `${rampId}|alignment`,
        start: {
          x: remotePose.x,
          y: remotePose.y,
          heading: remotePose.heading + Math.PI,
        },
        elements: [
          { id: "ramp-tail", kind: "line" as const, length: 90 },
          {
            id: "entry-turn",
            kind: "turn" as const,
            radius: rampRadius,
            deflection: -rampDeflection,
            transitionLength: 35,
          },
          {
            id: "terminal-tangent",
            kind: "line" as const,
            length: TERMINAL_TANGENT_LENGTH,
          },
        ],
        limits: rampPreset.template.designLimits,
      } satisfies DesignAlignmentIntent)
  const forwardSolution = solveDesignAlignment(forwardAlignment)
  const forwardLength = forwardSolution.length
  const gore = terminalGorePolygon({
    kind: "entry",
    mainlineGeometry: stroke.geometry,
    mainlineTerminalStation: intent.station,
    mainlineInnerWidth: innerMainlineWidth,
    mainlineShoulderWidth: outsideShoulder.width,
    mainlineOutwardSign: carriageway.referenceOutwardSign,
    rampGeometry: forwardSolution.geometry,
    rampLength: forwardSolution.length,
    rampInnerOffset: -innerRampWidth,
    travelStationDirection: carriageway.stationDirection,
  })
  const rampTemplate: RoadTemplate = {
    ...structuredClone(rampPreset.template),
    id: rampTemplateId,
    name: `${id} entry ramp cross-section`,
    designLimits: editableRampDesignLimits(rampPreset.template),
  }
  const terminalTemplate: RoadTemplate = {
    ...structuredClone(rampTemplate),
    id: terminalTemplateId,
    name: `${id} terminal ramp cross-section`,
    lanes: rampPreset.template.lanes.map((lane) =>
      lane.role === rampInnerShoulder.role
        ? { ...lane, width: TERMINAL_INNER_SHOULDER_WIDTH }
        : lane.role === rampLane.role
          ? { ...lane, width: rampLane.width }
          : lane.role === rampShoulder.role
            ? { ...lane, width: outsideShoulder.width }
            : lane
    ),
  }
  const mainlineTerminalTemplate = narrowOutsideShoulderTemplate(
    template,
    mainlineTerminalTemplateId,
    outsideShoulder.role
  )
  const crossingCorridor = splitOppositeAuxiliaryCorridor(
    state,
    stroke.id,
    downstreamId,
    intent.station,
    carriageway.laneSide,
    `${id}|terminal`
  )
  const coreLaneRoleMappings = template.lanes
    .filter(({ role }) => role !== outsideShoulder.role)
    .map((lane) => ({
      upstreamRole: lane.role,
      downstreamRole: lane.role,
      travelDirection: laneTravelDirection(lane),
    }))
    .concat(
      crossingCorridor.laneRoleMappings.filter(
        ({ upstreamRole }) =>
          !template.lanes.some(({ role }) => role === upstreamRole)
      )
    )

  return [
    { type: "ensure-road-template", template: rampTemplate },
    { type: "ensure-road-template", template: terminalTemplate },
    { type: "ensure-road-template", template: mainlineTerminalTemplate },
    ...crossingCorridor.removeCommands,
    {
      type: "split",
      strokeId: stroke.id,
      s: intent.station,
      secondStrokeId: downstreamId,
    },
    ...splitRoadStructureCommands(
      state,
      stroke.id,
      downstreamId,
      intent.station
    ),
    ...mainlineShoulderTransitionCommands({
      kind: "entry",
      carriageway,
      firstStrokeId: stroke.id,
      firstStrokeLength: intent.station,
      firstContactSpace: templateContactSpace(stroke, intent.station, "end"),
      secondStrokeId: downstreamId,
      secondStrokeLength: length - intent.station,
      secondContactSpace: templateContactSpace(stroke, intent.station, "start"),
      baseTemplateId: template.id,
      terminalTemplateId: mainlineTerminalTemplateId,
    }),
    ...crossingCorridor.restoreOperationCommands,
    ...rampTrafficLanes.map((lane, index) => ({
      type: "set-station-operation" as const,
      operation: {
        id:
          index === 0
            ? `${id}|auxiliary-operation`
            : `${id}|auxiliary-operation-${index + 1}`,
        kind: "lane-add" as const,
        ...entryAuxiliarySpan(
          stroke.id,
          downstreamId,
          intent.station,
          auxiliaryLength,
          taperLength,
          carriageway
        ),
        lane: {
          role: auxiliaryRoles[index]!,
          side: carriageway.laneSide,
          order: outsideShoulder.order + index,
          type: "entry" as const,
          width: lane.width,
          access: [...RAMP_LANE_ACCESS],
        },
      },
    })),
    {
      type: "draw",
      stroke: {
        id: rampId,
        templateSpans: [
          { templateId: rampTemplateId, s: 0 },
          {
            templateId: terminalTemplateId,
            s: Math.max(0, forwardLength - 60),
            transitionLength: 30,
          },
        ],
        elevation: [
          {
            s: 0,
            a: rampContact.elevation - rampContact.grade * forwardLength,
            b: rampContact.grade,
            c: 0,
            d: 0,
          },
        ],
        superelevation: [{ s: 0, a: rampContact.roll, b: 0, c: 0, d: 0 }],
      },
      designAlignment: forwardAlignment,
    },
    {
      type: "create-direct-ramp-terminal",
      spec: {
        id: `${id}|terminal`,
        kind: "merge",
        upstreamMainlineRoadId: stroke.id,
        downstreamMainlineRoadId: downstreamId,
        rampRoadId: rampId,
        coreLaneRoleMappings,
        mainlineTravelDirection:
          carriageway.stationDirection === 1
            ? "with-reference"
            : "against-reference",
        auxiliaryMainlineRole: auxiliaryRole,
        rampRole: rampLane.role,
        additionalRampLaneRoleMappings: rampTrafficLanes
          .slice(1)
          .map((lane, index) => ({
            auxiliaryMainlineRole: auxiliaryRoles[index + 1]!,
            rampRole: lane.role,
          })),
        shoulderRoleMapping: {
          mainlineRole: outsideShoulder.role,
          rampRole: rampShoulder.role,
        },
        requiredContinuity: "g1",
        surfacePolygon: gore.surface,
        surfaceLaneType: "driving",
        areaMarkings: [
          {
            id: `${id}|gore-hatching`,
            kind: "hatched",
            polygon: gore.marking,
            stripeHeading: travelHeading + Math.PI / 4,
            stripeWidth: 0.5,
            stripeGap: 1.5,
          },
        ],
        terminalProtections:
          intent.terminalProtection === "none"
            ? []
            : [
                {
                  id: `${id}|terminal-protection`,
                  kind: intent.terminalProtection ?? "crash-cushion",
                  roadId: rampId,
                  areaMarkingId: `${id}|gore-hatching`,
                },
        ],
      },
    },
    ...crossingCorridor.restoreWeavingCommands,
    rampVerticalProfileCommand(
      "entry",
      rampId,
      forwardSolution.length,
      rampContact,
      intent.rampPath?.freeEnd.elevation
    ),
  ]
}

function motorwayRampAtSharedTerminalCommands(
  state: RoadEditorBridgeState,
  intent: MotorwayRampIntent,
  terminal: SharedMotorwayTerminal
): readonly RoadCommand[] {
  const preset = roadEditorSourcePreset(state, terminal.upstreamStroke.id)
  if (preset?.family !== "motorway")
    throw new Error("Ramp terminals require a motorway preset road")
  const template = preset.template
  const carriageway = carriagewayFrame(intent.carriageway)
  const outsideShoulder = [...template.lanes]
    .filter(
      (lane) => lane.side === carriageway.laneSide && lane.type === "shoulder"
    )
    .sort((left, right) => right.order - left.order)[0]
  const selectedTraffic = template.lanes.filter(
    (lane) => lane.side === carriageway.laneSide && isTrafficLane(lane.type)
  )
  if (!outsideShoulder || selectedTraffic.length === 0) {
    throw new Error(
      `Motorway requires ${carriageway.name} traffic lanes and an outside shoulder`
    )
  }
  const alreadyOwned = state.session.stationOperations.some(
    (operation) =>
      operation.kind === "lane-add" &&
      operation.lane.side === carriageway.laneSide &&
      terminal.junction.maneuvers.some(
        (maneuver) =>
          maneuver.fromLaneRole === operation.lane.role ||
          maneuver.toLaneRole === operation.lane.role
      )
  )
  if (alreadyOwned)
    throw new Error(
      `This ${carriageway.name} carriageway already has a ramp at this terminal`
    )

  const rampPreset = motorwayRampPreset(state, intent.rampPresetId)
  const rampLane = rampPreset.template.lanes.find(
    (lane) => lane.type === "on-ramp"
  )
  const rampTrafficLanes = rampLane
    ? rampPreset.template.lanes
        .filter(
          (lane) =>
            lane.side === rampLane.side && isTrafficLane(lane.type)
        )
        .sort((left, right) => left.order - right.order)
    : []
  const rampInnerShoulder = [...rampPreset.template.lanes]
    .filter(
      (lane) => lane.type === "shoulder" && lane.order < (rampLane?.order ?? 0)
    )
    .sort((left, right) => right.order - left.order)[0]
  const rampOutsideShoulder = [...rampPreset.template.lanes]
    .filter((lane) => lane.type === "shoulder")
    .sort((left, right) => right.order - left.order)[0]
  if (
    !rampLane ||
    rampTrafficLanes.length === 0 ||
    !rampInnerShoulder ||
    !rampOutsideShoulder
  ) {
    throw new Error("Ramp road preset is unavailable")
  }

  const id =
    intent.id ?? availableId(state, `${terminal.junction.id}|${intent.kind}`)
  const rampId = `${id}|ramp`
  const operationId = `${id}|auxiliary-operation`
  const rampTemplateId = `${id}|ramp-template`
  const terminalTemplateId = `${id}|ramp-terminal-template`
  const mainlineTemplateId = `${id}|mainline-terminal-template`
  const upstreamLength = referenceLineLength({
    geometry: terminal.upstreamStroke.geometry,
  })
  const downstreamLength = referenceLineLength({
    geometry: terminal.downstreamStroke.geometry,
  })
  const pose = evaluateReferenceLine(
    { geometry: terminal.upstreamStroke.geometry },
    upstreamLength
  )
  const mainlineContact = roadContactProfile(
    terminal.upstreamStroke,
    upstreamLength
  )
  const travelHeading = pose.heading + carriageway.headingOffset
  const innerMainlineWidth = template.lanes
    .filter(
      (lane) =>
        lane.side === carriageway.laneSide && lane.order < outsideShoulder.order
    )
    .reduce((sum, lane) => sum + lane.width, 0)
  const terminalInnerRampWidth = rampPreset.template.lanes
    .filter((lane) => lane.side === "right" && lane.order < rampLane.order)
    .reduce(
      (sum, lane) =>
        sum +
        (lane.role === rampInnerShoulder.role
          ? TERMINAL_INNER_SHOULDER_WIDTH
          : lane.width),
      0
    )
  const rampReferenceContact = rampReferenceContactPoint(
    pose,
    mainlineContact,
    innerMainlineWidth - terminalInnerRampWidth,
    carriageway
  )
  const rampContact = rampContactProfile(
    mainlineContact,
    rampReferenceContact.elevation,
    carriageway
  )
  const rampRadius =
    intent.rampRadius ??
    Math.max(
      250,
      rampPreset.template.designLimits?.minimumHorizontalRadius ?? 0
    )
  const deflection =
    (intent.kind === "exit" ? -1 : 1) * Math.abs(intent.rampDeflection ?? 0.55)
  const rampAlignment = intent.rampPath
    ? authoredRampAlignment(
        rampId,
        intent.kind,
        intent.rampPath,
        { x: rampReferenceContact.x, y: rampReferenceContact.y },
        travelHeading
      )
    : intent.kind === "exit"
      ? editableRampAlignment({
          id: `${rampId}|alignment`,
          start: {
            x: rampReferenceContact.x,
            y: rampReferenceContact.y,
            heading: travelHeading,
          },
          elements: [
            {
              id: "terminal-tangent",
              kind: "line",
              length: TERMINAL_TANGENT_LENGTH,
            },
            {
              id: "ramp-turn",
              kind: "turn",
              radius: rampRadius,
              deflection,
              transitionLength: 35,
            },
            { id: "ramp-tail", kind: "line", length: 90 },
          ],
          limits: rampPreset.template.designLimits,
        })
      : sharedEntryAlignment(
          rampId,
          rampReferenceContact,
          travelHeading,
          rampRadius,
          deflection,
          rampPreset.template.designLimits
        )
  const rampSolution = solveDesignAlignment(rampAlignment)
  const goreDirection =
    (intent.kind === "exit" ? 1 : -1) * carriageway.stationDirection
  const goreStroke =
    goreDirection === 1 ? terminal.downstreamStroke : terminal.upstreamStroke
  const goreStation = goreDirection === 1 ? 0 : upstreamLength
  const gore = terminalGorePolygon({
    kind: intent.kind,
    mainlineGeometry: goreStroke.geometry,
    mainlineTerminalStation: goreStation,
    mainlineInnerWidth: innerMainlineWidth,
    mainlineShoulderWidth: outsideShoulder.width,
    mainlineOutwardSign: carriageway.referenceOutwardSign,
    rampGeometry: rampSolution.geometry,
    rampLength: rampSolution.length,
    rampInnerOffset: -terminalInnerRampWidth,
    travelStationDirection: carriageway.stationDirection,
  })

  const rampTemplate: RoadTemplate = {
    ...structuredClone(rampPreset.template),
    id: rampTemplateId,
    name: `${id} editable ${intent.kind} ramp`,
    designLimits: editableRampDesignLimits(rampPreset.template),
    lanes: rampPreset.template.lanes.map((lane) =>
      isTrafficLane(lane.type)
        ? { ...lane, type: intent.kind === "exit" ? "off-ramp" : "on-ramp" }
        : lane
    ),
  }
  const rampTerminalTemplate: RoadTemplate = {
    ...structuredClone(rampTemplate),
    id: terminalTemplateId,
    lanes: rampTemplate.lanes.map((lane) =>
      lane.role === rampInnerShoulder.role
        ? { ...lane, width: TERMINAL_INNER_SHOULDER_WIDTH }
        : lane.role === rampLane.role
          ? { ...lane, width: rampLane.width }
          : lane.role === rampOutsideShoulder.role
            ? { ...lane, width: outsideShoulder.width }
            : lane
    ),
  }
  const continuationStroke =
    goreDirection === 1 ? terminal.downstreamStroke : terminal.upstreamStroke
  const continuationContactStation =
    goreDirection === 1
      ? 0
      : referenceLineLength({ geometry: continuationStroke.geometry })
  const continuationTemplate = templateAtStation(
    state,
    continuationStroke.id,
    continuationContactStation
  )
  const mainlineTerminalTemplate = narrowOutsideShoulderTemplate(
    continuationTemplate,
    mainlineTemplateId,
    outsideShoulder.role
  )
  const auxiliaryDirection =
    intent.kind === "exit"
      ? -carriageway.stationDirection
      : carriageway.stationDirection
  const auxiliaryStroke =
    auxiliaryDirection === 1
      ? terminal.downstreamStroke
      : terminal.upstreamStroke
  const auxiliaryRoadLength =
    auxiliaryDirection === 1 ? downstreamLength : upstreamLength
  const auxiliaryLength = Math.min(
    intent.auxiliaryLength ?? 180,
    Math.max(20, auxiliaryRoadLength - 6)
  )
  const taperLength = Math.min(
    intent.taperLength ?? 70,
    Math.max(10, auxiliaryLength - 5)
  )
  const auxiliaryStart =
    auxiliaryDirection === 1 ? 0 : auxiliaryRoadLength - auxiliaryLength
  const auxiliaryEnd =
    auxiliaryDirection === 1 ? auxiliaryLength : auxiliaryRoadLength
  const reusableAuxiliary = reusableComplementaryAuxiliaryLane(
    state,
    auxiliaryStroke.id,
    carriageway.laneSide,
    intent.kind,
    auxiliaryStart,
    auxiliaryEnd
  )
  const auxiliaryRoles = rampTrafficLanes.map((_, index) =>
    index === 0
      ? reusableAuxiliary?.lane.role ??
        `${id}|${intent.kind === "exit" ? "deceleration" : "acceleration"}-lane`
      : `${id}|${intent.kind === "exit" ? "deceleration" : "acceleration"}-lane-${index + 1}`
  )
  const branchPort = terminal.junction.ports.find(
    (port) => port.roadId === auxiliaryStroke.id
  )!
  const rampPortId = `${rampId}-contact`
  const removedShoulderContinuations = terminal.junction.maneuvers.filter(
    (maneuver) =>
      maneuver.fromLaneRole === outsideShoulder.role &&
      maneuver.toLaneRole === outsideShoulder.role &&
      [terminal.upstreamStroke.id, terminal.downstreamStroke.id].includes(
        maneuver.fromRoadId
      ) &&
      [terminal.upstreamStroke.id, terminal.downstreamStroke.id].includes(
        maneuver.toRoadId
      )
  )
  const retainedManeuvers = terminal.junction.maneuvers.filter(
    (maneuver) =>
      !removedShoulderContinuations.some(
        ({ id: removedId }) => removedId === maneuver.id
      )
  )
  const rampManeuvers = rampTrafficLanes.map((lane, index) =>
    intent.kind === "exit"
      ? {
          id:
            index === 0
              ? `${id}|ramp-maneuver`
              : `${id}|ramp-maneuver-${index + 1}`,
          fromRoadId: auxiliaryStroke.id,
          fromPortId: branchPort.id,
          fromLaneRole: auxiliaryRoles[index]!,
          toRoadId: rampId,
          toPortId: rampPortId,
          toLaneRole: lane.role,
          requiredContinuity: "g1" as const,
        }
      : {
          id:
            index === 0
              ? `${id}|ramp-maneuver`
              : `${id}|ramp-maneuver-${index + 1}`,
          fromRoadId: rampId,
          fromPortId: rampPortId,
          fromLaneRole: lane.role,
          toRoadId: auxiliaryStroke.id,
          toPortId: branchPort.id,
          toLaneRole: auxiliaryRoles[index]!,
          requiredContinuity: "g1" as const,
        }
  )
  const shoulderManeuver =
    intent.kind === "exit"
      ? {
          id: `${id}|shoulder-maneuver`,
          fromRoadId: auxiliaryStroke.id,
          fromPortId: branchPort.id,
          fromLaneRole: outsideShoulder.role,
          toRoadId: rampId,
          toPortId: rampPortId,
          toLaneRole: rampOutsideShoulder.role,
          requiredContinuity: "g1" as const,
        }
      : {
          id: `${id}|shoulder-maneuver`,
          fromRoadId: rampId,
          fromPortId: rampPortId,
          fromLaneRole: rampOutsideShoulder.role,
          toRoadId: auxiliaryStroke.id,
          toPortId: branchPort.id,
          toLaneRole: outsideShoulder.role,
          requiredContinuity: "g1" as const,
        }
  const updatedJunction = {
    ...structuredClone(terminal.junction),
    ports: [
      ...terminal.junction.ports,
      {
        id: rampPortId,
        roadId: rampId,
        contactPoint:
          intent.kind === "exit" ? ("start" as const) : ("end" as const),
      },
    ],
    maneuvers: [...retainedManeuvers, ...rampManeuvers, shoulderManeuver],
    surfacePatches: [
      ...(terminal.junction.surfacePatches ?? []),
      {
        id: `${id}|gore-surface`,
        polygon: gore.surface,
        laneType: "driving" as const,
      },
    ],
    areaMarkings: [
      ...(terminal.junction.areaMarkings ?? []),
      {
        id: `${id}|gore-hatching`,
        kind: "hatched" as const,
        polygon: gore.marking,
        stripeHeading: travelHeading + Math.PI / 4,
        stripeWidth: 0.5,
        stripeGap: 1.5,
      },
    ],
    terminalProtections:
      intent.terminalProtection === "none"
        ? terminal.junction.terminalProtections
        : [
            ...(terminal.junction.terminalProtections ?? []),
            {
              id: `${id}|terminal-protection`,
              kind: intent.terminalProtection ?? "crash-cushion",
              roadId: rampId,
              areaMarkingId: `${id}|gore-hatching`,
            },
          ],
  }
  const { id: _junctionId, ...junctionTemplate } = updatedJunction
  const rampSpans =
    intent.kind === "exit"
      ? [
          { templateId: terminalTemplateId, s: 0 },
          { templateId: rampTemplateId, s: 60, transitionLength: 30 },
        ]
      : [
          { templateId: rampTemplateId, s: 0 },
          {
            templateId: terminalTemplateId,
            s: Math.max(0, rampSolution.length - 60),
            transitionLength: 30,
          },
        ]

  return [
    { type: "ensure-road-template", template: rampTemplate },
    { type: "ensure-road-template", template: rampTerminalTemplate },
    { type: "ensure-road-template", template: mainlineTerminalTemplate },
    ...sharedMainlineShoulderTransitionCommands(state, {
      kind: intent.kind,
      carriageway,
      firstStrokeId: terminal.upstreamStroke.id,
      firstStrokeLength: upstreamLength,
      firstContactSpace: templateContactSpace(
        terminal.upstreamStroke,
        upstreamLength,
        "end"
      ),
      secondStrokeId: terminal.downstreamStroke.id,
      secondStrokeLength: downstreamLength,
      secondContactSpace: templateContactSpace(
        terminal.downstreamStroke,
        0,
        "start"
      ),
      baseTemplateId: continuationTemplate.id,
      terminalTemplateId: mainlineTemplateId,
    }),
    ...rampTrafficLanes.map((lane, index) => ({
      type: "set-station-operation" as const,
      operation: {
        id:
          index === 0
            ? reusableAuxiliary?.id ?? operationId
            : `${operationId}-${index + 1}`,
        kind: "lane-add" as const,
        strokeId: auxiliaryStroke.id,
        sStart: Math.min(
          index === 0
            ? reusableAuxiliary?.sStart ?? auxiliaryStart
            : auxiliaryStart,
          auxiliaryStart
        ),
        sEnd: Math.max(
          index === 0
            ? reusableAuxiliary?.sEnd ?? auxiliaryEnd
            : auxiliaryEnd,
          auxiliaryEnd
        ),
        entryTransitionLength:
          index === 0 && reusableAuxiliary
            ? 0
            : auxiliaryDirection === 1
              ? 0
              : taperLength,
        exitTransitionLength:
          index === 0 && reusableAuxiliary
            ? 0
            : auxiliaryDirection === 1
              ? taperLength
              : 0,
        lane:
          index === 0 && reusableAuxiliary
            ? reusableAuxiliary.lane
            : {
                role: auxiliaryRoles[index]!,
                side: carriageway.laneSide,
                order: outsideShoulder.order + index,
                type: intent.kind,
                width: lane.width,
                access: [...RAMP_LANE_ACCESS],
              },
      },
    })),
    {
      type: "draw",
      stroke: {
        id: rampId,
        templateSpans: rampSpans,
        elevation: [
          {
            s: 0,
            a:
              intent.kind === "exit"
                ? rampContact.elevation
                : rampContact.elevation -
                  rampContact.grade * rampSolution.length,
            b: rampContact.grade,
            c: 0,
            d: 0,
          },
        ],
        superelevation: [{ s: 0, a: rampContact.roll, b: 0, c: 0, d: 0 }],
      },
      designAlignment: rampAlignment,
    },
    {
      type: "set-junction-template",
      junctionId: terminal.junction.id,
      template: junctionTemplate,
    },
    rampVerticalProfileCommand(
      intent.kind,
      rampId,
      rampSolution.length,
      rampContact,
      intent.rampPath?.freeEnd.elevation
    ),
  ]
}

function sharedEntryAlignment(
  rampId: string,
  contact: { x: number; y: number },
  travelHeading: number,
  rampRadius: number,
  deflection: number,
  limits: RoadTemplate["designLimits"]
): DesignAlignmentIntent {
  const reverseSolution = solveDesignAlignment({
    id: `${rampId}|reverse-construction`,
    start: { x: contact.x, y: contact.y, heading: travelHeading + Math.PI },
    elements: [
      { id: "terminal-tangent", kind: "line", length: TERMINAL_TANGENT_LENGTH },
      {
        id: "ramp-turn",
        kind: "turn",
        radius: rampRadius,
        deflection,
        transitionLength: 35,
      },
      { id: "ramp-tail", kind: "line", length: 90 },
    ],
    limits,
  })
  return editableRampAlignment({
    id: `${rampId}|alignment`,
    start: {
      x: reverseSolution.end.x,
      y: reverseSolution.end.y,
      heading: reverseSolution.end.heading + Math.PI,
    },
    elements: [
      { id: "ramp-tail", kind: "line", length: 90 },
      {
        id: "ramp-turn",
        kind: "turn",
        radius: rampRadius,
        deflection: -deflection,
        transitionLength: 35,
      },
      { id: "terminal-tangent", kind: "line", length: TERMINAL_TANGENT_LENGTH },
    ],
    limits,
  })
}

/** Turns the engineering seed into the same freely draggable cubic used by ordinary curved roads. */
function editableRampAlignment(
  seed: DesignAlignmentIntent
): DesignAlignmentIntent {
  const solved = solveDesignAlignment(seed)
  const handleLength = Math.max(30, Math.min(90, solved.length * 0.28))
  const endHandle = {
    x: solved.end.x - Math.cos(solved.end.heading) * handleLength,
    y: solved.end.y - Math.sin(solved.end.heading) * handleLength,
  }
  return {
    id: seed.id,
    start: structuredClone(seed.start),
    elements: [
      {
        id: "ramp-curve",
        kind: "cubic",
        control1: { x: handleLength, y: 0 },
        control2: alignmentLocalPoint(seed.start, endHandle),
        end: alignmentLocalPoint(seed.start, solved.end),
      },
    ],
  }
}

function authoredRampAlignment(
  rampId: string,
  kind: "entry" | "exit",
  path: NonNullable<MotorwayRampIntent["rampPath"]>,
  terminal: { x: number; y: number },
  travelHeading: number
): DesignAlignmentIntent {
  const start = kind === "exit" ? terminal : path.freeEnd
  const end = kind === "exit" ? path.freeEnd : terminal
  const directHeading = Math.atan2(end.y - start.y, end.x - start.x)
  const startHeading =
    kind === "exit"
      ? travelHeading
      : path.bend
        ? Math.atan2(path.bend.y - start.y, path.bend.x - start.x)
        : directHeading
  const directLength = Math.hypot(end.x - start.x, end.y - start.y)
  const handleLength = Math.max(5, Math.min(90, directLength * 0.3))
  const firstControl =
    kind === "entry" && path.bend
      ? path.bend
      : {
          x: start.x + Math.cos(startHeading) * handleLength,
          y: start.y + Math.sin(startHeading) * handleLength,
        }
  const secondControl =
    kind === "exit" && path.bend
      ? path.bend
      : kind === "entry"
        ? {
            x: terminal.x - Math.cos(travelHeading) * handleLength,
            y: terminal.y - Math.sin(travelHeading) * handleLength,
          }
        : {
            x: end.x - Math.cos(directHeading) * handleLength,
            y: end.y - Math.sin(directHeading) * handleLength,
          }
  const alignmentStart = { x: start.x, y: start.y, heading: startHeading }
  return {
    id: `${rampId}|alignment`,
    start: alignmentStart,
    elements: [
      {
        id: "ramp-curve",
        kind: "cubic",
        control1: alignmentLocalPoint(alignmentStart, firstControl),
        control2: alignmentLocalPoint(alignmentStart, secondControl),
        end: alignmentLocalPoint(alignmentStart, end),
      },
    ],
  }
}

function editableRampDesignLimits(
  template: RoadTemplate
): RoadTemplate["designLimits"] {
  return template.designLimits?.designSpeedKph === undefined
    ? undefined
    : { designSpeedKph: template.designLimits.designSpeedKph }
}

function alignmentLocalPoint(
  start: DesignAlignmentIntent["start"],
  point: { x: number; y: number }
): { x: number; y: number } {
  const dx = point.x - start.x
  const dy = point.y - start.y
  const cosine = Math.cos(start.heading)
  const sine = Math.sin(start.heading)
  return {
    x: dx * cosine + dy * sine,
    y: -dx * sine + dy * cosine,
  }
}

function rampVerticalProfileCommand(
  kind: "entry" | "exit",
  rampId: string,
  length: number,
  contact: RoadContactProfile,
  freeEndElevation?: number
): RoadCommand {
  const inheritedFreeEndElevation =
    kind === "exit"
      ? contact.elevation + contact.grade * length
      : contact.elevation - contact.grade * length
  const resolvedFreeEndElevation = freeEndElevation ?? inheritedFreeEndElevation
  const startElevation =
    kind === "exit" ? contact.elevation : resolvedFreeEndElevation
  const endElevation =
    kind === "exit" ? resolvedFreeEndElevation : contact.elevation
  const control = (
    label: string,
    s: number,
    elevation: number,
    locked = false
  ) => ({
    id: `${rampId}:vertical:${label}`,
    s,
    elevation,
    ...(locked ? { grade: contact.grade, locked: true } : {}),
  })
  return {
    type: "set-vertical-profile",
    binding: {
      strokeId: rampId,
      controls: [
        control("start", 0, startElevation, kind === "exit"),
        control("midpoint", length / 2, (startElevation + endElevation) / 2),
        control("end", length, endElevation, kind === "entry"),
      ],
    },
  }
}

interface MainlineShoulderTransitionOptions {
  kind: "entry" | "exit"
  carriageway: CarriagewayFrame
  firstStrokeId: string
  firstStrokeLength: number
  firstContactSpace?: number
  secondStrokeId: string
  secondStrokeLength: number
  secondContactSpace?: number
  baseTemplateId: string
  terminalTemplateId: string
}

/**
 * The non-auxiliary mainline shoulder must open from the ramp nose instead of
 * rendering at full width underneath the coincident ramp surface.
 */
function mainlineShoulderTransitionCommands(
  options: MainlineShoulderTransitionOptions
): RoadCommand[] {
  const contactAtStart =
    options.kind === "exit"
      ? options.carriageway.stationDirection === 1
      : options.carriageway.stationDirection === -1
  const strokeId = contactAtStart
    ? options.secondStrokeId
    : options.firstStrokeId
  const strokeLength = contactAtStart
    ? options.secondStrokeLength
    : options.firstStrokeLength
  const contactSpace = Math.min(
    strokeLength,
    contactAtStart
      ? (options.secondContactSpace ?? strokeLength)
      : (options.firstContactSpace ?? strokeLength)
  )
  if (contactAtStart && contactSpace < 1) {
    return [
      {
        type: "set-preset",
        strokeId,
        templateId: options.terminalTemplateId,
        s: 0,
      },
    ]
  }
  const holdLength = Math.min(TERMINAL_TANGENT_LENGTH, contactSpace * 0.2)
  const transitionLength = Math.min(
    MAINLINE_SHOULDER_TRANSITION_LENGTH,
    Math.max(0.1, contactSpace - holdLength - 0.1)
  )

  return contactAtStart
    ? [
        {
          type: "set-preset",
          strokeId,
          templateId: options.terminalTemplateId,
          s: 0,
        },
        {
          type: "set-preset",
          strokeId,
          templateId: options.baseTemplateId,
          s: holdLength,
          transitionLength,
        },
      ]
    : [
        {
          type: "set-preset",
          strokeId,
          templateId: options.terminalTemplateId,
          s: strokeLength - holdLength - transitionLength,
          transitionLength,
        },
      ]
}

/** Reuses the existing ramp-nose span when the other carriageway joins the same terminal. */
function sharedMainlineShoulderTransitionCommands(
  state: RoadEditorBridgeState,
  options: MainlineShoulderTransitionOptions
): RoadCommand[] {
  const contactAtStart =
    options.kind === "exit"
      ? options.carriageway.stationDirection === 1
      : options.carriageway.stationDirection === -1
  const strokeId = contactAtStart
    ? options.secondStrokeId
    : options.firstStrokeId
  const stroke = state.session.sourceDocument.strokes.find(
    ({ id }) => id === strokeId
  )
  if (!stroke) throw new Error(`Road ${strokeId} no longer exists`)

  if (contactAtStart) {
    const contactSpan = stroke.templateSpans.find(
      ({ s }) => Math.abs(s) <= 1e-7
    )
    if (contactSpan) {
      return [
        {
          type: "set-preset",
          strokeId,
          templateId: options.terminalTemplateId,
          s: 0,
        },
      ]
    }
  } else {
    const contactTransition = [...stroke.templateSpans]
      .filter(({ transitionLength }) => transitionLength !== undefined)
      .sort((left, right) => right.s - left.s)[0]
    if (contactTransition) {
      return [
        {
          type: "set-preset",
          strokeId,
          templateId: options.terminalTemplateId,
          s: contactTransition.s,
          transitionLength: contactTransition.transitionLength,
        },
      ]
    }
  }
  return mainlineShoulderTransitionCommands(options)
}

function templateContactSpace(
  stroke: RoadEditorBridgeState["session"]["sourceDocument"]["strokes"][number],
  station: number,
  contactPoint: "start" | "end"
): number {
  const length = referenceLineLength({ geometry: stroke.geometry })
  const spans = [...stroke.templateSpans].sort(
    (left, right) => left.s - right.s
  )
  if (contactPoint === "start") {
    const next = spans.find(({ s }) => s > station + 1e-7)
    return next ? next.s - station : length - station
  }
  const previous = [...spans].reverse().find(({ s }) => s < station - 1e-7)
  return previous ? station - previous.s : station
}

function narrowOutsideShoulderTemplate(
  template: RoadTemplate,
  id: string,
  outsideShoulderRole: string
): RoadTemplate {
  return {
    ...structuredClone(template),
    id,
    name: `${template.name ?? "Motorway"} ramp-nose cross-section`,
    lanes: template.lanes.map((lane) =>
      lane.role === outsideShoulderRole
        ? { ...lane, width: TERMINAL_INNER_SHOULDER_WIDTH }
        : lane
    ),
  }
}

interface TerminalGoreOptions {
  kind: "entry" | "exit"
  mainlineGeometry: GeometrySegment[]
  mainlineTerminalStation: number
  mainlineInnerWidth: number
  mainlineShoulderWidth: number
  mainlineOutwardSign: 1 | -1
  rampGeometry: GeometrySegment[]
  rampLength: number
  rampInnerOffset: number
  travelStationDirection: 1 | -1
}

function terminalGorePolygon(
  options: TerminalGoreOptions
): {
  surface: Array<{ x: number; y: number }>
  marking: Array<{ x: number; y: number }>
} {
  const direction =
    (options.kind === "exit" ? 1 : -1) * options.travelStationDirection
  const mainlineLength = referenceLineLength({
    geometry: options.mainlineGeometry,
  })
  const availableMainline =
    direction === 1
      ? mainlineLength - options.mainlineTerminalStation
      : options.mainlineTerminalStation
  const maximumDistance = Math.min(
    120,
    options.rampLength - 1,
    availableMainline - 1
  )
  const shoulderHoldLength = Math.min(
    TERMINAL_TANGENT_LENGTH,
    availableMainline * 0.2
  )
  const shoulderTransitionLength = Math.min(
    MAINLINE_SHOULDER_TRANSITION_LENGTH,
    Math.max(0.1, availableMainline - shoulderHoldLength - 0.1)
  )
  const samples = Array.from(
    {
      length: Math.max(
        1,
        Math.floor(
          (maximumDistance - TERMINAL_TANGENT_LENGTH)
            / GORE_BOUNDARY_SAMPLE_STEP
        ) + 1
      ),
    },
    (_, index) => {
      const distance =
        TERMINAL_TANGENT_LENGTH + index * GORE_BOUNDARY_SAMPLE_STEP
      const mainStation = options.mainlineTerminalStation + direction * distance
      const rampStation =
        options.kind === "exit" ? distance : options.rampLength - distance
      const mainPose = evaluateReferenceLine(
        { geometry: options.mainlineGeometry },
        mainStation
      )
      const main = offsetPoint(
        options.mainlineGeometry,
        mainStation,
        options.mainlineOutwardSign *
          (
            options.mainlineInnerWidth +
            terminalShoulderWidth(
              distance,
              shoulderHoldLength,
              shoulderTransitionLength,
              options.mainlineShoulderWidth
            )
          )
      )
      const ramp = offsetPoint(
        options.rampGeometry,
        rampStation,
        options.rampInnerOffset
      )
      const outward = {
        x: -Math.sin(mainPose.heading) * options.mainlineOutwardSign,
        y: Math.cos(mainPose.heading) * options.mainlineOutwardSign,
      }
      const separation =
        (ramp.x - main.x) * outward.x + (ramp.y - main.y) * outward.y
      return { distance, main, ramp, separation }
    }
  ).filter(({ separation }) => separation >= 0.2)
  if (samples.length < 2)
    throw new Error(
      "Ramp geometry does not open a physical gore outside the mainline pavement"
    )
  return {
    surface: terminalGoreRing(options.kind, samples, 0),
    marking: terminalGoreRing(
      options.kind,
      samples,
      GORE_MARKING_EDGE_INSET
    ),
  }
}

function terminalGoreRing(
  kind: "entry" | "exit",
  samples: Array<{
    main: { x: number; y: number }
    ramp: { x: number; y: number }
  }>,
  inset: number
): Array<{ x: number; y: number }> {
  const insetSamples = samples.map(({ main, ramp }) => {
    const dx = ramp.x - main.x
    const dy = ramp.y - main.y
    const length = Math.hypot(dx, dy)
    const scale = length > inset * 2 ? inset / length : 0
    return {
      main: { x: main.x + dx * scale, y: main.y + dy * scale },
      ramp: { x: ramp.x - dx * scale, y: ramp.y - dy * scale },
    }
  })
  return kind === "exit"
    ? [
        ...insetSamples.map(({ main }) => main),
        ...[...insetSamples].reverse().map(({ ramp }) => ramp),
      ]
    : [
        ...[...insetSamples].reverse().map(({ main }) => main),
        ...insetSamples.map(({ ramp }) => ramp),
      ]
}

function terminalShoulderWidth(
  distance: number,
  holdLength: number,
  transitionLength: number,
  fullWidth: number
): number {
  const progress = Math.max(
    0,
    Math.min(1, (distance - holdLength) / transitionLength)
  )
  return (
    TERMINAL_INNER_SHOULDER_WIDTH +
    (fullWidth - TERMINAL_INNER_SHOULDER_WIDTH) * progress
  )
}

interface CarriagewayFrame {
  name: "forward" | "opposite"
  laneSide: "right" | "left"
  stationDirection: 1 | -1
  headingOffset: number
  referenceOutwardSign: 1 | -1
}

function carriagewayFrame(
  selection: MotorwayRampExitIntent["carriageway"]
): CarriagewayFrame {
  return selection === "opposite"
    ? {
        name: "opposite",
        laneSide: "left",
        stationDirection: -1,
        headingOffset: Math.PI,
        referenceOutwardSign: 1,
      }
    : {
        name: "forward",
        laneSide: "right",
        stationDirection: 1,
        headingOffset: 0,
        referenceOutwardSign: -1,
      }
}

function assertTerminalSpace(
  kind: "entry" | "exit",
  station: number,
  roadLength: number,
  auxiliaryLength: number,
  taperLength: number,
  carriageway: CarriagewayFrame
): void {
  const auxiliaryDirection =
    kind === "exit"
      ? -carriageway.stationDirection
      : carriageway.stationDirection
  const taperFollowsSpan =
    kind === "exit"
      ? carriageway.stationDirection === -1
      : carriageway.stationDirection === 1
  const requiredLength = auxiliaryLength + (taperFollowsSpan ? taperLength : 0)
  const auxiliaryEnd = station + auxiliaryDirection * requiredLength
  const minimum = Math.min(station, auxiliaryEnd)
  const maximum = Math.max(station, auxiliaryEnd)
  if (minimum <= 5 || maximum >= roadLength - 5) {
    throw new Error(
      `Ramp terminal station must leave 5 m beyond its ${auxiliaryLength} m auxiliary span${taperFollowsSpan ? ` and ${taperLength} m trailing taper` : ""} on the ${carriageway.name} carriageway`
    )
  }
}

function exitAuxiliarySpan(
  firstStrokeId: string,
  secondStrokeId: string,
  terminalStation: number,
  auxiliaryLength: number,
  taperLength: number,
  carriageway: CarriagewayFrame
) {
  return carriageway.stationDirection === 1
    ? {
        strokeId: firstStrokeId,
        sStart: terminalStation - auxiliaryLength,
        sEnd: terminalStation,
        entryTransitionLength: taperLength,
        exitTransitionLength: 0,
      }
    : {
        strokeId: secondStrokeId,
        sStart: 0,
        sEnd: auxiliaryLength,
        entryTransitionLength: 0,
        exitTransitionLength: taperLength,
      }
}

function entryAuxiliarySpan(
  firstStrokeId: string,
  secondStrokeId: string,
  terminalStation: number,
  auxiliaryLength: number,
  taperLength: number,
  carriageway: CarriagewayFrame
) {
  return carriageway.stationDirection === 1
    ? {
        strokeId: secondStrokeId,
        sStart: 0,
        sEnd: auxiliaryLength,
        entryTransitionLength: 0,
        exitTransitionLength: taperLength,
      }
    : {
        strokeId: firstStrokeId,
        sStart: terminalStation - auxiliaryLength,
        sEnd: terminalStation,
        entryTransitionLength: taperLength,
        exitTransitionLength: 0,
      }
}

type LaneAddOperation = Extract<
  RoadEditorBridgeState["session"]["stationOperations"][number],
  { kind: "lane-add" }
>

function splitOppositeAuxiliaryCorridor(
  state: RoadEditorBridgeState,
  strokeId: string,
  downstreamId: string,
  splitStation: number,
  rampLaneSide: "left" | "right",
  terminalId: string
): {
  removeCommands: RoadCommand[]
  restoreOperationCommands: RoadCommand[]
  restoreWeavingCommands: RoadCommand[]
  laneRoleMappings: Array<{
    upstreamRole: string
    downstreamRole: string
    travelDirection: "with-reference" | "against-reference"
  }>
} {
  const operations = state.session.stationOperations.filter(
    (operation): operation is LaneAddOperation =>
      operation.kind === "lane-add" &&
      operation.strokeId === strokeId &&
      operation.lane.side !== rampLaneSide &&
      operation.sStart < splitStation - 1e-7 &&
      operation.sEnd > splitStation + 1e-7
  )
  const roles = new Set(operations.map(({ lane }) => lane.role))
  const weavingSections = (
    state.session.sourceDocument.weavingSections ?? []
  ).filter(
    (weaving) =>
      weaving.roadId === strokeId &&
      roles.has(weaving.weavingLaneRole) &&
      weaving.sStart < splitStation - 1e-7 &&
      weaving.sEnd > splitStation + 1e-7
  )

  const removeCommands: RoadCommand[] = [
    ...weavingSections.map(
      ({ id }) =>
        ({
          type: "delete",
          sourceId: id,
          sourceKind: "weaving-section",
        }) satisfies RoadCommand
    ),
  ]
  const restoreOperationCommands: RoadCommand[] = []
  const restoreWeavingCommands: RoadCommand[] = weavingSections.flatMap(
    (weaving) => {
      const continuationManeuverId = `${terminalId}-${weaving.weavingLaneRole}`
      return [
        {
          type: "add-weaving-section",
          weavingSection: {
            ...structuredClone(weaving),
            id: availableId(state, `${weaving.id}|upstream`),
            name: `${weaving.name} (upstream)`,
            sEnd: splitStation,
            exitJunctionId: terminalId,
            exitManeuverId: continuationManeuverId,
          },
        },
        {
          type: "add-weaving-section",
          weavingSection: {
            ...structuredClone(weaving),
            id: availableId(state, `${weaving.id}|downstream`),
            name: `${weaving.name} (downstream)`,
            roadId: downstreamId,
            sStart: 0,
            sEnd: weaving.sEnd - splitStation,
            entryJunctionId: terminalId,
            entryManeuverId: continuationManeuverId,
          },
        },
      ]
    }
  )

  return {
    removeCommands,
    restoreOperationCommands,
    restoreWeavingCommands,
    laneRoleMappings: operations.map(({ lane }) => ({
      upstreamRole: lane.role,
      downstreamRole: lane.role,
      travelDirection: laneTravelDirection(lane),
    })),
  }
}

function reusableComplementaryAuxiliaryLane(
  state: RoadEditorBridgeState,
  strokeId: string,
  laneSide: "left" | "right",
  kind: "entry" | "exit",
  sStart: number,
  sEnd: number
): LaneAddOperation | undefined {
  const complementaryType = kind === "entry" ? "exit" : "entry"
  return state.session.stationOperations.find(
    (operation): operation is LaneAddOperation =>
      operation.kind === "lane-add" &&
      operation.strokeId === strokeId &&
      operation.lane.side === laneSide &&
      operation.lane.type === complementaryType &&
      operation.sStart < sEnd - 1e-7 &&
      operation.sEnd > sStart + 1e-7
  )
}

function reusableEntryLaneAtExit(
  state: RoadEditorBridgeState,
  strokeId: string,
  carriageway: CarriagewayFrame,
  exitStation: number,
  exitAuxiliaryLength: number
):
  | {
      operation: LaneAddOperation
      junctionId: string
      maneuverId: string
    }
  | undefined {
  const auxiliaryEnd =
    exitStation - carriageway.stationDirection * exitAuxiliaryLength
  const exitSpanStart = Math.min(exitStation, auxiliaryEnd)
  const exitSpanEnd = Math.max(exitStation, auxiliaryEnd)
  for (const operation of state.session.stationOperations) {
    if (
      operation.kind !== "lane-add" ||
      operation.strokeId !== strokeId ||
      operation.lane.side !== carriageway.laneSide ||
      operation.lane.type !== "entry" ||
      operation.sStart >= exitSpanEnd - 1e-7 ||
      operation.sEnd <= exitSpanStart + 1e-7
    )
      continue
    for (const junction of state.session.sourceDocument.junctions) {
      const maneuver = junction.maneuvers.find(
        (candidate) =>
          candidate.toRoadId === strokeId &&
          candidate.toLaneRole === operation.lane.role
      )
      if (maneuver)
        return { operation, junctionId: junction.id, maneuverId: maneuver.id }
    }
  }
  return undefined
}

function sharedEntryExitSpan(
  entry: LaneAddOperation,
  firstStrokeId: string,
  secondStrokeId: string,
  exitStation: number,
  carriageway: CarriagewayFrame
) {
  return carriageway.stationDirection === 1
    ? {
        strokeId: firstStrokeId,
        sStart: entry.sStart,
        sEnd: exitStation,
        entryTransitionLength: 0,
        exitTransitionLength: 0,
      }
    : {
        strokeId: secondStrokeId,
        sStart: 0,
        sEnd: entry.sEnd - exitStation,
        entryTransitionLength: 0,
        exitTransitionLength: 0,
      }
}

function adjacentThroughLaneRole(
  template: RoadTemplate,
  auxiliaryRole: string,
  laneSide: "left" | "right"
): string {
  const through = template.lanes
    .filter(
      (lane) =>
        lane.side === laneSide &&
        lane.role !== auxiliaryRole &&
        isTrafficLane(lane.type)
    )
    .sort((left, right) => right.order - left.order)[0]
  if (!through)
    throw new Error("A weaving section requires an adjacent through lane")
  return through.role
}

function offsetPoint(
  geometry: GeometrySegment[],
  station: number,
  offset: number
): { x: number; y: number } {
  const pose = evaluateReferenceLine({ geometry }, station)
  return {
    x: pose.x - Math.sin(pose.heading) * offset,
    y: pose.y + Math.cos(pose.heading) * offset,
  }
}

function templateAtStation(
  state: RoadEditorBridgeState,
  strokeId: string,
  station: number
): RoadTemplate {
  const stroke = state.session.sourceDocument.strokes.find(
    ({ id }) => id === strokeId
  )!
  const span = [...stroke.templateSpans]
    .sort((a, b) => a.s - b.s)
    .filter(({ s }) => s <= station + 1e-7)
    .at(-1)
  const template = state.session.sourceDocument.templates.find(
    ({ id }) => id === span?.templateId
  )
  if (!template)
    throw new Error(`Road ${strokeId} has no template at s=${station}`)
  return template
}

function motorwayRampPreset(
  state: RoadEditorBridgeState,
  rampPresetId = "de-ramp-one-lane"
) {
  const preset = state.session.presetCatalogue.find(
    ({ id }) => id === rampPresetId
  )
  if (!preset) throw new Error(`Ramp road preset ${rampPresetId} is unavailable`)
  if (preset.family !== "ramp")
    throw new Error(`Road preset ${rampPresetId} is not a ramp`)
  return preset
}

/** Keeps downstream structure ownership intact when the ramp terminal splits its host road. */
function splitRoadStructureCommands(
  state: RoadEditorBridgeState,
  firstStrokeId: string,
  secondStrokeId: string,
  splitStation: number
): RoadCommand[] {
  return (state.session.sourceDocument.roadStructures ?? []).flatMap(
    (structure) => {
      if (
        structure.roadId !== firstStrokeId ||
        structure.sEnd <= splitStation + 1e-7
      )
        return []
      if (structure.sStart < splitStation - 1e-7) {
        throw new Error(
          `Move the ramp terminal outside ${structure.kind} ${structure.id}'s station range`
        )
      }
      return [
        {
          type: "delete" as const,
          sourceId: structure.id,
          sourceKind: "road-structure" as const,
        },
        {
          type: "add-road-structure" as const,
          structure: {
            ...structuredClone(structure),
            roadId: secondStrokeId,
            sStart: structure.sStart - splitStation,
            sEnd: structure.sEnd - splitStation,
          },
        },
      ]
    }
  )
}

function availableId(state: RoadEditorBridgeState, base: string): string {
  const ids = new Set(state.session.sourceDocument.strokes.map(({ id }) => id))
  if (!ids.has(base) && !ids.has(`${base}|ramp`)) return base
  let suffix = 2
  while (ids.has(`${base}-${suffix}|ramp`)) suffix += 1
  return `${base}-${suffix}`
}

function laneTravelDirection(
  lane: RoadTemplate["lanes"][number]
): "with-reference" | "against-reference" {
  const standardWithReference = lane.side === "right"
  const reversed = lane.direction === "reversed"
  return standardWithReference !== reversed
    ? "with-reference"
    : "against-reference"
}

function isTrafficLane(type: string): boolean {
  return ["driving", "entry", "exit", "on-ramp", "off-ramp", "bus"].includes(
    type
  )
}

function rampContactProfile(
  mainlineContact: RoadContactProfile,
  elevation: number,
  carriageway: CarriagewayFrame
): RoadContactProfile {
  return {
    elevation,
    grade: mainlineContact.grade * carriageway.stationDirection,
    roll: mainlineContact.roll * carriageway.stationDirection,
  }
}

function rampReferenceContactPoint(
  pose: { x: number; y: number; heading: number },
  mainlineContact: RoadContactProfile,
  rampReferenceOffset: number,
  carriageway: CarriagewayFrame
) {
  const mainlineLateralOffset =
    -carriageway.stationDirection * rampReferenceOffset
  return roadSurfacePointAtOffset(pose, mainlineContact, mainlineLateralOffset)
}
