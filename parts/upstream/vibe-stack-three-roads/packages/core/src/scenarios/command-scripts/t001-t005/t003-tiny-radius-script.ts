import type { RoadTemplate } from '../../../authoring-document/document.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

const residentialTemplate: RoadTemplate = {
  id: 't003-residential-profile',
  name: 'Narrow German residential street',
  designLimits: {
    designSpeedKph: 20,
    minimumHorizontalRadius: 12,
    minimumLaneCenterRadius: 10,
    maximumGrade: 0.12,
    maximumSuperelevation: 0.04,
    maximumCurvatureRate: 0.021,
    minimumSpiralLength: 4,
    requireCurvatureContinuity: true,
  },
  lanes: ['left', 'right'].flatMap((sideValue) => {
    const side = sideValue as 'left' | 'right'
    return [{
      role: `${side}-driving`, side, order: 1, type: 'driving' as const, width: 2.75,
      access: ['car', 'bicycle', 'emergency'],
    }, {
      role: `${side}-sidewalk`, side, order: 2, type: 'sidewalk' as const, width: 2,
      direction: 'both' as const, level: true, access: ['pedestrian'],
      boundaryMarkings: [{ id: `t003-${side}-curb`, kind: 'curb' as const, boundary: 'inner' as const, width: 0.14, laneChange: 'none' as const }],
    }]
  }),
}

export const t003TinyRadiusCommandScript: CanonicalRoadCommandScript = {
  id: 'canonical-t003-tiny-radius-residential-bend',
  name: 'T003 tiny-radius residential bend',
  presetIds: [],
  templates: [residentialTemplate],
  commands: [{
    type: 'draw',
    stroke: {
      id: 't003-residential-street',
      name: 'T003 residential ninety-degree bend',
      templateSpans: [{ templateId: residentialTemplate.id, s: 0 }],
    },
    designAlignment: {
      id: 't003-residential-alignment',
      start: { x: 0, y: 0, heading: 0 },
      limits: residentialTemplate.designLimits,
      elements: [
        { id: 'approach', kind: 'line', length: 18 },
        { id: 'bend', kind: 'turn', deflection: Math.PI / 2, radius: 12, transitionLength: 4 },
        { id: 'departure', kind: 'line', length: 18 },
      ],
    },
  }],
}
