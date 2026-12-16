export type Rgba = readonly [number, number, number, number?]

const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
}

export class MotorwaySignRaster {
  readonly pixels: Uint8Array
  readonly width: number
  readonly height: number

  constructor(
    width: number,
    height: number,
    background: Rgba,
  ) {
    this.width = width
    this.height = height
    this.pixels = new Uint8Array(width * height * 4)
    this.fill(background)
  }

  fill(color: Rgba): void {
    this.fillRect(0, 0, this.width, this.height, color)
  }

  fillRect(x: number, y: number, width: number, height: number, color: Rgba): void {
    const left = Math.max(0, Math.floor(x))
    const top = Math.max(0, Math.floor(y))
    const right = Math.min(this.width, Math.ceil(x + width))
    const bottom = Math.min(this.height, Math.ceil(y + height))
    for (let py = top; py < bottom; py++) {
      for (let px = left; px < right; px++) this.setPixel(px, py, color)
    }
  }

  strokeRect(
    x: number,
    y: number,
    width: number,
    height: number,
    thickness: number,
    color: Rgba,
  ): void {
    this.fillRect(x, y, width, thickness, color)
    this.fillRect(x, y + height - thickness, width, thickness, color)
    this.fillRect(x, y, thickness, height, color)
    this.fillRect(x + width - thickness, y, thickness, height, color)
  }

  circle(cx: number, cy: number, radius: number, color: Rgba): void {
    const minimumX = Math.floor(cx - radius)
    const maximumX = Math.ceil(cx + radius)
    const minimumY = Math.floor(cy - radius)
    const maximumY = Math.ceil(cy + radius)
    const radiusSquared = radius * radius
    for (let y = minimumY; y <= maximumY; y++) {
      for (let x = minimumX; x <= maximumX; x++) {
        const dx = x + 0.5 - cx
        const dy = y + 0.5 - cy
        if (dx * dx + dy * dy <= radiusSquared) this.setPixel(x, y, color)
      }
    }
  }

  line(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    thickness: number,
    color: Rgba,
  ): void {
    const length = Math.max(1, Math.hypot(endX - startX, endY - startY))
    const steps = Math.ceil(length * 1.5)
    for (let step = 0; step <= steps; step++) {
      const amount = step / steps
      this.circle(
        startX + (endX - startX) * amount,
        startY + (endY - startY) * amount,
        thickness * 0.5,
        color,
      )
    }
  }

  dottedCircle(
    cx: number,
    cy: number,
    radius: number,
    dotRadius: number,
    count: number,
    color: Rgba,
  ): void {
    for (let index = 0; index < count; index++) {
      const angle = index / count * Math.PI * 2
      this.circle(
        cx + Math.cos(angle) * radius,
        cy + Math.sin(angle) * radius,
        dotRadius,
        color,
      )
    }
  }

  textWidth(text: string, scale: number): number {
    return Math.max(0, text.length * 6 * scale - scale)
  }

  text(
    value: string,
    x: number,
    y: number,
    scale: number,
    color: Rgba,
  ): void {
    for (const [characterIndex, character] of [...value.toUpperCase()].entries()) {
      const glyph = GLYPHS[character] ?? GLYPHS[" "]!
      for (const [row, pixels] of glyph.entries()) {
        for (const [column, active] of [...pixels].entries()) {
          if (active === "1") {
            this.fillRect(
              x + (characterIndex * 6 + column) * scale,
              y + row * scale,
              scale,
              scale,
              color,
            )
          }
        }
      }
    }
  }

  centeredText(
    value: string,
    centerX: number,
    y: number,
    scale: number,
    color: Rgba,
  ): void {
    this.text(value, centerX - this.textWidth(value, scale) * 0.5, y, scale, color)
  }

  private setPixel(x: number, y: number, color: Rgba): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return
    const offset = (Math.floor(y) * this.width + Math.floor(x)) * 4
    this.pixels[offset] = color[0]
    this.pixels[offset + 1] = color[1]
    this.pixels[offset + 2] = color[2]
    this.pixels[offset + 3] = color[3] ?? 255
  }
}
