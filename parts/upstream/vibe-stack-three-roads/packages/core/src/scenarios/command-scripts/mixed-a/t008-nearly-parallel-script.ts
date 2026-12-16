import { makeLineSegment } from '../../../geometry/reference-line.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const serviceRoadHeading = Math.atan2(0.02, 40)

export const t008NearlyParallelScript: CanonicalRoadCommandScript = {
  id: 'command-t008-nearly-parallel-roads',
  name: 'T008 nearly parallel roads without a false junction',
  presetIds: [],
  templates: [{
    id: 't008-two-way',
    lanes: [
      {
        role: 'westbound', side: 'left', order: 1, type: 'driving', width: 2.8,
        boundaryMarkings: [
          { id: 't008-center-line', kind: 'broken', boundary: 'inner', width: 0.12 },
          { id: 't008-west-edge', kind: 'edge', boundary: 'outer', width: 0.15 },
        ],
      },
      {
        role: 'eastbound', side: 'right', order: 1, type: 'driving', width: 2.8,
        boundaryMarkings: [{ id: 't008-east-edge', kind: 'edge', boundary: 'outer', width: 0.15 }],
      },
    ],
  }],
  commands: [
    drawParallelRoad('t008-main-street', 0, 0),
    drawParallelRoad('t008-service-road', 0.48, serviceRoadHeading),
  ],
}

function drawParallelRoad(id: string, y: number, heading: number) {
  return {
    type: 'draw' as const,
    stroke: {
      id,
      geometry: [makeLineSegment(0, 0, y, heading, 90)],
      templateSpans: [{ templateId: 't008-two-way', s: 0 }],
    },
  }
}
