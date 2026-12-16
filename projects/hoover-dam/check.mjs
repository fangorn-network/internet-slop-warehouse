// node check.mjs <out dir> [shots]: loads the page in headless Chrome, checks the walking rules, saves screenshots.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, mkdtempSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join, extname, normalize } from "node:path";

const out = process.argv[2] ?? "shots", shotsOnly = process.argv[3] === "shots";
mkdirSync(out, { recursive: true });
const root = import.meta.dirname, types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, s) => {
  const p = normalize(new URL(q.url, "http://x").pathname).replace(/\/$/, "/index.html");
  try { const b = readFileSync(join(root, p)); s.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream" }); s.end(b); } catch { s.writeHead(404); s.end(); }
}).listen(0, "127.0.0.1");
await new Promise((r) => srv.once("listening", r));
const dbg = 9400 + Math.floor(Math.random() * 400), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn("google-chrome", ["--headless=new", `--remote-debugging-port=${dbg}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "hd-"))}`, "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--window-size=1100,640", "--no-first-run", "about:blank"], { stdio: "ignore" });
let t;
for (let i = 0; i < 60 && !t; i++) { await sleep(500); t = await fetch(`http://127.0.0.1:${dbg}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === "page")).catch(() => 0); }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const wait = new Map();
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) { wait.get(m.id)(m); wait.delete(m.id); }
  else if (m.method === "Runtime.exceptionThrown") console.log("EXC", m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  else if (m.method === "Runtime.consoleAPICalled" && /warn|error/.test(m.params.type)) console.log(m.params.type, m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 900));
};
const cmd = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (e) => { const r = await cmd("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result.result.value; };
const shot = async (n) => { await ev("hoover.frame(.016);hoover.frame(.016);1"); const r = await cmd("Page.captureScreenshot", { format: "jpeg", quality: 85 }); writeFileSync(join(out, n + ".jpg"), Buffer.from(r.result.data, "base64")); };
let bad = 0; const ok = (c, n, x = "") => { if (!c) bad++; console.log(c ? "ok  " : "FAIL", n, x); };
try {
  await cmd("Runtime.enable"); await cmd("Page.enable"); await cmd("Page.navigate", { url: `http://127.0.0.1:${srv.address().port}/?still` });
  let up = false; for (let i = 0; i < 120 && !up; i++) { await sleep(1000); up = await ev("!!window.hoover").catch(() => false); }
  ok(up, "page loads");
  if (!up) throw new Error(await ev("document.getElementById('lp')?.textContent"));
  await sleep(21000); await ev("document.getElementById('load')?.remove()");
  console.log(await ev("JSON.stringify({wx:document.getElementById('wx').textContent,src:document.getElementById('src').textContent,mw:document.getElementById('mw').textContent})"));
  const n = await ev("document.querySelectorAll('#go button').length"), click = (i) => `document.querySelectorAll('#go button')[${i}].click()`;
  for (let i = 0; i < n; i++) {
    console.log("place", i + 1, await ev(`${click(i)}; JSON.stringify([hoover.me.position.toArray().map(Math.round), hoover.solid(...hoover.me.position.toArray().filter((_,k)=>k!==1),hoover.me.position.y)])`));
    await shot("p" + (i + 1));
  }
  // dragging right turns right, dragging down looks down
  await ev("hoover.look(0,0);hoover.frame(.016);1");
  const mouse = (type, x, y) => cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1 });
  await mouse("mousePressed", 500, 300); await mouse("mouseMoved", 600, 350); await mouse("mouseReleased", 600, 350);
  const [ty, tp] = JSON.parse(await ev("hoover.frame(.016);JSON.stringify([hoover.camera.rotation.y,hoover.camera.rotation.x])"));
  ok(ty < -0.1 && tp < -0.05, "drag right turns right, drag down looks down", `${ty.toFixed(2)}, ${tp.toFixed(2)}`);
  console.log(await ev("JSON.stringify(hoover.renderer.info.render)"));
  if (!shotsOnly) {
    // sloppy player: from every place, run and jump in 24 headings; never fall off an edge, enter water or leave the map
    const r = [];
    for (let k = 0; k < n; k++) r.push(...JSON.parse(await ev(`(()=>{const res=[];for(let d=0;d<24;d++){${click(k)};const a=hoover.me.position.toArray();let worst=0,wet=0,py=a[1];for(let s=0;s<30;s++){const b=hoover.sim(s%9==4?['KeyW','ShiftLeft','Space']:['KeyW','ShiftLeft'],.5,d*15+(s%7)*9);worst=Math.max(worst,py-b[1]);py=b[1];if(b[1]<hoover.W.river)wet=1;const g=hoover.dem(b[0],b[2]);if(b[1]<hoover.W.lake-1&&g<hoover.W.lake-5&&b[2]<-100&&b[0]>240)wet=1;}const b=hoover.me.position.toArray();res.push([${k + 1},d,Math.hypot(b[0]-a[0],b[2]-a[2]),worst,wet,Math.abs(b[0])>500.5||Math.abs(b[2])>500.5]);}return JSON.stringify(res)})()`)));
    ok(!r.some((x) => x[4]), "never in the water", JSON.stringify(r.filter((x) => x[4]).map((x) => [x[0], x[1]])));
    ok(!r.some((x) => x[5]), "never off the map");
    const w = r.reduce((a, b) => (a[3] > b[3] ? a : b)); ok(w[3] < 8, "no falls (max drop in 0.5 s of running)", `${w[3].toFixed(1)} m, place ${w[0]} heading ${w[1]}`);
    for (let k = 1; k <= n; k++) { const m = r.filter((x) => x[0] === k).map((x) => x[2]); ok(Math.max(...m) > 15, `place ${k} can be left`, `best ${Math.max(...m).toFixed(0)} m, stuck headings ${m.filter((v) => v < 3).length}`); }
    const b = JSON.parse(await ev("(()=>{hoover.go(-470,56,0);return JSON.stringify(hoover.sim(['KeyW','ShiftLeft'],62,-118.9))})()")); ok(b[0] > 45, "walk the whole bridge", b.map(Math.round).join());
    const c = JSON.parse(await ev(`(()=>{const path=[...hoover.W.rail[0]];hoover.go(...path[2],0);let stuck=0;for(const p of path.slice(3)){const m=hoover.me.position;for(let i=0;i<60&&Math.hypot(p[0]-m.x,p[1]-m.z)>2;i++)hoover.sim(['KeyW'],.1,Math.atan2(m.x-p[0],m.z-p[1])*180/Math.PI);if(Math.hypot(p[0]-m.x,p[1]-m.z)>4)stuck++;}return JSON.stringify([stuck,...hoover.me.position.toArray()])})()`)); ok(c[0] === 0, "walk the crest end to end", c.map(Math.round).join());
  }
} finally { ws.close(); chrome.kill(); srv.close(); }
process.exit(bad ? 1 : 0);
