import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const asymmetricUrbanTemplate: RoadTemplate = {
  id: 't001-asymmetric-urban-profile',
  name: 'Asymmetric German urban street',
  designLimits: {
    designSpeedKph: 50,
    minimumHorizontalRadius: 45,
    maximumGrade: 0.08,
    maximumSuperelevation: 0.07,
  },
  lanes: [
    {
      role: 'westbound-driving', side: 'left', order: 1, type: 'driving', width: 3.25,
      access: ['car', 'bus', 'emergency'],
      boundaryMarkings: [{ id: 't001-center-line', kind: 'broken', boundary: 'inner', width: 0.12 }],
    },
    {
      role: 'north-sidewalk', side: 'left', order: 2, type: 'sidewalk', width: 2,
      direction: 'both', level: true, access: ['pedestrian'],
      boundaryMarkings: [{ id: 't001-north-curb', kind: 'curb', boundary: 'inner', width: 0.14, laneChange: 'none' }],
    },
    { role: 'eastbound-driving', side: 'right', order: 1, type: 'driving', width: 3.25, access: ['car', 'bus', 'emergency'] },
    {
      role: 'south-parking', side: 'right', order: 2, type: 'parking', width: 2, direction: 'standard', access: ['car'],
      boundaryMarkings: [{ id: 't001-parking-edge', kind: 'broken', boundary: 'inner', width: 0.1 }],
    },
    {
      role: 'south-cycle-lane', side: 'right', order: 3, type: 'biking', width: 1.8, access: ['bicycle'],
      boundaryMarkings: [{ id: 't001-cycle-separator', kind: 'solid', boundary: 'inner', width: 0.12, laneChange: 'none' }],
    },
    {
      role: 'south-sidewalk', side: 'right', order: 4, type: 'sidewalk', width: 2.5,
      direction: 'both', level: true, access: ['pedestrian'],
      boundaryMarkings: [{ id: 't001-south-curb', kind: 'curb', boundary: 'inner', width: 0.14, laneChange: 'none' }],
    },
  ],
}

export const t001AsymmetricLaneCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t001-asymmetric-lane-layout',
  name: 'T001 asymmetric lane layout',
  presetIds: [],
  templates: [asymmetricUrbanTemplate],
  commands: [{
    type: 'draw',
    stroke: {
      id: 't001-urban-street',
      name: 'T001 asymmetric urban street',
      templateSpans: [{ templateId: asymmetricUrbanTemplate.id, s: 0 }],
    },
    designAlignment: {
      id: 't001-urban-alignment',
      start: { x: 0, y: 0, heading: 0 },
      elements: [{ id: 'straight', kind: 'line', length: 110 }],
      limits: asymmetricUrbanTemplate.designLimits,
    },
  }],
}
