import type { RoadObject, RoadObjectContainment, RoadNetwork } from '../model.ts'
import { laneCenterOffsetAt, laneOffsetsAt } from '../lanes/lane-geometry.ts'
import type { LaneObjectIntent, RoadAuthoringDocument, RoadTemplate } from '../authoring-document/document.ts'
import { laneIdForStrokeRoleAtStation } from './compile-road.ts'
import { activationProvenance } from './traffic-management.ts'

export function compileLaneObjectIntents(
  network: RoadNetwork,
  document: RoadAuthoringDocument,
  templates: Map<string, RoadTemplate>,
): RoadNetwork {
  const objectsByRoad = new Map<string, RoadObject[]>()
  for (const intent of document.objects ?? []) {
    const road = network.roads.find((candidate) => candidate.id === intent.roadId)
    const stroke = document.strokes.find((candidate) => candidate.id === intent.roadId)
    if (!road || !stroke) throw new Error(`Object ${intent.id} references unavailable road ${intent.roadId}`)
    const anchor = intent.anchor ?? 'center'
    const inset = intent.inset ?? 0
    const repeatCount = intent.repeat?.count ?? 1
    const repeatSpacing = intent.repeat?.spacing ?? 0
    const lateralOffsets = Array.from({ length: repeatCount }, (_, index) => resolveAnchorOffset(
      road,
      stroke,
      templates,
      intent.laneRole,
      anchor,
      inset,
      intent.s + index * repeatSpacing,
    ))
    const {
      roadId: _roadId,
      laneRole,
      anchor: _anchor,
      inset: _inset,
      containment = defaultContainment(intent.kind),
      allowedLaneTypes,
      activation,
      ...object
    } = intent
    objectsByRoad.set(road.id, [...(objectsByRoad.get(road.id) ?? []), {
      ...object,
      ...(object.repeat ? { repeat: { ...object.repeat, lateralOffsets } } : {}),
      t: lateralOffsets[0],
      laneBinding: {
        role: laneRole,
        anchor,
        containment,
        ...(inset > 0 ? { inset } : {}),
        ...(allowedLaneTypes ? { allowedLaneTypes } : {}),
      },
      operational: activationProvenance(activation, intent.id),
    }])
  }
  return {
    ...network,
    roads: network.roads.map((road) => ({
      ...road,
      objects: [...(road.objects ?? []), ...(objectsByRoad.get(road.id) ?? [])],
    })),
  }
}

function resolveAnchorOffset(
  road: RoadNetwork['roads'][number],
  stroke: RoadAuthoringDocument['strokes'][number],
  templates: Map<string, RoadTemplate>,
  laneRole: string,
  anchor: NonNullable<LaneObjectIntent['anchor']>,
  inset: number,
  station: number,
): number {
  const laneId = laneIdForStrokeRoleAtStation(stroke, station, laneRole, templates)
  const section = [...road.laneSections].sort((a, b) => a.s - b.s)
    .filter((candidate) => candidate.s <= station + 1e-7).at(-1)
  const lane = section?.lanes.find((candidate) => candidate.id === laneId)
  if (!section || !lane || laneId === undefined) throw new Error(`Object cannot resolve lane role ${laneRole} at s=${station}`)
  const offsets = laneOffsetsAt(section, lane.id, station - section.s)
  if (anchor === 'inner') return offsets.inner + Math.sign(offsets.outer - offsets.inner) * inset
  if (anchor === 'outer') return offsets.outer + Math.sign(offsets.inner - offsets.outer) * inset
  return laneCenterOffsetAt(section, lane.id, station - section.s)
}

function defaultContainment(kind: RoadObject['kind']): RoadObjectContainment {
  return kind === 'parking-space' ? 'lane' : 'none'
}
