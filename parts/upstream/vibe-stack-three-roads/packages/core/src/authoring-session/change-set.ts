import type {
  RoadChangeSet,
  RoadDependency,
  RoadSessionSnapshot,
  RoadSourceRef,
} from "./session-types.ts"
import { affectedSourceIds, indexSources } from "./source-index.ts"

export const EMPTY_CHANGE_SET: RoadChangeSet = {
  added: [],
  updated: [],
  deleted: [],
  dirtySourceIds: [],
}

export function createChangeSet(
  before: RoadSessionSnapshot,
  after: RoadSessionSnapshot,
  dependencies: readonly RoadDependency[]
): RoadChangeSet {
  const previous = new Map(
    indexSources(before).map((source) => [sourceKey(source), source])
  )
  const next = new Map(
    indexSources(after).map((source) => [sourceKey(source), source])
  )
  const added: RoadSourceRef[] = []
  const updated: RoadSourceRef[] = []
  const deleted: RoadSourceRef[] = []

  for (const [key, source] of next) {
    const old = previous.get(key)
    if (!old) added.push(ref(source))
    else if (!sameValue(old.value, source.value)) updated.push(ref(source))
  }
  for (const [key, source] of previous) {
    if (!next.has(key)) deleted.push(ref(source))
  }

  const directlyChanged = [...added, ...updated, ...deleted].map(({ id }) => id)
  return {
    added: sortRefs(added),
    updated: sortRefs(updated),
    deleted: sortRefs(deleted),
    dirtySourceIds: affectedSourceIds(directlyChanged, dependencies),
  }
}

function sourceKey(source: RoadSourceRef): string {
  return `${source.kind}:${source.id}`
}

function ref(source: RoadSourceRef): RoadSourceRef {
  return { kind: source.kind, id: source.id }
}

function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function sortRefs(refs: RoadSourceRef[]): RoadSourceRef[] {
  return refs.sort((left, right) =>
    sourceKey(left).localeCompare(sourceKey(right))
  )
}
