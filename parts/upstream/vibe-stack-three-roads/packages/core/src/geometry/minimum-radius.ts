const MINIMUM_RADIUS_ABSOLUTE_TOLERANCE = 0.01
const MINIMUM_RADIUS_RELATIVE_TOLERANCE = 1e-4

/** Avoids rejecting a radius for tiny relative solver and transform noise. */
export function isBelowMinimumRadius(radius: number, minimumRadius: number): boolean {
  const tolerance = Math.max(
    MINIMUM_RADIUS_ABSOLUTE_TOLERANCE,
    minimumRadius * MINIMUM_RADIUS_RELATIVE_TOLERANCE,
  )
  return radius < minimumRadius - tolerance
}
