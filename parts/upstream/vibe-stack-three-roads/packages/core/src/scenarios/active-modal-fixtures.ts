import type { RoadScenario } from './german-road-scenarios.ts'
import { t092CycleCrossingParallelZebraScenario } from './active-modal/t092-cycle-crossing-parallel-zebra.ts'
import { t093BikeLaneCrossesSlipLaneScenario } from './active-modal/t093-bike-lane-crosses-slip-lane.ts'
import { t094BusOnlyModalFilterScenario } from './active-modal/t094-bus-only-modal-filter.ts'
import { t097RaisedPedestrianTableJunctionScenario } from './active-modal/t097-raised-pedestrian-table-junction.ts'

export const activeModalFixtureScenarios: RoadScenario[] = [
  t092CycleCrossingParallelZebraScenario,
  t093BikeLaneCrossesSlipLaneScenario,
  t094BusOnlyModalFilterScenario,
  t097RaisedPedestrianTableJunctionScenario,
]
