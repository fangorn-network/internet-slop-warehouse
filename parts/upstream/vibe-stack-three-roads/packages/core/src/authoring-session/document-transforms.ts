import type { GeometrySegment } from "../model.ts"
import type {
  JunctionIntent,
  RoadAuthoringDocument,
  RoadStrokeEndpointLink,
  RoadStroke,
  RoadTemplateSpan,
} from "../authoring-document/document.ts"
import type { RoadSourceKind } from "./session-types.ts"
import {
  addRoadStroke,
  addRoadTemplateSpan,
} from "../authoring-document/document-commands.ts"
import { normalizeAngle } from "../geometry/math.ts"
import {
  evaluateReferenceLine,
  referenceLineLength,
} from "../geometry/reference-line.ts"
import { removeRoadStreetscape } from "../streetscape/streetscape-road-transforms.ts"

const JOIN_CONTACT_TOLERANCE = 1e-6
// Keep authoring acceptance in sync with exact-network direct contact validation.
const DIRECT_CONTACT_POSITION_TOLERANCE = 0.02
const DIRECT_CONTACT_HEADING_TOLERANCE = 0.01
const DIRECT_CONTACT_CURVATURE_TOLERANCE = 0.005

export function drawRoad(
  document: RoadAuthoringDocument,
  stroke: RoadStroke
): RoadAuthoringDocument {
  if (stroke.geometry.length === 0)
    throw new Error("Draw command requires road geometry")
  return addRoadStroke(document, stroke)
}

export function extendRoad(
  document: RoadAuthoringDocument,
  strokeId: string,
  extension: GeometrySegment[]
): RoadAuthoringDocument {
  if (extension.length === 0)
    throw new Error("Extend command requires road geometry")
  return updateStroke(document, strokeId, (stroke) => {
    const offset = referenceLineLength({ geometry: stroke.geometry })
    const geometry = extension.map((segment) => ({
      ...structuredClone(segment),
      s: segment.s + offset,
    }))
    assertContact(stroke.geometry, geometry, strokeId, "extension")
    return { ...stroke, geometry: [...stroke.geometry, ...geometry] }
  })
}

export function moveRoad(
  document: RoadAuthoringDocument,
  strokeId: string,
  delta: { x: number; y: number }
): RoadAuthoringDocument {
  if (!Number.isFinite(delta.x) || !Number.isFinite(delta.y))
    throw new Error("Move delta must be finite")
  return updateStroke(document, strokeId, (stroke) => ({
    ...stroke,
    geometry: stroke.geometry.map((segment) => ({
      ...segment,
      x: segment.x + delta.x,
      y: segment.y + delta.y,
    })),
  }))
}

export function connectRoads(
  document: RoadAuthoringDocument,
  firstStrokeId: string,
  firstContactPoint: "start" | "end",
  secondStrokeId: string,
  secondContactPoint: "start" | "end",
  requiredContinuity: "g1" | "g2" = "g1",
  replaceExisting = false,
): RoadAuthoringDocument {
  if (firstStrokeId === secondStrokeId)
    throw new Error("Connect command requires two different roads")
  const first = requireStroke(document, firstStrokeId)
  const second = requireStroke(document, secondStrokeId)
  assertEndpointContact(
    first,
    firstContactPoint,
    second,
    secondContactPoint,
    requiredContinuity
  )
  const firstLink: RoadStrokeEndpointLink = {
    roadId: secondStrokeId,
    contactPoint: secondContactPoint,
    requiredContinuity,
  }
  const secondLink: RoadStrokeEndpointLink = {
    roadId: firstStrokeId,
    contactPoint: firstContactPoint,
    requiredContinuity,
  }
  const reconnectableDocument = replaceExisting
    ? clearEndpointConnections(
        clearEndpointConnections(document, firstStrokeId, firstContactPoint),
        secondStrokeId,
        secondContactPoint,
      )
    : document
  return {
    ...reconnectableDocument,
    strokes: reconnectableDocument.strokes.map((stroke) => {
      if (stroke.id === firstStrokeId)
        return setEndpointLink(stroke, firstContactPoint, firstLink)
      if (stroke.id === secondStrokeId)
        return setEndpointLink(stroke, secondContactPoint, secondLink)
      return stroke
    }),
  }
}

function clearEndpointConnections(
  document: RoadAuthoringDocument,
  roadId: string,
  contactPoint: "start" | "end",
): RoadAuthoringDocument {
  const endpointKey = contactPoint === "start" ? "predecessor" : "successor"
  return {
    ...document,
    strokes: document.strokes.map((stroke) => {
      const predecessor = stroke.id === roadId && endpointKey === "predecessor"
        ? undefined
        : stroke.links?.predecessor?.roadId === roadId
            && stroke.links.predecessor.contactPoint === contactPoint
          ? undefined
          : stroke.links?.predecessor
      const successor = stroke.id === roadId && endpointKey === "successor"
        ? undefined
        : stroke.links?.successor?.roadId === roadId
            && stroke.links.successor.contactPoint === contactPoint
          ? undefined
          : stroke.links?.successor
      return predecessor || successor
        ? { ...stroke, links: { predecessor, successor } }
        : { ...stroke, links: undefined }
    }),
  }
}

export function setRoadPreset(
  document: RoadAuthoringDocument,
  strokeId: string,
  templateId: string,
  s = 0,
  transitionLength?: number
): RoadAuthoringDocument {
  if (!document.templates.some((template) => template.id === templateId)) {
    throw new Error(`Document has no template ${templateId}`)
  }
  const span: RoadTemplateSpan = { templateId, s, transitionLength }
  const stroke = requireStroke(document, strokeId)
  const existing = stroke.templateSpans.find((candidate) => candidate.s === s)
  if (!existing) return addRoadTemplateSpan(document, strokeId, span)
  return updateStroke(document, strokeId, (candidate) => ({
    ...candidate,
    templateSpans: candidate.templateSpans
      .map((candidateSpan) =>
        candidateSpan.s === s ? structuredClone(span) : candidateSpan
      )
      .sort((left, right) => left.s - right.s),
  }))
}

export function joinRoads(
  document: RoadAuthoringDocument,
  firstStrokeId: string,
  secondStrokeId: string,
  joinedStrokeId = firstStrokeId
): RoadAuthoringDocument {
  if (firstStrokeId === secondStrokeId)
    throw new Error("Join command requires two different roads")
  if (
    joinedStrokeId !== firstStrokeId &&
    joinedStrokeId !== secondStrokeId &&
    document.strokes.some(({ id }) => id === joinedStrokeId)
  ) {
    throw new Error(`Document already has stroke ${joinedStrokeId}`)
  }
  const first = requireStroke(document, firstStrokeId)
  const second = requireStroke(document, secondStrokeId)
  assertContact(first.geometry, second.geometry, firstStrokeId, secondStrokeId)
  const offset = referenceLineLength({ geometry: first.geometry })
  const secondLength = referenceLineLength({ geometry: second.geometry })
  const merged: RoadStroke = {
    ...structuredClone(first),
    id: joinedStrokeId,
    geometry: [
      ...structuredClone(first.geometry),
      ...second.geometry.map((segment) => ({
        ...structuredClone(segment),
        s: segment.s + offset,
      })),
    ],
    templateSpans: mergeSpans(
      first.templateSpans,
      second.templateSpans,
      offset
    ),
    elevation: mergeProfiles(first.elevation, second.elevation, offset),
    superelevation: mergeProfiles(
      first.superelevation,
      second.superelevation,
      offset
    ),
    links: {
      predecessor: structuredClone(first.links?.predecessor),
      successor: structuredClone(second.links?.successor),
    },
  }
  const withoutSources = {
    ...document,
    strokes: document.strokes.filter(
      ({ id }) => id !== firstStrokeId && id !== secondStrokeId
    ),
  }
  const next = rewriteJoinedRoadReferences(
    withoutSources,
    firstStrokeId,
    secondStrokeId,
    joinedStrokeId,
    offset,
    secondLength,
  )
  return { ...next, strokes: [...next.strokes, merged] }
}

export function deleteSource(
  document: RoadAuthoringDocument,
  sourceId: string,
  sourceKind?: RoadSourceKind
): RoadAuthoringDocument {
  if (
    (!sourceKind || sourceKind === "stroke") &&
    document.strokes.some(({ id }) => id === sourceId)
  ) {
    return deleteStroke(document, sourceId)
  }
  if (
    (!sourceKind || sourceKind === "template") &&
    document.templates.some(({ id }) => id === sourceId)
  ) {
    if (
      document.strokes.some((stroke) =>
        stroke.templateSpans.some(({ templateId }) => templateId === sourceId)
      )
    ) {
      throw new Error(`Cannot delete template ${sourceId} while roads use it`)
    }
    return {
      ...document,
      templates: document.templates.filter(({ id }) => id !== sourceId),
    }
  }
  if (
    (!sourceKind || sourceKind === "junction") &&
    document.junctions.some(({ id }) => id === sourceId)
  ) {
    return {
      ...document,
      junctions: document.junctions.filter(({ id }) => id !== sourceId),
      junctionGroups: document.junctionGroups
        ?.map((group) => ({
          ...group,
          junctionIds: group.junctionIds.filter((id) => id !== sourceId),
        }))
        .filter((group) => group.junctionIds.length > 0),
      weavingSections: document.weavingSections?.filter(
        (section) =>
          section.entryJunctionId !== sourceId &&
          section.exitJunctionId !== sourceId
      ),
    }
  }
  const collection =
    collectionForKind(sourceKind) ??
    auxiliaryCollectionContaining(document, sourceId)
  if (
    collection &&
    (document[collection] ?? []).some(({ id }) => id === sourceId)
  ) {
    return {
      ...document,
      [collection]: (document[collection] ?? []).filter(
        ({ id }) => id !== sourceId
      ),
    }
  }
  throw new Error(`Document has no deletable source ${sourceId}`)
}

function auxiliaryCollectionContaining(
  document: RoadAuthoringDocument,
  sourceId: string
): ReturnType<typeof collectionForKind> {
  const kinds: RoadSourceKind[] = [
    "junction-group",
    "grade-separation",
    "road-structure",
    "roadside-feature",
    "weaving-section",
    "marking",
    "object",
    "regulation",
    "traffic-management-plan",
    "ordinary-node-intent",
  ]
  return kinds
    .map(collectionForKind)
    .find(
      (collection) =>
        collection &&
        (document[collection] ?? []).some(({ id }) => id === sourceId)
    )
}

function collectionForKind(
  kind: RoadSourceKind | undefined
):
  | Exclude<
      keyof RoadAuthoringDocument,
      "id" | "name" | "templates" | "strokes" | "junctions" | "streetscape"
    >
  | undefined {
  if (kind === "junction-group") return "junctionGroups"
  if (kind === "grade-separation") return "gradeSeparations"
  if (kind === "road-structure") return "roadStructures"
  if (kind === "roadside-feature") return "roadsideFeatures"
  if (kind === "weaving-section") return "weavingSections"
  if (kind === "marking") return "markings"
  if (kind === "object") return "objects"
  if (kind === "regulation") return "regulations"
  if (kind === "traffic-management-plan") return "trafficManagementPlans"
  if (kind === "ordinary-node-intent") return "ordinaryNodeIntents"
  return undefined
}

export function replaceJunction(
  document: RoadAuthoringDocument,
  junctionId: string,
  template: Omit<JunctionIntent, "id">
): RoadAuthoringDocument {
  const index = document.junctions.findIndex(({ id }) => id === junctionId)
  const junction = { ...structuredClone(template), id: junctionId }
  if (index < 0)
    return { ...document, junctions: [...document.junctions, junction] }
  return {
    ...document,
    junctions: document.junctions.map((candidate) =>
      candidate.id === junctionId ? junction : candidate
    ),
  }
}

function deleteStroke(
  document: RoadAuthoringDocument,
  strokeId: string
): RoadAuthoringDocument {
  const junctions = document.junctions
    .map((junction) => cleanJunctionRoad(junction, strokeId))
    .filter((junction) => junction.ports.length > 0)
  const junctionIds = new Set(junctions.map(({ id }) => id))
  return removeRoadStreetscape({
    ...document,
    strokes: document.strokes
      .filter(({ id }) => id !== strokeId)
      .map((stroke) => ({
        ...stroke,
        links: cleanLinks(stroke, strokeId),
      })),
    junctions,
    junctionGroups: document.junctionGroups
      ?.map((group) => ({
        ...group,
        junctionIds: group.junctionIds.filter((id) => junctionIds.has(id)),
      }))
      .filter((group) => group.junctionIds.length > 0),
    gradeSeparations: document.gradeSeparations?.filter(
      (value) =>
        value.upperRoad.roadId !== strokeId &&
        value.lowerRoad.roadId !== strokeId
    ),
    roadStructures: document.roadStructures?.filter(
      ({ roadId }) => roadId !== strokeId
    ),
    roadsideFeatures: document.roadsideFeatures?.filter(
      ({ roadId }) => roadId !== strokeId
    ),
    roadSurfaceElevations: document.roadSurfaceElevations?.filter(
      ({ roadId }) => roadId !== strokeId
    ),
    weavingSections: document.weavingSections?.filter(
      ({ roadId }) => roadId !== strokeId
    ),
    markings: document.markings?.filter(({ roadId }) => roadId !== strokeId),
    objects: document.objects?.filter(({ roadId }) => roadId !== strokeId),
    regulations: document.regulations?.filter(
      ({ roadId }) => roadId !== strokeId
    ),
    trafficManagementPlans: document.trafficManagementPlans?.map((plan) => ({
      ...plan,
      phases: plan.phases.map((phase) => ({
        ...phase,
        laneOperations: phase.laneOperations.filter(
          ({ roadId }) => roadId !== strokeId
        ),
        regulations: phase.regulations?.filter(
          ({ roadId }) => roadId !== strokeId
        ),
      })),
    })),
  }, strokeId)
}

function cleanJunctionRoad(
  junction: JunctionIntent,
  roadId: string
): JunctionIntent {
  const maneuvers = junction.maneuvers.filter(
    (value) => value.fromRoadId !== roadId && value.toRoadId !== roadId
  )
  const maneuverIds = new Set(maneuvers.map(({ id }) => id))
  return {
    ...junction,
    ports: junction.ports.filter((value) => value.roadId !== roadId),
    maneuvers,
    connectorCorridors: junction.connectorCorridors
      ?.map((value) => ({
        ...value,
        maneuverIds: value.maneuverIds.filter((id) => maneuverIds.has(id)),
      }))
      .filter((value) => value.maneuverIds.length > 0),
    laneContinuations: junction.laneContinuations?.filter(
      (value) => value.fromRoadId !== roadId && value.toRoadId !== roadId
    ),
    trafficStreams: junction.trafficStreams?.filter(
      (value) => value.roadId !== roadId
    ),
    priorityRoadIds: junction.priorityRoadIds?.filter((id) => id !== roadId),
    movementInteractions: junction.movementInteractions?.filter((value) =>
      value.maneuverIds.every((id) => maneuverIds.has(id))
    ),
  }
}

function cleanLinks(
  stroke: RoadStroke,
  removedRoadId: string
): RoadStroke["links"] {
  const predecessor =
    stroke.links?.predecessor?.roadId === removedRoadId
      ? undefined
      : stroke.links?.predecessor
  const successor =
    stroke.links?.successor?.roadId === removedRoadId
      ? undefined
      : stroke.links?.successor
  return predecessor || successor ? { predecessor, successor } : undefined
}

function rewriteJoinedRoadReferences(
  document: RoadAuthoringDocument,
  firstId: string,
  secondId: string,
  joinedId: string,
  secondOffset: number,
  secondLength: number,
): RoadAuthoringDocument {
  const copy = structuredClone(document) as RoadAuthoringDocument
  shiftJoinedStreetscapePhases(copy, firstId, secondId, secondOffset, secondLength)
  shiftSecondRoadStations(copy, secondId, secondOffset)
  rewriteIds(copy, new Set([firstId, secondId]), joinedId)
  return copy
}

function shiftJoinedStreetscapePhases(
  document: RoadAuthoringDocument,
  firstId: string,
  secondId: string,
  secondOffset: number,
  secondLength: number,
): void {
  for (const track of document.streetscape?.tracks ?? []) {
    if (track.phaseOrigin === "corridor") continue
    if (track.roadId === secondId && track.phaseOrigin !== "road-end") {
      track.phase = (track.phase ?? 0) + secondOffset
    }
    if (track.roadId === firstId && track.phaseOrigin === "road-end") {
      track.phase = (track.phase ?? 0) + secondLength
    }
  }
}

function rewriteIds(
  value: unknown,
  oldIds: ReadonlySet<string>,
  nextId: string,
  key?: string
): void {
  if (!value || typeof value !== "object") return
  if (Array.isArray(value)) {
    for (const child of value) rewriteIds(child, oldIds, nextId, key)
    return
  }
  for (const [childKey, child] of Object.entries(value)) {
    if (
      typeof child === "string" &&
      childKey.endsWith("Id") &&
      oldIds.has(child)
    ) {
      ;(value as Record<string, unknown>)[childKey] = nextId
    } else if (Array.isArray(child) && childKey.endsWith("Ids")) {
      ;(value as Record<string, unknown>)[childKey] = child.map((id) =>
        oldIds.has(id) ? nextId : id
      )
    } else {
      rewriteIds(child, oldIds, nextId, childKey)
    }
  }
}

function shiftSecondRoadStations(
  document: RoadAuthoringDocument,
  originalSecondId: string,
  offset: number
): void {
  const shift = (
    values:
      | Array<{ roadId: string; s?: number; sStart?: number; sEnd?: number }>
      | undefined
  ) => {
    for (const value of values ?? []) {
      if (value.roadId !== originalSecondId) continue
      if (value.s !== undefined) value.s += offset
      if (value.sStart !== undefined) value.sStart += offset
      if (value.sEnd !== undefined) value.sEnd += offset
    }
  }
  shift(document.markings)
  shift(document.objects)
  shift(document.roadStructures)
  shift(document.roadsideFeatures)
  shift(document.weavingSections)
  shift(document.regulations)
  shift(document.streetscape?.tracks)
  for (const junction of document.junctions) shift(junction.ports)
  for (const separation of document.gradeSeparations ?? []) {
    if (separation.upperRoad.roadId === originalSecondId) {
      separation.upperRoad.s += offset
      separation.deckExtent.sStart += offset
      separation.deckExtent.sEnd += offset
    }
    if (separation.lowerRoad.roadId === originalSecondId)
      separation.lowerRoad.s += offset
  }
  for (const plan of document.trafficManagementPlans ?? []) {
    for (const phase of plan.phases) {
      shift(phase.laneOperations)
      shift(phase.regulations)
    }
  }
}

function mergeSpans(
  first: RoadTemplateSpan[],
  second: RoadTemplateSpan[],
  offset: number
): RoadTemplateSpan[] {
  const shifted = second.map((span) => ({
    ...structuredClone(span),
    s: span.s + offset,
  }))
  if (
    shifted[0]?.s === offset &&
    first.at(-1)?.templateId === shifted[0].templateId &&
    !shifted[0].transitionLength
  )
    shifted.shift()
  return [...structuredClone(first), ...shifted]
}

function mergeProfiles<T extends { s: number }>(
  first: T[] | undefined,
  second: T[] | undefined,
  offset: number
): T[] | undefined {
  if (!first && !second) return undefined
  return [
    ...structuredClone(first ?? []),
    ...(second ?? []).map((record) => ({
      ...structuredClone(record),
      s: record.s + offset,
    })),
  ]
}

function assertContact(
  first: GeometrySegment[],
  second: GeometrySegment[],
  firstId: string,
  secondId: string
): void {
  const firstEnd = evaluateReferenceLine(
    { geometry: first },
    referenceLineLength({ geometry: first })
  )
  const secondStart = evaluateReferenceLine({ geometry: second }, 0)
  if (
    Math.hypot(firstEnd.x - secondStart.x, firstEnd.y - secondStart.y) >
    JOIN_CONTACT_TOLERANCE
  ) {
    throw new Error(`Road ${firstId} does not meet ${secondId}`)
  }
  if (
    Math.abs(normalizeAngle(firstEnd.heading - secondStart.heading)) >
    JOIN_CONTACT_TOLERANCE
  ) {
    throw new Error(
      `Road ${firstId} is not heading-continuous with ${secondId}`
    )
  }
}

function assertEndpointContact(
  first: RoadStroke,
  firstContactPoint: "start" | "end",
  second: RoadStroke,
  secondContactPoint: "start" | "end",
  requiredContinuity: "g1" | "g2"
): void {
  const firstPose = endpointPose(first, firstContactPoint)
  const secondPose = endpointPose(second, secondContactPoint)
  if (Math.hypot(firstPose.x - secondPose.x, firstPose.y - secondPose.y) > DIRECT_CONTACT_POSITION_TOLERANCE)
    throw new Error(`Road ${first.id} does not meet ${second.id}`)
  const headingGap = Math.abs(
    normalizeAngle(firstPose.heading - secondPose.heading)
  )
  const parallelGap = Math.min(headingGap, Math.abs(Math.PI - headingGap))
  if (parallelGap > DIRECT_CONTACT_HEADING_TOLERANCE)
    throw new Error(`Road ${first.id} is not tangent-continuous with ${second.id}`)
  if (
    requiredContinuity === "g2" &&
    Math.abs(Math.abs(firstPose.curvature) - Math.abs(secondPose.curvature)) >
      DIRECT_CONTACT_CURVATURE_TOLERANCE
  ) {
    throw new Error(`Road ${first.id} is not curvature-continuous with ${second.id}`)
  }
}

function endpointPose(
  stroke: RoadStroke,
  contactPoint: "start" | "end"
) {
  const length = referenceLineLength({ geometry: stroke.geometry })
  return evaluateReferenceLine(
    { geometry: stroke.geometry },
    contactPoint === "start" ? 0 : length
  )
}

function setEndpointLink(
  stroke: RoadStroke,
  contactPoint: "start" | "end",
  link: RoadStrokeEndpointLink
): RoadStroke {
  const key = contactPoint === "start" ? "predecessor" : "successor"
  const existing = stroke.links?.[key]
  if (
    existing &&
    (existing.roadId !== link.roadId ||
      existing.contactPoint !== link.contactPoint)
  ) {
    throw new Error(`Road ${stroke.id} ${contactPoint} is already connected`)
  }
  return {
    ...stroke,
    links: { ...stroke.links, [key]: structuredClone(link) },
  }
}

function updateStroke(
  document: RoadAuthoringDocument,
  strokeId: string,
  update: (stroke: RoadStroke) => RoadStroke
): RoadAuthoringDocument {
  requireStroke(document, strokeId)
  return {
    ...document,
    strokes: document.strokes.map((stroke) =>
      stroke.id === strokeId ? update(structuredClone(stroke)) : stroke
    ),
  }
}

function requireStroke(
  document: RoadAuthoringDocument,
  strokeId: string
): RoadStroke {
  const stroke = document.strokes.find(({ id }) => id === strokeId)
  if (!stroke) throw new Error(`Stroke ${strokeId} does not exist`)
  return stroke
}
