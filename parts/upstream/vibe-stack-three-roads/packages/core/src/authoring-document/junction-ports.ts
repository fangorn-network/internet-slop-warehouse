import type { JunctionIntent, JunctionPort } from './document.ts'

export function junctionPortId(port: JunctionPort): string {
  return port.id ?? `${port.roadId}@${port.s ?? port.contactPoint}`
}

export function maneuverPortId(
  junction: JunctionIntent,
  roadId: string,
  explicitPortId: string | undefined,
): string | undefined {
  if (explicitPortId) {
    return junction.ports.some((port) => port.roadId === roadId && junctionPortId(port) === explicitPortId)
      ? explicitPortId
      : undefined
  }
  const ports = junction.ports.filter((port) => port.roadId === roadId)
  return ports.length === 1 ? junctionPortId(ports[0]) : undefined
}
