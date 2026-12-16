import { Box3, MathUtils, PerspectiveCamera, Vector3 } from 'three'

/** Optional headless-screenshot camera overrides, e.g. ?zoom=4&az=10&el=18&fx=-40&fz=12. */
function urlNumber(name: string): number | undefined {
  const raw = new URLSearchParams(location.search).get(name)
  if (raw === null) return undefined
  const value = Number(raw)
  return Number.isFinite(value) ? value : undefined
}

export function fitPreviewCamera(camera: PerspectiveCamera, bounds: Box3, aspect: number): void {
  const center = bounds.getCenter(new Vector3())
  center.x += urlNumber('fx') ?? 0
  center.z += urlNumber('fz') ?? 0
  const size = bounds.getSize(new Vector3())
  const horizontal = Math.max(size.x, size.z, 1) / (urlNumber('zoom') ?? 1)
  const vertical = Math.max(size.y, horizontal * 0.08)
  const elevation = MathUtils.degToRad(urlNumber('el') ?? 32)
  const azimuth = MathUtils.degToRad(urlNumber('az') ?? -42)
  const verticalFov = MathUtils.degToRad(camera.fov)
  const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * aspect)
  const distance = Math.max(
    horizontal / (2 * Math.tan(horizontalFov / 2)),
    (horizontal * Math.sin(elevation) + vertical) / (2 * Math.tan(verticalFov / 2)),
  ) * 1.32

  camera.aspect = aspect
  camera.near = Math.max(0.1, distance / 500)
  camera.far = distance * 8
  camera.position.set(
    center.x + Math.cos(azimuth) * Math.cos(elevation) * distance,
    center.y + Math.sin(elevation) * distance,
    center.z + Math.sin(azimuth) * Math.cos(elevation) * distance,
  )
  camera.lookAt(center)
  camera.updateProjectionMatrix()
}
