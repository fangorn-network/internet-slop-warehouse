import type { RoadFacility } from '../facilities/facility-types.ts'
import {
  remapRangeAfterTrim,
  remapStationAfterTrim,
  type TrimmedRoadStationFrame,
} from './road-station-remap.ts'
import {
  fitRangeForAutomaticSplit,
  stationFrame,
  type AutomaticSplitFrame,
  type AutomaticSplitRangeResult,
} from './automatic-split-attachment-fit.ts'

const EPSILON = 1e-7
type RoadBoundFacility = Exclude<RoadFacility, { kind: 'protected-cycle-corner' }>

export function fitFacilityAfterAutomaticSplit(
  facility: RoadBoundFacility,
  split: AutomaticSplitFrame,
): AutomaticSplitRangeResult<RoadBoundFacility> {
  const [placement] = fitRangeForAutomaticSplit(facility, split)
  return {
    side: placement!.side,
    value: fitFacilitySpan(
      placement!.value,
      facility,
      stationFrame(split, placement!.side),
    ),
  }
}

export function fitFacilityAfterTrim(
  facility: RoadBoundFacility,
  frame: TrimmedRoadStationFrame,
): RoadBoundFacility {
  return fitFacilitySpan(remapRangeAfterTrim(facility, frame), facility, frame)
}

function fitFacilitySpan(
  value: RoadBoundFacility,
  source: RoadBoundFacility,
  frame: TrimmedRoadStationFrame,
): RoadBoundFacility {
  const span = value.sEnd - value.sStart
  if (value.kind === 'raised-table') {
    return {
      ...value,
      config: {
        ...value.config,
        rampLength: Math.min(value.config.rampLength, Math.max(EPSILON, span * 0.5)),
      },
    }
  }
  if (value.kind === 'traffic-calming-gateway') {
    const transitionLength = Math.min(value.config.transitionLength, span * 0.5)
    const plateauStart = value.sStart + transitionLength
    const regulationEnd = source.kind === 'traffic-calming-gateway'
      ? remapStationAfterTrim(source.config.regulationEnd, frame)
      : value.config.regulationEnd
    return {
      ...value,
      config: {
        ...value.config,
        transitionLength,
        regulationEnd: Math.min(
          frame.length,
          Math.max(value.sEnd, plateauStart + EPSILON, regulationEnd),
        ),
      },
    }
  }
  if (value.kind === 'parking-run') {
    const transitionLength = Math.min(value.config.transitionLength ?? 0, Math.max(0, span * 0.5))
    const plateauLength = span - transitionLength
    return {
      ...value,
      config: {
        ...value.config,
        ...(value.config.transitionLength === undefined ? {} : { transitionLength }),
        stallLength: Math.min(value.config.stallLength, plateauLength),
        spacing: Math.min(value.config.spacing, plateauLength),
      },
    }
  }
  if (value.kind === 'bus-bay'
    || value.kind === 'loading-bay'
    || value.kind === 'emergency-lay-by'
    || value.kind === 'tram-stop-island') {
    return clampOptionalTransition(value, span)
  }
  return value
}

function clampOptionalTransition<
  T extends RoadBoundFacility & { config: { transitionLength?: number } },
>(value: T, span: number): T {
  if (value.config.transitionLength === undefined) return value
  return {
    ...value,
    config: {
      ...value.config,
      transitionLength: Math.min(value.config.transitionLength, Math.max(0, span * 0.5)),
    },
  }
}
