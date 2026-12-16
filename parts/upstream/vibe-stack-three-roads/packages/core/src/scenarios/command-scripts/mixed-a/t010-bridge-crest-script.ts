import { makeCubicElevationTransition } from '../../../geometry/elevation-profile.ts'
import { makeLineSegment } from '../../../geometry/reference-line.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'

export const t010BridgeCrest = {
  roadLength: 200,
  crestStart: 80,
  crestEnd: 120,
  crestStation: 100,
  approachGrade: 0.06,
  springElevation: 4.8,
  bridgeStart: 70,
  bridgeEnd: 130,
} as const

export const t010BridgeCrestScript: CanonicalRoadCommandScript = {
  id: 'command-t010-bridge-crest',
  name: 'T010 bridge ramp vertical crest',
  presetIds: [],
  templates: [{
    id: 't010-bridge-template',
    name: 'T010 two-way bridge deck',
    designLimits: { designSpeedKph: 70, maximumGrade: 0.07 },
    lanes: [
      {
        role: 'westbound', side: 'left', order: 1, type: 'driving', width: 3.25,
        boundaryMarkings: [{ id: 't010-west-center', kind: 'solid', boundary: 'inner', width: 0.12 }],
      },
      {
        role: 'left-shoulder', side: 'left', order: 2, type: 'shoulder', width: 0.75,
        boundaryMarkings: [{ id: 't010-left-edge', kind: 'edge', boundary: 'outer', width: 0.15 }],
      },
      {
        role: 'eastbound', side: 'right', order: 1, type: 'driving', width: 3.25,
        boundaryMarkings: [{ id: 't010-east-center', kind: 'solid', boundary: 'inner', width: 0.12 }],
      },
      {
        role: 'right-shoulder', side: 'right', order: 2, type: 'shoulder', width: 0.75,
        boundaryMarkings: [{ id: 't010-right-edge', kind: 'edge', boundary: 'outer', width: 0.15 }],
      },
    ],
  }],
  commands: [
    {
      type: 'draw',
      stroke: {
        id: 't010-bridge-road',
        geometry: [makeLineSegment(0, 0, 0, 0, t010BridgeCrest.roadLength)],
        templateSpans: [{ templateId: 't010-bridge-template', s: 0 }],
      },
    },
    {
      type: 'edit-vertical-profile',
      strokeId: 't010-bridge-road',
      elevation: [
        { s: 0, a: 0, b: t010BridgeCrest.approachGrade, c: 0, d: 0 },
        makeCubicElevationTransition({
          s: t010BridgeCrest.crestStart,
          length: t010BridgeCrest.crestEnd - t010BridgeCrest.crestStart,
          startElevation: t010BridgeCrest.springElevation,
          endElevation: t010BridgeCrest.springElevation,
          startGrade: t010BridgeCrest.approachGrade,
          endGrade: -t010BridgeCrest.approachGrade,
        }),
        {
          s: t010BridgeCrest.crestEnd,
          a: t010BridgeCrest.springElevation,
          b: -t010BridgeCrest.approachGrade,
          c: 0,
          d: 0,
        },
      ],
    },
    {
      type: 'add-road-structure',
      structure: {
        id: 't010-bridge-deck',
        name: 'T010 bridge deck across vertical crest',
        roadId: 't010-bridge-road',
        kind: 'bridge',
        sStart: t010BridgeCrest.bridgeStart,
        sEnd: t010BridgeCrest.bridgeEnd,
        deckTMin: -4.8,
        deckTMax: 4.8,
        structuralThickness: 0.9,
        minimumLateralClearance: 0.8,
      },
    },
  ],
}
