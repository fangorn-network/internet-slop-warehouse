import {
  evaluateReferenceLine,
  elevationAt,
  gradeAt,
  referenceLineLength,
  resolveUrbanCrossSectionRecipe,
  roadTemplatesHaveCompatibleLaneRoles,
  solveDesignAlignment,
  superelevationAt,
  type DrawRoadCommand,
  type RoadCommand,
  type RoadTemplate,
} from '@three-roads/core'
import { drawRoadCommand } from './draw-road-command.ts'
import { extensionBankingProfile, extensionElevationProfile } from './road-contact-profile.ts'
import { fitRoadDrawEndTangent } from './fit-road-draw-end-tangent.ts'
import { roadEditorDrawIntentValue } from './road-editor-draw-intent-value.ts'
import { reverseRoadDrawCommand } from './reverse-road-draw-command.ts'
import type { RoadEditorBridgeState, RoadEditorDrawIntent } from './types.ts'

/** Builds the single authoritative command list used by draw preview and commit. */
export function roadDrawCommands(
  state: RoadEditorBridgeState,
  intent: RoadEditorDrawIntent,
): readonly RoadCommand[] {
  const value = roadEditorDrawIntentValue(intent)
  const preset = resolveDrawPreset(state, value.presetId)
  const template = resolveDrawTemplate(value, preset.template)
  const strokeId = value.id ?? availableStrokeId(state)
  const identifiedIntent = { ...value, id: strokeId }
  const startExtension = extensionContact(state, value.start)
  const endExtension = extensionContact(state, value.end)
  const extension = startExtension ?? endExtension
  const fitsFromRequestedEnd = !startExtension && endExtension !== undefined
  const contactIntent = fitsFromRequestedEnd
    ? reverseRoadDrawIntent(identifiedIntent)
    : identifiedIntent
  const draw = fittedExtensionDrawCommand(contactIntent, template, extension)
  const hasTangentContact = extension !== undefined && draw.tangentFit
  const connectsDirectly = hasTangentContact
    && extension.template !== undefined
    && roadTemplatesHaveCompatibleLaneRoles(extension.template, template)
  const reversesConnectedDraw = connectsDirectly && extension.contactPoint === 'start'
  const drawIsReversed = fitsFromRequestedEnd
    ? connectsDirectly && !reversesConnectedDraw
    : reversesConnectedDraw
  const closingContactPoint = drawIsReversed ? 'start' as const : 'end' as const
  const closingHeading = endExtension
    ? connectedRoadHeading(endExtension, closingContactPoint)
      + (drawIsReversed ? Math.PI : 0)
    : undefined
  const closingTangentDraw = startExtension && endExtension && closingHeading !== undefined
    && Math.hypot(value.end.x - endExtension.x, -value.end.z - endExtension.y) <= 1e-6
    && endExtension.template !== undefined
    && roadTemplatesHaveCompatibleLaneRoles(endExtension.template, template)
    ? fitRoadDrawEndTangent(draw.command, closingHeading)
    : undefined
  const fittedDrawCommand = closingTangentDraw ?? draw.command
  const contactFittedCommand = hasTangentContact
    ? fitExtensionContactProfile(
        fittedDrawCommand,
        extension.contactPoint === 'start'
          ? reverseContactOrientation(extension)
          : extension,
      )
    : fittedDrawCommand
  const connectedDrawCommand = reversesConnectedDraw
    ? reverseRoadDrawCommand(contactFittedCommand)
    : contactFittedCommand
  const drawCommand = fitsFromRequestedEnd && !connectsDirectly
    ? independentlySolvedDrawCommand(identifiedIntent, template.id)
    : connectedDrawCommand
  const closesLoopDirectly = closingTangentDraw !== undefined
    && endExtension !== undefined
    && drawCommandFitsContact(drawCommand, closingContactPoint, endExtension)
  return [
    drawCommand,
    ...(value.crossSection
      ? [{
          type: 'configure-urban-cross-section' as const,
          strokeId,
          recipe: value.crossSection,
          basePresetId: value.presetId,
          designLimits: preset.template.designLimits,
        }]
      : [{ type: 'set-preset' as const, strokeId, presetId: value.presetId }]),
    ...(connectsDirectly
      ? [extension.contactPoint === 'start'
          ? {
              type: 'connect' as const,
              firstStrokeId: strokeId,
              firstContactPoint: 'end' as const,
              secondStrokeId: extension.strokeId,
              secondContactPoint: 'start' as const,
              requiredContinuity: 'g1' as const,
            }
          : {
              type: 'connect' as const,
              firstStrokeId: extension.strokeId,
              firstContactPoint: 'end' as const,
              secondStrokeId: strokeId,
              secondContactPoint: 'start' as const,
              requiredContinuity: 'g1' as const,
            }]
      : []),
    ...(closesLoopDirectly
      ? [{
          type: 'connect' as const,
          firstStrokeId: strokeId,
          firstContactPoint: closingContactPoint,
          secondStrokeId: endExtension.strokeId,
          secondContactPoint: endExtension.contactPoint,
          requiredContinuity: 'g1' as const,
        }]
      : []),
  ]
}

function reverseRoadDrawIntent(
  intent: RoadEditorDrawIntent & { id: string },
): RoadEditorDrawIntent & { id: string } {
  return {
    ...intent,
    start: intent.end,
    end: intent.start,
  }
}

/** The outward tangent used when a draw can continue either existing endpoint. */
export function roadDrawExtensionHeading(
  state: RoadEditorBridgeState,
  start: RoadEditorDrawIntent['start'],
): number | undefined {
  const extension = extensionContact(state, start)
  return extension?.heading
}

/**
 * Prefer a smooth G1 continuation, but never make an ordinary extension
 * impossible merely because the requested shape cannot share the existing
 * tangent. Preset design limits are recommendations during ordinary Build, so
 * this path never bends, lengthens, or flattens the user's gesture to satisfy
 * them. An independent stroke lets automatic topology create the same two-arm
 * road node a city builder expects when a smooth continuation is impossible.
 */
function fittedExtensionDrawCommand(
  intent: RoadEditorDrawIntent & { id: string },
  template: RoadTemplate,
  extension: ReturnType<typeof extensionContact>,
): { command: DrawRoadCommand; tangentFit: boolean } {
  if (extension && !intent.bend && !intent.turn) {
    const command = drawRoadCommand(intent, { templateId: template.id })
    const alignment = command.designAlignment
    return {
      command,
      tangentFit: Boolean(
        alignment?.id && sameHeading(alignment.start.heading, extension.heading),
      ),
    }
  }
  const options = {
    templateId: template.id,
    startHeading: extension?.heading,
  }
  let tangent: DrawRoadCommand
  try {
    tangent = drawRoadCommand(intent, options)
  } catch (error) {
    if (!extension) throw error
    return {
      command: independentlySolvedDrawCommand(intent, template.id),
      tangentFit: false,
    }
  }
  const alignment = tangent.designAlignment
  if (!extension) return { command: tangent, tangentFit: false }
  if (!alignment?.id || !sameHeading(alignment.start.heading, extension.heading)) {
    return { command: tangent, tangentFit: false }
  }
  try {
    solveDesignAlignment({ ...alignment, id: alignment.id })
    return { command: tangent, tangentFit: true }
  } catch {
    return {
      command: independentlySolvedDrawCommand(intent, template.id),
      tangentFit: false,
    }
  }
}

function sameHeading(left: number, right: number): boolean {
  return Math.abs(Math.atan2(Math.sin(left - right), Math.cos(left - right))) <= 1e-6
}

function independentlySolvedDrawCommand(
  intent: RoadEditorDrawIntent & { id: string },
  templateId: string,
): DrawRoadCommand {
  const command = drawRoadCommand(intent, { templateId })
  if (command.designAlignment) {
    solveDesignAlignment({
      ...command.designAlignment,
      id: command.designAlignment.id ?? `${intent.id}|alignment`,
    })
  }
  return command
}

function extensionContact(
  state: RoadEditorBridgeState,
  start: RoadEditorDrawIntent['start'],
): RoadExtensionContact | undefined {
  const contacts = state.session.sourceDocument.strokes.flatMap((stroke) => {
    const length = referenceLineLength({ geometry: stroke.geometry })
    return ([0, length] as const).flatMap((station) => {
      const pose = evaluateReferenceLine({ geometry: stroke.geometry }, station)
      if (Math.hypot(pose.x - start.x, pose.y + start.z) > 0.05) return []
      const contactPoint = station === 0 ? 'start' as const : 'end' as const
      const spans = [...stroke.templateSpans].sort((left, right) => left.s - right.s)
      const templateId = contactPoint === 'start'
        ? spans[0]?.templateId
        : spans.at(-1)?.templateId
      return [{
        strokeId: stroke.id,
        contactPoint,
        x: pose.x,
        y: pose.y,
        heading: contactPoint === 'start' ? pose.heading + Math.PI : pose.heading,
        elevation: elevationAt(stroke.elevation, station),
        grade: gradeAt(stroke.elevation, station),
        roll: superelevationAt(stroke.superelevation, station),
        template: state.session.sourceDocument.templates.find(({ id }) => id === templateId),
      }]
    })
  })
  return contacts.length === 1 ? contacts[0] : undefined
}

interface RoadExtensionContact {
  strokeId: string
  contactPoint: 'start' | 'end'
  x: number
  y: number
  heading: number
  elevation: number
  grade: number
  roll: number
  template?: RoadTemplate
}

function connectedRoadHeading(
  contact: RoadExtensionContact,
  drawContactPoint: 'start' | 'end',
): number {
  const sourceHeading = contact.contactPoint === 'start'
    ? contact.heading - Math.PI
    : contact.heading
  return sourceHeading + (contact.contactPoint === drawContactPoint ? Math.PI : 0)
}

function drawCommandFitsContact(
  command: DrawRoadCommand,
  contactPoint: 'start' | 'end',
  contact: RoadExtensionContact,
): boolean {
  const alignment = command.designAlignment
  if (!alignment) return false
  const solved = solveDesignAlignment({
    ...alignment,
    id: alignment.id ?? `${command.stroke.id ?? 'preview-road'}|alignment`,
  })
  const pose = contactPoint === 'start' ? alignment.start : solved.end
  const expectedHeading = connectedRoadHeading(contact, contactPoint)
  const headingGap = Math.abs(Math.atan2(
    Math.sin(pose.heading - expectedHeading),
    Math.cos(pose.heading - expectedHeading),
  ))
  return Math.hypot(pose.x - contact.x, pose.y - contact.y) <= 1e-6
    && headingGap <= 1e-6
}

function reverseContactOrientation(contact: RoadExtensionContact): RoadExtensionContact {
  return { ...contact, grade: -contact.grade, roll: -contact.roll }
}

function fitExtensionContactProfile(
  command: DrawRoadCommand,
  contact: RoadExtensionContact,
): DrawRoadCommand {
  const length = drawCommandLength(command)
  const requestedEndElevation = elevationAt(command.stroke.elevation, length)
  const profile = { elevation: contact.elevation, grade: contact.grade, roll: contact.roll }
  return {
    ...command,
    stroke: {
      ...command.stroke,
      elevation: extensionElevationProfile(profile, requestedEndElevation, length),
      superelevation: extensionBankingProfile(contact.roll, length),
    },
  }
}

function drawCommandLength(command: DrawRoadCommand): number {
  if (command.designAlignment) {
    return solveDesignAlignment({
      ...command.designAlignment,
      id: command.designAlignment.id ?? `${command.stroke.id ?? 'preview-road'}|alignment`,
    }).length
  }
  if (command.stroke.geometry) return referenceLineLength({ geometry: command.stroke.geometry })
  throw new Error('Road draw command has no alignment or reference line')
}

function availableStrokeId(state: RoadEditorBridgeState): string {
  const strokeIds = new Set(state.session.sourceDocument.strokes.map(({ id }) => id))
  const alignmentIds = new Set(state.session.designAlignments.map(({ id }) => id))
  let sequence = state.session.nextId
  while (true) {
    const id = `${state.session.idPrefix}-road-${sequence}`
    if (!strokeIds.has(id) && !alignmentIds.has(`${id}|alignment`)) return id
    sequence += 1
  }
}

function resolveDrawTemplate(intent: RoadEditorDrawIntent, presetTemplate: RoadTemplate): RoadTemplate {
  if (!intent.crossSection) return presetTemplate
  const template = resolveUrbanCrossSectionRecipe(intent.crossSection)
  return { ...template, designLimits: structuredClone(presetTemplate.designLimits) }
}

function resolveDrawPreset(state: RoadEditorBridgeState, presetId: string) {
  const preset = state.session.presetCatalogue.find(({ id }) => id === presetId)
  if (!preset) throw new Error(`Unknown road preset ${presetId}`)
  return preset
}
