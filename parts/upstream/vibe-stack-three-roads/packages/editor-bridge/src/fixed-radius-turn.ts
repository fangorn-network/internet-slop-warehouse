import type { RoadEditorPoint } from "./types.ts"

export interface FixedRadiusTurn {
  startHeading: number
  radius: number
  deflection: number
}

/** Fits the minor circular arc of an exact radius through two editor points. */
export function fixedRadiusTurn(
  start: RoadEditorPoint,
  end: RoadEditorPoint,
  sidePoint: RoadEditorPoint,
  radius: number,
): FixedRadiusTurn {
  if (!Number.isFinite(radius) || radius <= 0) throw new Error("Turn radius must be positive")
  const first = { x: start.x, y: -start.z }
  const second = { x: end.x, y: -end.z }
  const side = { x: sidePoint.x, y: -sidePoint.z }
  const dx = second.x - first.x
  const dy = second.y - first.y
  const chord = Math.hypot(dx, dy)
  if (chord < 0.5) throw new Error("Turn chord must be at least 0.5 m")
  if (chord > radius * 2 + 1e-7) {
    throw new Error(`Turn endpoints need at least ${(chord / 2).toFixed(1)} m radius`)
  }
  const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }
  const normal = { x: -dy / chord, y: dx / chord }
  const centerDistance = Math.sqrt(Math.max(0, radius * radius - chord * chord / 4))
  const candidates = [-1, 1].map((sign) => ({
    x: midpoint.x + normal.x * centerDistance * sign,
    y: midpoint.y + normal.y * centerDistance * sign,
  }))
  const fitted = candidates.map((center) => turnForCenter(first, second, center, radius))
  const selected = fitted.sort((left, right) =>
    distanceSquared(arcMidpoint(left, first, radius), side)
    - distanceSquared(arcMidpoint(right, first, radius), side))[0]!
  return { startHeading: selected.startHeading, radius, deflection: selected.deflection }
}

function turnForCenter(
  start: { x: number; y: number },
  end: { x: number; y: number },
  center: { x: number; y: number },
  radius: number,
) {
  const startAngle = Math.atan2(start.y - center.y, start.x - center.x)
  const endAngle = Math.atan2(end.y - center.y, end.x - center.x)
  const deflection = normalizeAngle(endAngle - startAngle)
  const direction = Math.sign(deflection) || 1
  return {
    center,
    startAngle,
    startHeading: startAngle + direction * Math.PI / 2,
    deflection,
    radius,
  }
}

function arcMidpoint(
  turn: ReturnType<typeof turnForCenter>,
  _start: { x: number; y: number },
  radius: number,
) {
  const angle = turn.startAngle + turn.deflection / 2
  return { x: turn.center.x + Math.cos(angle) * radius, y: turn.center.y + Math.sin(angle) * radius }
}

function normalizeAngle(value: number): number {
  return Math.atan2(Math.sin(value), Math.cos(value))
}

function distanceSquared(left: { x: number; y: number }, right: { x: number; y: number }): number {
  return (left.x - right.x) ** 2 + (left.y - right.y) ** 2
}
