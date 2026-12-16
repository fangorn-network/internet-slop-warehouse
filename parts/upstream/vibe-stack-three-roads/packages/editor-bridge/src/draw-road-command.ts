import type { DrawRoadCommand } from '@three-roads/core'
import type { RoadEditorDrawIntent } from './types.ts'
import { quadraticRoadGeometry } from './quadratic-road-geometry.ts'
import { fixedRadiusTurn } from './fixed-radius-turn.ts'
import { solveDesignAlignment } from '@three-roads/core'

export interface DrawRoadCommandOptions {
  minimumHorizontalRadius?: number
  templateId?: string
  startHeading?: number
}

export function drawRoadCommand(
  intent: RoadEditorDrawIntent,
  options: DrawRoadCommandOptions = {},
): DrawRoadCommand {
  const templateId = options.templateId ?? `${intent.presetId}|base`
  const dx = intent.end.x - intent.start.x
  const dz = intent.end.z - intent.start.z
  const length = Math.hypot(dx, dz)
  if (!Number.isFinite(length) || length < 0.5) throw new Error('Road draw length must be at least 0.5 m')
  if (intent.turn) {
    const fitted = fixedRadiusTurn(intent.start, intent.end, intent.turn.sidePoint, intent.turn.radius)
    const transitionLength = intent.turn.transitionLength
    if (!Number.isFinite(transitionLength) || transitionLength < 0) throw new Error('Turn transition length must be non-negative')
    const designAlignment = {
      id: intent.id ? `${intent.id}|alignment` : 'preview-turn-alignment',
      start: { x: intent.start.x, y: -intent.start.z, heading: fitted.startHeading },
      elements: [{
        id: 'turn-1', kind: 'turn' as const,
        radius: fitted.radius, deflection: fitted.deflection, transitionLength,
      }],
      ...(options.minimumHorizontalRadius === undefined
        ? {}
        : { limits: { minimumHorizontalRadius: options.minimumHorizontalRadius } }),
    }
    const solved = solveDesignAlignment(designAlignment)
    return {
      type: 'draw',
      stroke: {
        id: intent.id,
        ...(intent.earthworkPolicy ? { earthworkPolicy: intent.earthworkPolicy } : {}),
        templateSpans: [{ templateId, s: 0 }],
        elevation: [{
          s: 0,
          a: intent.start.y,
          b: (intent.end.y - intent.start.y) / solved.length,
          c: 0,
          d: 0,
        }],
      },
      designAlignment: { ...designAlignment, id: intent.id ? `${intent.id}|alignment` : undefined },
    }
  }
  if (intent.bend) {
    const curve = quadraticRoadGeometry(intent.start, intent.bend, intent.end, options)
    return curvedDrawCommand(intent, templateId, curve, options)
  }
  if (options.startHeading !== undefined && extendsAlongHeading(intent, options.startHeading)) {
    const midpoint = {
      x: (intent.start.x + intent.end.x) * 0.5,
      y: (intent.start.y + intent.end.y) * 0.5,
      z: (intent.start.z + intent.end.z) * 0.5,
    }
    const curve = quadraticRoadGeometry(intent.start, midpoint, intent.end, options)
    return curvedDrawCommand(intent, templateId, curve, options)
  }
  const elevationSlope = (intent.end.y - intent.start.y) / length
  return {
    type: 'draw',
    stroke: {
      id: intent.id,
      ...(intent.earthworkPolicy ? { earthworkPolicy: intent.earthworkPolicy } : {}),
      templateSpans: [{ templateId, s: 0 }],
      elevation: [{ s: 0, a: intent.start.y, b: elevationSlope, c: 0, d: 0 }],
    },
    designAlignment: {
      id: intent.id ? `${intent.id}|alignment` : undefined,
      start: {
        x: intent.start.x,
        y: -intent.start.z,
        heading: Math.atan2(-dz, dx),
      },
      elements: [{ id: 'line-1', kind: 'line', length }],
    },
  }
}

function curvedDrawCommand(
  intent: RoadEditorDrawIntent,
  templateId: string,
  curve: ReturnType<typeof quadraticRoadGeometry>,
  options: DrawRoadCommandOptions,
): DrawRoadCommand {
  return {
    type: 'draw',
    stroke: {
      id: intent.id,
      ...(intent.earthworkPolicy ? { earthworkPolicy: intent.earthworkPolicy } : {}),
      templateSpans: [{ templateId, s: 0 }],
      elevation: curve.elevation,
    },
    designAlignment: {
      id: intent.id ? `${intent.id}|alignment` : undefined,
      start: {
        x: intent.start.x,
        y: -intent.start.z,
        heading: curve.startHeading,
      },
      elements: [curve.designElement],
      ...(options.minimumHorizontalRadius === undefined
        ? {}
        : { limits: { minimumHorizontalRadius: options.minimumHorizontalRadius } }),
    },
  }
}

function extendsAlongHeading(intent: RoadEditorDrawIntent, heading: number): boolean {
  const dx = intent.end.x - intent.start.x
  const dz = intent.end.z - intent.start.z
  return dx * Math.cos(heading) - dz * Math.sin(heading) > 0
}
