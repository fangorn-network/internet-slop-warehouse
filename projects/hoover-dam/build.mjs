// node build.mjs: what gets published. Terrain as JSON (the warehouse takes no .gz), and the page with its script inlined.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const at = (p) => new URL(p, import.meta.url);
for (const [k, size, cell] of [["core", 1024, 1], ["mid", 3072, 4], ["far", 12288, 24]])
  writeFileSync(at(`data/${k}.json`), JSON.stringify({
    about: "Hoover Dam ground heights in meters, from USGS 3DEP (public domain)", size, cell, center: { epsg: 26911, east: 703713, north: 3987920 },
    encoding: "data: base64 of gzip of uint16 heights * 50, row-major from the northwest; each row is differences from the pixel to its left (mod 65536); all low bytes, then all high bytes",
    data: readFileSync(at(`data/${k}.bin.gz`)).toString("base64"),
  }));
const tag = '<script type="module" src="./game.js"></script>', page = readFileSync(at("index.html"), "utf8");
if (!page.includes(tag)) throw Error("index.html has no game.js tag");
mkdirSync(at("dist/"), { recursive: true });
writeFileSync(at("dist/hoover-dam.html"), page.replace(tag, () => `<script>window.HOOVER_PARTS={/*PARTS*/};</script>\n<script type="module">\n${readFileSync(at("game.js"), "utf8")}</script>`));
