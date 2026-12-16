import type { CanonicalRoadCommandScript } from '@three-roads/core'

export interface CaseSelection {
  index: number
  script: CanonicalRoadCommandScript
  total: number
}

export interface CaseNavigator {
  cases: readonly CanonicalRoadCommandScript[]
  next(): void
  previous(): void
  select(index: number): void
  selectFromUrl(): void
  subscribe(listener: (selection: CaseSelection) => void): () => void
}

export function createCaseNavigator(cases: readonly CanonicalRoadCommandScript[]): CaseNavigator {
  if (cases.length === 0) throw new Error('Road case catalogue is empty')
  let index = 0
  const listeners = new Set<(selection: CaseSelection) => void>()

  const select = (nextIndex: number): void => {
    index = wrap(nextIndex, cases.length)
    const script = cases[index]!
    history.replaceState(null, '', urlForCase(script.id))
    for (const listener of listeners) listener({ index, script, total: cases.length })
  }

  return {
    cases,
    next: () => select(index + 1),
    previous: () => select(index - 1),
    select,
    selectFromUrl: () => {
      const id = new URLSearchParams(location.search).get('case')
      const requested = id ? cases.findIndex((script) => script.id === id) : -1
      select(requested >= 0 ? requested : 0)
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

function wrap(value: number, length: number): number {
  return ((value % length) + length) % length
}

function urlForCase(caseId: string): URL {
  const url = new URL(location.href)
  url.searchParams.set('case', caseId)
  return url
}
