import type { RoadScenario } from './german-road-scenarios.ts'
import { t042OffsetCrossIntersectionScenario } from './junctions/t042-offset-cross-intersection.ts'
import { t043CurvedStemTJunctionScenario } from './junctions/t043-curved-stem-t-junction.ts'
import { t044TJunctionLeftTurnPocketScenario } from './junctions/t044-t-junction-left-turn-pocket.ts'
import { t046FiveArmTramJunctionScenario } from './junctions/t046-five-arm-tram-junction.ts'
import { t049ChannelizedLeftTurnScenario } from './junctions/t049-channelized-left-turn.ts'
import { t050ProtectedMedianCrossingScenario } from './junctions/t050-protected-median-crossing.ts'
import { t051NoLeftTurnScenario } from './junctions/t051-no-left-turn.ts'
import { t052BusOnlyRightTurnScenario } from './junctions/t052-bus-only-right-turn.ts'
import { t053TramOnlyConnectorScenario } from './junctions/t053-tram-only-connector.ts'
import { t059SuperelevatedCurveJunctionScenario } from './junctions/t059-superelevated-curve-junction.ts'
import { t060JunctionAfterLaneInsertionScenario } from './junctions/t060-junction-after-lane-insertion.ts'

export const junctionFixtureScenarios: RoadScenario[] = [
  t042OffsetCrossIntersectionScenario,
  t043CurvedStemTJunctionScenario,
  t044TJunctionLeftTurnPocketScenario,
  t046FiveArmTramJunctionScenario,
  t049ChannelizedLeftTurnScenario,
  t050ProtectedMedianCrossingScenario,
  t051NoLeftTurnScenario,
  t052BusOnlyRightTurnScenario,
  t053TramOnlyConnectorScenario,
  t059SuperelevatedCurveJunctionScenario,
  t060JunctionAfterLaneInsertionScenario,
]
