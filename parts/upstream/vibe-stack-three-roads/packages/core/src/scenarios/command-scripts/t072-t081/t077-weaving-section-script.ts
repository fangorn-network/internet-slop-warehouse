import type { CanonicalRoadCommandScript } from '../command-script-types.ts'
import { makeLineSegment } from '../../../geometry/reference-line.ts'
import type { GeometrySegment } from '../../../model.ts'
import {
  buildT077OffRampGeometry,
  buildT077OnRampGeometry,
  T077_LAYOUT,
} from '../../canonical/weaving-section-layout.ts'
import {
  t077MainlineGoreCoreTemplate,
  t077MainlineTwoTemplate,
  t077MainlineWeaveTemplate,
  t077OffRampTemplate,
  t077OnRampTemplate,
} from '../../canonical/weaving-section-templates.ts'
import { directTerminal } from './script-support.ts'

const main = t077MainlineTwoTemplate()
const gore = t077MainlineGoreCoreTemplate()
const weaving = t077MainlineWeaveTemplate()
const onRamp = t077OnRampTemplate()
const offRamp = t077OffRampTemplate()

export const t077WeavingSectionScript: CanonicalRoadCommandScript = {
  id: 'command-t077-weaving-section',
  name: 'T077 bounded motorway weaving section',
  presetIds: [],
  templates: [main, gore, weaving, onRamp, offRamp],
  commands: [
    draw('t077-main-in', [makeLineSegment(0, 0, 0, 0, T077_LAYOUT.mainlineRun)], [
      { templateId: main.id, s: 0 },
      {
        templateId: gore.id,
        s: T077_LAYOUT.mainlineRun - T077_LAYOUT.goreTransitionLength - T077_LAYOUT.goreInset,
        transitionLength: T077_LAYOUT.goreTransitionLength,
      },
    ]),
    draw('t077-on-ramp', buildT077OnRampGeometry(), [{ templateId: onRamp.id, s: 0 }]),
    draw('t077-weaving-mainline', [
      makeLineSegment(0, T077_LAYOUT.mainlineRun, 0, 0, T077_LAYOUT.weavingLength),
    ], [{ templateId: weaving.id, s: 0 }]),
    draw('t077-main-out', [
      makeLineSegment(
        0,
        T077_LAYOUT.mainlineRun + T077_LAYOUT.weavingLength,
        0,
        0,
        T077_LAYOUT.mainlineRun,
      ),
    ], [
      { templateId: gore.id, s: 0 },
      { templateId: main.id, s: T077_LAYOUT.goreInset, transitionLength: T077_LAYOUT.goreTransitionLength },
    ]),
    draw('t077-off-ramp', buildT077OffRampGeometry(), [{ templateId: offRamp.id, s: 0 }]),
    directTerminal('t077-entry', 'merge', 't077-main-in', 't077-weaving-mainline', 't077-on-ramp', 'weaving-lane', 'ramp'),
    directTerminal('t077-exit', 'split', 't077-weaving-mainline', 't077-main-out', 't077-off-ramp', 'weaving-lane', 'ramp'),
    {
      type: 'add-weaving-section',
      weavingSection: {
        id: 't077-weaving',
        roadId: 't077-weaving-mainline',
        sStart: 0,
        sEnd: T077_LAYOUT.weavingLength,
        throughLaneRole: 'outer-through',
        weavingLaneRole: 'weaving-lane',
        entryJunctionId: 't077-entry',
        entryManeuverId: 't077-entry-ramp',
        exitJunctionId: 't077-exit',
        exitManeuverId: 't077-exit-ramp',
        minimumLength: T077_LAYOUT.minimumWeavingLength,
      },
    },
    ...(['merge-left', 'right'] as const).flatMap((arrow, arrowIndex) =>
      (arrowIndex === 0 ? [35, 75] : [115, 155]).map((s) => ({
        type: 'add-marking' as const,
        marking: {
          id: `t077-weaving-${arrow}-${s}`,
          roadId: 't077-weaving-mainline',
          laneRole: 'weaving-lane',
          kind: 'arrow' as const,
          arrow,
          s,
        },
      }))),
  ],
}

function draw(
  id: string,
  geometry: GeometrySegment[],
  templateSpans: Array<{ templateId: string; s: number; transitionLength?: number }>,
) {
  return {
    type: 'draw' as const,
    stroke: { id, name: id, geometry, templateSpans },
  }
}
