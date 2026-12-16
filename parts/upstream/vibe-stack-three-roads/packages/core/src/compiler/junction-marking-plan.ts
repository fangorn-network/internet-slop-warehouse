import type {
  JunctionIntent,
  JunctionMarkingGeneration,
  JunctionMarkingPlanIntent,
} from '../authoring-document/document.ts'

export interface ResolvedJunctionMarkingPlan {
  rules: JunctionMarkingPlanIntent['rules']
  controlLines: JunctionMarkingGeneration
  laneArrows: JunctionMarkingGeneration
  connectorSeparators: JunctionMarkingGeneration
  throughContinuity: JunctionMarkingGeneration
  priorityStraightContinuity: JunctionMarkingGeneration
  dedicatedTurnContinuity: JunctionMarkingGeneration
  signalTurnContinuity: JunctionMarkingGeneration
}

const GERMAN_DEFAULT: ResolvedJunctionMarkingPlan = {
  rules: 'german',
  controlLines: 'derive',
  laneArrows: 'derive',
  connectorSeparators: 'derive',
  throughContinuity: 'derive',
  priorityStraightContinuity: 'derive',
  dedicatedTurnContinuity: 'derive',
  signalTurnContinuity: 'derive',
}

export function resolveJunctionMarkingPlan(junction: JunctionIntent): ResolvedJunctionMarkingPlan {
  return {
    ...GERMAN_DEFAULT,
    ...junction.markingPlan,
  }
}
