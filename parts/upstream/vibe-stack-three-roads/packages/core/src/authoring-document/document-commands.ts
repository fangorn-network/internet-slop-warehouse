import type {
  GradeSeparationIntent,
  JunctionIntent,
  JunctionGroupIntent,
  LaneMarkingIntent,
  LaneObjectIntent,
  OrdinaryNodeIntent,
  RoadAuthoringDocument,
  RoadStroke,
  RoadStructureIntent,
  RoadsideFeatureIntent,
  RoadTemplate,
  RoadTemplateLane,
  RoadTemplateSpan,
  TrafficManagementPlanIntent,
  TrafficRegulationIntent,
  WeavingSectionIntent,
} from './document.ts'
import { canonicalizeOrdinaryNodeIntent, ordinaryNodeContactsKey } from './ordinary-node-intent.ts'

export function upsertOrdinaryNodeIntent(
  document: RoadAuthoringDocument,
  intent: OrdinaryNodeIntent,
): RoadAuthoringDocument {
  const value = canonicalizeOrdinaryNodeIntent(intent)
  const existing = document.ordinaryNodeIntents?.find(({ id }) => id === value.id)
  const collision = document.ordinaryNodeIntents?.find((candidate) =>
    candidate.id !== value.id && ordinaryNodeContactsKey(candidate.contacts) === ordinaryNodeContactsKey(value.contacts))
  if (collision) throw new Error(`Ordinary node contacts already belong to intent ${collision.id}`)
  return {
    ...document,
    ordinaryNodeIntents: existing
      ? (document.ordinaryNodeIntents ?? []).map((candidate) => candidate.id === value.id ? value : candidate)
      : [...(document.ordinaryNodeIntents ?? []), value],
  }
}

export function addRoadsideFeatureIntent(
  document: RoadAuthoringDocument,
  feature: RoadsideFeatureIntent,
): RoadAuthoringDocument {
  ensureUnique(document.roadsideFeatures ?? [], feature.id, 'roadside feature')
  return {
    ...document,
    roadsideFeatures: [...(document.roadsideFeatures ?? []), structuredClone(feature)],
  }
}

export function addTrafficManagementPlan(
  document: RoadAuthoringDocument,
  plan: TrafficManagementPlanIntent,
): RoadAuthoringDocument {
  ensureUnique(document.trafficManagementPlans ?? [], plan.id, 'traffic management plan')
  return {
    ...document,
    trafficManagementPlans: [...(document.trafficManagementPlans ?? []), structuredClone(plan)],
  }
}

export function addTrafficRegulationIntent(
  document: RoadAuthoringDocument,
  regulation: TrafficRegulationIntent,
): RoadAuthoringDocument {
  ensureUnique(document.regulations ?? [], regulation.id, 'traffic regulation')
  return {
    ...document,
    regulations: [...(document.regulations ?? []), structuredClone(regulation)],
  }
}

export function addRoadStructureIntent(
  document: RoadAuthoringDocument,
  roadStructure: RoadStructureIntent,
): RoadAuthoringDocument {
  ensureUnique(document.roadStructures ?? [], roadStructure.id, 'road structure')
  return {
    ...document,
    roadStructures: [...(document.roadStructures ?? []), structuredClone(roadStructure)],
  }
}

export function addWeavingSectionIntent(
  document: RoadAuthoringDocument,
  weavingSection: WeavingSectionIntent,
): RoadAuthoringDocument {
  ensureUnique(document.weavingSections ?? [], weavingSection.id, 'weaving section')
  return {
    ...document,
    weavingSections: [...(document.weavingSections ?? []), structuredClone(weavingSection)],
  }
}

export function addGradeSeparationIntent(
  document: RoadAuthoringDocument,
  gradeSeparation: GradeSeparationIntent,
): RoadAuthoringDocument {
  ensureUnique(document.gradeSeparations ?? [], gradeSeparation.id, 'grade separation')
  return {
    ...document,
    gradeSeparations: [...(document.gradeSeparations ?? []), structuredClone(gradeSeparation)],
  }
}

/** Immutable source-document commands used by the editor and scenario catalogue. */
export function addRoadTemplate(document: RoadAuthoringDocument, template: RoadTemplate): RoadAuthoringDocument {
  ensureUnique(document.templates, template.id, 'template')
  return { ...document, templates: [...document.templates, structuredClone(template)] }
}

export function addRoadStroke(document: RoadAuthoringDocument, stroke: RoadStroke): RoadAuthoringDocument {
  ensureUnique(document.strokes, stroke.id, 'stroke')
  return { ...document, strokes: [...document.strokes, structuredClone(stroke)] }
}

export function addJunctionIntent(document: RoadAuthoringDocument, junction: JunctionIntent): RoadAuthoringDocument {
  ensureUnique(document.junctions, junction.id, 'junction')
  return { ...document, junctions: [...document.junctions, structuredClone(junction)] }
}

export function addJunctionGroupIntent(
  document: RoadAuthoringDocument,
  group: JunctionGroupIntent,
): RoadAuthoringDocument {
  ensureUnique(document.junctionGroups ?? [], group.id, 'junction group')
  return { ...document, junctionGroups: [...(document.junctionGroups ?? []), structuredClone(group)] }
}

export function addLaneMarkingIntent(document: RoadAuthoringDocument, marking: LaneMarkingIntent): RoadAuthoringDocument {
  ensureUnique(document.markings ?? [], marking.id, 'marking')
  return { ...document, markings: [...(document.markings ?? []), structuredClone(marking)] }
}

export function addLaneObjectIntent(document: RoadAuthoringDocument, object: LaneObjectIntent): RoadAuthoringDocument {
  ensureUnique(document.objects ?? [], object.id, 'object')
  return { ...document, objects: [...(document.objects ?? []), structuredClone(object)] }
}

export function addTemplateLane(
  document: RoadAuthoringDocument,
  templateId: string,
  lane: RoadTemplateLane,
): RoadAuthoringDocument {
  return updateTemplate(document, templateId, (template) => {
    if (template.lanes.some((candidate) => candidate.role === lane.role)) {
      throw new Error(`Template ${templateId} already has lane role ${lane.role}`)
    }
    return { ...template, lanes: [...template.lanes, structuredClone(lane)] }
  })
}

export function removeTemplateLane(
  document: RoadAuthoringDocument,
  templateId: string,
  role: string,
): RoadAuthoringDocument {
  return updateTemplate(document, templateId, (template) => {
    if (!template.lanes.some((lane) => lane.role === role)) throw new Error(`Template ${templateId} has no lane role ${role}`)
    return { ...template, lanes: template.lanes.filter((lane) => lane.role !== role) }
  })
}

export function editTemplateLaneWidth(
  document: RoadAuthoringDocument,
  templateId: string,
  role: string,
  width: number,
): RoadAuthoringDocument {
  if (!Number.isFinite(width) || width <= 0) throw new Error('Lane width must be positive')
  return updateTemplate(document, templateId, (template) => {
    let found = false
    const lanes = template.lanes.map((lane) => {
      if (lane.role !== role) return lane
      found = true
      return { ...lane, width }
    })
    if (!found) throw new Error(`Template ${templateId} has no lane role ${role}`)
    return { ...template, lanes }
  })
}

export function addRoadTemplateSpan(
  document: RoadAuthoringDocument,
  strokeId: string,
  span: RoadTemplateSpan,
): RoadAuthoringDocument {
  if (!document.templates.some((template) => template.id === span.templateId)) {
    throw new Error(`Document has no template ${span.templateId}`)
  }
  return updateStroke(document, strokeId, (stroke) => {
    if (stroke.templateSpans.some((candidate) => candidate.s === span.s)) {
      throw new Error(`Stroke ${strokeId} already has a template span at s=${span.s}`)
    }
    return { ...stroke, templateSpans: [...stroke.templateSpans, structuredClone(span)].sort((a, b) => a.s - b.s) }
  })
}

function updateTemplate(
  document: RoadAuthoringDocument,
  templateId: string,
  update: (template: RoadTemplate) => RoadTemplate,
): RoadAuthoringDocument {
  let found = false
  const templates = document.templates.map((template) => {
    if (template.id !== templateId) return template
    found = true
    return update(structuredClone(template))
  })
  if (!found) throw new Error(`Template ${templateId} does not exist`)
  return { ...document, templates }
}

function updateStroke(
  document: RoadAuthoringDocument,
  strokeId: string,
  update: (stroke: RoadStroke) => RoadStroke,
): RoadAuthoringDocument {
  let found = false
  const strokes = document.strokes.map((stroke) => {
    if (stroke.id !== strokeId) return stroke
    found = true
    return update(structuredClone(stroke))
  })
  if (!found) throw new Error(`Stroke ${strokeId} does not exist`)
  return { ...document, strokes }
}

function ensureUnique(values: Array<{ id: string }>, id: string, kind: string): void {
  if (values.some((value) => value.id === id)) throw new Error(`Document already has ${kind} ${id}`)
}
