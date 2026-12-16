import type { Point2, Pose2, RoadDesignLimits } from '../model.ts'

export interface DesignAlignmentIntent {
  id: string
  start: Pick<Pose2, 'x' | 'y' | 'heading'>
  elements: DesignAlignmentElement[]
  limits?: RoadDesignLimits
}

export type DesignAlignmentElement = DesignLineElement | DesignTurnElement | DesignCubicElement

export interface DesignLineElement {
  id: string
  kind: 'line'
  length: number
}

export interface DesignTurnElement {
  id: string
  kind: 'turn'
  deflection: number
  radius: number
  transitionLength: number
}

/** Cubic Bezier controls in the element start pose's local u/v coordinate frame. */
export interface DesignCubicElement {
  id: string
  kind: 'cubic'
  control1: Point2
  control2: Point2
  end: Point2
}

export interface VerticalProfileControl {
  id: string
  s: number
  elevation: number
  grade?: number
  /** Prevents editor commands from breaking a grade-constrained road or junction contact. */
  locked?: boolean
}

export interface BankingProfileControl {
  id: string
  s: number
  superelevation: number
  /** Change in banking angle per metre. */
  slope?: number
}
