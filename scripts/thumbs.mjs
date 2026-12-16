// Screenshots every game for its card: plays it in the warehouse's own player in a headless browser,
// waits for it to draw something, and saves a 640×360 WebP into site/thumbs/ with an index the page reads.
// A game whose record CID hasn't changed since its last screenshot is skipped.
//
//   node scripts/thumbs.mjs                     # every game on the live site
//   node scripts/thumbs.mjs coin-rush moss-garden   # just these ids (re-shot even if unchanged)
//   SITE=http://localhost:8787 node scripts/thumbs.mjs
//
// A record's own payload.thumbnail (an image CID the publisher chose) wins over these on the page.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ??
    new URL("../projects/roadside-inn/.validation/node_modules/playwright-core/index.mjs", import.meta.url).href);

const SITE = (process.env.SITE ?? "https://internet-slop-warehouse.quickbeam.workers.dev").replace(/\/+$/, "");
const API = process.env.API ?? "https://internet-slop-warehouse-sepolia.fangorn.network";
const out = resolve(import.meta.dirname, "../site/thumbs");
const only = new Set(process.argv.slice(2));
const PARALLEL = Number(process.env.PARALLEL ?? 3);
const MAX_WAIT = Number(process.env.MAX_WAIT ?? 90000);

await mkdir(out, { recursive: true });
const indexPath = resolve(out, "index.json");
const index = JSON.parse(await readFile(indexPath, "utf8").catch(() => "{}"));
const view = await (await fetch(`${API}/view.json`)).json();
const games = view.records.filter(r => r.type === "game" && (only.size ? only.has(r.id) : index[key(r)]?.cid !== r.cid));
console.log(`${games.length} game${games.length === 1 ? "" : "s"} to shoot`);

function key(r) { return `${r.publisher.toLowerCase()}/${r.id}`; }
const file = r => `${r.publisher.toLowerCase().slice(0, 10)}-${r.id}.webp`.replace(/[^a-z0-9.-]/gi, "-");

const browser = await chromium.launch({
    executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required", "--mute-audio"],
});

// The frame's pixels straight from Chrome: Playwright's own screenshot waits for the page to settle,
// which a heavy 3D game rendering in software never does.
async function grab(page) {
    const box = await page.locator("#frame").boundingBox();
    const cdp = await page.context().newCDPSession(page);
    try {
        const { data } = await cdp.send("Page.captureScreenshot", {
            format: "png", clip: { x: box.x, y: box.y, width: box.width, height: box.height, scale: 1 },
        });
        return Buffer.from(data, "base64");
    } finally { await cdp.detach().catch(() => {}); }
}

async function shoot(r) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    try {
        await page.goto(`${SITE}/?part=${encodeURIComponent(key(r))}`, { waitUntil: "domcontentloaded" });
        await page.waitForSelector("#frame:not([hidden])", { timeout: 30000 });
        await page.evaluate(() => document.getElementById("expand")?.click());
        // Heavy 3D games show a loading card first: wait (up to MAX_WAIT) until its text is gone.
        await page.waitForTimeout(6000);
        const started = Date.now();
        while (Date.now() - started < MAX_WAIT) {
            const game = page.frames().find(f => f !== page.mainFrame());
            const text = await game?.evaluate(() => document.body?.innerText ?? "").catch(() => "") ?? "";
            if (!/loading|unloading|warming|stocking|preparing|…/i.test(text)) break;
            await page.waitForTimeout(5000);
        }
        // Then wait for a picture rather than a blank screen: an image with some variety in it.
        let shot, spread = 0;
        for (const wait of [3000, 6000, 6000]) {
            await page.waitForTimeout(wait);
            shot = await grab(page);
            const { channels } = await sharp(shot).stats();
            spread = channels.slice(0, 3).reduce((sum, c) => sum + c.stdev, 0) / 3;
            if (spread > 18) break;
        }
        await sharp(shot).resize(640, 360, { fit: "cover", position: "attention" }).webp({ quality: 72 }).toFile(resolve(out, file(r)));
        index[key(r)] = { src: file(r), cid: r.cid };
        console.log(`✓ ${r.id}${spread <= 18 ? " (mostly one colour: check it)" : ""}`);
    } catch (error) {
        console.log(`✗ ${r.id}: ${error.message.split("\n")[0]}`);
    } finally {
        await context.close();
    }
}

const queue = [...games];
await Promise.all(Array.from({ length: PARALLEL }, async () => { while (queue.length) await shoot(queue.shift()); }));
await browser.close();
const sorted = Object.fromEntries(Object.entries(index).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(indexPath, JSON.stringify(sorted, null, 1) + "\n");
console.log(`index: ${Object.keys(sorted).length} thumbnails`);
