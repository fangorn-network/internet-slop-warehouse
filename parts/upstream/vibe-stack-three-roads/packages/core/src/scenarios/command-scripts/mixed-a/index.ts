export { t007ZeroLengthCleanupScript } from './t007-zero-length-cleanup-script.ts'
export { t008NearlyParallelScript } from './t008-nearly-parallel-script.ts'
export { t010BridgeCrest, t010BridgeCrestScript } from './t010-bridge-crest-script.ts'
export {
  t018DrivewayClearZones,
  t018ParkingInterruptionsScript,
} from './t018-parking-interruptions-script.ts'
export { t019TramReservationScript } from './t019-tram-reservation-script.ts'

import { t007ZeroLengthCleanupScript } from './t007-zero-length-cleanup-script.ts'
import { t008NearlyParallelScript } from './t008-nearly-parallel-script.ts'
import { t010BridgeCrestScript } from './t010-bridge-crest-script.ts'
import { t018ParkingInterruptionsScript } from './t018-parking-interruptions-script.ts'
import { t019TramReservationScript } from './t019-tram-reservation-script.ts'

export const mixedACommandScripts = [
  t007ZeroLengthCleanupScript,
  t008NearlyParallelScript,
  t010BridgeCrestScript,
  t018ParkingInterruptionsScript,
  t019TramReservationScript,
]
