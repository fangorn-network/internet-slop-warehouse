export function orderedManeuverIds(left: string, right: string): [string, string] {
  return left.localeCompare(right) <= 0 ? [left, right] : [right, left]
}

export function maneuverPairKey(ids: [string, string]): string {
  return orderedManeuverIds(ids[0], ids[1]).join('\u0000')
}
