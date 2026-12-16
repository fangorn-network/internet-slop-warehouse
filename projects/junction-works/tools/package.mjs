import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

const page = new URL('../dist/', import.meta.url);
const read = (name, encoding) => readFile(new URL(name, page), encoding);
const [html, css, sprite] = await Promise.all([read('index.html', 'utf8'), read('style.css', 'utf8'), read('sedan.png')]);
const asset = `data:image/png;base64,${sprite.toString('base64')}`;
const bundle = await rolldown({
  input: fileURLToPath(new URL('game.mjs', page)),
  plugins: [{
    name: 'embed-sedan',
    transform(code, id) {
      if (id === fileURLToPath(new URL('map.mjs', page))) {
        return code.replace("new URL('./sedan.png', import.meta.url).href", JSON.stringify(asset));
      }
    }
  }]
});
try {
  const { output: [script] } = await bundle.generate({ format: 'iife', minify: true });
  const singleFile = html
    .replace('<link rel="stylesheet" href="style.css">', () => `<style>${css}</style>`)
    .replace('<script type="module" src="game.mjs"></script>', () => `<script>${script.code.replace(/<\/script/gi, '<\\/script')}</script>`);
  await writeFile(new URL('../play.html', import.meta.url), singleFile);
} finally {
  await bundle.close();
}
