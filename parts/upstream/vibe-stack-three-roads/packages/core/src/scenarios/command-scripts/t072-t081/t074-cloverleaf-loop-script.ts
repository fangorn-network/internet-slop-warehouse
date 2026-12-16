import type { RoadCommand } from '../../../authoring-session/session-types.ts'
import type { GeometrySegment } from '../../../model.ts'
import { makeLineSegment } from '../../../geometry/reference-line.ts'
import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { buildT074LoopGeometry, T074_LAYOUT } from '../../canonical/cloverleaf-loop-layout.ts'
import { t074LoopElevation, t074LoopSuperelevation } from '../../canonical/cloverleaf-loop-profile.ts'
import {
  t074LoopOffRampTemplate,
  t074LoopOnRampTemplate,
  t074MainlineEntryTemplate,
  t074MainlineExitTemplate,
  t074MainlineGoreCoreTemplate,
  t074MainlineTwoLaneTemplate,
} from '../../canonical/cloverleaf-loop-templates.ts'
import { directTerminal } from './script-support.ts'

const main = t074MainlineTwoLaneTemplate()
const gore = t074MainlineGoreCoreTemplate()
const exit = t074MainlineExitTemplate()
const entry = t074MainlineEntryTemplate()
const loopOff = t074LoopOffRampTemplate()
const loopOn = t074LoopOnRampTemplate()
const northInLength = T074_LAYOUT.loopEndY - T074_LAYOUT.verticalStartY

export const t074CloverleafLoopScript: CanonicalRoadCommandScript = {
  id: 'command-t074-cloverleaf-loop-ramp',
  name: 'T074 cloverleaf 270 degree loop ramp',
  presetIds: [],
  templates: [main, gore, exit, entry, loopOff, loopOn],
  commands: [
    draw('t074-eastbound-in', [
      makeLineSegment(
        0,
        T074_LAYOUT.horizontalStartX,
        T074_LAYOUT.eastboundReferenceY,
        0,
        -T074_LAYOUT.horizontalStartX,
      ),
    ], [
      { templateId: main.id, s: 0 },
      {
        templateId: exit.id,
        s: T074_LAYOUT.exitTransitionStart,
        transitionLength: T074_LAYOUT.exitTransitionLength,
      },
    ], 0),
    draw('t074-eastbound-out', [
      makeLineSegment(0, 0, T074_LAYOUT.eastboundReferenceY, 0, T074_LAYOUT.horizontalEndX),
    ], [
      { templateId: gore.id, s: 0 },
      {
        templateId: main.id,
        s: T074_LAYOUT.goreShoulderInset,
        transitionLength: T074_LAYOUT.goreShoulderTransitionLength,
      },
    ], 0),
    draw('t074-westbound', [
      makeLineSegment(
        0,
        T074_LAYOUT.horizontalEndX,
        T074_LAYOUT.westboundReferenceY,
        Math.PI,
        T074_LAYOUT.horizontalEndX - T074_LAYOUT.horizontalStartX,
      ),
    ], [{ templateId: main.id, s: 0 }], 0),
    draw('t074-northbound-in', [
      makeLineSegment(
        0,
        T074_LAYOUT.northboundReferenceX,
        T074_LAYOUT.verticalStartY,
        Math.PI / 2,
        northInLength,
      ),
    ], [
      { templateId: main.id, s: 0 },
      {
        templateId: gore.id,
        s: northInLength - T074_LAYOUT.goreShoulderTransitionLength - T074_LAYOUT.goreShoulderInset,
        transitionLength: T074_LAYOUT.goreShoulderTransitionLength,
      },
    ], T074_LAYOUT.bridgeElevation),
    draw('t074-northbound-out', [
      makeLineSegment(
        0,
        T074_LAYOUT.northboundReferenceX,
        T074_LAYOUT.loopEndY,
        Math.PI / 2,
        T074_LAYOUT.verticalEndY - T074_LAYOUT.loopEndY,
      ),
    ], [
      { templateId: entry.id, s: 0 },
      {
        templateId: main.id,
        s: T074_LAYOUT.entryTransitionLength,
        transitionLength: T074_LAYOUT.entryTransitionLength,
      },
    ], T074_LAYOUT.bridgeElevation),
    draw('t074-southbound', [
      makeLineSegment(
        0,
        T074_LAYOUT.southboundReferenceX,
        T074_LAYOUT.verticalEndY,
        -Math.PI / 2,
        T074_LAYOUT.verticalEndY - T074_LAYOUT.verticalStartY,
      ),
    ], [{ templateId: main.id, s: 0 }], T074_LAYOUT.bridgeElevation),
    {
      type: 'draw',
      stroke: {
        id: 't074-loop',
        name: 't074-loop',
        geometry: buildT074LoopGeometry(),
        elevation: t074LoopElevation(),
        superelevation: t074LoopSuperelevation(),
        templateSpans: [
          { templateId: loopOff.id, s: 0 },
          { templateId: loopOn.id, s: T074_LAYOUT.loopLength / 2 },
        ],
      },
    },
    directTerminal(
      't074-loop-split',
      'split',
      't074-eastbound-in',
      't074-eastbound-out',
      't074-loop',
      'auxiliary',
      'ramp',
    ),
    directTerminal(
      't074-loop-merge',
      'merge',
      't074-northbound-in',
      't074-northbound-out',
      't074-loop',
      'auxiliary',
      'ramp',
    ),
    ...[342, 376].map((s) => arrow('t074-eastbound-in', 'auxiliary', 'right', s)),
    ...[42, 82].map((s) => arrow('t074-northbound-out', 'auxiliary', 'merge-left', s)),
    ...bridgeStructures(),
    ...gradeSeparations(),
  ],
}

function draw(
  id: string,
  geometry: GeometrySegment[],
  templateSpans: Array<{ templateId: string; s: number; transitionLength?: number }>,
  elevation: number,
): RoadCommand {
  return {
    type: 'draw',
    stroke: {
      id,
      name: id,
      geometry,
      elevation: [{ s: 0, a: elevation, b: 0, c: 0, d: 0 }],
      templateSpans,
    },
  }
}

function arrow(
  roadId: string,
  laneRole: string,
  direction: 'right' | 'merge-left',
  s: number,
): RoadCommand {
  return {
    type: 'add-marking',
    marking: {
      id: `${roadId}-${direction}-${s}`,
      roadId,
      laneRole,
      kind: 'arrow',
      arrow: direction,
      s,
    },
  }
}

function gradeSeparations(): RoadCommand[] {
  return ([
    ['t074-northbound-out', 't074-eastbound-in'],
    ['t074-northbound-out', 't074-westbound'],
    ['t074-southbound', 't074-eastbound-in'],
    ['t074-southbound', 't074-westbound'],
  ] as const).map(([upperRoadId, lowerRoadId]) => {
    const upperS = upperCrossingStation(upperRoadId, lowerRoadId)
    return {
      type: 'add-grade-separation',
      gradeSeparation: {
        id: `${upperRoadId}-over-${lowerRoadId}`,
        structureId: bridgeId(upperRoadId),
        upperRoad: { roadId: upperRoadId, s: upperS },
        lowerRoad: { roadId: lowerRoadId, s: lowerCrossingStation(lowerRoadId, upperRoadId) },
        kind: 'bridge',
        deckThickness: T074_LAYOUT.deckThickness,
        minimumClearance: T074_LAYOUT.minimumClearance,
        deckExtent: upperBridgeRange(upperRoadId),
      },
    }
  })
}

function bridgeStructures(): RoadCommand[] {
  return (['t074-northbound-out', 't074-southbound'] as const).map((roadId) => {
    const range = upperBridgeRange(roadId)
    return {
      type: 'add-road-structure',
      structure: {
        id: bridgeId(roadId),
        roadId,
        kind: 'bridge',
        sStart: range.sStart,
        sEnd: range.sEnd,
        deckTMin: -12,
        deckTMax: 12,
        lateralExtentMode: 'road-surface',
        structuralThickness: T074_LAYOUT.deckThickness,
        minimumLateralClearance: 0.5,
      },
    }
  })
}

function bridgeId(roadId: 't074-northbound-out' | 't074-southbound'): string {
  return `${roadId}-crossing-bridge`
}

function upperBridgeRange(roadId: 't074-northbound-out' | 't074-southbound') {
  const first = upperCrossingStation(roadId, 't074-eastbound-in')
  const second = upperCrossingStation(roadId, 't074-westbound')
  return { sStart: Math.min(first, second) - 14, sEnd: Math.max(first, second) + 14 }
}

function upperCrossingStation(
  upperRoadId: 't074-northbound-out' | 't074-southbound',
  lowerRoadId: 't074-eastbound-in' | 't074-westbound',
): number {
  const y = lowerRoadId === 't074-eastbound-in'
    ? T074_LAYOUT.eastboundReferenceY
    : T074_LAYOUT.westboundReferenceY
  return upperRoadId === 't074-northbound-out'
    ? y - T074_LAYOUT.loopEndY
    : T074_LAYOUT.verticalEndY - y
}

function lowerCrossingStation(
  lowerRoadId: 't074-eastbound-in' | 't074-westbound',
  upperRoadId: 't074-northbound-out' | 't074-southbound',
): number {
  const x = upperRoadId === 't074-northbound-out'
    ? T074_LAYOUT.northboundReferenceX
    : T074_LAYOUT.southboundReferenceX
  return lowerRoadId === 't074-eastbound-in'
    ? x - T074_LAYOUT.horizontalStartX
    : T074_LAYOUT.horizontalEndX - x
}
