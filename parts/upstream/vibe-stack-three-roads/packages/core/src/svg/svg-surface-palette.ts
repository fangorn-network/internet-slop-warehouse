import type { LaneType } from '../model.ts'

export type SvgSurfacePaletteId = 'engineering' | 'material'

export interface SvgSurfacePalette {
  background?: string
  roadSurface: string
  roadEdge: string
  laneOpacity: string
  junctionLaneOpacity: string
  island: string
  islandEdge: string
  islandOpacity: string
  platform: string
  platformEdge: string
  platformOpacity: string
  laneFill(laneType: LaneType | string): string
}

const ENGINEERING_PALETTE: SvgSurfacePalette = {
  roadSurface: '#d1d5db',
  roadEdge: '#6b7280',
  laneOpacity: '.34',
  junctionLaneOpacity: '.34',
  island: '#94a3b8',
  islandEdge: '#475569',
  islandOpacity: '.65',
  platform: '#a8a29e',
  platformEdge: '#57534e',
  platformOpacity: '.8',
  laneFill: engineeringLaneFill,
}

export const MATERIAL_PREVIEW_BACKGROUND = '#4b554b'

const MATERIAL_PALETTE: SvgSurfacePalette = {
  background: MATERIAL_PREVIEW_BACKGROUND,
  roadSurface: '#3f454b',
  roadEdge: '#252a30',
  laneOpacity: '.9',
  junctionLaneOpacity: '.9',
  island: '#8c9292',
  islandEdge: '#4c5253',
  islandOpacity: '.9',
  platform: '#9b9b96',
  platformEdge: '#555752',
  platformOpacity: '.9',
  laneFill: materialLaneFill,
}

export function svgSurfacePalette(id: SvgSurfacePaletteId): SvgSurfacePalette {
  return id === 'material' ? MATERIAL_PALETTE : ENGINEERING_PALETTE
}

function engineeringLaneFill(laneType: string): string {
  if (laneType === 'biking') return '#22c55e'
  if (laneType === 'parking') return '#94a3b8'
  if (laneType === 'shoulder' || laneType === 'border') return '#cbd5e1'
  if (laneType === 'entry' || laneType === 'exit' || laneType === 'on-ramp' || laneType === 'off-ramp') return '#fde68a'
  if (laneType === 'sidewalk' || laneType === 'shared') return '#e9d5ff'
  if (laneType === 'tram') return '#f0abfc'
  if (laneType === 'rail') return '#c4b5fd'
  if (laneType === 'restricted' || laneType === 'none') return '#fca5a5'
  if (laneType === 'bus') return '#fecaca'
  if (laneType === 'stop') return '#a5b4fc'
  if (laneType === 'median') return '#d6d3d1'
  return '#bfdbfe'
}

function materialLaneFill(laneType: string): string {
  if (laneType === 'biking') return '#9f443b'
  if (laneType === 'parking') return '#59616a'
  if (laneType === 'shoulder' || laneType === 'border') return '#555d64'
  if (laneType === 'entry' || laneType === 'exit' || laneType === 'on-ramp' || laneType === 'off-ramp') return '#464d54'
  if (laneType === 'sidewalk' || laneType === 'shared') return '#8c8f91'
  if (laneType === 'tram') return '#5b5f63'
  if (laneType === 'rail') return '#4d4a43'
  if (laneType === 'restricted' || laneType === 'none') return '#655552'
  if (laneType === 'bus') return '#704b4e'
  if (laneType === 'stop') return '#535b67'
  if (laneType === 'median') return '#77766f'
  return '#454c53'
}
