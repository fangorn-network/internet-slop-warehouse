const FULL_TURN = Math.PI * 2

export function normalizeRoundaboutAngle(angle: number): number {
  let normalized = angle % FULL_TURN
  if (normalized < 0) normalized += FULL_TURN
  return normalized
}

export function roundaboutAngleAfter(angle: number, previous: number): number {
  let result = normalizeRoundaboutAngle(angle)
  while (result <= previous + 1e-9) result += FULL_TURN
  return result
}
