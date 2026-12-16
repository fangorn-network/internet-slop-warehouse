// SPDX-License-Identifier: CC0-1.0
// furniture-mats: procedural, tileable surface textures for furniture, made on the fly in a canvas (no downloads):
// varnished cabinet wood (mahogany/cedar grain with pores), painted wood (brush streaks over grain, tinted by vertex
// colour), Viennese cane weave (the six-way octagon mesh of a mecedora seat), plain-weave fabric, a book-spine atlas
// with titles, and San Jacinto-style striped hammock cloth. Each comes with a normal map derived from its height field.
// UV convention: the furniture kit cube-projects UVs at 2 m per unit, so `repeat` = 2 / (tile size in metres).
// makeFurnitureMats(THREE, { anisotropy }) → { wood, bentwood, accent, paint, linen, cane, books, hammock(seed), woodFacade }
// hammockGeometry(THREE, span, { hookZ, seed }) → BufferGeometry parts { cloth, cords, hooks } in the item's frame
// (x along the span, hooks at ±span/2, z up from the floor).

// tileable value noise on a period-P lattice
function noiseField(P, seed) {
  let s = seed >>> 0; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
  const v = new Float32Array(P * P).map(r)
  return (x, y) => {   // x, y in lattice units (wraps every P)
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy)
    const a = ((xi % P) + P) % P, b = ((yi % P) + P) % P, a1 = (a + 1) % P, b1 = (b + 1) % P
    return (v[b * P + a] * (1 - ux) + v[b * P + a1] * ux) * (1 - uy) + (v[b1 * P + a] * (1 - ux) + v[b1 * P + a1] * ux) * uy
  }
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

function texFrom(THREE, rgba, w, h, { srgb = true, repeat = 1, aniso = 8 } = {}) {
  const t = new THREE.DataTexture(rgba, w, h, THREE.RGBAFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = aniso
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true; return t
}
function normalFrom(THREE, H, w, h, strength, opts) {
  const out = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const l = H[y * w + (x + w - 1) % w], r = H[y * w + (x + 1) % w], d = H[((y + h - 1) % h) * w + x], u = H[((y + 1) % h) * w + x]
    let nx = (l - r) * strength, ny = (d - u) * strength, nz = 1; const n = Math.hypot(nx, ny, nz); nx /= n; ny /= n; nz /= n
    const k = (y * w + x) * 4; out[k] = (nx * 0.5 + 0.5) * 255; out[k + 1] = (ny * 0.5 + 0.5) * 255; out[k + 2] = (nz * 0.5 + 0.5) * 255; out[k + 3] = 255
  }
  return texFrom(THREE, out, w, h, { ...opts, srgb: false })
}
// a height + colour field → { map, normalMap }
function bake(THREE, w, h, fn, { strength = 2, repeat = 1, aniso = 8 } = {}) {
  const rgba = new Uint8Array(w * h * 4), H = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b, ht] = fn(x / w, y / h, x, y), k = (y * w + x) * 4
    rgba[k] = r; rgba[k + 1] = g; rgba[k + 2] = b; rgba[k + 3] = 255; H[y * w + x] = ht
  }
  const o = { repeat, aniso }
  return { map: texFrom(THREE, rgba, w, h, o), normalMap: normalFrom(THREE, H, w, h, strength, o) }
}
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

// cabinet wood: growth rings warped by low noise, fine pores streaked along the grain, a little figure
function woodField(seed, light, dark) {
  const n1 = noiseField(2, seed), n2 = noiseField(64, seed + 1), n3 = noiseField(16, seed + 2)
  return (u, v) => {
    const warp = (n1(u * 2, v * 2) - 0.5) * 4 + (n3(u * 16, v * 16) - 0.5) * 0.25   // broad sweeps, no ripples: straight-grained stock
    const ring = v * 36 + warp, f = ring - Math.floor(ring)
    const late = Math.pow(smooth(0.55, 1.0, f), 1.5)                       // the dark latewood edge of each ring
    const pore = smooth(0.6, 0.9, n2(u * 4, v * 64))                       // pores: short dark streaks along the grain
    const fig = (n3(u * 16, v * 16) - 0.5) * 0.12
    let c = lerp3(light, dark, Math.min(1, late * 0.45 + pore * 0.14 + 0.18 + fig))
    return [c[0], c[1], c[2], 1 - late * 0.4 - pore * 0.25]
  }
}

export function makeFurnitureMats(THREE, { anisotropy = 8 } = {}) {
  const A = anisotropy
  const woodT = bake(THREE, 512, 512, woodField(11, [112, 62, 36], [50, 25, 13]), { strength: 0.9, repeat: 4, aniso: A })
  const woodFacadeT = bake(THREE, 512, 512, woodField(23, [104, 64, 38], [44, 26, 15]), { strength: 1.2, repeat: 1.6, aniso: A })
  // painted wood: near-white paint (tinted by vertex colour), brush streaks along the grain, grain showing through
  const pw = woodField(31, [255, 255, 255], [180, 180, 180]), nb = noiseField(64, 33)
  const paintT = bake(THREE, 512, 512, (u, v) => { const [r, , , h] = pw(u, v), brush = (nb(u * 2, v * 64) - 0.5) * 18, c = 228 + (r - 230) * 0.25 + brush
    return [c, c, c * 0.985, h * 0.4 + brush / 60] }, { strength: 1.2, repeat: 3, aniso: A })
  // Viennese cane: strands at 0, 90, 45 and 135 degrees leaving octagonal holes; the holes read dark
  const caneT = bake(THREE, 256, 256, (u, v) => {
    const P = 8, x = u * P, y = v * P, fx = x - Math.floor(x), fy = y - Math.floor(y)
    const band = (d, w) => smooth(w, w * 0.45, Math.abs(d))                 // 1 on the strand's axis
    const h = band(fx - 0.5, 0.13), vv = band(fy - 0.5, 0.13)
    const d1 = ((x + y) % 1 + 1) % 1, d2 = ((x - y) % 1 + 1) % 1
    const a = band(d1 - 0.5, 0.1), b = band(d2 - 0.5, 0.1)
    const strand = Math.max(h, vv, a, b), over = Math.max(h * 0.9, vv * 0.8, a, b * 0.95)
    const c = strand > 0.05 ? lerp3([150, 108, 58], [222, 182, 122], over) : [40, 26, 14]
    return [c[0], c[1], c[2], strand * 0.6 + over * 0.4]
  }, { strength: 3, repeat: 22, aniso: A })
  // plain-weave fabric: warp and weft alternating, slub noise
  const ns = noiseField(32, 41)
  const fabricT = bake(THREE, 128, 128, (u, v, x, y) => {
    const cx = Math.floor(x / 4), cy = Math.floor(y / 4), warp = (cx + cy) % 2 === 0, fx = (x % 4) / 4, fy = (y % 4) / 4
    const bump = warp ? Math.sin(Math.PI * fy) * (0.6 + 0.4 * Math.sin(Math.PI * fx)) : Math.sin(Math.PI * fx) * (0.6 + 0.4 * Math.sin(Math.PI * fy))
    const c = 205 + bump * 40 + (ns(u * 32, v * 32) - 0.5) * 30
    return [c, c, c, bump]
  }, { strength: 2.5, repeat: 45, aniso: A })

  // bark: grey-brown, long vertical fissures between plates, lichen flecks (tropical almond / flamboyán trunks)
  const nf = noiseField(16, 51), nl = noiseField(64, 53)
  const barkT = bake(THREE, 256, 256, (u, v) => {
    const fis = Math.abs(nf(u * 16, v * 2) - 0.5) * 2, crack = smooth(0.12, 0.0, fis), plate = nf(u * 16 + 7, v * 4) * 0.3, lich = smooth(0.72, 0.8, nl(u * 64, v * 64))
    let c = lerp3([118, 104, 88], [58, 48, 40], crack * 0.9 + plate * 0.5); c = lerp3(c, [150, 156, 120], lich * 0.5)
    return [c[0], c[1], c[2], 1 - crack + plate * 0.3]
  }, { strength: 4, repeat: 2, aniso: A })
  // azulejos: white glazed 15 cm tiles, slightly uneven tone per tile, grey grout (4 x 4 per tile of texture = 0.6 m)
  const az = noiseField(4, 61)
  const azT = bake(THREE, 256, 256, (u, v, x, y) => {
    const tx = Math.floor(u * 4), ty = Math.floor(v * 4), fx = u * 4 - tx, fy = v * 4 - ty, g = Math.min(fx, fy, 1 - fx, 1 - fy)
    const grout = smooth(0.025, 0.012, g), tone = 236 + (az(tx, ty) - 0.5) * 14, bevel = smooth(0.0, 0.06, g)
    const c = grout > 0.5 ? 168 : tone
    return [c, c, c * 0.99, bevel * (1 - grout)]
  }, { strength: 3, repeat: 3.33, aniso: A })
  const std = o => new THREE.MeshStandardMaterial(o)
  const mats = {
    wood: std({ map: woodT.map, normalMap: woodT.normalMap, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.42, metalness: 0 }),
    bentwood: std({ map: woodT.map, normalMap: woodT.normalMap, color: '#4a3a32', roughness: 0.32, metalness: 0 }),
    accent: std({ map: paintT.map, normalMap: paintT.normalMap, vertexColors: true, roughness: 0.55, metalness: 0 }),
    paint: std({ map: fabricT.map, normalMap: fabricT.normalMap, vertexColors: true, roughness: 0.92, metalness: 0 }),
    linen: std({ map: fabricT.map, normalMap: fabricT.normalMap, color: '#efe9dc', roughness: 0.95, metalness: 0 }),
    cane: std({ map: caneT.map, normalMap: caneT.normalMap, roughness: 0.7, metalness: 0 }),
    books: std({ map: bookAtlas(THREE, A), roughness: 0.62, metalness: 0 }),
    bark: std({ map: barkT.map, normalMap: barkT.normalMap, roughness: 0.95, metalness: 0 }),
    azulejo: std({ map: azT.map, normalMap: azT.normalMap, roughness: 0.12, metalness: 0 }),
    steel: std({ color: '#c9ccd1', roughness: 0.28, metalness: 0.95 }),
    enamel: std({ color: '#f1efe9', roughness: 0.22, metalness: 0 }),
    dark: std({ color: '#141414', roughness: 0.5, metalness: 0.2 }),
    woodFacade: std({ map: woodFacadeT.map, normalMap: woodFacadeT.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.5, metalness: 0 }),
  }
  // gingham for the cortina under the mesón: red or blue checks on white, woven (UVs: 4 per metre → 25 cm repeat)
  const ging = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d')
    c.fillStyle = '#f3efe6'; c.fillRect(0, 0, 128, 128); c.fillStyle = 'rgba(178,34,40,0.55)'; for (let k = 0; k < 4; k++) { c.fillRect(k * 32, 0, 16, 128); c.fillRect(0, k * 32, 128, 16) }
    c.globalAlpha = 0.12; for (let x = 0; x < 128; x += 2) { c.fillStyle = x % 4 ? '#000' : '#fff'; c.fillRect(x, 0, 1, 128); c.fillRect(0, x, 128, 1) }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = A; return t })()
  mats.gingham = std({ map: ging, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 })
  mats.label = std({ map: labelAtlas(THREE, A), roughness: 0.45, metalness: 0 })
  mats.bottle = std({ color: '#1d4a1a', roughness: 0.06, metalness: 0, envMapIntensity: 1.6 })
  mats.amber = std({ color: '#5a2a08', roughness: 0.08, metalness: 0, envMapIntensity: 1.6 })
  mats.brass = std({ color: '#b08440', roughness: 0.3, metalness: 0.9 })
  mats.plastic = std({ color: '#f2f0ea', roughness: 0.38, metalness: 0 })
  mats.bladewood = std({ map: woodT.map, normalMap: woodT.normalMap, color: '#8a5a3a', roughness: 0.35, metalness: 0 })
  const hm = {}
  mats.hammock = seed => hm[seed % 4] ??= std({ map: hammockCloth(THREE, seed % 4, A), side: THREE.DoubleSide, roughness: 0.95, metalness: 0 })
  return mats
}

// the label atlas: 8 x 4 cells of invented Caribbean-coast brands. Row 0 soda / beer / malt bottle wraps, row 1 tin wraps,
// row 2 bag fronts (rice, sugar, beans, flour), row 3 carton fronts (coffee, crackers, oats, matches). glTF UVs (flipY off).
const BRANDS = [
  ['Brisa', '#d6202a', '#fff', 'gaseosa'], ['Kola Heroica', '#e8a41c', '#7a1010', 'kola'], ['Malta Cumbia', '#2a1a12', '#e8c46a', 'malta'], ['Limón Bahía', '#2e9a3a', '#fff', 'soda'],
  ['Costeñita', '#f2f2f2', '#1b3f8f', 'cerveza'], ['Uva Getsemaní', '#6a2a7a', '#fff', 'gaseosa'], ['Agua Bocagrande', '#2a8fd6', '#fff', 'agua'], ['Naranja Rocha', '#f07a1a', '#fff', 'soda'],
  ['Atún Bahía', '#1b3f8f', '#f2c21a', 'atún en aceite'], ['Leche Nevada', '#f4f4f4', '#2060c0', 'condensada'], ['Salchichas Turbaco', '#c82a2a', '#fff', 'viena'], ['Frijol Montes', '#7a3a1a', '#f4e2b0', 'antioqueño'],
  ['Maíz Dulce', '#f2c21a', '#2a6a2a', 'tierno'], ['Sardinas Marbella', '#2a6fa0', '#fff', 'en tomate'], ['Durazno Sol', '#f09a3a', '#fff', 'en almíbar'], ['Pastas La Muralla', '#e8d8a0', '#a01c1c', 'tomate'],
  ['Arroz Doña Pepa', '#f4f0e0', '#c81c1c', 'blanco 1 kg'], ['Azúcar Manga', '#f4f4f4', '#1b6f3a', 'refinada'], ['Fríjol Rojo', '#f4e8d0', '#7a1a1a', '500 g'], ['Harina Pan', '#f4e4a0', '#1b3f8f', 'precocida'],
  ['Arroz Chino', '#ffe680', '#c81c1c', 'premium'], ['Lenteja Real', '#e8f0e0', '#2a6a2a', '500 g'], ['Sal Galerazamba', '#e0f0ff', '#1b3f8f', 'marina'], ['Panela Heroica', '#c88a3a', '#3a1a08', 'pulverizada'],
  ['Café Tinto', '#3a1a10', '#e8c46a', 'costeño'], ['Galletas Champeta', '#f2c21a', '#c81c1c', 'de soda'], ['Avena Bocachica', '#f4f0e0', '#1b6f3a', 'en hojuelas'], ['Fósforos El Faro', '#c81c1c', '#fff', '50 cajas'],
  ['Chocolate Popa', '#5a2a10', '#f4e2b0', 'de mesa'], ['Jabón Azul', '#2a60c8', '#fff', 'en barra'], ['Té Palenque', '#2a6a3a', '#f4e2b0', 'aromática'], ['Bocadillo Veleño', '#a01c3a', '#f4e2b0', 'guayaba']]
function labelAtlas(THREE, aniso) {
  const cw = 256, ch = 256, cv = document.createElement('canvas'); cv.width = 8 * cw; cv.height = 4 * ch
  const c = cv.getContext('2d')
  BRANDS.forEach(([name, bg, ink, sub], k) => {
    const x = (k % 8) * cw, y = Math.floor(k / 8) * ch, row = Math.floor(k / 8)
    c.fillStyle = bg; c.fillRect(x, y, cw, ch)
    c.fillStyle = ink; c.globalAlpha = 0.9
    if (row < 2) { c.fillRect(x, y + 34, cw, 10); c.fillRect(x, y + ch - 44, cw, 10) }   // wrap bands
    else { c.beginPath(); c.arc(x + cw / 2, y + ch * 0.62, 70, 0, Math.PI * 2); c.globalAlpha = 0.22; c.fill(); c.globalAlpha = 0.9 }   // a motif behind the name
    if (row === 3) { c.fillRect(x + 12, y + 12, cw - 24, 6); c.fillRect(x + 12, y + ch - 18, cw - 24, 6) }
    c.textAlign = 'center'; c.textBaseline = 'middle'
    const words = name.split(' ')
    const lines = words.length > 1 && name.length > 9 ? [words.slice(0, -1).join(' '), words[words.length - 1]] : [name]
    lines.forEach((ln, q) => { let size = 58; do { c.font = `bold ${size}px 'Arial Black', Impact, sans-serif`; size -= 2 } while (c.measureText(ln).width > cw - 30 && size > 18)
      c.fillText(ln, x + cw / 2, y + ch * (lines.length > 1 ? 0.38 + q * 0.22 : 0.48)) })
    c.font = `italic 600 26px Georgia, serif`; c.fillText(sub, x + cw / 2, y + ch * 0.78); c.globalAlpha = 1
  })
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.flipY = false
  return t
}
// the book atlas: 16 x 4 spines, 64 x 256 px each, cloth and leather bindings, gilt bands, titles; the last cell is page edges
const TITLES = ['María', 'La Vorágine', 'Don Quijote', 'Poesías', 'Historia de Cartagena', 'Código Civil', 'Diccionario', 'Atlas de Colombia', 'Cocina del Caribe',
  'Cantos', 'Misal Romano', 'Geografía', 'El Lazarillo', 'Rimas', 'Obras completas', 'Cuentos', 'Crónicas', 'Anatomía', 'Gramática', 'Álgebra', 'La Celestina',
  'Memorias', 'Ensayos', 'Relatos del mar', 'Novelas', 'Teatro', 'Botánica', 'El Carnero', 'Tomo I', 'Tomo II', 'Tomo III', 'Cartas', 'Viajes', 'Leyendas',
  'Derecho Penal', 'Medicina', 'Filosofía', 'Odas', 'Sonetos', 'El Caribe', 'Música', 'Arte colonial', 'Fábulas', 'Navegación', 'Astronomía', 'Biblia']
const BINDINGS = [['#5a1e16', '#d9b46a'], ['#1d2c4a', '#d9b46a'], ['#24452e', '#e0c27a'], ['#6b4325', '#e8cf8f'], ['#2a2420', '#c9a45a'], ['#8a2a1e', '#f2e2b0'],
  ['#d8ccb0', '#2a2420'], ['#c9b48a', '#3a2a1a'], ['#3b5f7a', '#f0e6c8'], ['#7a5a2a', '#f4e4b4'], ['#e8e0cc', '#8a2a1e'], ['#4a2a3a', '#e0c27a']]
function bookAtlas(THREE, aniso) {
  const cw = 64, ch = 256, cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024
  const c = cv.getContext('2d'); let s = 7; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
  for (let k = 0; k < 64; k++) {
    const x = (k % 16) * cw, y = Math.floor(k / 16) * ch
    if (k === 63) {   // page edges: cream with fine lines
      c.fillStyle = '#efe6d0'; c.fillRect(x, y, cw, ch); c.strokeStyle = 'rgba(120,100,70,0.25)'
      for (let q = 0; q < ch; q += 3) { c.beginPath(); c.moveTo(x, y + q + 0.5); c.lineTo(x + cw, y + q + 0.5); c.stroke() }
      continue
    }
    const [bg, ink] = BINDINGS[Math.floor(r() * BINDINGS.length)], leather = r() < 0.4
    c.fillStyle = bg; c.fillRect(x, y, cw, ch)
    const gr = c.createLinearGradient(x, 0, x + cw, 0); gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.08)'); gr.addColorStop(0.7, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.4)')
    c.fillStyle = gr; c.fillRect(x, y, cw, ch)   // the spine's roundness
    for (let q = 0; q < 300; q++) { c.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + r() * 0.05})`; c.fillRect(x + r() * cw, y + r() * ch, 1 + r() * 2, 1 + r() * 2) }   // wear
    c.fillStyle = ink; c.strokeStyle = ink
    if (leather) for (const by of [26, 34, ch - 40, ch - 32]) c.fillRect(x + 4, y + by, cw - 8, 3)   // raised bands, gilt
    else { c.fillRect(x + 4, y + 14, cw - 8, 2); c.fillRect(x + 4, y + ch - 18, cw - 8, 2) }
    const title = TITLES[Math.floor(r() * TITLES.length)]
    c.save(); c.translate(x + cw / 2, y + ch / 2); c.rotate(-Math.PI / 2)
    let size = 26; c.font = `${leather ? 'italic ' : ''}600 ${size}px Georgia, 'Times New Roman', serif`
    while (c.measureText(title).width > ch - 90 && size > 12) { size -= 2; c.font = `${leather ? 'italic ' : ''}600 ${size}px Georgia, serif` }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(title, 0, -4)
    c.font = `400 ${Math.max(10, size * 0.5)}px Georgia, serif`; c.globalAlpha = 0.8; c.fillText(['I', 'II', 'III', 'Ed. Bolívar', 'Nuñez', 'Isaacs', 'Rivera', 'Bogotá', 'Madrid'][Math.floor(r() * 9)], 0, size * 0.75)
    c.restore(); c.globalAlpha = 1
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.flipY = false
  return t
}
// hammock cloth: stripes along its length in one of four palettes, a woven texture
const HPAL = [['#c8322b', '#f2b134', '#2a6f97', '#f4ecd8', '#3a8f4a'], ['#f4ecd8', '#e2b04a', '#8a4b2a', '#f4ecd8', '#c96a3a'], ['#2a6f97', '#45b3a8', '#f4ecd8', '#e9a21f', '#1d2c4a'], ['#d94f86', '#f2b134', '#3a8f4a', '#e85d2a', '#f4ecd8']]
function hammockCloth(THREE, k, aniso) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 512; const c = cv.getContext('2d'), pal = HPAL[k]
  let y = 0, i = 0; while (y < 512) { const h = [10, 24, 6, 40, 14][i % 5]; c.fillStyle = pal[i % pal.length]; c.fillRect(0, y, 64, h); y += h; i++ }
  c.globalAlpha = 0.18; for (let x = 0; x < 64; x += 2) { c.fillStyle = x % 4 ? '#000' : '#fff'; c.fillRect(x, 0, 1, 512) }   // the weave
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso
  return t
}

// a hammock between two hooks: a cloth body that sags and curls up at its edges, a fan of cords at each end, hooks
export function hammockGeometry(THREE, span, { hookZ = 1.75, low = 0.55, arm = 0.8 } = {}) {
  const Lb = Math.max(1.4, span - 2 * arm), zEnd = hookZ - 0.42, NU = 28, NV = 12, pos = [], uv = [], idx = []
  for (let a = 0; a <= NU; a++) for (let b = 0; b <= NV; b++) {
    const s = a / NU, t = b / NV * 2 - 1, sn = Math.sin(Math.PI * s)
    const w = 0.85 * (0.12 + 0.88 * Math.pow(sn, 0.55))
    const x = -Lb / 2 + Lb * s, y = t * w / 2, z = zEnd - (zEnd - low) * Math.pow(sn, 1.15) + t * t * 0.26 * Math.pow(sn, 0.8)
    pos.push(x, y, z); uv.push(s * 3, (t + 1) / 2)
  }
  for (let a = 0; a < NU; a++) for (let b = 0; b < NV; b++) { const i = a * (NV + 1) + b; idx.push(i, i + NV + 1, i + 1, i + 1, i + NV + 1, i + NV + 2) }
  const cloth = new THREE.BufferGeometry(); cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cloth.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); cloth.setIndex(idx); cloth.computeVertexNormals()
  // cords: thin boxes from each end-edge point of the cloth to the hook
  const cords = [], seg = (ax, ay, az, bx, by, bz, r = 0.005) => {
    const len = Math.hypot(bx - ax, by - ay, bz - az), g = new THREE.BoxGeometry(r * 2, r * 2, len)
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz), new THREE.Vector3(0, 0, 1))
    m.setPosition((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); g.applyMatrix4(m); cords.push(g)
  }
  for (const end of [0, NU]) { const hx = end ? span / 2 - 0.06 : -span / 2 + 0.06
    for (let b = 0; b <= NV; b++) { const k = (end * (NV + 1) + b) * 3; seg(pos[k], pos[k + 1], pos[k + 2], hx, 0, hookZ) }
    seg(hx, 0, hookZ, end ? span / 2 : -span / 2, 0, hookZ, 0.012) }   // the rope's last bit to the wall
  const hooks = []
  for (const sx of [-1, 1]) { const g = new THREE.TorusGeometry(0.035, 0.007, 6, 12); g.rotateX(Math.PI / 2); g.translate(sx * (span / 2 - 0.04), 0, hookZ); hooks.push(g) }
  return { cloth, cords, hooks }
}

/** attach(object, { THREE, anisotropy }) → { mats, update(), dispose() }: the materials, made once for a scene. */
export function attach(object, { THREE, anisotropy = 8 } = {}) {
  const mats = makeFurnitureMats(THREE, { anisotropy })
  return { mats, update() {}, dispose() { for (const m of Object.values(mats)) if (m.dispose) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose() } } }
}
