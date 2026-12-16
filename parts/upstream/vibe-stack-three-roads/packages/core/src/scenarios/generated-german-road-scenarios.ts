import type { Lane, RoadNetwork } from '../model.ts'
import { addRoad, createLane, createRoadNetwork } from '../authoring/network-builder.ts'
import { makeArcSegment, makeLineSegment } from '../geometry/reference-line.ts'
import type { RoadScenario } from './german-road-scenarios.ts'
import { applyLaneMarkingProfile, type LaneMarkingProfile } from './scenario-markings.ts'

interface GeneratedScenarioTemplate {
  id: string
  name: string
  category: RoadScenario['category']
  tags: string[]
  length: number
  lanes: () => Lane[]
  markings?: LaneMarkingProfile
  curvature?: number
}

const templates: GeneratedScenarioTemplate[] = [
  {
    id: 'living-street-one-way',
    name: 'Living Street one way',
    category: 'living-street',
    tags: ['shared', 'low-speed', 'one-way'],
    length: 70,
    lanes: () => [createLane(0, 'center'), createLane(1, 'shared', 4.2)],
    markings: {},
  },
  {
    id: 'living-street-two-way',
    name: 'Living Street two way',
    category: 'living-street',
    tags: ['shared', 'low-speed', 'two-way'],
    length: 80,
    lanes: () => [createLane(0, 'center'), createLane(1, 'shared', 4), createLane(-1, 'shared', 4)],
    markings: {},
  },
  {
    id: 'country-lane-single-track',
    name: 'Country Lane single track',
    category: 'country-lane',
    tags: ['rural', 'single-track'],
    length: 130,
    lanes: () => [createLane(0, 'center'), createLane(1, 'driving', 3.2)],
    markings: {},
  },
  {
    id: 'country-lane-two-way',
    name: 'Country Lane two way',
    category: 'country-lane',
    tags: ['rural', 'two-way'],
    length: 150,
    lanes: () => [createLane(0, 'center'), createLane(1, 'driving', 2.8), createLane(-1, 'driving', 2.8)],
    markings: {},
    curvature: 1 / 220,
  },
  {
    id: 'urban-parking',
    name: 'Urban street with parking',
    category: 'arterial-road',
    tags: ['urban', 'parking'],
    length: 100,
    lanes: () => [createLane(0, 'center'), createLane(1, 'driving', 3.1), createLane(2, 'parking', 2.1), createLane(-1, 'driving', 3.1), createLane(-2, 'parking', 2.1)],
    markings: { center: 'broken', dividers: true, edges: true },
  },
  {
    id: 'urban-cycle',
    name: 'Urban street with cycle tracks',
    category: 'active-mobility',
    tags: ['urban', 'cycle'],
    length: 100,
    lanes: () => [createLane(0, 'center'), createLane(1, 'driving', 3.1), createLane(2, 'biking', 1.8), createLane(-1, 'driving', 3.1), createLane(-2, 'biking', 1.8)],
    markings: { center: 'broken', dividers: true, edges: true },
  },
  {
    id: 'federal-road-standard',
    name: 'Federal Road standard',
    category: 'federal-road',
    tags: ['rural', 'priority'],
    length: 180,
    lanes: () => [createLane(0, 'center'), createLane(1, 'driving', 3.5), createLane(-1, 'driving', 3.5)],
    markings: { center: 'broken', edges: true },
  },
  {
    id: 'federal-road-shoulder',
    name: 'Federal Road with shoulders',
    category: 'federal-road',
    tags: ['rural', 'shoulder'],
    length: 190,
    lanes: () => [createLane(0, 'center'), createLane(1, 'driving', 3.5), createLane(2, 'shoulder', 1.5), createLane(-1, 'driving', 3.5), createLane(-2, 'shoulder', 1.5)],
    markings: { center: 'broken', dividers: true, edges: true },
  },
  {
    id: 'motorway-two-lane',
    name: 'Motorway two lane carriageway',
    category: 'motorway',
    tags: ['access-controlled', 'multi-lane'],
    length: 240,
    lanes: () => [createLane(0, 'center'), createLane(-1, 'driving', 3.75), createLane(-2, 'driving', 3.75), createLane(-3, 'shoulder', 3)],
    markings: { dividers: true, edges: true },
  },
  {
    id: 'motorway-three-lane',
    name: 'Motorway three lane carriageway',
    category: 'motorway',
    tags: ['access-controlled', 'multi-lane'],
    length: 260,
    lanes: () => [createLane(0, 'center'), createLane(-1, 'driving', 3.75), createLane(-2, 'driving', 3.75), createLane(-3, 'driving', 3.75), createLane(-4, 'shoulder', 3)],
    markings: { dividers: true, edges: true },
  },
  {
    id: 'ramp-entry',
    name: 'Entry ramp lane',
    category: 'ramp',
    tags: ['ramp', 'entry'],
    length: 130,
    lanes: () => [createLane(0, 'center'), createLane(-1, 'driving', 3.75), createLane(-2, 'entry', 3.5)],
    markings: { dividers: true, edges: true },
  },
  {
    id: 'ramp-exit',
    name: 'Exit ramp lane',
    category: 'ramp',
    tags: ['ramp', 'exit'],
    length: 130,
    lanes: () => [createLane(0, 'center'), createLane(-1, 'driving', 3.75), createLane(-2, 'exit', 3.5)],
    markings: { dividers: true, edges: true },
  },
]

export const generatedGermanRoadScenarios: RoadScenario[] = templates.flatMap((template) =>
  Array.from({ length: 9 }, (_, variantIndex) => buildGeneratedScenario(template, variantIndex + 1)),
)

function buildGeneratedScenario(template: GeneratedScenarioTemplate, variant: number): RoadScenario {
  const id = `de-generated-${template.id}-${String(variant).padStart(2, '0')}`
  return {
    id,
    name: `${template.name} variant ${variant}`,
    country: 'DE',
    category: template.category,
    tags: [...template.tags, `variant-${variant}`],
    build: () => buildNetwork(id, template, variant),
  }
}

function buildNetwork(id: string, template: GeneratedScenarioTemplate, variant: number): RoadNetwork {
  const length = template.length + variant * 6
  const curvature = variant % 3 === 0 ? (template.curvature ?? 1 / (220 + variant * 20)) : template.curvature
  let network = createRoadNetwork({ id, name: id })
  network = addRoad(network, {
    id: 'road-0',
    referenceLine: {
      geometry: curvature
        ? [makeArcSegment(0, 0, 0, 0, length, curvature)]
        : [makeLineSegment(0, 0, 0, 0, length)],
    },
    laneSections: [{
      id: 'section-0',
      s: 0,
      lanes: applyLaneMarkingProfile(template.lanes(), template.markings),
    }],
  })
  return network
}
