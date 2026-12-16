import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, quantize, weld } from '@gltf-transform/functions';

const file = fileURLToPath(new URL('../../parts/cedar-house/cedar-house.glb', import.meta.url));
const io = new NodeIO().registerExtensions([KHRMeshQuantization]);
const document = await io.read(file);
await document.transform(dedup(), weld(), quantize({
  pattern: /^(POSITION|NORMAL)$/,
  quantizePosition: 15,
}));
await io.write(file, document);
