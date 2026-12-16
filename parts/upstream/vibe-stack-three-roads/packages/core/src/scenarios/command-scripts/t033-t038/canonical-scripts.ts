import type { CanonicalRoadCommandScript } from "../command-script-types.ts"
import { t033CommandScript } from "./t033-bus-bay.ts"
import { t034CommandScript } from "./t034-curbside-bus-stop.ts"
import { t035CommandScript } from "./t035-school-crossing.ts"
import { t036CommandScript } from "./t036-thirty-zone-gateway.ts"
import { t037CommandScript } from "./t037-contraflow-bike.ts"
import { t038CommandScript } from "./t038-cul-de-sac-turning-head.ts"

export const t033T038CommandScripts: CanonicalRoadCommandScript[] = [
  t033CommandScript,
  t034CommandScript,
  t035CommandScript,
  t036CommandScript,
  t037CommandScript,
  t038CommandScript,
]
