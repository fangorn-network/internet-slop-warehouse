import type { Junction, Road, RoadNetwork, RoadPhysicalTopology, RoadStructure } from '@three-roads/core'
import { roadLateralExtentAt, tessellateJunctionPhysicalTopology } from '@three-roads/core'
import { triangulateCDT } from '@three-roads/cdt'
import { smoothSurfaceHeight } from '../junction-surface-elevation.ts'
import { buildDeck, buildParapet, deckDepth } from './bridge-meshes.ts'
import { roadPoint, stations } from './road-sampling.ts'
import { InfrastructureStructuralMeshBuilder } from './structural-mesh-builder.ts'
import type { InfrastructurePoint, InfrastructureStructuralMesh, RoadInfrastructureBuildOptions } from './types.ts'

/** How near a junction boundary edge must sit to a port cross-section to count as a traffic opening. */
const PORT_EDGE_CLEARANCE = 1.2
/** Structure must reach within this distance of the road endpoint to continue across a contact. */
const CONTACT_REACH_TOLERANCE = 0.5

export interface JunctionAssemblyComponent {
  outer: Array<{ x: number; y: number }>
  holes: Array<Array<{ x: number; y: number }>>
}

export interface JunctionAssembly {
  junctionId: string
  components: JunctionAssemblyComponent[]
}

export interface JunctionStructureModel {
  meshes: InfrastructureStructuralMesh[]
  structuralJunctionIds: Set<string>
}

interface PortContact {
  roadId: string
  contactPoint: 'start' | 'end'
}

/** Tessellates junction pavement outlines once; empty when no junction road leaves the terrain. */
export function junctionAssemblySurfaces(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  terrainElevation: number,
): JunctionAssembly[] {
  if (!hasElevatedJunctionRoad(network, terrainElevation)) return []
  return tessellateJunctionPhysicalTopology(network, physicalTopology, { step: 1 }).assemblySurfaces
    .map((assembly) => ({ junctionId: assembly.junctionId, components: assembly.components }))
}

export function hasElevatedJunctionRoad(network: RoadNetwork, terrainElevation: number): boolean {
  return network.roads.some((road) => road.junctionId && roadElevationRange(road).maximum > terrainElevation + 0.5)
}

function roadElevationRange(road: Road): { minimum: number; maximum: number } {
  const values = [0, road.length].flatMap((station) => {
    const record = [...(road.elevation ?? [])]
      .filter((candidate) => candidate.s <= station + 1e-7)
      .sort((left, right) => left.s - right.s).at(-1)
    if (!record) return [0]
    const offset = station - record.s
    return [record.a + record.b * offset + record.c * offset ** 2 + record.d * offset ** 3]
  })
  return { minimum: Math.min(...values), maximum: Math.max(...values) }
}

/**
 * A junction continues a bridge run when every approach arrives on a bridge structure
 * that reaches its contact. Those junctions get a structural deck instead of terrain fill,
 * and the adjoining structures drop their abutments at the shared contacts.
 */
export function structuralJunctionIds(network: RoadNetwork, physicalTopology: RoadPhysicalTopology): Set<string> {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const result = new Set<string>()
  for (const junction of network.junctions) {
    const contacts = junctionPortContacts(network, junction)
    if (contacts.length < 2) continue
    const allBridged = contacts.every((contact) =>
      structureReaching(physicalTopology.roadStructures, roads, contact) !== undefined)
    if (allBridged) result.add(junction.id)
  }
  return result
}

function junctionPortContacts(network: RoadNetwork, junction: Junction): PortContact[] {
  const contacts = new Map<string, PortContact>()
  const add = (roadId: string, contactPoint: 'start' | 'end') =>
    contacts.set(`${roadId}|${contactPoint}`, { roadId, contactPoint })
  for (const port of junction.ports ?? []) {
    const road = network.roads.find(({ id }) => id === port.roadId)
    if (!road) continue
    const s = port.s ?? (port.contactPoint === 'start' ? 0 : road.length)
    const atEndpoint = s <= CONTACT_REACH_TOLERANCE || s >= road.length - CONTACT_REACH_TOLERANCE
    if (atEndpoint) add(port.roadId, s <= CONTACT_REACH_TOLERANCE ? 'start' : 'end')
  }
  for (const road of network.roads) {
    if (road.junctionId) continue
    if ((road.links?.predecessors ?? []).some((link) => link.junctionId === junction.id)) add(road.id, 'start')
    if ((road.links?.successors ?? []).some((link) => link.junctionId === junction.id)) add(road.id, 'end')
  }
  return [...contacts.values()]
}

function structureReaching(
  structures: RoadStructure[],
  roads: Map<string, Road>,
  contact: PortContact,
): RoadStructure | undefined {
  const road = roads.get(contact.roadId)
  if (!road) return undefined
  return structures.find((structure) => {
    if (structure.kind !== 'bridge' || structure.roadId !== contact.roadId) return false
    return contact.contactPoint === 'start'
      ? structure.sStart <= CONTACT_REACH_TOLERANCE
      : structure.sEnd >= road.length - CONTACT_REACH_TOLERANCE
  })
}

/** Structure ends that continue into a structural junction or another abutting structure. */
export function continuingStructureEnds(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  junctionIds: Set<string>,
): Set<string> {
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const structuralJunctions = network.junctions.filter(({ id }) => junctionIds.has(id))
  const result = new Set<string>()
  for (const structure of physicalTopology.roadStructures) {
    if (structure.kind !== 'bridge') continue
    const road = roads.get(structure.roadId)
    if (!road) continue
    for (const end of ['start', 'end'] as const) {
      const contactS = end === 'start' ? structure.sStart : structure.sEnd
      const endpoint: 'start' | 'end' | undefined = contactS <= CONTACT_REACH_TOLERANCE
        ? 'start'
        : contactS >= road.length - CONTACT_REACH_TOLERANCE ? 'end' : undefined
      if (!endpoint) continue
      if (continuesAtEndpoint(network, physicalTopology, roads, structuralJunctions, road, endpoint)) {
        result.add(`${structure.id}|${end}`)
      }
    }
  }
  return result
}

function continuesAtEndpoint(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  roads: Map<string, Road>,
  structuralJunctions: Junction[],
  road: Road,
  endpoint: 'start' | 'end',
): boolean {
  const junctionBacked = structuralJunctions.some((junction) =>
    junctionPortContacts(network, junction).some((contact) =>
      contact.roadId === road.id && contact.contactPoint === endpoint))
  if (junctionBacked) return true
  const links = endpoint === 'start' ? road.links?.predecessors : road.links?.successors
  return (links ?? []).some((link) => link.roadId !== undefined
    && structureReaching(physicalTopology.roadStructures, roads, {
      roadId: link.roadId,
      contactPoint: link.contactPoint,
    }) !== undefined)
}

/** Structural deck slabs and edge parapets carrying a bridge run across its junctions. */
export function buildJunctionStructureMeshes(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  assemblies: JunctionAssembly[],
  options: Required<RoadInfrastructureBuildOptions>,
): JunctionStructureModel {
  const junctionIds = structuralJunctionIds(network, physicalTopology)
  const roads = new Map(network.roads.map((road) => [road.id, road]))
  const meshes: InfrastructureStructuralMesh[] = []
  const assembledJunctionIds = new Set(assemblies.map(({ junctionId }) => junctionId))
  for (const junctionId of junctionIds) {
    // Continuation junctions expose no assembly surface; their pavement is the
    // connector corridors themselves, so each corridor gets a swept deck instead.
    if (assembledJunctionIds.has(junctionId)) continue
    meshes.push(...buildConnectorCorridorStructures(network, physicalTopology, roads, junctionId, options))
  }
  for (const assembly of assemblies) {
    if (!junctionIds.has(assembly.junctionId)) continue
    const junction = network.junctions.find(({ id }) => id === assembly.junctionId)
    const topology = physicalTopology.junctions.find((candidate) => candidate.junctionId === assembly.junctionId)
    if (!junction) continue
    const contacts = junctionPortContacts(network, junction)
    const depth = Math.max(0.7, ...contacts.flatMap((contact) => {
      const structure = structureReaching(physicalTopology.roadStructures, roads, contact)
      return structure ? [deckDepth(structure)] : []
    }))
    const memberRoadIds = new Set(topology?.roadIds ?? [])
    const heightRoads = network.roads.filter((road) =>
      road.junctionId === assembly.junctionId || memberRoadIds.has(road.id))
    const heightSamples = heightRoads.flatMap(pavementHeightSamples)
    const elevationAt = (point: { x: number; y: number }) => smoothSurfaceHeight(point, heightSamples)
    const portSegments = contacts.flatMap((contact) => {
      const road = roads.get(contact.roadId)
      if (!road) return []
      const s = contact.contactPoint === 'start' ? 0 : road.length
      const extent = roadLateralExtentAt(road, s)
      return [{
        a: roadPoint(road, s, extent.minimumT),
        b: roadPoint(road, s, extent.maximumT),
      }]
    })
    assembly.components.forEach((component, componentIndex) => {
      const deck = buildJunctionDeck(assembly.junctionId, componentIndex, component, elevationAt, depth)
      if (deck) meshes.push(deck)
      meshes.push(...buildJunctionParapets(
        assembly.junctionId, componentIndex, component.outer, elevationAt, portSegments))
    })
  }
  return { meshes, structuralJunctionIds: junctionIds }
}

/** Swept box-girder decks and outer parapets over the connector corridors of one junction. */
function buildConnectorCorridorStructures(
  network: RoadNetwork,
  physicalTopology: RoadPhysicalTopology,
  roads: Map<string, Road>,
  junctionId: string,
  options: Required<RoadInfrastructureBuildOptions>,
): InfrastructureStructuralMesh[] {
  const junction = network.junctions.find(({ id }) => id === junctionId)
  if (!junction) return []
  const contacts = junctionPortContacts(network, junction)
  const depth = Math.max(0.7, ...contacts.flatMap((contact) => {
    const structure = structureReaching(physicalTopology.roadStructures, roads, contact)
    return structure ? [deckDepth(structure)] : []
  }))
  const corridorRoads = network.roads.filter((road) => road.junctionId === junctionId && road.length > 0.05)
  const meshes: InfrastructureStructuralMesh[] = []
  for (const road of corridorRoads) {
    const pseudo: RoadStructure = {
      id: `${junctionId}|corridor|${road.id}`,
      roadId: road.id,
      kind: 'bridge',
      sStart: 0,
      sEnd: road.length,
      deckTMin: 0,
      deckTMax: 0,
      structuralThickness: depth,
      minimumLateralClearance: 0.02,
      lateralExtentMode: 'road-surface',
      actualMinimumT: 0,
      actualMaximumT: 0,
      actualMinimumLateralClearance: 0,
    }
    const stationValues = stations(0, road.length, Math.min(2.5, options.structuralSampleLength), true)
    const deck = buildDeck(pseudo, road, stationValues)
    if (deck) {
      deck.provenance.rule = 'junction-continuity-deck'
      meshes.push(deck)
    }
    const siblings = corridorRoads.filter((candidate) => candidate.id !== road.id)
    const siblingSamples = siblings.flatMap(pavementHeightSamples)
    for (const side of ['left', 'right'] as const) {
      if (!corridorSideIsFree(road, side, siblingSamples)) continue
      const parapets = buildParapet(pseudo, road, side, stationValues, options)
      for (const parapet of parapets) parapet.provenance.rule = 'junction-continuity-parapet'
      meshes.push(...parapets)
    }
  }
  return meshes
}

/** A corridor edge only gets a parapet when no sibling corridor pavement runs beside it. */
function corridorSideIsFree(
  road: Road,
  side: 'left' | 'right',
  siblingSamples: InfrastructurePoint[],
): boolean {
  if (siblingSamples.length === 0) return true
  const probes = stations(0, road.length, Math.max(1, road.length / 4), true).map((s) => {
    const extent = roadLateralExtentAt(road, s)
    const edge = side === 'left' ? extent.maximumT + 0.6 : extent.minimumT - 0.6
    return roadPoint(road, s, edge)
  })
  return probes.every((probe) => siblingSamples.every((sample) =>
    Math.hypot(sample.x - probe.x, sample.y - probe.y) > 0.9))
}

function buildJunctionDeck(
  junctionId: string,
  componentIndex: number,
  component: JunctionAssemblyComponent,
  elevationAt: (point: { x: number; y: number }) => number,
  depth: number,
): InfrastructureStructuralMesh | undefined {
  const rings = [normalizeRing(component.outer, false), ...component.holes.map((hole) => normalizeRing(hole, true))]
  const points = rings.flat()
  const offsets: number[] = []
  let offset = 0
  for (const ring of rings) {
    offsets.push(offset)
    offset += ring.length
  }
  const ringIndices = rings.map((ring, index) => ring.map((_, pointIndex) => offsets[index]! + pointIndex))
  const triangulation = triangulateCDT({
    points,
    polygons: [{ outer: ringIndices[0]!, holes: ringIndices.slice(1) }],
  })
  const builder = new InfrastructureStructuralMeshBuilder()
  const topZ = (point: { x: number; y: number }) => elevationAt(point) - 0.04
  const topVertices = triangulation.points.map((point) =>
    builder.addVertex({ x: point.x, y: point.y, z: topZ(point) }, point.x, point.y))
  const bottomVertices = triangulation.points.map((point) =>
    builder.addVertex({ x: point.x, y: point.y, z: topZ(point) - depth }, point.x, point.y))
  const capEdges = new Map<string, { start: number; end: number; count: number }>()
  for (let index = 0; index < triangulation.triangles.length; index += 3) {
    const a = triangulation.triangles[index]!
    const b = triangulation.triangles[index + 1]!
    const c = triangulation.triangles[index + 2]!
    if (triangleArea(triangulation.points[a]!, triangulation.points[b]!, triangulation.points[c]!) > 0) {
      builder.addTriangle(topVertices[a]!, topVertices[b]!, topVertices[c]!)
      builder.addTriangle(bottomVertices[a]!, bottomVertices[c]!, bottomVertices[b]!)
      addCapEdges(capEdges, a, b, c)
    } else {
      builder.addTriangle(topVertices[a]!, topVertices[c]!, topVertices[b]!)
      builder.addTriangle(bottomVertices[a]!, bottomVertices[b]!, bottomVertices[c]!)
      addCapEdges(capEdges, a, c, b)
    }
  }
  for (const edge of capEdges.values()) {
    if (edge.count !== 1) continue
    builder.addQuad(
      topVertices[edge.start]!,
      bottomVertices[edge.start]!,
      bottomVertices[edge.end]!,
      topVertices[edge.end]!,
    )
  }
  return builder.build(
    `junction-structure|${junctionId}|${componentIndex}|deck`, 'bridge-deck', 'bridge-concrete',
    { sourceId: junctionId, ownerId: junctionId, junctionId, rule: 'junction-continuity-deck' },
  )
}

/** Concrete upstand and steel handrail along boundary runs that are not traffic openings. */
function buildJunctionParapets(
  junctionId: string,
  componentIndex: number,
  outer: Array<{ x: number; y: number }>,
  elevationAt: (point: { x: number; y: number }) => number,
  portSegments: Array<{ a: { x: number; y: number }; b: { x: number; y: number } }>,
): InfrastructureStructuralMesh[] {
  const ring = normalizeRing(outer, false)
  const kept = ring.map((point, index) => {
    const next = ring[(index + 1) % ring.length]!
    const midpoint = { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 }
    return portSegments.every((segment) => pointSegmentDistance(midpoint, segment.a, segment.b) > PORT_EDGE_CLEARANCE)
  })
  const chains = keptEdgeChains(ring, kept)
  const concrete = new InfrastructureStructuralMeshBuilder()
  const steel = new InfrastructureStructuralMeshBuilder()
  for (const chain of chains) {
    if (chainLength(chain) < 1) continue
    appendPolylinePrism(concrete, chain, elevationAt, 0.03, 0.27, -0.06, 0.55)
    appendPolylinePrism(steel, chain, elevationAt, 0.1, 0.17, 1.02, 1.1)
  }
  const provenance = { sourceId: junctionId, ownerId: junctionId, junctionId, rule: 'junction-continuity-parapet' }
  const meshes = [
    concrete.build(`junction-structure|${junctionId}|${componentIndex}|parapet`, 'bridge-parapet', 'parapet-concrete', provenance),
    steel.build(`junction-structure|${junctionId}|${componentIndex}|parapet-railing`, 'bridge-parapet', 'railing-steel', provenance),
  ]
  return meshes.filter((mesh): mesh is InfrastructureStructuralMesh => mesh !== undefined)
}

/** Maximal runs of consecutive kept boundary edges, merged across the ring seam. */
function keptEdgeChains(
  ring: Array<{ x: number; y: number }>,
  kept: boolean[],
): Array<Array<{ x: number; y: number }>> {
  if (kept.every(Boolean)) return [[...ring, ring[0]!]]
  const chains: Array<Array<{ x: number; y: number }>> = []
  const count = ring.length
  const firstSkipped = kept.findIndex((value) => !value)
  let chain: Array<{ x: number; y: number }> | undefined
  for (let step = 0; step < count; step++) {
    const index = (firstSkipped + step) % count
    if (kept[index]) {
      if (!chain) chain = [ring[index]!]
      chain.push(ring[(index + 1) % count]!)
    } else if (chain) {
      chains.push(chain)
      chain = undefined
    }
  }
  if (chain) chains.push(chain)
  return chains
}

function chainLength(chain: Array<{ x: number; y: number }>): number {
  let length = 0
  for (let index = 0; index < chain.length - 1; index++) {
    length += Math.hypot(chain[index + 1]!.x - chain[index]!.x, chain[index + 1]!.y - chain[index]!.y)
  }
  return length
}

/**
 * Sweeps one closed rectangular profile along a world-space polyline. Lateral offsets are
 * measured toward the polygon interior (left of travel on a counter-clockwise ring).
 */
function appendPolylinePrism(
  builder: InfrastructureStructuralMeshBuilder,
  chain: Array<{ x: number; y: number }>,
  elevationAt: (point: { x: number; y: number }) => number,
  nearOffset: number,
  farOffset: number,
  bottomHeight: number,
  topHeight: number,
): void {
  const rings = chain.map((point, index) => {
    const previous = chain[Math.max(0, index - 1)]!
    const next = chain[Math.min(chain.length - 1, index + 1)]!
    const direction = normalize2({ x: next.x - previous.x, y: next.y - previous.y })
    const left = { x: -direction.y, y: direction.x }
    const surfaceZ = elevationAt(point)
    const at = (offset: number, height: number): InfrastructurePoint => ({
      x: point.x + left.x * offset,
      y: point.y + left.y * offset,
      z: surfaceZ + height,
    })
    return [
      builder.addVertex(at(nearOffset, topHeight), index, 0),
      builder.addVertex(at(farOffset, topHeight), index, 1),
      builder.addVertex(at(farOffset, bottomHeight), index, 1),
      builder.addVertex(at(nearOffset, bottomHeight), index, 0),
    ]
  })
  for (let index = 0; index < rings.length - 1; index++) {
    const current = rings[index]!
    const next = rings[index + 1]!
    builder.addQuad(current[0]!, next[0]!, next[1]!, current[1]!)
    builder.addQuad(current[3]!, current[2]!, next[2]!, next[3]!)
    builder.addQuad(current[0]!, current[3]!, next[3]!, next[0]!)
    builder.addQuad(current[1]!, next[1]!, next[2]!, current[2]!)
  }
  if (rings.length > 1) {
    const first = rings[0]!
    const last = rings.at(-1)!
    builder.addQuad(first[0]!, first[1]!, first[2]!, first[3]!)
    builder.addQuad(last[3]!, last[2]!, last[1]!, last[0]!)
  }
}

function addCapEdges(
  edges: Map<string, { start: number; end: number; count: number }>,
  a: number,
  b: number,
  c: number,
): void {
  for (const [start, end] of [[a, b], [b, c], [c, a]]) {
    const key = start! < end! ? `${start}|${end}` : `${end}|${start}`
    const existing = edges.get(key)
    if (existing) existing.count++
    else edges.set(key, { start: start!, end: end!, count: 1 })
  }
}

function normalize2(vector: { x: number; y: number }): { x: number; y: number } {
  const magnitude = Math.hypot(vector.x, vector.y) || 1
  return { x: vector.x / magnitude, y: vector.y / magnitude }
}

function pointSegmentDistance(
  point: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const lengthSquared = abx * abx + aby * aby
  const t = lengthSquared < 1e-12
    ? 0
    : Math.max(0, Math.min(1, ((point.x - a.x) * abx + (point.y - a.y) * aby) / lengthSquared))
  return Math.hypot(point.x - (a.x + abx * t), point.y - (a.y + aby * t))
}

function pavementHeightSamples(road: Road): InfrastructurePoint[] {
  const sampledStations = stations(0, road.length, 1, true)
  return ([-1, 0, 1] as const).flatMap((side) => sampledStations.map((station) => {
    const extent = roadLateralExtentAt(road, station)
    const lateralOffset = side < 0 ? extent.minimumT : side > 0 ? extent.maximumT : 0
    return roadPoint(road, station, lateralOffset)
  }))
}

function normalizeRing(points: Array<{ x: number; y: number }>, hole: boolean): Array<{ x: number; y: number }> {
  const area = signedArea(points)
  const shouldReverse = hole ? area > 0 : area < 0
  return shouldReverse ? [...points].reverse() : [...points]
}

function signedArea(points: Array<{ x: number; y: number }>): number {
  let area = 0
  for (let index = 0; index < points.length; index++) {
    const current = points[index]!
    const next = points[(index + 1) % points.length]!
    area += current.x * next.y - next.x * current.y
  }
  return area / 2
}

function triangleArea(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}
