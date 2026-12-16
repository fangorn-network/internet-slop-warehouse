import { MotorwaySignRaster, type Rgba } from "./motorway-sign-raster.ts"

export type MotorwaySignTextureId =
  | "led-speed-100"
  | "led-no-overtaking"
  | "led-lane-open"
  | `direction-overhead-${"forward" | "opposite"}-${number}`
  | `direction-roadside-${"forward" | "opposite"}`

export interface MotorwaySignBitmap {
  width: number
  height: number
  pixels: Uint8Array
}

export const MOTORWAY_SIGN_MATERIAL_PREFIX = "streetscape-motorway-sign:"

const BLACK: Rgba = [4, 7, 8]
const DIM_LED: Rgba = [16, 20, 19]
const RED_LED: Rgba = [255, 22, 18]
const WHITE_LED: Rgba = [250, 246, 225]
const GREEN_LED: Rgba = [18, 255, 93]
const BLUE: Rgba = [14, 73, 174]
const BLUE_DARK: Rgba = [9, 52, 134]
const WHITE: Rgba = [245, 248, 242]

export function motorwaySignMaterialClass(textureId: MotorwaySignTextureId): string {
  return `${MOTORWAY_SIGN_MATERIAL_PREFIX}${textureId}`
}

export function parseMotorwaySignMaterialClass(
  materialClass: string,
): MotorwaySignTextureId | undefined {
  if (!materialClass.startsWith(MOTORWAY_SIGN_MATERIAL_PREFIX)) return undefined
  return materialClass.slice(MOTORWAY_SIGN_MATERIAL_PREFIX.length) as MotorwaySignTextureId
}

export function isMotorwayLedTexture(textureId: MotorwaySignTextureId): boolean {
  return textureId.startsWith("led-")
}

export function overheadDirectionTextureId(
  travelDirection: 1 | -1,
  laneCount: number,
): MotorwaySignTextureId {
  const direction = travelDirection === 1 ? "forward" : "opposite"
  return `direction-overhead-${direction}-${Math.max(1, Math.min(6, Math.round(laneCount)))}`
}

export function roadsideDirectionTextureId(
  travelDirection: 1 | -1,
): MotorwaySignTextureId {
  return `direction-roadside-${travelDirection === 1 ? "forward" : "opposite"}`
}

export function motorwaySignBitmap(textureId: MotorwaySignTextureId): MotorwaySignBitmap {
  if (textureId === "led-speed-100") return ledSpeedBitmap()
  if (textureId === "led-no-overtaking") return ledNoOvertakingBitmap()
  if (textureId === "led-lane-open") return ledLaneOpenBitmap()
  if (textureId.startsWith("direction-roadside-")) {
    return roadsideDirectionBitmap(textureId.endsWith("forward"))
  }
  const laneCount = Number(textureId.split("-").at(-1)) || 3
  return overheadDirectionBitmap(textureId.includes("-forward-"), laneCount)
}

function ledSurface(): MotorwaySignRaster {
  const raster = new MotorwaySignRaster(256, 224, BLACK)
  raster.strokeRect(4, 4, 248, 216, 5, [25, 30, 29])
  for (let y = 14; y < 214; y += 10) {
    for (let x = 14; x < 246; x += 10) raster.circle(x, y, 1.5, DIM_LED)
  }
  return raster
}

function ledSpeedBitmap(): MotorwaySignBitmap {
  const raster = ledSurface()
  raster.dottedCircle(128, 112, 76, 4.4, 54, RED_LED)
  raster.centeredText("100", 128, 83, 9, WHITE_LED)
  return bitmap(raster)
}

function ledNoOvertakingBitmap(): MotorwaySignBitmap {
  const raster = ledSurface()
  raster.dottedCircle(128, 112, 76, 4.4, 54, RED_LED)
  drawLedCar(raster, 84, 93, WHITE_LED)
  drawLedCar(raster, 132, 93, RED_LED)
  return bitmap(raster)
}

function ledLaneOpenBitmap(): MotorwaySignBitmap {
  const raster = ledSurface()
  raster.line(128, 52, 128, 159, 12, GREEN_LED)
  raster.line(128, 159, 82, 113, 12, GREEN_LED)
  raster.line(128, 159, 174, 113, 12, GREEN_LED)
  return bitmap(raster)
}

function drawLedCar(
  raster: MotorwaySignRaster,
  x: number,
  y: number,
  color: Rgba,
): void {
  raster.fillRect(x, y + 23, 40, 30, color)
  raster.fillRect(x + 8, y + 10, 24, 18, color)
  raster.circle(x + 8, y + 56, 5, color)
  raster.circle(x + 32, y + 56, 5, color)
  raster.fillRect(x + 5, y + 30, 12, 8, BLACK)
  raster.fillRect(x + 23, y + 30, 12, 8, BLACK)
}

function overheadDirectionBitmap(
  forward: boolean,
  laneCount: number,
): MotorwaySignBitmap {
  const raster = directionSurface(512, 288)
  const motorwayNumber = forward ? "A 7" : "A 9"
  const primaryDestination = forward ? "BERLIN" : "MUENCHEN"
  const secondaryDestination = forward ? "HAMBURG" : "LEIPZIG"
  motorwayBadge(raster, 32, 27, motorwayNumber)
  raster.text(primaryDestination, 158, 28, 8, WHITE)
  raster.text(secondaryDestination, 48, 108, 7, WHITE)
  drawLaneArrows(raster, laneCount, 204)
  return bitmap(raster)
}

function roadsideDirectionBitmap(forward: boolean): MotorwaySignBitmap {
  const raster = directionSurface(360, 280)
  motorwayBadge(raster, 24, 24, forward ? "A 10" : "A 24")
  raster.text(forward ? "BERLIN" : "HAMBURG", 120, 30, 6, WHITE)
  raster.text(forward ? "ZENTRUM" : "NORD", 30, 122, 6, WHITE)
  raster.text(forward ? "1200 M" : "800 M", 30, 196, 4, WHITE)
  drawRightArrow(raster, 294, 166)
  return bitmap(raster)
}

function directionSurface(width: number, height: number): MotorwaySignRaster {
  const raster = new MotorwaySignRaster(width, height, BLUE)
  raster.fillRect(0, height * 0.72, width, height * 0.28, BLUE_DARK)
  raster.strokeRect(8, 8, width - 16, height - 16, 7, WHITE)
  raster.strokeRect(18, 18, width - 36, height - 36, 2, [71, 124, 210])
  return raster
}

function motorwayBadge(
  raster: MotorwaySignRaster,
  x: number,
  y: number,
  label: string,
): void {
  raster.fillRect(x, y, 104, 58, BLUE_DARK)
  raster.strokeRect(x, y, 104, 58, 4, WHITE)
  raster.centeredText(label, x + 52, y + 15, 4, WHITE)
}

function drawLaneArrows(
  raster: MotorwaySignRaster,
  laneCount: number,
  y: number,
): void {
  const count = Math.max(1, Math.min(6, Math.round(laneCount)))
  const left = 66
  const right = raster.width - 66
  for (let lane = 0; lane < count; lane++) {
    const x = count === 1 ? raster.width * 0.5 : left + lane / (count - 1) * (right - left)
    raster.line(x, y + 50, x, y, 6, WHITE)
    raster.line(x, y, x - 14, y + 17, 6, WHITE)
    raster.line(x, y, x + 14, y + 17, 6, WHITE)
  }
}

function drawRightArrow(
  raster: MotorwaySignRaster,
  x: number,
  y: number,
): void {
  raster.line(x - 58, y, x + 16, y, 8, WHITE)
  raster.line(x + 16, y, x - 9, y - 25, 8, WHITE)
  raster.line(x + 16, y, x - 9, y + 25, 8, WHITE)
}

function bitmap(raster: MotorwaySignRaster): MotorwaySignBitmap {
  return {
    width: raster.width,
    height: raster.height,
    pixels: raster.pixels,
  }
}
