import type {
  GeometrySegment,
  CubicPolynomial,
  Junction,
  JunctionKind,
  Lane,
  LaneSection,
  LaneSectionId,
  LaneWidth,
  ReferenceLine,
  Road,
  RoadId,
  RoadNetwork,
} from '../model.ts'
import { shiftedLaneWidths } from '../lanes/lane-geometry.ts'
import { referenceLineLength } from '../geometry/reference-line.ts'
import { sliceReferenceLine } from '../geometry/reference-line-slice.ts'
import { shiftCubic } from '../geometry/math.ts'
import { materializeCommonJunction } from './junction-connector-builder.ts'

export interface CreateRoadNetworkOptions {
  id: string
  name?: string
}

export interface AddRoadSpec {
  id: RoadId
  name?: string
  kind?: Road['kind']
  length?: number
  referenceLine: ReferenceLine
  elevation?: Road['elevation']
  superelevation?: Road['superelevation']
  laneOffsets?: Road['laneOffsets']
  crossfall?: Road['crossfall']
  shapes?: Road['shapes']
  laneSections?: LaneSection[]
  junctionId?: string
  links?: Road['links']
  objects?: Road['objects']
  markings?: Road['markings']
}

export interface SplitRoadOptions {
  secondRoadId?: RoadId
  firstRoadName?: string
  secondRoadName?: string
}

export interface SplitRoadResult {
  network: RoadNetwork
  firstRoadId: RoadId
  secondRoadId: RoadId
}

export interface JunctionTemplateSpec {
  id: string
  name?: string
  kind?: JunctionKind
  connectorGeometryPolicy?: Junction['connectorGeometryPolicy']
  profileTransition?: Junction['profileTransition']
  ports?: Junction['ports']
  virtualRange?: Junction['virtualRange']
  surfaceElevation?: Junction['surfaceElevation']
  surfacePolygon?: Junction['surfacePolygon']
  surfaceLaneType?: Junction['surfaceLaneType']
  surfacePatches?: Junction['surfacePatches']
  connections?: Junction['connections']
  connectorRoads?: Junction['connectorRoads']
  conflictZones?: Junction['conflictZones']
  movementInteractions?: Junction['movementInteractions']
  trafficStreams?: Junction['trafficStreams']
  streamInteractions?: Junction['streamInteractions']
  control?: Junction['control']
  areaMarkings?: Junction['areaMarkings']
  terminalProtections?: Junction['terminalProtections']
  operational?: Junction['operational']
}

export interface PriorityTJunctionSpec {
  id: string
  name?: string
  mainRoadId: RoadId
  sideRoadId: RoadId
  sideContactPoint?: 'start' | 'end'
  laneLinks: Array<{ from: number; to: number }>
  conflictZone?: NonNullable<Junction['conflictZones']>[number]
}

export interface CrossingJunctionSpec {
  id: string
  name?: string
  roadIds: [RoadId, RoadId, ...RoadId[]]
  connections: Junction['connections']
  conflictZones?: Junction['conflictZones']
}

export interface RampTerminalSpec {
  id: string
  name?: string
  rampRoadId: RoadId
  throughRoadId: RoadId
  rampContactPoint?: 'start' | 'end'
  laneLinks: Array<{ from: number; to: number }>
  connectorRoadId?: RoadId
}

export interface MergeDivergeSpec {
  id: string
  kind: 'merge' | 'diverge'
  incomingRoadId: RoadId
  continuingRoadId: RoadId
  connectorRoadId: RoadId
  laneLinks: Array<{ from: number; to: number }>
}

export function createRoadNetwork(options: CreateRoadNetworkOptions): RoadNetwork {
  return {
    id: options.id,
    name: options.name,
    units: 'metric',
    roads: [],
    junctions: [],
    junctionGroups: [],
    roadsideFeatures: [],
    roadSurfaceElevations: [],
  }
}

export function addRoad(network: RoadNetwork, spec: AddRoadSpec): RoadNetwork {
  ensureUniqueRoadId(network, spec.id)
  const road: Road = {
    id: spec.id,
    name: spec.name,
    kind: spec.kind ?? 'road',
    length: spec.length ?? referenceLineLength(spec.referenceLine),
    referenceLine: clone(spec.referenceLine),
    elevation: clone(spec.elevation),
    superelevation: clone(spec.superelevation),
    laneOffsets: clone(spec.laneOffsets),
    crossfall: clone(spec.crossfall),
    shapes: clone(spec.shapes),
    laneSections: clone(spec.laneSections ?? [createDefaultLaneSection('section-0')]),
    links: clone(spec.links),
    junctionId: spec.junctionId,
    objects: clone(spec.objects),
    markings: clone(spec.markings),
  }
  return { ...network, roads: [...network.roads, road] }
}

export function addLaneSection(network: RoadNetwork, roadId: RoadId, section: LaneSection): RoadNetwork {
  return updateRoad(network, roadId, (road) => ({
    ...road,
    laneSections: [...road.laneSections, clone(section)].sort((a, b) => a.s - b.s),
  }))
}

export function addLane(network: RoadNetwork, roadId: RoadId, sectionId: LaneSectionId, lane: Lane): RoadNetwork {
  return updateLaneSection(network, roadId, sectionId, (section) => {
    if (section.lanes.some((candidate) => candidate.id === lane.id)) {
      throw new Error(`Lane ${lane.id} already exists in section ${sectionId}`)
    }
    return { ...section, lanes: [...section.lanes, clone(lane)].sort((a, b) => b.id - a.id) }
  })
}

export function removeLane(network: RoadNetwork, roadId: RoadId, sectionId: LaneSectionId, laneId: number): RoadNetwork {
  if (laneId === 0) throw new Error('Cannot remove center lane 0')
  return updateLaneSection(network, roadId, sectionId, (section) => ({
    ...section,
    lanes: section.lanes.filter((lane) => lane.id !== laneId),
  }))
}

export function editLaneWidths(
  network: RoadNetwork,
  roadId: RoadId,
  sectionId: LaneSectionId,
  laneId: number,
  widths: LaneWidth[],
): RoadNetwork {
  return updateLaneSection(network, roadId, sectionId, (section) => ({
    ...section,
    lanes: section.lanes.map((lane) => (lane.id === laneId ? { ...lane, widths: clone(widths) } : lane)),
  }))
}

export function splitRoad(network: RoadNetwork, roadId: RoadId, s: number, options: SplitRoadOptions = {}): SplitRoadResult {
  const road = findRoad(network, roadId)
  if (s <= 0 || s >= road.length) throw new Error(`Split s=${s} must be inside road ${roadId}`)
  const secondRoadId = options.secondRoadId ?? `${roadId}-split`
  ensureUniqueRoadId(network, secondRoadId)

  const firstRoad: Road = {
    ...clone(road),
    id: road.id,
    name: options.firstRoadName ?? road.name,
    length: s,
    referenceLine: sliceReferenceLine(road.referenceLine, 0, s),
    elevation: sliceStationProfile(road.elevation, 0, s),
    superelevation: sliceStationProfile(road.superelevation, 0, s),
    laneOffsets: sliceStationProfile(road.laneOffsets, 0, s),
    crossfall: sliceStationProfile(road.crossfall, 0, s),
    laneSections: splitLaneSectionsBefore(road, s),
    links: {
      ...clone(road.links),
      successors: [{ roadId: secondRoadId, contactPoint: 'start' }],
    },
  }
  const secondRoad: Road = {
    ...clone(road),
    id: secondRoadId,
    name: options.secondRoadName ?? (road.name ? `${road.name} continuation` : undefined),
    length: road.length - s,
    referenceLine: sliceReferenceLine(road.referenceLine, s, road.length),
    elevation: sliceStationProfile(road.elevation, s, road.length),
    superelevation: sliceStationProfile(road.superelevation, s, road.length),
    laneOffsets: sliceStationProfile(road.laneOffsets, s, road.length),
    crossfall: sliceStationProfile(road.crossfall, s, road.length),
    laneSections: splitLaneSectionsAfter(road, s),
    links: {
      ...clone(road.links),
      predecessors: [{ roadId: road.id, contactPoint: 'end' }],
    },
  }

  return {
    network: {
      ...network,
      roads: network.roads.flatMap((candidate) => (candidate.id === roadId ? [firstRoad, secondRoad] : [candidate])),
    },
    firstRoadId: road.id,
    secondRoadId,
  }
}

export function createMergeDiverge(network: RoadNetwork, spec: MergeDivergeSpec): RoadNetwork {
  return createJunction(network, {
    id: spec.id,
    kind: 'direct',
    connections: [
      {
        id: `${spec.id}-connection`,
        incomingRoadId: spec.incomingRoadId,
        connectingRoadId: spec.connectorRoadId,
        contactPoint: spec.kind === 'merge' ? 'end' : 'start',
        laneLinks: spec.laneLinks,
      },
    ],
    connectorRoads: [
      {
        id: `${spec.id}-connector`,
        roadId: spec.connectorRoadId,
        incomingRoadId: spec.incomingRoadId,
        connectingRoadId: spec.continuingRoadId,
        contactPoint: spec.kind === 'merge' ? 'end' : 'start',
        laneLinks: spec.laneLinks,
      },
    ],
  })
}

export function createPriorityTJunction(network: RoadNetwork, spec: PriorityTJunctionSpec): RoadNetwork {
  return createJunction(network, {
    id: spec.id,
    name: spec.name,
    kind: 'common',
    connections: [
      {
        id: `${spec.id}-side-to-main`,
        incomingRoadId: spec.sideRoadId,
        connectingRoadId: spec.mainRoadId,
        contactPoint: spec.sideContactPoint ?? 'end',
        laneLinks: spec.laneLinks,
      },
    ],
    conflictZones: spec.conflictZone ? [{ ...spec.conflictZone, priorityRoadId: spec.mainRoadId }] : undefined,
  })
}

export function createCrossingJunction(network: RoadNetwork, spec: CrossingJunctionSpec): RoadNetwork {
  return createJunction(network, {
    id: spec.id,
    name: spec.name,
    kind: 'crossing',
    connections: spec.connections,
    conflictZones: spec.conflictZones,
  })
}

export function createRampTerminal(network: RoadNetwork, spec: RampTerminalSpec): RoadNetwork {
  const connectorRoads = spec.connectorRoadId
    ? [{
        id: `${spec.id}-connector`,
        roadId: spec.connectorRoadId,
        incomingRoadId: spec.rampRoadId,
        connectingRoadId: spec.throughRoadId,
        contactPoint: spec.rampContactPoint ?? 'end',
        laneLinks: spec.laneLinks,
      }]
    : undefined
  return createJunction(network, {
    id: spec.id,
    name: spec.name,
    kind: 'direct',
    connections: [
      {
        id: `${spec.id}-ramp-to-through`,
        incomingRoadId: spec.rampRoadId,
        connectingRoadId: spec.throughRoadId,
        contactPoint: spec.rampContactPoint ?? 'end',
        laneLinks: spec.laneLinks,
      },
    ],
    connectorRoads,
  })
}

export function createJunction(network: RoadNetwork, spec: JunctionTemplateSpec): RoadNetwork {
  if (network.junctions.some((junction) => junction.id === spec.id)) {
    throw new Error(`Junction ${spec.id} already exists`)
  }
  const junction: Junction = {
    id: spec.id,
    name: spec.name,
    kind: spec.kind ?? 'common',
    connectorGeometryPolicy: spec.connectorGeometryPolicy,
    profileTransition: clone(spec.profileTransition),
    ports: clone(spec.ports),
    virtualRange: clone(spec.virtualRange),
    surfaceElevation: clone(spec.surfaceElevation),
    surfacePolygon: clone(spec.surfacePolygon),
    surfaceLaneType: spec.surfaceLaneType,
    surfacePatches: clone(spec.surfacePatches),
    connections: clone(spec.connections ?? []),
    connectorRoads: clone(spec.connectorRoads),
    conflictZones: clone(spec.conflictZones),
    movementInteractions: clone(spec.movementInteractions),
    trafficStreams: clone(spec.trafficStreams),
    streamInteractions: clone(spec.streamInteractions),
    control: clone(spec.control),
    areaMarkings: clone(spec.areaMarkings),
    terminalProtections: clone(spec.terminalProtections),
    operational: clone(spec.operational),
  }
  const materialized = materializeCommonJunction(network, junction)
  return {
    ...materialized.network,
    junctions: [...materialized.network.junctions, materialized.junction],
  }
}

export function createDefaultLaneSection(id: LaneSectionId, s = 0): LaneSection {
  return {
    id,
    s,
    lanes: [{ id: 0, type: 'center', widths: [] }],
  }
}

export function createLane(id: number, type: Lane['type'], width = 3.5): Lane {
  return {
    id,
    type,
    widths: id === 0 ? [] : [{ sOffset: 0, a: width, b: 0, c: 0, d: 0 }],
  }
}

function splitLaneSectionsBefore(road: Road, splitS: number): LaneSection[] {
  const sections = road.laneSections
    .filter((section) => section.s < splitS)
    .map((section) => clone(section))
  return sections.length > 0 ? sections : [createDefaultLaneSection('section-0')]
}

function splitLaneSectionsAfter(road: Road, splitS: number): LaneSection[] {
  const sorted = [...road.laneSections].sort((a, b) => a.s - b.s)
  const active = sorted.filter((section) => section.s <= splitS).at(-1) ?? sorted[0]
  const after = sorted.filter((section) => section.s > splitS)
  const first: LaneSection = {
    ...clone(active),
    id: active.s === splitS ? active.id : `${active.id}-continuation`,
    s: 0,
    lanes: active.lanes.map((lane) => ({
      ...clone(lane),
      widths: shiftedLaneWidths(lane.widths, splitS - active.s),
    })),
  }
  return [
    first,
    ...after.map((section) => ({
      ...clone(section),
      s: section.s - splitS,
    })),
  ]
}

function updateRoad(network: RoadNetwork, roadId: RoadId, update: (road: Road) => Road): RoadNetwork {
  let found = false
  const roads = network.roads.map((road) => {
    if (road.id !== roadId) return road
    found = true
    return update(clone(road))
  })
  if (!found) throw new Error(`Road ${roadId} does not exist`)
  return { ...network, roads }
}

function updateLaneSection(
  network: RoadNetwork,
  roadId: RoadId,
  sectionId: LaneSectionId,
  update: (section: LaneSection) => LaneSection,
): RoadNetwork {
  return updateRoad(network, roadId, (road) => {
    let found = false
    const laneSections = road.laneSections.map((section) => {
      if (section.id !== sectionId) return section
      found = true
      return update(clone(section))
    })
    if (!found) throw new Error(`Lane section ${sectionId} does not exist on road ${roadId}`)
    return { ...road, laneSections }
  })
}

function findRoad(network: RoadNetwork, roadId: RoadId): Road {
  const road = network.roads.find((candidate) => candidate.id === roadId)
  if (!road) throw new Error(`Road ${roadId} does not exist`)
  return road
}

function ensureUniqueRoadId(network: RoadNetwork, roadId: RoadId): void {
  if (network.roads.some((road) => road.id === roadId)) throw new Error(`Road ${roadId} already exists`)
}

function clone<T>(value: T): T {
  if (value === undefined) return value
  return structuredClone(value)
}

function sliceStationProfile<T extends CubicPolynomial & { s: number }>(
  records: T[] | undefined,
  startS: number,
  endS: number,
): T[] | undefined {
  if (!records || records.length === 0) return undefined
  const sorted = [...records].sort((a, b) => a.s - b.s)
  const active = sorted.filter((record) => record.s <= startS + 1e-7).at(-1)
  const selected = sorted.filter((record) => record.s > startS + 1e-7 && record.s < endS - 1e-7)
  const result: T[] = []
  if (active) {
    result.push({
      ...active,
      ...shiftCubic(active, startS - active.s),
      s: 0,
    })
  }
  result.push(...selected.map((record) => ({ ...record, s: record.s - startS })))
  return result
}
