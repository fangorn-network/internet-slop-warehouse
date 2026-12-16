import { createChangeSet, EMPTY_CHANGE_SET } from "./change-set.ts"
import { reduceRoadCommand } from "./command-reducer.ts"
import { buildDependencies, indexSources } from "./source-index.ts"
import type {
  ApplyRoadCommandOptions,
  CreateRoadAuthoringSessionOptions,
  RoadAuthoringSession,
  RoadChangeSet,
  RoadCommand,
  RoadCommandPreview,
  RoadCommandResult,
  RoadSessionSnapshot,
  RoadSourceKind,
  RoadTransaction,
  PreviewRoadCommandOptions,
} from "./session-types.ts"
import type { RoadAuthoringDocument } from "../authoring-document/document.ts"
import { resolveAutomaticNetwork } from "../automatic-network/resolve-automatic-network.ts"
import { resolveDisconnectedRoadChange } from '../automatic-network/resolve-disconnected-road-change.ts'
import { resolveLocalRoadComponent } from '../automatic-network/resolve-local-road-component.ts'
import { compileAuthoringRegion } from "../incremental-compilation/compile-authoring-region.ts"
import {
  createRoadStreetscapeDocument,
  DEFAULT_ROAD_STREETSCAPE_AUTOMATIC_RULES,
} from "../streetscape/streetscape-types.ts"

export function createRoadAuthoringSession(
  document: RoadAuthoringDocument
): RoadAuthoringSession
export function createRoadAuthoringSession(
  options: CreateRoadAuthoringSessionOptions
): RoadAuthoringSession
export function createRoadAuthoringSession(
  input: RoadAuthoringDocument | CreateRoadAuthoringSessionOptions
): RoadAuthoringSession {
  const options = "document" in input ? input : { document: input }
  let document = structuredClone(options.document)
  document = {
    ...document,
    streetscape: document.streetscape
      ? {
          ...structuredClone(document.streetscape),
          automaticRules: {
            ...DEFAULT_ROAD_STREETSCAPE_AUTOMATIC_RULES,
            ...structuredClone(document.streetscape.automaticRules),
          },
        }
      : createRoadStreetscapeDocument(`${document.id}-streetscape`),
  }
  const constraints = structuredClone(options.constraints ?? [])
  const overrides = structuredClone(options.overrides ?? [])
  const designAlignments = structuredClone(options.designAlignments ?? [])
  const verticalProfiles = structuredClone(options.verticalProfiles ?? [])
  const bankingProfiles = structuredClone(options.bankingProfiles ?? [])
  const automaticResolution = normalizeAutomaticResolution(
    options.automaticResolution
  )
  const presetCatalogue = structuredClone(options.presetCatalogue ?? [])
  const presetBindings = structuredClone(options.presetBindings ?? [])
  const stationOperations = structuredClone(options.stationOperations ?? [])
  const facilities = structuredClone(options.facilities ?? [])
  document = { ...document, facilities: structuredClone(facilities) }
  assertUniqueSourceIds(document, constraints, overrides, designAlignments, verticalProfiles, bankingProfiles, stationOperations, facilities)
  return {
    idPrefix: options.idPrefix ?? document.id,
    sourceDocument: structuredClone(document),
    document,
    constraints,
    overrides,
    designAlignments,
    verticalProfiles,
    bankingProfiles,
    dirtySourceIds: [],
    nextId: 1,
    revision: 0,
    automaticResolution,
    automaticResolutionDiagnostics: [],
    presetCatalogue,
    presetBindings,
    stationOperations,
    facilities,
    dependencies: buildDependencies(
      document,
      constraints,
      overrides,
      designAlignments,
      verticalProfiles,
      bankingProfiles,
      stationOperations
      , facilities
    ),
    history: { undo: [], redo: [] },
    lastChangeSet: EMPTY_CHANGE_SET,
  }
}

export function applyRoadCommand(
  session: RoadAuthoringSession,
  command: RoadCommand
): RoadCommandResult {
  return applyRoadCommands(session, [command])
}

/** Applies all commands atomically and records one undoable transaction. */
export function applyRoadCommands(
  session: RoadAuthoringSession,
  commands: readonly RoadCommand[],
  options: ApplyRoadCommandOptions = {},
): RoadCommandResult {
  if (commands.length === 0)
    return { session, changeSet: EMPTY_CHANGE_SET, generatedIds: [] }
  const before = snapshot(session)
  const mutatesDocument = commandsMutateDocument(commands)
  let current = mutatesDocument
    ? { ...before, document: structuredClone(before.sourceDocument) }
    : before
  const generatedIds: string[] = []
  for (const [index, command] of commands.entries()) {
    const reduction = reduceRoadCommand(
      current,
      command,
      session.idPrefix,
      index === 0,
    )
    current = reduction.snapshot
    generatedIds.push(...reduction.generatedIds)
  }
  current = options.resolveTopology === false && mutatesDocument
    ? preserveUnresolvedPreviewGeometry(current)
    : resolveTransactionTopology(current, commands, mutatesDocument, before)
  current = { ...current, revision: session.revision + 1 }
  const dependencies = buildDependencies(
    current.document,
    current.constraints,
    current.overrides,
    current.designAlignments,
    current.verticalProfiles,
    current.bankingProfiles,
    current.stationOperations
    , current.facilities
  )
  // Preserve edges owned by removed sources for the deletion transaction so
  // their host roads and junctions are rebuilt instead of reusing stale output.
  const comparisonBefore = options.resolveTopology === false && mutatesDocument
    ? { ...before, document: before.sourceDocument }
    : before
  let changeSet = createChangeSet(comparisonBefore, current, [...session.dependencies, ...dependencies])
  const isOnlyRegeneration = commands.every(({ type }) =>
    type === "regenerate" || type === "regenerate-junction"
  )
  const dirtySourceIds = isOnlyRegeneration
    ? current.dirtySourceIds
    : [
        ...new Set([...session.dirtySourceIds, ...changeSet.dirtySourceIds]),
      ].sort()
  current = { ...current, dirtySourceIds }
  changeSet = { ...changeSet, dirtySourceIds }
  const transaction: RoadTransaction = {
    id: `${session.idPrefix}-transaction-${current.revision}`,
    commands: structuredClone(commands),
    before,
    after: current,
    changeSet,
  }
  return {
    session: materialize(
      session.idPrefix,
      current,
      dependencies,
      {
        undo: [...session.history.undo, transaction],
        redo: [],
      },
      changeSet
    ),
    changeSet,
    generatedIds,
  }
}

/** Resolves derived automatic topology without changing source intent or history. */
export function resolveRoadAuthoringSessionTopology(
  session: RoadAuthoringSession,
  previousSession?: RoadAuthoringSession,
): RoadAuthoringSession {
  if (session.automaticResolution === false) {
    return { ...session, document: structuredClone(session.sourceDocument) }
  }
  const changedStrokeIds = session.lastChangeSet.added
    .concat(session.lastChangeSet.updated)
    .filter(({ kind }) => kind === 'stroke')
    .map(({ id }) => id)
  const reusedDocument = previousSession
    && automaticResolutionMatches(session, previousSession)
    ? resolveDisconnectedRoadChange(
      session.sourceDocument,
      previousSession.sourceDocument,
      previousSession.document,
      changedStrokeIds,
      session.automaticResolution,
    )
    : undefined
  if (reusedDocument) {
    return finalizeResolvedTopology(
      session,
      previousSession,
      reusedDocument,
      previousSession?.automaticResolutionDiagnostics ?? [],
    )
  }
  const local = previousSession
    && automaticResolutionMatches(session, previousSession)
    ? resolveLocalRoadComponent(
      session.sourceDocument,
      previousSession.sourceDocument,
      previousSession.document,
      changedStrokeIds,
      session.automaticResolution,
      previousSession.automaticResolutionDiagnostics,
    )
    : undefined
  if (local) {
    return finalizeResolvedTopology(session, previousSession, local.document, local.diagnostics)
  }
  const result = resolveAutomaticNetwork(session.sourceDocument, session.automaticResolution)
  return finalizeResolvedTopology(session, previousSession, result.document, result.diagnostics)
}

function finalizeResolvedTopology(
  session: RoadAuthoringSession,
  previousSession: RoadAuthoringSession | undefined,
  document: RoadAuthoringDocument,
  diagnostics: RoadAuthoringSession['automaticResolutionDiagnostics'],
): RoadAuthoringSession {
  const dependencies = buildDependencies(
    document,
    session.constraints,
    session.overrides,
    session.designAlignments,
    session.verticalProfiles,
    session.bankingProfiles,
    session.stationOperations,
    session.facilities,
  )
  const resolved = {
    ...session,
    document,
    dependencies,
    automaticResolutionDiagnostics: diagnostics,
  }
  const topologyChange = createChangeSet(previousSession ?? session, resolved, dependencies)
  const added = mergeSourceRefs(session.lastChangeSet.added, topologyChange.added)
  const updated = mergeSourceRefs(session.lastChangeSet.updated, topologyChange.updated)
  const deleted = mergeSourceRefs(session.lastChangeSet.deleted, topologyChange.deleted)
  const dirtySourceIds = [...new Set([
    ...session.dirtySourceIds,
    ...session.lastChangeSet.dirtySourceIds,
    ...topologyChange.dirtySourceIds,
  ])].sort()
  return {
    ...resolved,
    dirtySourceIds,
    lastChangeSet: { added, updated, deleted, dirtySourceIds },
  }
}

function mergeSourceRefs(
  first: readonly { kind: RoadSourceKind; id: string }[],
  second: readonly { kind: RoadSourceKind; id: string }[],
): Array<{ kind: RoadSourceKind; id: string }> {
  const values = new Map<string, { kind: RoadSourceKind; id: string }>()
  for (const ref of [...first, ...second]) values.set(`${ref.kind}:${ref.id}`, ref)
  return [...values.values()].sort((left, right) =>
    left.kind.localeCompare(right.kind) || left.id.localeCompare(right.id))
}

function automaticResolutionMatches(
  current: RoadAuthoringSession,
  previous: RoadAuthoringSession,
): boolean {
  return JSON.stringify(current.automaticResolution) === JSON.stringify(previous.automaticResolution)
}

export function previewRoadCommand(
  session: RoadAuthoringSession,
  command: RoadCommand,
  options: PreviewRoadCommandOptions = {}
): RoadCommandPreview {
  const result = previewRoadCommands(session, [command], options)
  const previewTopology = options.topology === "coarse"
    ? compileAuthoringRegion(result.session, result.changeSet.dirtySourceIds, {
      mode: "preview", previewSampleStep: options.sampleStep,
    }).previewTopology
    : undefined
  return { ...result, baseRevision: session.revision, previewTopology }
}

export function previewRoadCommands(
  session: RoadAuthoringSession,
  commands: readonly RoadCommand[],
  options: PreviewRoadCommandOptions = {},
): RoadCommandResult {
  if (commands.length === 0)
    return { session, changeSet: EMPTY_CHANGE_SET, generatedIds: [] }
  const before = snapshot(session)
  const mutatesDocument = commandsMutateDocument(commands)
  let current = mutatesDocument
    ? { ...before, document: structuredClone(before.sourceDocument) }
    : before
  const generatedIds: string[] = []
  for (const [index, command] of commands.entries()) {
    const reduction = reduceRoadCommand(
      current,
      command,
      session.idPrefix,
      index === 0,
    )
    current = reduction.snapshot
    generatedIds.push(...reduction.generatedIds)
  }
  current = options.resolveTopology === false && mutatesDocument
    ? preserveUnresolvedPreviewGeometry(current)
    : resolveTransactionTopology(current, commands, mutatesDocument, before)
  const dependencies = buildDependencies(
    current.document,
    current.constraints,
    current.overrides,
    current.designAlignments,
    current.verticalProfiles,
    current.bankingProfiles,
    current.stationOperations
    , current.facilities
  )
  // Keep dependencies owned by deleted sources for this transaction. Building
  // the change set from only the post-command index loses edges such as
  // facility -> host road and can incorrectly reuse stale compiled geometry.
  const comparisonBefore = options.resolveTopology === false && mutatesDocument
    ? { ...before, document: before.sourceDocument }
    : before
  const diff = createChangeSet(comparisonBefore, current, [...session.dependencies, ...dependencies])
  const dirtySourceIds = commands.every(({ type }) =>
    type === "regenerate" || type === "regenerate-junction"
  )
    ? current.dirtySourceIds
    : [...new Set([...session.dirtySourceIds, ...diff.dirtySourceIds])].sort()
  const changeSet = { ...diff, dirtySourceIds }
  return {
    session: materialize(
      session.idPrefix,
      { ...current, dirtySourceIds },
      dependencies,
      session.history,
      changeSet
    ),
    changeSet,
    generatedIds,
  }
}

/** Keeps live reshaping local; the release/commit path performs exact topology resolution. */
function preserveUnresolvedPreviewGeometry(snapshot: RoadSessionSnapshot): RoadSessionSnapshot {
  const sourceDocument = structuredClone(snapshot.document)
  return { ...snapshot, sourceDocument, document: sourceDocument }
}

export function undoRoadAuthoringSession(
  session: RoadAuthoringSession
): RoadAuthoringSession {
  const transaction = session.history.undo.at(-1)
  if (!transaction) return session
  const dependencies = buildDependencies(
    transaction.before.document,
    transaction.before.constraints,
    transaction.before.overrides,
    transaction.before.designAlignments,
    transaction.before.verticalProfiles,
    transaction.before.bankingProfiles,
    transaction.before.stationOperations
    , transaction.before.facilities
  )
  const changeSet = invertChangeSet(
    transaction.changeSet,
    transaction.before.dirtySourceIds
  )
  return materialize(
    session.idPrefix,
    { ...transaction.before, revision: session.revision + 1 },
    dependencies,
    {
      undo: session.history.undo.slice(0, -1),
      redo: [...session.history.redo, transaction],
    },
    changeSet
  )
}

export function redoRoadAuthoringSession(
  session: RoadAuthoringSession
): RoadAuthoringSession {
  const transaction = session.history.redo.at(-1)
  if (!transaction) return session
  const dependencies = buildDependencies(
    transaction.after.document,
    transaction.after.constraints,
    transaction.after.overrides,
    transaction.after.designAlignments,
    transaction.after.verticalProfiles,
    transaction.after.bankingProfiles,
    transaction.after.stationOperations
    , transaction.after.facilities
  )
  return materialize(
    session.idPrefix,
    { ...transaction.after, revision: session.revision + 1 },
    dependencies,
    {
      undo: [...session.history.undo, transaction],
      redo: session.history.redo.slice(0, -1),
    },
    transaction.changeSet
  )
}

export const undoRoadCommand = undoRoadAuthoringSession
export const redoRoadCommand = redoRoadAuthoringSession

/** Clears successfully compiled dirty sources without creating an authoring transaction. */
export function acknowledgeRoadAuthoringCompilation(
  session: RoadAuthoringSession,
  sourceIds: Iterable<string> = session.dirtySourceIds,
): RoadAuthoringSession {
  const acknowledged = new Set(sourceIds)
  if (acknowledged.size === 0) return session
  const dirtySourceIds = session.dirtySourceIds.filter((id) => !acknowledged.has(id))
  return dirtySourceIds.length === session.dirtySourceIds.length
    ? session
    : { ...session, dirtySourceIds }
}

function snapshot(session: RoadAuthoringSession): RoadSessionSnapshot {
  return {
    sourceDocument: session.sourceDocument,
    document: session.document,
    constraints: session.constraints,
    overrides: session.overrides,
    designAlignments: session.designAlignments,
    verticalProfiles: session.verticalProfiles,
    bankingProfiles: session.bankingProfiles,
    dirtySourceIds: [...session.dirtySourceIds],
    nextId: session.nextId,
    revision: session.revision,
    automaticResolution: session.automaticResolution,
    automaticResolutionDiagnostics: session.automaticResolutionDiagnostics,
    presetCatalogue: session.presetCatalogue,
    presetBindings: session.presetBindings,
    stationOperations: session.stationOperations,
    facilities: session.facilities,
  }
}

function resolveTransactionTopology(
  snapshot: RoadSessionSnapshot,
  commands: readonly RoadCommand[],
  mutatesDocument: boolean,
  original: RoadSessionSnapshot,
): RoadSessionSnapshot {
  const regeneratesTopology = commands.some(({ type }) => type === 'regenerate' || type === 'regenerate-junction')
  if (!mutatesDocument && !regeneratesTopology) return snapshot
  const sourceDocument = structuredClone(mutatesDocument ? snapshot.document : original.sourceDocument)
  if (commands.every(isRoadStructureCommand)) {
    return {
      ...snapshot,
      sourceDocument,
      document: {
        ...original.document,
        roadStructures: structuredClone(sourceDocument.roadStructures ?? []),
      },
    }
  }
  if (
    snapshot.automaticResolution === false
  ) {
    return { ...snapshot, sourceDocument, document: sourceDocument }
  }
  const result = resolveAutomaticNetwork(
    sourceDocument,
    snapshot.automaticResolution
  )
  return {
    ...snapshot,
    sourceDocument,
    document: result.document,
    automaticResolutionDiagnostics: result.diagnostics,
  }
}

function isRoadStructureCommand(command: RoadCommand): boolean {
  return command.type === 'add-road-structure'
    || (command.type === 'delete' && command.sourceKind === 'road-structure')
}

function commandsMutateDocument(commands: readonly RoadCommand[]): boolean {
  return commands.some((command) => {
    if (command.type === "set-override") return "override" in command
    return !["pin-constraint", "pin-junction-constraint", "regenerate", "regenerate-junction"].includes(command.type)
  })
}

function normalizeAutomaticResolution(
  value: CreateRoadAuthoringSessionOptions["automaticResolution"]
): RoadSessionSnapshot["automaticResolution"] {
  if (!value) return false
  return value === true ? { splitInteriorCrossings: true } : structuredClone(value)
}

function materialize(
  idPrefix: string,
  state: RoadSessionSnapshot,
  dependencies: RoadAuthoringSession["dependencies"],
  history: RoadAuthoringSession["history"],
  lastChangeSet: RoadChangeSet
): RoadAuthoringSession {
  return {
    idPrefix,
    ...state,
    dependencies,
    history,
    lastChangeSet,
  }
}

function invertChangeSet(
  changeSet: RoadChangeSet,
  dirtySourceIds: readonly string[]
): RoadChangeSet {
  return {
    added: changeSet.deleted,
    updated: changeSet.updated,
    deleted: changeSet.added,
    dirtySourceIds: [
      ...new Set([...dirtySourceIds, ...changeSet.dirtySourceIds]),
    ].sort(),
  }
}

function assertUniqueSourceIds(
  document: CreateRoadAuthoringSessionOptions["document"],
  constraints: CreateRoadAuthoringSessionOptions["constraints"],
  overrides: CreateRoadAuthoringSessionOptions["overrides"],
  designAlignments: CreateRoadAuthoringSessionOptions["designAlignments"],
  verticalProfiles: CreateRoadAuthoringSessionOptions["verticalProfiles"],
  bankingProfiles: CreateRoadAuthoringSessionOptions["bankingProfiles"],
  stationOperations: CreateRoadAuthoringSessionOptions["stationOperations"]
  , facilities: CreateRoadAuthoringSessionOptions["facilities"]
): void {
  const ids = [
    document.id,
    ...indexSources({
      document,
      constraints: constraints ?? [],
      overrides: overrides ?? [],
      designAlignments: designAlignments ?? [],
      verticalProfiles: verticalProfiles ?? [],
      bankingProfiles: bankingProfiles ?? [],
      stationOperations: stationOperations ?? [],
      facilities: facilities ?? [],
    }).map(({ id }) => id),
  ]
  const duplicate = ids.find((id, index) => ids.indexOf(id) !== index)
  if (duplicate)
    throw new Error(`Session source IDs must be unique: ${duplicate}`)
}
