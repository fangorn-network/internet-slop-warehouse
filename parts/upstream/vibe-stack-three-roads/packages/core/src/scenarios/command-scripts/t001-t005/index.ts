export { t001AsymmetricLaneCommandScript } from './t001-asymmetric-lane-script.ts'
export { t002LongSCurveCommandScript } from './t002-long-s-curve-script.ts'
export { t003TinyRadiusCommandScript } from './t003-tiny-radius-script.ts'
export { t004CompoundCurveCommandScript } from './t004-compound-curve-script.ts'
export { t005ReverseCurveCommandScript } from './t005-reverse-curve-script.ts'

import { t001AsymmetricLaneCommandScript } from './t001-asymmetric-lane-script.ts'
import { t002LongSCurveCommandScript } from './t002-long-s-curve-script.ts'
import { t003TinyRadiusCommandScript } from './t003-tiny-radius-script.ts'
import { t004CompoundCurveCommandScript } from './t004-compound-curve-script.ts'
import { t005ReverseCurveCommandScript } from './t005-reverse-curve-script.ts'

export const t001T005CommandScripts = [
  t001AsymmetricLaneCommandScript,
  t002LongSCurveCommandScript,
  t003TinyRadiusCommandScript,
  t004CompoundCurveCommandScript,
  t005ReverseCurveCommandScript,
] as const
