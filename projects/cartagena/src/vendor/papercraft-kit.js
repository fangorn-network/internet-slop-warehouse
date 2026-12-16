// papercraft-kit: xikhar's papercraft three.js kit (paperkit-3d + paperkit-2d + paper-motion), MIT, © Shikhar (xikhar),
// mirrored unchanged from github.com/xikhar/papercraft at 5eea4eb and bundled into one module for the warehouse.
// 'three' stays a bare import (the game's import map). See LICENSE-papercraft.
export * from './paperkit/paperkit-3d.js'
/** attach(object, { renderer, color }) → { textures, update(), dispose() }: paper textures for a renderer (the kit's other exports are the real API). */
import { paperTextures } from './paperkit/paperkit-3d.js'
export function attach(object, { renderer, color } = {}) { const textures = paperTextures(renderer, { color }); return { textures, update() {}, dispose() { textures.map.dispose(); textures.normalMap.dispose() } } }
