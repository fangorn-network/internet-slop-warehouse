import { splitRoadStroke } from "../authoring-document/split-road-stroke.ts"
import { solveDesignAlignment } from "../design-authoring/solve-design-alignment.ts"
import { solveBankingProfile, solveVerticalProfile } from "../design-authoring/solve-vertical-profile.ts"
import { sliceReferenceLine } from "../geometry/reference-line-slice.ts"
import { referenceLineLength } from "../geometry/reference-line.ts"
import type { DesignAlignmentElement } from "../design-authoring/alignment-types.ts"
import type { RoadSessionSnapshot, RoadCommand } from "./session-types.ts"
import {
  deleteSource,
  connectRoads,
  drawRoad,
  extendRoad,
  joinRoads,
  moveRoad,
  replaceJunction,
  setRoadPreset,
} from "./document-transforms.ts"
import { indexSources } from "./source-index.ts"
import { applyRoadPreset } from "../road-presets/apply-road-preset.ts"
import { resolveUrbanCrossSectionRecipe } from "../road-presets/resolve-urban-cross-section-recipe.ts"
import { createSingleLaneRoundabout } from "../authoring-document/roundabout-builder.ts"
import { createLaneMappedRoundabout } from "../authoring-document/lane-mapped-roundabout-builder.ts"
import { createBasicTurboRoundabout } from "../authoring-document/turbo-roundabout-builder.ts"
import { createDirectRampTerminalIntent } from "../authoring-document/direct-ramp-terminal-builder.ts"
import { createDirectLaneForkIntent } from "../authoring-document/direct-lane-fork-builder.ts"
import { createVirtualAccessJunctionIntent } from "../authoring-document/virtual-access-junction-builder.ts"
import { createLaneMappedJunctionIntent } from "../authoring-document/lane-mapped-junction-builder.ts"
import { createCrossingJunctionIntent } from "../authoring-document/crossing-junction-builder.ts"
import { addJunctionLaneContinuations } from "../authoring-document/junction-lane-continuations.ts"
import {
  addGradeSeparationIntent,
  addJunctionIntent,
  addLaneMarkingIntent,
  addLaneObjectIntent,
  addRoadsideFeatureIntent,
  addRoadStructureIntent,
  addTrafficManagementPlan,
  addTrafficRegulationIntent,
  addWeavingSectionIntent,
  addRoadTemplate,
  upsertOrdinaryNodeIntent,
} from "../authoring-document/document-commands.ts"
import { materializeStationOperation } from "../station-operations/materialize-station-operation.ts"
import { materializeFacilities } from "../facilities/materialize-facility.ts"
import type { RoadFacilityInput } from "../facilities/facility-types.ts"
import type { RoadTemplate } from "../authoring-document/document.ts"
import { fitRoadStreetscapeRanges } from "../streetscape/streetscape-road-transforms.ts"

export interface CommandReduction {
  snapshot: RoadSessionSnapshot
  generatedIds: string[]
}

export function reduceRoadCommand(
  snapshot: RoadSessionSnapshot,
  command: RoadCommand,
  idPrefix: string,
  clone = true
): CommandReduction {
  const state = clone ? cloneSnapshot(snapshot) : snapshot
  const generatedIds: string[] = []
  const allocate = (kind: string): string => {
    const used = allIds(state)
    let id: string
    do {
      id = `${idPrefix}-${kind}-${state.nextId}`
      state.nextId += 1
    } while (used.has(id))
    generatedIds.push(id)
    return id
  }

  switch (command.type) {
    case "set-streetscape": {
      state.document = {
        ...state.document,
        streetscape: structuredClone(command.streetscape),
      }
      break
    }
    case "ensure-road-template": {
      const existing = state.document.templates.find(({ id }) => id === command.template.id)
      if (!existing) {
        state.document = addRoadTemplate(state.document, command.template)
      } else if (JSON.stringify(existing) !== JSON.stringify(command.template)) {
        throw new Error(`Template ${command.template.id} already exists with different content`)
      }
      break
    }
    case "draw": {
      const id = command.stroke.id ?? allocate("road")
      if (command.stroke.geometry && command.designAlignment)
        throw new Error("Draw command cannot combine geometry and design alignment")
      const alignmentId = command.designAlignment?.id ??
        (command.designAlignment ? allocate("alignment") : undefined)
      if (
        alignmentId &&
        (alignmentId === id || allIds(state).has(alignmentId))
      ) {
        throw new Error(`Session already has source ${alignmentId}`)
      }
      if (!command.stroke.geometry && !command.designAlignment)
        throw new Error("Draw command requires geometry or design alignment")
      const intent = command.designAlignment && {
        ...structuredClone(command.designAlignment),
        id: alignmentId!,
      }
      const geometry = intent
        ? solveDesignAlignment(intent).geometry
        : structuredClone(command.stroke.geometry!)
      state.document = drawRoad(state.document, {
        ...structuredClone(command.stroke),
        id,
        geometry,
      })
      if (intent)
        state.designAlignments = [
          ...state.designAlignments,
          { id: alignmentId!, strokeId: id, intent },
        ]
      break
    }
    case "extend": {
      if (!!command.geometry === !!command.designElements)
        throw new Error("Extend command requires geometry or design elements")
      if (command.designElements) {
        const binding = requireDesignAlignment(state, command.strokeId)
        const solvedLength = solveDesignAlignment(binding.intent).length
        if ((binding.sEnd ?? solvedLength) < solvedLength - 1e-7) {
          throw new Error(`Only the terminal slice of design alignment ${binding.lineageId ?? binding.id} can be extended`)
        }
        const intent = {
          ...binding.intent,
          elements: [
            ...binding.intent.elements,
            ...structuredClone(command.designElements),
          ],
        }
        replaceDesignAlignment(state, binding.id, intent)
      } else {
        if (hasDesignAlignment(state, command.strokeId))
          throw new Error("Design-authored roads must be extended with design elements")
        state.document = extendRoad(
          state.document,
          command.strokeId,
          structuredClone(command.geometry!)
        )
      }
      break
    }
    case "move": {
      const binding = findDesignAlignment(state, command.strokeId)
      if (binding) {
        replaceDesignAlignment(state, binding.id, {
          ...binding.intent,
          start: {
            ...binding.intent.start,
            x: binding.intent.start.x + command.delta.x,
            y: binding.intent.start.y + command.delta.y,
          },
        })
      } else {
        state.document = moveRoad(state.document, command.strokeId, command.delta)
      }
      break
    }
    case "move-alignment-control": {
      const binding = requireDesignAlignment(state, command.strokeId)
      const intent = editDesignAlignmentControl(
        binding.intent,
        command.controlId,
        command.values,
        command.preserveWorldShape,
      )
      replaceDesignAlignment(state, binding.id, intent)
      break
    }
    case "split": {
      const binding = findDesignAlignment(state, command.strokeId)
      const secondStrokeId = command.secondStrokeId ?? allocate("road")
      state.document = splitRoadStroke(
        state.document,
        command.strokeId,
        command.s,
        { secondStrokeId }
      ).document
      splitBoundStrokeSources(
        state,
        command.strokeId,
        secondStrokeId,
        command.s,
        allocate
      )
      if (binding) {
        const totalLength = solveDesignAlignment(binding.intent).length
        const absoluteStart = binding.sStart ?? 0
        const absoluteEnd = binding.sEnd ?? totalLength
        const splitStation = absoluteStart + command.s
        if (splitStation >= absoluteEnd - 1e-7) throw new Error(`Split exceeds alignment slice ${binding.id}`)
        const lineageId = binding.lineageId ?? binding.id
        const secondBindingId = allocate("alignment")
        state.designAlignments = state.designAlignments.flatMap((candidate) => candidate.id === binding.id
          ? [
              { ...candidate, lineageId, sStart: absoluteStart, sEnd: splitStation },
              {
                ...structuredClone(candidate), id: secondBindingId, strokeId: secondStrokeId,
                lineageId, sStart: splitStation, sEnd: absoluteEnd,
              },
            ]
          : [candidate])
      }
      splitProfileBindings(state, command.strokeId, secondStrokeId, command.s, allocate)
      break
    }
    case "join": {
      const joinedStrokeId = command.joinedStrokeId ?? command.firstStrokeId
      const firstLength = requireStrokeLength(state, command.firstStrokeId)
      joinDesignAlignmentBindings(
        state,
        command.firstStrokeId,
        command.secondStrokeId,
        joinedStrokeId,
      )
      state.document = joinRoads(
        state.document,
        command.firstStrokeId,
        command.secondStrokeId,
        joinedStrokeId
      )
      state.constraints = state.constraints.map((constraint) => ({
        ...constraint,
        sourceIds: [
          ...new Set(
            constraint.sourceIds.map((sourceId) =>
              sourceId === command.firstStrokeId ||
              sourceId === command.secondStrokeId
                ? joinedStrokeId
                : sourceId
            )
          ),
        ],
      }))
      joinBoundStrokeSources(
        state,
        command.firstStrokeId,
        command.secondStrokeId,
        joinedStrokeId,
        firstLength,
      )
      break
    }
    case "connect":
      state.document = connectRoads(
        state.document,
        command.firstStrokeId,
        command.firstContactPoint,
        command.secondStrokeId,
        command.secondContactPoint,
        command.requiredContinuity,
        command.replaceExisting,
      )
      break
    case "delete": {
      if (command.sourceKind === "vertical-profile" || state.verticalProfiles.some(({ id }) => id === command.sourceId)) {
        const binding = state.verticalProfiles.find(({ id }) => id === command.sourceId)
        if (binding) state.document = updateStroke(state.document, binding.strokeId, { elevation: undefined })
        state.verticalProfiles = removeById(state.verticalProfiles, command.sourceId, "vertical profile")
        break
      }
      if (command.sourceKind === "banking-profile" || state.bankingProfiles.some(({ id }) => id === command.sourceId)) {
        const binding = state.bankingProfiles.find(({ id }) => id === command.sourceId)
        if (binding) state.document = updateStroke(state.document, binding.strokeId, { superelevation: undefined })
        state.bankingProfiles = removeById(state.bankingProfiles, command.sourceId, "banking profile")
        break
      }
      if (
        command.sourceKind === "facility" ||
        state.facilities.some(({ id }) => id === command.sourceId)
      ) {
        const facility = state.facilities.find(({ id }) => id === command.sourceId)
        if (!facility) throw new Error(`Session has no facility ${command.sourceId}`)
        state.facilities = state.facilities.filter(({ id }) => id !== command.sourceId)
        if (facility.kind === "protected-cycle-corner")
          state.document = { ...state.document, facilities: structuredClone(state.facilities) }
        else reapplyFacilities(state, facility.strokeId, [facility.id])
        break
      }
      if (
        command.sourceKind === "station-operation" ||
        state.stationOperations.some(({ id }) => id === command.sourceId)
      ) {
        const operation = state.stationOperations.find(({ id }) => id === command.sourceId)
        if (!operation) throw new Error(`Session has no station-operation ${command.sourceId}`)
        state.stationOperations = state.stationOperations.filter(({ id }) => id !== command.sourceId)
        state.presetBindings = state.presetBindings.map((binding) =>
          binding.strokeId === operation.strokeId
            ? { ...binding, overrides: binding.overrides.filter(({ id }) => id !== operation.id) }
            : binding
        )
        reapplyStationOperations(state, operation.strokeId)
        break
      }
      if (
        command.sourceKind === "constraint" ||
        state.constraints.some(({ id }) => id === command.sourceId)
      ) {
        state.constraints = removeById(
          state.constraints,
          command.sourceId,
          "constraint"
        )
      } else if (
        command.sourceKind === "override" ||
        state.overrides.some(({ id }) => id === command.sourceId)
      ) {
        state.overrides = removeById(
          state.overrides,
          command.sourceId,
          "override"
        )
      } else if (
        command.sourceKind === "alignment" ||
        state.designAlignments.some(({ id }) => id === command.sourceId)
      ) {
        state.designAlignments = removeById(
          state.designAlignments,
          command.sourceId,
          "alignment"
        )
      } else {
        state.document = deleteSource(
          state.document,
          command.sourceId,
          command.sourceKind
        )
        state.constraints = state.constraints.filter(
          ({ sourceIds }) => !sourceIds.includes(command.sourceId)
        )
        state.overrides = state.overrides.filter(
          ({ templateId }) => templateId !== command.sourceId
        )
        state.designAlignments = state.designAlignments.filter(
          ({ strokeId }) => strokeId !== command.sourceId
        )
        state.verticalProfiles = state.verticalProfiles.filter(({ strokeId }) => strokeId !== command.sourceId)
        state.bankingProfiles = state.bankingProfiles.filter(({ strokeId }) => strokeId !== command.sourceId)
        state.presetBindings = state.presetBindings.filter(
          ({ strokeId }) => strokeId !== command.sourceId
        )
        state.stationOperations = state.stationOperations.filter(
          ({ strokeId }) => strokeId !== command.sourceId
        )
        state.facilities = state.facilities.filter((facility) => facility.kind === "protected-cycle-corner"
          ? command.sourceKind !== "junction" || facility.junctionId !== command.sourceId
          : facility.strokeId !== command.sourceId)
        state.document = { ...state.document, facilities: structuredClone(state.facilities) }
      }
      break
    }
    case "set-preset":
      if (command.presetId) {
        const preset = state.presetCatalogue.find(({ id }) => id === command.presetId)
        if (!preset) throw new Error(`Session has no road preset ${command.presetId}`)
        const previousStroke = state.document.strokes.find(({ id }) => id === command.strokeId)
        const previousSpans = [...(previousStroke?.templateSpans ?? [])].sort((left, right) => left.s - right.s)
        const previousStartTemplateId = previousSpans[0]?.templateId
        const previousEndTemplateId = previousSpans.at(-1)?.templateId
        const existing = state.presetBindings.find(({ strokeId }) => strokeId === command.strokeId)
        const applied = applyRoadPreset(state.document, command.strokeId, preset, command.overrides ?? existing?.overrides ?? [])
        state.document = applied.document
        if (command.contactTransitionLength !== undefined && (previousStroke?.links?.predecessor || previousStroke?.links?.successor)) {
          state.document = preserveLinkedContactTemplates(
            state.document,
            command.strokeId,
            previousStroke.links?.predecessor ? previousStartTemplateId : undefined,
            previousStroke.links?.successor ? previousEndTemplateId : undefined,
            command.contactTransitionLength,
          )
        }
        state.presetBindings = [...state.presetBindings.filter(({ strokeId }) => strokeId !== command.strokeId), applied.binding]
      } else {
        if (!command.templateId) throw new Error("Set preset command requires presetId or templateId")
        state.document = setRoadPreset(
          state.document,
          command.strokeId,
          command.templateId,
          command.s,
          command.transitionLength
        )
      }
      break
    case "configure-urban-cross-section": {
      const resolvedTemplate = resolveUrbanCrossSectionRecipe(command.recipe)
      const previousStroke = state.document.strokes.find(({ id }) => id === command.strokeId)
      if (!previousStroke) throw new Error(`Document has no stroke ${command.strokeId}`)
      const previousSpans = [...previousStroke.templateSpans].sort((left, right) => left.s - right.s)
      const previousStartTemplateId = previousSpans[0]?.templateId
      const previousEndTemplateId = previousSpans.at(-1)?.templateId
      const previousTemplate = state.document.templates.find(({ id }) => id === previousStartTemplateId)
      const designLimits = command.designLimits ?? previousTemplate?.designLimits ?? resolvedTemplate.designLimits
      const template = crossSectionTemplateWithDesignLimits(resolvedTemplate, designLimits)
      const existing = state.presetBindings.find(({ strokeId }) => strokeId === command.strokeId)
      const basePresetId = command.basePresetId ?? (existing && 'recipe' in existing ? existing.basePresetId : existing?.presetId)
      const basePreset = basePresetId ? state.presetCatalogue.find(({ id }) => id === basePresetId) : undefined
      const overrides = command.overrides ?? existing?.overrides ?? []
      const applied = applyRoadPreset(state.document, command.strokeId, {
        id: template.id,
        name: template.name ?? "Parameterized urban cross-section",
        family: basePreset?.family ?? "urban-street",
        template,
      }, overrides)
      state.document = applied.document
      if (command.contactTransitionLength !== undefined && (previousStroke.links?.predecessor || previousStroke.links?.successor)) {
        state.document = preserveLinkedContactTemplates(
          state.document,
          command.strokeId,
          previousStroke.links?.predecessor ? previousStartTemplateId : undefined,
          previousStroke.links?.successor ? previousEndTemplateId : undefined,
          command.contactTransitionLength,
        )
      }
      state.presetBindings = [
        ...state.presetBindings.filter(({ strokeId }) => strokeId !== command.strokeId),
        {
          strokeId: command.strokeId,
          basePresetId,
          recipe: structuredClone(command.recipe),
          designLimits: structuredClone(designLimits),
          overrides: structuredClone(overrides),
        },
      ]
      break
    }
    case "set-override": {
      if ("override" in command) {
        const binding = state.presetBindings.find(({ strokeId }) => strokeId === command.strokeId)
        if (!binding) throw new Error(`Stroke ${command.strokeId} has no road preset binding`)
        const preset = "recipe" in binding
          ? (() => {
              const template = crossSectionTemplateWithDesignLimits(
                resolveUrbanCrossSectionRecipe(binding.recipe),
                binding.designLimits,
              )
              return { id: template.id, name: template.name ?? "Parameterized urban cross-section", family: recipeBindingFamily(state, binding), template }
            })()
          : state.presetCatalogue.find(({ id }) => id === binding.presetId)
        if (!preset) throw new Error(`Session has no road preset ${"presetId" in binding ? binding.presetId : "for recipe binding"}`)
        const overrides = [...binding.overrides.filter(({ id }) => id !== command.override.id), structuredClone(command.override)]
        const applied = applyRoadPreset(state.document, command.strokeId, preset, overrides)
        state.document = applied.document
        const nextBinding = "recipe" in binding
          ? {
              strokeId: binding.strokeId,
              basePresetId: binding.basePresetId,
              recipe: binding.recipe,
              designLimits: binding.designLimits,
              overrides: applied.binding.overrides,
            }
          : applied.binding
        state.presetBindings = state.presetBindings.map((candidate) => candidate.strokeId === command.strokeId ? nextBinding : candidate)
        break
      }
      requireTemplateLane(state, command.templateId, command.laneRole)
      const existing = command.overrideId
        ? state.overrides.find(({ id }) => id === command.overrideId)
        : state.overrides.find(
            ({ templateId, laneRole }) =>
              templateId === command.templateId && laneRole === command.laneRole
          )
      const id = existing?.id ?? command.overrideId ?? allocate("override")
      const override = {
        id,
        templateId: command.templateId,
        laneRole: command.laneRole,
        values: structuredClone(command.values),
      }
      state.overrides = existing
        ? state.overrides.map((candidate) =>
            candidate.id === existing.id ? override : candidate
          )
        : [...state.overrides, override]
      break
    }
    case "set-station-operation": {
      const requestedId = command.operation.id
      const existing = requestedId
        ? state.stationOperations.find(({ id }) => id === requestedId)
        : undefined
      const id = requestedId ?? allocate("station-operation")
      if (requestedId && !existing && allIds(state).has(requestedId))
        throw new Error(`Session already has source ${requestedId}`)
      if (existing && existing.strokeId !== command.operation.strokeId)
        throw new Error(`Station operation ${id} cannot move between strokes`)
      const operation = { ...structuredClone(command.operation), id }
      state.stationOperations = existing
        ? state.stationOperations.map((candidate) => candidate.id === id ? operation : candidate)
        : [...state.stationOperations, operation]
      reapplyStationOperations(state, operation.strokeId)
      break
    }
    case "set-facility": {
      if (command.facility.kind === "protected-cycle-corner") {
        validateJunctionFacility(command.facility, state)
        const requestedId = command.facility.id
        const existing = requestedId ? state.facilities.find(({ id }) => id === requestedId) : undefined
        const id = requestedId ?? allocate("facility")
        if (requestedId && !existing && allIds(state).has(requestedId)) throw new Error(`Session already has source ${requestedId}`)
        if (existing && (existing.kind !== command.facility.kind || existing.junctionId !== command.facility.junctionId))
          throw new Error(`Facility ${id} cannot move between owners`)
        const facility = { ...structuredClone(command.facility), id } as RoadSessionSnapshot["facilities"][number]
        state.facilities = existing
          ? state.facilities.map((candidate) => candidate.id === id ? facility : candidate)
          : [...state.facilities, facility]
        state.document = { ...state.document, facilities: structuredClone(state.facilities) }
        break
      }
      const strokeFacility = command.facility as Exclude<RoadFacilityInput, { kind: "protected-cycle-corner" }>
      const targetStroke = state.document.strokes.find(({ id }) =>
        id === strokeFacility.strokeId
      )
      if (!targetStroke)
        throw new Error(`Document has no road stroke ${strokeFacility.strokeId}`)
      validateFacility(strokeFacility, referenceLineLength(targetStroke))
      const requestedId = command.facility.id
      const existing = requestedId
        ? state.facilities.find(({ id }) => id === requestedId)
        : undefined
      const id = requestedId ?? allocate("facility")
      if (requestedId && !existing && allIds(state).has(requestedId))
        throw new Error(`Session already has source ${requestedId}`)
      if (existing && (existing.kind === "protected-cycle-corner" || existing.strokeId !== command.facility.strokeId))
        throw new Error(`Facility ${id} cannot move between strokes`)
      const facility = { ...structuredClone(command.facility), id } as RoadSessionSnapshot["facilities"][number]
      state.facilities = existing
        ? state.facilities.map((candidate) => candidate.id === id ? facility : candidate)
        : [...state.facilities, facility]
      if (facility.kind === "protected-cycle-corner") throw new Error("Unexpected junction facility")
      reapplyFacilities(state, facility.strokeId, existing ? [existing.id] : [])
      break
    }
    case "edit-vertical-profile":
      state.document = updateStroke(state.document, command.strokeId, {
        elevation: structuredClone(command.elevation),
        ...(command.superelevation
          ? { superelevation: structuredClone(command.superelevation) }
          : {}),
      })
      break
    case "set-vertical-profile": {
      requireStrokeLength(state, command.binding.strokeId)
      const existing = state.verticalProfiles.find(({ strokeId }) => strokeId === command.binding.strokeId)
      const id = command.binding.id ?? existing?.id ?? allocate("vertical-profile")
      if (existing && id !== existing.id) throw new Error(`Vertical profile binding ID is stable for stroke ${command.binding.strokeId}`)
      if (!existing && allIds(state).has(id)) throw new Error(`Session already has source ${id}`)
      const binding = { ...structuredClone(command.binding), id }
      if (existing) validatePinnedVerticalControls(existing.controls, binding.controls)
      state.verticalProfiles = existing
        ? state.verticalProfiles.map((candidate) => candidate.strokeId === binding.strokeId ? binding : candidate)
        : [...state.verticalProfiles, binding]
      materializeVerticalLineage(state, binding)
      break
    }
    case "move-vertical-profile-control": {
      const binding = requireProfileBinding(state.verticalProfiles, command.strokeId, "vertical profile")
      editProfileLineage(state.verticalProfiles, binding, command.controlId, command.values)
      materializeVerticalLineage(state, binding)
      break
    }
    case "set-banking-profile": {
      requireStrokeLength(state, command.binding.strokeId)
      const existing = state.bankingProfiles.find(({ strokeId }) => strokeId === command.binding.strokeId)
      const id = command.binding.id ?? existing?.id ?? allocate("banking-profile")
      if (existing && id !== existing.id) throw new Error(`Banking profile binding ID is stable for stroke ${command.binding.strokeId}`)
      if (!existing && allIds(state).has(id)) throw new Error(`Session already has source ${id}`)
      const binding = { ...structuredClone(command.binding), id }
      state.bankingProfiles = existing
        ? state.bankingProfiles.map((candidate) => candidate.strokeId === binding.strokeId ? binding : candidate)
        : [...state.bankingProfiles, binding]
      materializeBankingLineage(state, binding)
      break
    }
    case "move-banking-profile-control": {
      const binding = requireProfileBinding(state.bankingProfiles, command.strokeId, "banking profile")
      editProfileLineage(state.bankingProfiles, binding, command.controlId, command.values)
      materializeBankingLineage(state, binding)
      break
    }
    case "set-junction-template":
      state.document = replaceJunction(
        state.document,
        command.junctionId,
        command.template
      )
      break
    case "set-ordinary-node-intent":
      state.document = upsertOrdinaryNodeIntent(state.document, command.intent)
      break
    case "pin-constraint": {
      for (const sourceId of command.constraint.sourceIds)
        requireSource(state, sourceId)
      const id = command.constraint.id ?? allocate("constraint")
      if (state.constraints.some((constraint) => constraint.id === id))
        throw new Error(`Session already has constraint ${id}`)
      state.constraints = [
        ...state.constraints,
        { ...structuredClone(command.constraint), id },
      ]
      break
    }
    case "pin-junction-constraint": {
      requireJunction(state, command.junctionId)
      const sourceIds = [
        command.junctionId,
        ...(command.constraint.sourceIds ?? []),
      ]
      for (const sourceId of sourceIds) requireSource(state, sourceId)
      const id = command.constraint.id ?? allocate("constraint")
      if (state.constraints.some((constraint) => constraint.id === id))
        throw new Error(`Session already has constraint ${id}`)
      state.constraints = [
        ...state.constraints,
        {
          ...structuredClone(command.constraint),
          id,
          sourceIds: [...new Set(sourceIds)],
        },
      ]
      break
    }
    case "regenerate": {
      const clean = new Set(command.sourceIds ?? state.dirtySourceIds)
      state.dirtySourceIds = state.dirtySourceIds.filter((id) => !clean.has(id))
      break
    }
    case "regenerate-junction": {
      requireJunction(state, command.junctionId)
      const clean = new Set([command.junctionId])
      for (const dependency of state.constraints) {
        if (dependency.sourceIds.includes(command.junctionId)) clean.add(dependency.id)
      }
      state.dirtySourceIds = state.dirtySourceIds.filter((id) => !clean.has(id))
      break
    }
    case "create-single-lane-roundabout":
      state.document = createSingleLaneRoundabout(state.document, structuredClone(command.spec))
      break
    case "create-lane-mapped-roundabout":
      state.document = createLaneMappedRoundabout(state.document, structuredClone(command.spec))
      break
    case "create-turbo-roundabout":
      state.document = createBasicTurboRoundabout(state.document, structuredClone(command.spec))
      break
    case "create-direct-ramp-terminal":
      state.document = detachStrokeContact(
        state.document,
        command.spec.upstreamMainlineRoadId,
        "end",
        command.spec.downstreamMainlineRoadId,
        "start",
      )
      state.document = addJunctionIntent(state.document, createDirectRampTerminalIntent(structuredClone(command.spec)))
      break
    case "create-direct-lane-fork":
      state.document = addJunctionIntent(state.document, createDirectLaneForkIntent(structuredClone(command.spec)))
      break
    case "create-virtual-access-junction":
      state.document = addJunctionIntent(state.document, createVirtualAccessJunctionIntent(structuredClone(command.spec)))
      break
    case "create-lane-mapped-junction":
      state.document = addJunctionIntent(state.document, createLaneMappedJunctionIntent(structuredClone(command.spec)))
      break
    case "create-crossing-junction":
      state.document = addJunctionIntent(state.document, createCrossingJunctionIntent(structuredClone(command.spec)))
      break
    case "set-junction-control":
      state.document = updateJunction(state.document, command.junctionId, (junction) => ({ ...junction, control: structuredClone(command.control) }))
      break
    case "add-junction-lane-continuations":
      state.document = updateJunction(state.document, command.junctionId, (junction) => addJunctionLaneContinuations(junction, command.continuations))
      break
    case "set-junction-area-markings":
      state.document = updateJunction(state.document, command.junctionId, (junction) => ({
        ...junction,
        areaMarkings: structuredClone(command.areaMarkings),
      }))
      break
    case "add-marking":
      state.document = addLaneMarkingIntent(state.document, command.marking)
      break
    case "add-object":
      state.document = addLaneObjectIntent(state.document, command.object)
      break
    case "add-grade-separation":
      state.document = addGradeSeparationIntent(state.document, command.gradeSeparation)
      break
    case "add-road-structure":
      state.document = addRoadStructureIntent(state.document, command.structure)
      break
    case "add-roadside-feature":
      state.document = addRoadsideFeatureIntent(state.document, command.feature)
      break
    case "add-weaving-section":
      state.document = addWeavingSectionIntent(state.document, command.weavingSection)
      break
    case "add-regulation":
      state.document = addTrafficRegulationIntent(state.document, command.regulation)
      break
    case "add-traffic-management-plan":
      state.document = addTrafficManagementPlan(state.document, command.plan)
      break
  }
  state.document = fitRoadStreetscapeRanges(state.document, snapshot.document)
  return { snapshot: state, generatedIds }
}

function preserveLinkedContactTemplates(
  document: RoadSessionSnapshot['document'],
  strokeId: string,
  startTemplateId: string | undefined,
  endTemplateId: string | undefined,
  requestedTransition: number,
): RoadSessionSnapshot['document'] {
  if (!Number.isFinite(requestedTransition) || requestedTransition <= 0) throw new Error('Contact transition length must be positive')
  const stroke = document.strokes.find(({ id }) => id === strokeId)!
  const length = referenceLineLength({ geometry: stroke.geometry })
  const transition = Math.min(requestedTransition, length / (startTemplateId && endTemplateId ? 3 : 2))
  if (transition < 1) throw new Error(`Stroke ${strokeId} is too short for a linked cross-section transition`)
  const spans = [...stroke.templateSpans].sort((left, right) => left.s - right.s)
  const templateAt = (station: number) => spans.filter(({ s }) => s <= station + 1e-7).at(-1)?.templateId ?? spans[0]!.templateId
  const interiorStart = startTemplateId ? transition : 0
  const interiorEnd = endTemplateId ? length - transition : length
  const kept = spans.filter(({ s }) => s > interiorStart + 1e-7 && s < interiorEnd - 1e-7)
  const next = [
    ...(startTemplateId ? [{ templateId: startTemplateId, s: 0 }] : [{ templateId: templateAt(0), s: 0 }]),
    ...(startTemplateId ? [{ templateId: templateAt(interiorStart), s: interiorStart, transitionLength: transition }] : []),
    ...kept,
    ...(endTemplateId ? [{ templateId: endTemplateId, s: interiorEnd, transitionLength: transition }] : []),
  ]
  return { ...document, strokes: document.strokes.map((candidate) => candidate.id === strokeId ? { ...candidate, templateSpans: next } : candidate) }
}

function updateJunction(
  document: RoadSessionSnapshot['document'],
  junctionId: string,
  update: (junction: RoadSessionSnapshot['document']['junctions'][number]) => RoadSessionSnapshot['document']['junctions'][number],
) {
  if (!document.junctions.some(({ id }) => id === junctionId)) throw new Error(`Document has no junction ${junctionId}`)
  return { ...document, junctions: document.junctions.map((junction) => junction.id === junctionId ? update(junction) : junction) }
}

function cloneSnapshot(snapshot: RoadSessionSnapshot): RoadSessionSnapshot {
  return {
    sourceDocument: structuredClone(snapshot.sourceDocument),
    document: structuredClone(snapshot.document),
    constraints: structuredClone(snapshot.constraints),
    overrides: structuredClone(snapshot.overrides),
    designAlignments: structuredClone(snapshot.designAlignments),
    verticalProfiles: structuredClone(snapshot.verticalProfiles),
    bankingProfiles: structuredClone(snapshot.bankingProfiles),
    dirtySourceIds: [...snapshot.dirtySourceIds],
    nextId: snapshot.nextId,
    revision: snapshot.revision,
    automaticResolution: structuredClone(snapshot.automaticResolution),
    automaticResolutionDiagnostics: structuredClone(
      snapshot.automaticResolutionDiagnostics
    ),
    presetCatalogue: structuredClone(snapshot.presetCatalogue),
    presetBindings: structuredClone(snapshot.presetBindings),
    stationOperations: structuredClone(snapshot.stationOperations),
    facilities: structuredClone(snapshot.facilities),
  }
}

function findDesignAlignment(snapshot: RoadSessionSnapshot, strokeId: string) {
  return snapshot.designAlignments.find((binding) => binding.strokeId === strokeId)
}

function hasDesignAlignment(snapshot: RoadSessionSnapshot, strokeId: string): boolean {
  return findDesignAlignment(snapshot, strokeId) !== undefined
}

function requireDesignAlignment(snapshot: RoadSessionSnapshot, strokeId: string) {
  const binding = findDesignAlignment(snapshot, strokeId)
  if (!binding) throw new Error(`Stroke ${strokeId} has no design alignment`)
  return binding
}

function rejectDesignAlignment(
  snapshot: RoadSessionSnapshot,
  strokeId: string,
  operation: string
): void {
  if (hasDesignAlignment(snapshot, strokeId))
    throw new Error(`Cannot ${operation} design-authored stroke ${strokeId} yet`)
}

function replaceDesignAlignment(
  snapshot: RoadSessionSnapshot,
  bindingId: string,
  intent: RoadSessionSnapshot["designAlignments"][number]["intent"]
): void {
  const solved = solveDesignAlignment(intent)
  const binding = snapshot.designAlignments.find(({ id }) => id === bindingId)
  if (!binding) throw new Error(`Session has no design alignment ${bindingId}`)
  const lineageId = binding.lineageId ?? binding.id
  const previousLength = solveDesignAlignment(binding.intent).length
  const affected = snapshot.designAlignments.filter((candidate) => (candidate.lineageId ?? candidate.id) === lineageId)
  snapshot.designAlignments = snapshot.designAlignments.map((candidate) => {
    if ((candidate.lineageId ?? candidate.id) !== lineageId) return candidate
    const sEnd = candidate.sEnd === undefined
      ? undefined
      : Math.abs(candidate.sEnd - previousLength) <= 1e-7
        ? solved.length
        : candidate.sEnd
    return { ...candidate, intent: structuredClone(intent), lineageId, sEnd }
  })
  for (const candidate of affected) {
    const previousStroke = snapshot.document.strokes.find(({ id }) => id === candidate.strokeId)
    const previousStrokeLength = previousStroke
      ? referenceLineLength({ geometry: previousStroke.geometry })
      : 0
    const updated = snapshot.designAlignments.find(({ id }) => id === candidate.id)!
    const sStart = updated.sStart ?? 0
    const sEnd = updated.sEnd ?? solved.length
    snapshot.document = updateStroke(snapshot.document, updated.strokeId, {
      geometry: sliceReferenceLine({ geometry: solved.geometry }, sStart, sEnd).geometry,
    })
    const nextStroke = snapshot.document.strokes.find(({ id }) => id === updated.strokeId)!
    const nextStrokeLength = referenceLineLength({ geometry: nextStroke.geometry })
    if (Math.abs(previousStrokeLength - nextStrokeLength) > 1e-7) {
      remapStrokeAttachments(snapshot, updated.strokeId, previousStrokeLength, nextStrokeLength)
    }
  }
}

function remapStrokeAttachments(
  snapshot: RoadSessionSnapshot,
  strokeId: string,
  previousLength: number,
  nextLength: number,
): void {
  const remapRange = <T extends { id: string; sStart: number; sEnd: number }>(attachment: T): T => {
    const physicalLength = attachment.sEnd - attachment.sStart
    if (physicalLength > nextLength + 1e-7) {
      throw new Error(`${friendlyAttachmentName(attachment.id)} needs ${physicalLength.toFixed(1)} m, but the reshaped road has only ${nextLength.toFixed(1)} m`)
    }
    const previousCenter = (attachment.sStart + attachment.sEnd) * 0.5
    const correspondingCenter = previousLength > 1e-7 ? previousCenter / previousLength * nextLength : previousCenter
    const sStart = Math.max(0, Math.min(nextLength - physicalLength, correspondingCenter - physicalLength * 0.5))
    return { ...attachment, sStart, sEnd: sStart + physicalLength }
  }

  snapshot.stationOperations = snapshot.stationOperations.map((operation) => {
    if (operation.strokeId !== strokeId) return operation
    const required = operation.sEnd - operation.sStart
      + (operation.entryTransitionLength ?? operation.transitionLength ?? 0)
      + (operation.exitTransitionLength ?? operation.transitionLength ?? 0)
    if (required > nextLength + 1e-7) {
      throw new Error(`Lane operation ${operation.kind} needs ${required.toFixed(1)} m including tapers, but only ${nextLength.toFixed(1)} m remains`)
    }
    return remapRange(operation)
  })
  snapshot.facilities = snapshot.facilities.map((facility) => {
    if (facility.kind === "protected-cycle-corner" || facility.strokeId !== strokeId) return facility
    if (facility.kind === "traffic-calming-gateway") {
      const remapped = remapRange(facility)
      return { ...remapped, config: { ...remapped.config, regulationEnd: nextLength } }
    }
    return remapRange(facility)
  })
  snapshot.document = {
    ...snapshot.document,
    roadStructures: snapshot.document.roadStructures?.map((structure) =>
      structure.roadId === strokeId ? remapRange(structure) : structure),
  }
  snapshot.verticalProfiles = snapshot.verticalProfiles.map((profile) => {
    if (profile.strokeId !== strokeId || profile.sStart !== undefined || profile.sEnd !== undefined) return profile
    return {
      ...profile,
      controls: profile.controls.map((control) => {
        if (control.locked) {
          if (control.s > nextLength + 1e-7) throw new Error(`Pinned elevation control ${control.id} prevents shortening this road below ${control.s.toFixed(1)} m`)
          return control
        }
        return { ...control, s: previousLength > 1e-7 ? control.s / previousLength * nextLength : control.s }
      }),
    }
  })
  snapshot.bankingProfiles = snapshot.bankingProfiles.map((profile) => {
    if (profile.strokeId !== strokeId || profile.sStart !== undefined || profile.sEnd !== undefined) return profile
    return {
      ...profile,
      controls: profile.controls.map((control) => ({
        ...control,
        s: previousLength > 1e-7 ? control.s / previousLength * nextLength : control.s,
      })),
    }
  })
}

function friendlyAttachmentName(id: string): string {
  if (id.includes("bridge")) return "Bridge"
  if (id.includes("tunnel")) return "Tunnel"
  return "Attached road feature"
}

export function editDesignAlignmentControl(
  intent: RoadSessionSnapshot["designAlignments"][number]["intent"],
  controlId: string,
  values: Record<string, number | undefined>,
  preserveWorldShape = false,
) {
  if (controlId === "start") {
    const allowed = new Set(["x", "y", "heading"])
    assertAllowedValues(values, allowed, "start")
    if (preserveWorldShape) return moveAlignmentStart(intent, values)
    return { ...intent, start: { ...intent.start, ...definedValues(values) } }
  }
  let found = false
  const elements = intent.elements.map((element): DesignAlignmentElement => {
    if (element.id !== controlId) return element
    found = true
    if (element.kind === "cubic") {
      const allowed = new Set(["control1X", "control1Y", "control2X", "control2Y", "endX", "endY"])
      assertAllowedValues(values, allowed, element.id)
      return {
        ...element,
        control1: {
          x: values.control1X ?? element.control1.x,
          y: values.control1Y ?? element.control1.y,
        },
        control2: {
          x: values.control2X ?? element.control2.x,
          y: values.control2Y ?? element.control2.y,
        },
        end: {
          x: values.endX ?? element.end.x,
          y: values.endY ?? element.end.y,
        },
      }
    }
    const allowed = new Set(
      element.kind === "line"
        ? ["length"]
        : ["deflection", "radius", "transitionLength"]
    )
    assertAllowedValues(values, allowed, element.id)
    return { ...element, ...definedValues(values) } as DesignAlignmentElement
  })
  if (!found) throw new Error(`Design alignment has no control ${controlId}`)
  return { ...intent, elements }
}

function moveAlignmentStart(
  intent: RoadSessionSnapshot["designAlignments"][number]["intent"],
  values: Record<string, number | undefined>,
) {
  if (intent.elements.length !== 1) {
    throw new Error("Start endpoint editing currently requires one alignment element")
  }
  const element = intent.elements[0]!
  const nextPosition = {
    x: values.x ?? intent.start.x,
    y: values.y ?? intent.start.y,
  }
  if (element.kind === "line") {
    const end = alignmentWorldPoint(intent.start, { x: element.length, y: 0 })
    const dx = end.x - nextPosition.x
    const dy = end.y - nextPosition.y
    const length = Math.hypot(dx, dy)
    if (length <= 0.5) throw new Error("Moving the start would collapse the road")
    return {
      ...intent,
      start: { ...nextPosition, heading: Math.atan2(dy, dx) },
      elements: [{ ...element, length }],
    }
  }
  if (element.kind !== "cubic") {
    throw new Error("Start endpoint editing is not available for fixed-radius turns yet")
  }
  const worldControl1 = alignmentWorldPoint(intent.start, element.control1)
  const worldControl2 = alignmentWorldPoint(intent.start, element.control2)
  const worldEnd = alignmentWorldPoint(intent.start, element.end)
  const tangent = {
    x: worldControl1.x - nextPosition.x,
    y: worldControl1.y - nextPosition.y,
  }
  if (Math.hypot(tangent.x, tangent.y) <= 0.25) {
    throw new Error("Move the start away from its tangent control")
  }
  const nextStart = {
    ...nextPosition,
    heading: values.heading ?? Math.atan2(tangent.y, tangent.x),
  }
  const control1 = alignmentLocalPoint(nextStart, worldControl1)
  const control2 = alignmentLocalPoint(nextStart, worldControl2)
  const end = alignmentLocalPoint(nextStart, worldEnd)
  return {
    ...intent,
    start: nextStart,
    elements: [{
      ...element,
      control1: { x: Math.max(0.25, control1.x), y: 0 },
      control2,
      end,
    }],
  }
}

function alignmentWorldPoint(
  start: { x: number; y: number; heading: number },
  local: { x: number; y: number },
) {
  const cos = Math.cos(start.heading)
  const sin = Math.sin(start.heading)
  return {
    x: start.x + local.x * cos - local.y * sin,
    y: start.y + local.x * sin + local.y * cos,
  }
}

function alignmentLocalPoint(
  start: { x: number; y: number; heading: number },
  world: { x: number; y: number },
) {
  const dx = world.x - start.x
  const dy = world.y - start.y
  const cos = Math.cos(start.heading)
  const sin = Math.sin(start.heading)
  return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos }
}

function definedValues(values: Record<string, number | undefined>) {
  return Object.fromEntries(
    Object.entries(values).filter((entry): entry is [string, number] =>
      entry[1] !== undefined
    )
  )
}

function assertAllowedValues(
  values: Record<string, number | undefined>,
  allowed: ReadonlySet<string>,
  controlId: string
): void {
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) continue
    if (!allowed.has(key)) throw new Error(`Control ${controlId} cannot edit ${key}`)
    if (!Number.isFinite(value)) throw new Error(`Control ${controlId} ${key} must be finite`)
  }
}

function requireJunction(snapshot: RoadSessionSnapshot, junctionId: string): void {
  if (!snapshot.document.junctions.some(({ id }) => id === junctionId))
    throw new Error(`Document has no junction ${junctionId}`)
}

function allIds(snapshot: RoadSessionSnapshot): Set<string> {
  return new Set([
    snapshot.document.id,
    ...indexSources(snapshot).map(({ id }) => id),
    ...snapshot.verticalProfiles.map(({ id }) => id),
    ...snapshot.bankingProfiles.map(({ id }) => id),
  ])
}

function removeById<T extends { id: string }>(
  values: readonly T[],
  id: string,
  kind: string
): T[] {
  if (!values.some((value) => value.id === id))
    throw new Error(`Session has no ${kind} ${id}`)
  return values.filter((value) => value.id !== id)
}

function updateStroke(
  document: RoadSessionSnapshot["document"],
  strokeId: string,
  values: Partial<RoadSessionSnapshot["document"]["strokes"][number]>
): RoadSessionSnapshot["document"] {
  if (!document.strokes.some(({ id }) => id === strokeId))
    throw new Error(`Stroke ${strokeId} does not exist`)
  return {
    ...document,
    strokes: document.strokes.map((stroke) =>
      stroke.id === strokeId ? { ...stroke, ...values } : stroke
    ),
  }
}

function requireStrokeLength(state: RoadSessionSnapshot, strokeId: string): number {
  const stroke = state.document.strokes.find(({ id }) => id === strokeId)
  if (!stroke) throw new Error(`Stroke ${strokeId} does not exist`)
  return referenceLineLength(stroke)
}

function requireProfileBinding<T extends { strokeId: string }>(bindings: readonly T[], strokeId: string, label: string): T {
  const binding = bindings.find((candidate) => candidate.strokeId === strokeId)
  if (!binding) throw new Error(`Stroke ${strokeId} has no ${label}`)
  return binding
}

function editProfileLineage<
  TControl extends { id: string },
  TBinding extends { id: string; lineageId?: string; controls: TControl[] },
>(bindings: readonly TBinding[], binding: TBinding, controlId: string, values: Partial<Omit<TControl, "id">>): void {
  for (const value of Object.values(values))
    if (value !== undefined && !Number.isFinite(value)) throw new Error(`Profile control ${controlId} values must be finite`)
  const target = binding.controls.find(({ id }) => id === controlId)
  if (!target) throw new Error(`Profile has no control ${controlId}`)
  if ((target as TControl & { locked?: boolean }).locked)
    throw new Error(`Profile control ${controlId} is pinned to a connected road contact`)
  const lineageId = binding.lineageId ?? binding.id
  const controls = binding.controls.map((control) => control.id === controlId ? { ...control, ...values } : control)
  for (const candidate of bindings)
    if ((candidate.lineageId ?? candidate.id) === lineageId) candidate.controls = structuredClone(controls)
}

function validatePinnedVerticalControls(
  previous: readonly { id: string; s: number; elevation: number; grade?: number; locked?: boolean }[],
  next: readonly { id: string; s: number; elevation: number; grade?: number; locked?: boolean }[],
): void {
  for (const control of previous.filter(({ locked }) => locked)) {
    const replacement = next.find(({ id }) => id === control.id)
    if (!replacement
      || !replacement.locked
      || replacement.s !== control.s
      || replacement.elevation !== control.elevation
      || replacement.grade !== control.grade) {
      throw new Error(`Profile control ${control.id} is pinned to a connected road contact`)
    }
  }
}

function materializeVerticalLineage(state: RoadSessionSnapshot, binding: RoadSessionSnapshot["verticalProfiles"][number]): void {
  const lineageId = binding.lineageId ?? binding.id
  const solved = solveVerticalProfile(binding.controls, binding.maximumGrade).elevation
  for (const candidate of state.verticalProfiles.filter((item) => (item.lineageId ?? item.id) === lineageId)) {
    const length = requireStrokeLength(state, candidate.strokeId)
    const start = candidate.sStart ?? 0
    const end = candidate.sEnd ?? length
    validateProfileRange(candidate.controls, start, end, candidate.strokeId)
    state.document = updateStroke(state.document, candidate.strokeId, { elevation: sliceSolvedProfile(solved, start, end) })
  }
}

function materializeBankingLineage(state: RoadSessionSnapshot, binding: RoadSessionSnapshot["bankingProfiles"][number]): void {
  const lineageId = binding.lineageId ?? binding.id
  const solved = solveBankingProfile(binding.controls, binding.maximumSuperelevation).superelevation
  for (const candidate of state.bankingProfiles.filter((item) => (item.lineageId ?? item.id) === lineageId)) {
    const length = requireStrokeLength(state, candidate.strokeId)
    const start = candidate.sStart ?? 0
    const end = candidate.sEnd ?? length
    validateProfileRange(candidate.controls, start, end, candidate.strokeId)
    state.document = updateStroke(state.document, candidate.strokeId, { superelevation: sliceSolvedProfile(solved, start, end) })
  }
}

function validateProfileRange(controls: readonly { s: number }[], start: number, end: number, strokeId: string): void {
  if (start < -1e-7 || end <= start + 1e-7) throw new Error(`Profile range is invalid on ${strokeId}`)
  if (controls[0].s > start + 1e-7 || controls.at(-1)!.s < end - 1e-7)
    throw new Error(`Profile controls must cover stroke ${strokeId}`)
}

function sliceSolvedProfile<T extends { s: number; a: number; b: number; c: number; d: number }>(records: readonly T[], start: number, end: number): T[] {
  const anchors = [start, ...records.map(({ s }) => s).filter((s) => s > start + 1e-7 && s < end - 1e-7)]
  return anchors.map((absoluteS) => {
    const source = [...records].reverse().find(({ s }) => s <= absoluteS + 1e-7)
    if (!source) throw new Error(`Profile has no value at station ${absoluteS}`)
    const offset = absoluteS - source.s
    return { ...source, s: absoluteS - start,
      a: source.a + source.b * offset + source.c * offset ** 2 + source.d * offset ** 3,
      b: source.b + 2 * source.c * offset + 3 * source.d * offset ** 2,
      c: source.c + 3 * source.d * offset } as T
  })
}

function splitProfileBindings(
  state: RoadSessionSnapshot,
  firstStrokeId: string,
  secondStrokeId: string,
  splitS: number,
  allocate: (kind: string) => string,
): void {
  const split = <T extends { id: string; strokeId: string; lineageId?: string; sStart?: number; sEnd?: number }>(bindings: readonly T[], kind: string): T[] =>
    bindings.flatMap((binding) => {
      if (binding.strokeId !== firstStrokeId) return [binding]
      const absoluteStart = binding.sStart ?? 0
      const absoluteEnd = binding.sEnd ?? (absoluteStart + splitS + requireStrokeLength(state, secondStrokeId))
      const station = absoluteStart + splitS
      const lineageId = binding.lineageId ?? binding.id
      return [
        { ...binding, lineageId, sStart: absoluteStart, sEnd: station },
        { ...structuredClone(binding), id: allocate(kind), strokeId: secondStrokeId, lineageId, sStart: station, sEnd: absoluteEnd },
      ]
    })
  state.verticalProfiles = split(state.verticalProfiles, "vertical-profile")
  state.bankingProfiles = split(state.bankingProfiles, "banking-profile")
}

function detachStrokeContact(
  document: RoadSessionSnapshot["document"],
  firstRoadId: string,
  firstContact: "start" | "end",
  secondRoadId: string,
  secondContact: "start" | "end",
): RoadSessionSnapshot["document"] {
  const linkKey = (contact: "start" | "end"): "predecessor" | "successor" =>
    contact === "start" ? "predecessor" : "successor"
  return {
    ...document,
    strokes: document.strokes.map((stroke) => {
      const target = stroke.id === firstRoadId
        ? { key: linkKey(firstContact), roadId: secondRoadId, contactPoint: secondContact }
        : stroke.id === secondRoadId
          ? { key: linkKey(secondContact), roadId: firstRoadId, contactPoint: firstContact }
          : undefined
      if (!target) return stroke
      const links = { ...stroke.links }
      const current = links[target.key]
      if (current?.roadId === target.roadId && current.contactPoint === target.contactPoint) delete links[target.key]
      return { ...stroke, links }
    }),
  }
}

function requireTemplateLane(
  snapshot: RoadSessionSnapshot,
  templateId: string,
  laneRole: string
): void {
  const template = snapshot.document.templates.find(
    ({ id }) => id === templateId
  )
  if (!template) throw new Error(`Document has no template ${templateId}`)
  if (!template.lanes.some(({ role }) => role === laneRole))
    throw new Error(`Template ${templateId} has no lane role ${laneRole}`)
}

function requireSource(snapshot: RoadSessionSnapshot, sourceId: string): void {
  if (!allIds(snapshot).has(sourceId))
    throw new Error(`Session has no source ${sourceId}`)
}

function reapplyStationOperations(
  state: RoadSessionSnapshot,
  strokeId: string,
): void {
  const binding = state.presetBindings.find((candidate) => candidate.strokeId === strokeId)
  if (!binding) throw new Error(`Stroke ${strokeId} has no road preset binding`)
  const operationIds = new Set(state.stationOperations.map(({ id }) => id))
  const preset = "recipe" in binding
    ? (() => {
        const template = crossSectionTemplateWithDesignLimits(
          resolveUrbanCrossSectionRecipe(binding.recipe),
          binding.designLimits,
        )
        return {
          id: template.id,
          name: template.name ?? "Parameterized urban cross-section",
          family: recipeBindingFamily(state, binding),
          template,
        }
      })()
    : state.presetCatalogue.find(({ id }) => id === binding.presetId)
  if (!preset) throw new Error(`Session has no road preset for stroke ${strokeId}`)
  const overrides = [
    ...binding.overrides.filter(({ id }) => !operationIds.has(id)),
    ...state.stationOperations
      .filter((operation) => operation.strokeId === strokeId)
      .map((operation) => materializeStationOperation(operation, preset.template)),
  ]
  const applied = applyRoadPreset(state.document, strokeId, preset, overrides)
  state.document = applied.document
  const nextBinding = "recipe" in binding
    ? {
        strokeId,
        basePresetId: binding.basePresetId,
        recipe: binding.recipe,
        designLimits: binding.designLimits,
        overrides: applied.binding.overrides,
      }
    : applied.binding
  state.presetBindings = state.presetBindings.map((candidate) =>
    candidate.strokeId === strokeId ? nextBinding : candidate
  )
}

function reapplyFacilities(
  state: RoadSessionSnapshot,
  strokeId: string,
  removedFacilityIds: readonly string[] = [],
): void {
  const facilities = state.facilities.filter((facility) =>
    facility.kind !== "protected-cycle-corner" && facility.strokeId === strokeId)
  const ownerIds = new Set([
    ...facilities.map(({ id }) => id),
    ...removedFacilityIds,
  ])
  const isOwnedId = (id: string) =>
    [...ownerIds].some((ownerId) => id.startsWith(`${ownerId}|`))

  state.document = {
    ...state.document,
    markings: state.document.markings?.filter(({ id }) => !isOwnedId(id)),
    objects: state.document.objects?.filter(({ id }) => !isOwnedId(id)),
    roadSurfaceElevations: state.document.roadSurfaceElevations?.filter(({ id }) => !isOwnedId(id)),
    regulations: state.document.regulations?.filter(({ id }) => !isOwnedId(id)),
  }

  const materialized = materializeFacilities(facilities)
  const overrides = materialized.flatMap(({ override }) => override ? [override] : [])
  if (overrides.length > 0 || removedFacilityIds.length > 0) {
    const binding = state.presetBindings.find((candidate) => candidate.strokeId === strokeId)
    if (!binding && overrides.length > 0)
      throw new Error(`Stroke ${strokeId} has no road preset binding`)
    if (binding) {
      const facilityOverrideIds = new Set([
        ...overrides.map(({ id }) => id),
        ...removedFacilityIds.map((id) => `${id}|override`),
      ])
      const nextOverrides = [
        ...binding.overrides.filter(({ id }) => !facilityOverrideIds.has(id)),
        ...overrides,
      ]
      const preset = "recipe" in binding
        ? (() => {
            const template = crossSectionTemplateWithDesignLimits(
              resolveUrbanCrossSectionRecipe(binding.recipe),
              binding.designLimits,
            )
            return {
              id: template.id,
              name: template.name ?? "Parameterized urban cross-section",
              family: recipeBindingFamily(state, binding),
              template,
            }
          })()
        : state.presetCatalogue.find(({ id }) => id === binding.presetId)
      if (!preset) throw new Error(`Session has no road preset for stroke ${strokeId}`)
      const applied = applyRoadPreset(state.document, strokeId, preset, nextOverrides)
      state.document = applied.document
      const nextBinding = "recipe" in binding
        ? {
            strokeId,
            basePresetId: binding.basePresetId,
            recipe: binding.recipe,
            designLimits: binding.designLimits,
            overrides: applied.binding.overrides,
          }
        : applied.binding
      state.presetBindings = state.presetBindings.map((candidate) =>
        candidate.strokeId === strokeId ? nextBinding : candidate
      )
    }
  }

  state.document = {
    ...state.document,
    facilities: structuredClone(state.facilities),
    markings: [
      ...(state.document.markings ?? []),
      ...materialized.flatMap(({ markings }) => markings),
    ],
    objects: [
      ...(state.document.objects ?? []),
      ...materialized.flatMap(({ objects }) => objects),
    ],
    roadSurfaceElevations: [
      ...(state.document.roadSurfaceElevations ?? []),
      ...materialized.flatMap(({ surfaceElevations }) => surfaceElevations),
    ],
    regulations: [
      ...(state.document.regulations ?? []),
      ...materialized.flatMap(({ regulations }) => regulations),
    ],
  }
}

function validateFacility(
  facility: Exclude<RoadFacilityInput, { kind: "protected-cycle-corner" }>,
  roadLength: number,
): void {
  if (!Number.isFinite(facility.sStart) || !Number.isFinite(facility.sEnd))
    throw new Error("Facility station range must be finite")
  if (facility.sStart < 0 || facility.sEnd <= facility.sStart)
    throw new Error("Facility station range must have 0 <= sStart < sEnd")
  if (facility.sEnd > roadLength + 1e-7)
    throw new Error("Facility station range must fit its road")
  if (facility.kind === "pedestrian-crossing") {
    if (facility.config.laneRoles.length === 0)
      throw new Error("Pedestrian crossing requires at least one lane role")
    return
  }
  if (facility.kind === "driveway") {
    if (facility.config.width <= 0 || !Number.isFinite(facility.config.width))
      throw new Error("Driveway width must be positive and finite")
    if (!facility.config.laneRole)
      throw new Error("Driveway requires a lane role")
    return
  }
  if (facility.kind === "raised-table") {
    if (facility.config.laneRoles.length === 0)
      throw new Error("Raised table requires at least one lane role")
    if (!Number.isFinite(facility.config.height) || facility.config.height <= 0)
      throw new Error("Raised table height must be positive and finite")
    if (!Number.isFinite(facility.config.rampLength) || facility.config.rampLength <= 0)
      throw new Error("Raised table ramp length must be positive and finite")
    return
  }
  if (facility.kind === "tram-stop-island") {
    if (!facility.config.laneRole.trim() || !facility.config.tramLaneRole.trim())
      throw new Error("Tram stop island requires platform and tram lane roles")
    if (!Number.isFinite(facility.config.width) || facility.config.width <= 0)
      throw new Error("Tram stop island width must be positive and finite")
    if (!Number.isInteger(facility.config.order) || facility.config.order < 1)
      throw new Error("Tram stop island lane order must be a positive integer")
    if (!Number.isFinite(facility.config.platformHeight) || facility.config.platformHeight <= 0)
      throw new Error("Tram stop island platform height must be positive and finite")
    if (facility.config.transitionLength !== undefined &&
      (!Number.isFinite(facility.config.transitionLength) || facility.config.transitionLength < 0))
      throw new Error("Tram stop island transition length must be non-negative and finite")
    if ((facility.config.transitionLength ?? 0) >= facility.sEnd - facility.sStart)
      throw new Error("Tram stop island transition must leave a positive platform plateau")
    return
  }
  if (facility.kind === "traffic-calming-gateway") {
    const { config } = facility
    const roles = [
      config.leftTrafficLaneRole,
      config.rightTrafficLaneRole,
      config.leftRoadsideLaneRole,
      config.rightRoadsideLaneRole,
    ]
    if (roles.some((role) => !role.trim()))
      throw new Error("Traffic-calming gateway requires four lane roles")
    if (new Set(roles).size !== roles.length)
      throw new Error("Traffic-calming gateway lane roles must be distinct")
    for (const [name, value] of [
      ["narrowed lane width", config.narrowedLaneWidth],
      ["island width", config.islandWidth],
      ["island height", config.islandHeight],
      ["transition length", config.transitionLength],
    ] as const) {
      if (!Number.isFinite(value) || value <= 0)
        throw new Error(`Traffic-calming gateway ${name} must be positive and finite`)
    }
    if (!Number.isFinite(config.maximumKph) || config.maximumKph <= 0)
      throw new Error("Traffic-calming gateway maximum speed must be positive and finite")
    const plateauStart = facility.sStart + config.transitionLength
    if (plateauStart >= facility.sEnd)
      throw new Error("Traffic-calming gateway transition must leave a positive plateau")
    if (!Number.isFinite(config.regulationEnd) || config.regulationEnd <= plateauStart)
      throw new Error("Traffic-calming gateway regulation must end after the plateau starts")
    if (config.regulationEnd > roadLength + 1e-7)
      throw new Error("Traffic-calming gateway regulation range must fit its road")
    return
  }
  if (facility.config.width <= 0 || !Number.isFinite(facility.config.width))
    throw new Error("Facility width must be positive and finite")
  if (!Number.isInteger(facility.config.order) || facility.config.order < 1)
    throw new Error("Facility lane order must be a positive integer")
  if (facility.kind === "parking-run") {
    for (const value of [
      facility.config.stallLength,
      facility.config.stallWidth,
      facility.config.spacing,
    ]) {
      if (!Number.isFinite(value) || value <= 0)
        throw new Error("Parking dimensions and spacing must be positive and finite")
    }
  }
}

function validateJunctionFacility(
  facility: Extract<RoadFacilityInput, { kind: "protected-cycle-corner" }>,
  _state: RoadSessionSnapshot,
): void {
  if (!facility.junctionId.trim()) throw new Error("Protected cycle corner requires a junction ID")
  const { config } = facility
  if (!config.cycleManeuverId.trim() || !config.adjacentTrafficManeuverId.trim())
    throw new Error("Protected cycle corner requires two maneuver IDs")
  for (const [name, value] of [["island width", config.islandWidth], ["island height", config.islandHeight]] as const)
    if (!Number.isFinite(value) || value <= 0) throw new Error(`Protected cycle corner ${name} must be positive and finite`)
  for (const [name, value] of [["approach setback", config.approachSetback], ["departure setback", config.departureSetback], ["minimum clearance", config.minimumClearance]] as const)
    if (value !== undefined && (!Number.isFinite(value) || value < 0)) throw new Error(`Protected cycle corner ${name} must be non-negative and finite`)
}

function splitBoundStrokeSources(
  state: RoadSessionSnapshot,
  firstStrokeId: string,
  secondStrokeId: string,
  splitS: number,
  allocate: (kind: string) => string,
): void {
  const partitionRange = <T extends { strokeId: string; sStart: number; sEnd: number }>(source: T): T => {
    if (source.strokeId !== firstStrokeId) return source
    if (source.sEnd <= splitS + 1e-7) return source
    if (source.sStart >= splitS - 1e-7) {
      return { ...source, strokeId: secondStrokeId, sStart: source.sStart - splitS, sEnd: source.sEnd - splitS }
    }
    throw new Error(`Cannot split ${firstStrokeId} through owned source ${"id" in source ? source.id : "range"}`)
  }
  const splitOperationIds = new Map<string, string>()
  state.stationOperations = state.stationOperations.flatMap((operation) => {
    if (
      operation.strokeId !== firstStrokeId ||
      operation.sEnd <= splitS + 1e-7 ||
      operation.sStart >= splitS - 1e-7
    ) {
      return [partitionRange(operation)]
    }
    const secondOperationId = allocate("station-operation")
    splitOperationIds.set(operation.id, secondOperationId)
    return [
      {
        ...operation,
        sEnd: splitS,
        exitTransitionLength: 0,
      },
      {
        ...structuredClone(operation),
        id: secondOperationId,
        strokeId: secondStrokeId,
        sStart: 0,
        sEnd: operation.sEnd - splitS,
        entryTransitionLength: 0,
      },
    ]
  })
  state.facilities = state.facilities.map((facility) =>
    facility.kind === "protected-cycle-corner" ? facility : partitionRange(facility))

  const binding = state.presetBindings.find(({ strokeId }) => strokeId === firstStrokeId)
  if (!binding) return
  const firstOverrides = []
  const secondOverrides = []
  for (const override of binding.overrides) {
    if (override.sEnd <= splitS + 1e-7) firstOverrides.push(override)
    else if (override.sStart >= splitS - 1e-7) {
      secondOverrides.push({ ...override, sStart: override.sStart - splitS, sEnd: override.sEnd - splitS })
    } else {
      const secondOverrideId = splitOperationIds.get(override.id)
      if (!secondOverrideId)
        throw new Error(`Cannot split ${firstStrokeId} through override ${override.id}`)
      firstOverrides.push({
        ...override,
        sEnd: splitS,
        exitTransitionLength: 0,
      })
      secondOverrides.push({
        ...structuredClone(override),
        id: secondOverrideId,
        sStart: 0,
        sEnd: override.sEnd - splitS,
        entryTransitionLength: 0,
      })
    }
  }
  const firstBinding = { ...structuredClone(binding), strokeId: firstStrokeId, overrides: firstOverrides }
  const secondBinding = { ...structuredClone(binding), strokeId: secondStrokeId, overrides: secondOverrides }
  state.presetBindings = [
    ...state.presetBindings.filter(({ strokeId }) => strokeId !== firstStrokeId),
    firstBinding,
    secondBinding,
  ]
  applyBinding(state, firstBinding)
  applyBinding(state, secondBinding)
  reapplyFacilities(state, firstStrokeId)
  reapplyFacilities(state, secondStrokeId)
}

function joinDesignAlignmentBindings(
  state: RoadSessionSnapshot,
  firstStrokeId: string,
  secondStrokeId: string,
  joinedStrokeId: string,
): void {
  const first = findDesignAlignment(state, firstStrokeId)
  const second = findDesignAlignment(state, secondStrokeId)
  if (!first && !second) return
  if (!first || !second) throw new Error("Join requires both roads to use the same editable alignment model")

  const firstLineage = first.lineageId ?? first.id
  const secondLineage = second.lineageId ?? second.id
  if (firstLineage === secondLineage) {
    const solvedLength = solveDesignAlignment(first.intent).length
    const firstStart = first.sStart ?? 0
    const firstEnd = first.sEnd ?? solvedLength
    const secondStart = second.sStart ?? 0
    const secondEnd = second.sEnd ?? solvedLength
    if (Math.abs(firstEnd - secondStart) > 1e-7) {
      throw new Error("Join needs two adjacent road slices in travel order")
    }
    state.designAlignments = [
      ...state.designAlignments.filter(({ id }) => id !== first.id && id !== second.id),
      {
        id: first.id,
        strokeId: joinedStrokeId,
        intent: structuredClone(first.intent),
        lineageId: firstLineage,
        sStart: firstStart > 1e-7 ? firstStart : undefined,
        sEnd: secondEnd < solvedLength - 1e-7 ? secondEnd : undefined,
      },
    ]
    return
  }
  if (first.sStart !== undefined || first.sEnd !== undefined || second.sStart !== undefined || second.sEnd !== undefined) {
    throw new Error("Join needs complete roads or adjacent pieces from the same cut road")
  }
  const used = new Set(first.intent.elements.map(({ id }) => id))
  const secondElements = second.intent.elements.map((element) => {
    let id = element.id
    let ordinal = 2
    while (used.has(id)) id = `${element.id}|joined-${ordinal++}`
    used.add(id)
    return { ...structuredClone(element), id }
  })
  const combined = {
    ...structuredClone(first.intent),
    elements: [...structuredClone(first.intent.elements), ...secondElements],
  }
  // Validation also proves the inherited pose at the seam is compatible.
  solveDesignAlignment(combined)
  state.designAlignments = [
    ...state.designAlignments.filter(({ id }) => id !== first.id && id !== second.id),
    {
      id: first.id,
      strokeId: joinedStrokeId,
      intent: combined,
      lineageId: first.lineageId ?? first.id,
    },
  ]
}

function joinBoundStrokeSources(
  state: RoadSessionSnapshot,
  firstStrokeId: string,
  secondStrokeId: string,
  joinedStrokeId: string,
  secondOffset: number,
): void {
  const shiftRange = <T extends { strokeId: string; sStart: number; sEnd: number }>(source: T): T => {
    if (source.strokeId === firstStrokeId) return { ...source, strokeId: joinedStrokeId }
    if (source.strokeId === secondStrokeId) {
      return {
        ...source,
        strokeId: joinedStrokeId,
        sStart: source.sStart + secondOffset,
        sEnd: source.sEnd + secondOffset,
      }
    }
    return source
  }
  state.stationOperations = state.stationOperations.map(shiftRange)
  state.facilities = state.facilities.map((facility) =>
    facility.kind === "protected-cycle-corner" ? facility : shiftRange(facility))
  state.verticalProfiles = joinProfileBindings(
    state.verticalProfiles,
    firstStrokeId,
    secondStrokeId,
    joinedStrokeId,
    secondOffset,
  )
  state.bankingProfiles = joinProfileBindings(
    state.bankingProfiles,
    firstStrokeId,
    secondStrokeId,
    joinedStrokeId,
    secondOffset,
  )
  // A joined road may contain multiple template spans, which cannot be
  // truthfully represented by one whole-road preset binding. The source
  // document remains authoritative and the UI falls back to its templates.
  state.presetBindings = state.presetBindings.filter(
    ({ strokeId }) => strokeId !== firstStrokeId && strokeId !== secondStrokeId,
  )
}

function joinProfileBindings<
  T extends { id: string; strokeId: string; controls: Array<{ id: string; s: number }>; lineageId?: string; sStart?: number; sEnd?: number },
>(
  bindings: readonly T[],
  firstStrokeId: string,
  secondStrokeId: string,
  joinedStrokeId: string,
  secondOffset: number,
): T[] {
  const first = bindings.find(({ strokeId }) => strokeId === firstStrokeId)
  const second = bindings.find(({ strokeId }) => strokeId === secondStrokeId)
  const remaining = bindings.filter(({ strokeId }) => strokeId !== firstStrokeId && strokeId !== secondStrokeId)
  if (!first && !second) return [...bindings]
  const base = structuredClone(first ?? second!)
  const used = new Set((first?.controls ?? []).map(({ id }) => id))
  const shifted = (second?.controls ?? []).map((control) => {
    let id = control.id
    let ordinal = 2
    while (used.has(id)) id = `${control.id}|joined-${ordinal++}`
    used.add(id)
    return { ...structuredClone(control), id, s: control.s + secondOffset }
  })
  const controls = first
    ? [...structuredClone(first.controls), ...shifted.filter(({ s }) => Math.abs(s - secondOffset) > 1e-7)]
    : shifted
  const joined = {
    ...base,
    id: first?.id ?? second!.id,
    strokeId: joinedStrokeId,
    controls,
    lineageId: first?.lineageId ?? first?.id ?? second?.lineageId ?? second!.id,
    sStart: undefined,
    sEnd: undefined,
  } as T
  return [...remaining, joined]
}

function applyBinding(state: RoadSessionSnapshot, binding: RoadSessionSnapshot["presetBindings"][number]): void {
  const preset = "recipe" in binding
    ? (() => {
        const template = crossSectionTemplateWithDesignLimits(
          resolveUrbanCrossSectionRecipe(binding.recipe),
          binding.designLimits,
        )
        return { id: template.id, name: template.name ?? "Parameterized urban cross-section", family: recipeBindingFamily(state, binding), template }
      })()
    : state.presetCatalogue.find(({ id }) => id === binding.presetId)
  if (!preset) throw new Error(`Session has no road preset for stroke ${binding.strokeId}`)
  const applied = applyRoadPreset(state.document, binding.strokeId, preset, [...binding.overrides])
  state.document = applied.document
  const next = "recipe" in binding
    ? {
        strokeId: binding.strokeId,
        basePresetId: binding.basePresetId,
        recipe: binding.recipe,
        designLimits: binding.designLimits,
        overrides: applied.binding.overrides,
      }
    : applied.binding
  state.presetBindings = state.presetBindings.map((candidate) => candidate.strokeId === binding.strokeId ? next : candidate)
}

function recipeBindingFamily(
  state: RoadSessionSnapshot,
  binding: Extract<RoadSessionSnapshot['presetBindings'][number], { recipe: unknown }>,
) {
  return state.presetCatalogue.find(({ id }) => id === binding.basePresetId)?.family ?? 'urban-street' as const
}

function crossSectionTemplateWithDesignLimits(
  template: RoadTemplate,
  designLimits: RoadTemplate["designLimits"],
): RoadTemplate {
  const signature = designLimits
    ? [
        designLimits.designSpeedKph,
        designLimits.minimumHorizontalRadius,
        designLimits.minimumLaneCenterRadius,
        designLimits.maximumGrade,
        designLimits.maximumSuperelevation,
        designLimits.requireCurvatureContinuity ? 1 : 0,
        designLimits.maximumCurvatureRate,
        designLimits.minimumSpiralLength,
        designLimits.minimumTaperLength,
      ].map((value) => value ?? "-").join(",")
    : "none"
  return {
    ...template,
    id: `${template.id}|design:${signature}`,
    designLimits: designLimits ? structuredClone(designLimits) : undefined,
  }
}
