import type { Road } from "../model.ts"

export type IndexedJunctionSourceMap<T> = Map<
  string,
  Array<readonly [string, T]>
>

export function indexConnectorsByJunction(
  roads: readonly Road[],
): Map<string, Road[]> {
  const result = new Map<string, Road[]>()
  for (const road of roads) {
    if (road.kind !== "connector" || !road.junctionId) continue
    const connectors = result.get(road.junctionId)
    if (connectors) connectors.push(road)
    else result.set(road.junctionId, [road])
  }
  return result
}

export function indexJunctionSourceMap<T>(
  source: Record<string, T>,
): IndexedJunctionSourceMap<T> {
  const result: IndexedJunctionSourceMap<T> = new Map()
  for (const [key, value] of Object.entries(source)) {
    const separator = key.indexOf(":")
    if (separator < 0) continue
    const junctionId = key.slice(0, separator)
    const entries = result.get(junctionId)
    if (entries) entries.push([key, value])
    else result.set(junctionId, [[key, value]])
  }
  return result
}

export function copyIndexedJunctionSourceMap<T>(
  source: ReadonlyMap<string, Array<readonly [string, T]>>,
  target: Record<string, T>,
  junctionId: string,
): void {
  for (const [key, value] of source.get(junctionId) ?? []) {
    target[key] = structuredClone(value)
  }
}
