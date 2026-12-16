import { performance } from 'node:perf_hooks';
import { triangulateCDT, type Point2 } from '../src/index.js';

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function randomPoints(n: number, seed = 0xdecafbad): Point2[] {
  const rnd = lcg(seed ^ n);
  const pts: Point2[] = [];
  for (let i = 0; i < n; i++) pts.push({ x: rnd() * 1000, y: rnd() * 1000 });
  return pts;
}

function gridRoads(lines: number): { points: Point2[]; edges: [number, number][]; polygons: { outer: number[]; region: number }[] } {
  const points: Point2[] = [
    { x: -1, y: -1 }, { x: lines + 2, y: -1 }, { x: lines + 2, y: lines + 2 }, { x: -1, y: lines + 2 },
  ];
  const edges: [number, number][] = [];
  for (let i = 0; i < lines; i++) {
    const v0 = points.length;
    points.push({ x: i + 0.5, y: 0 });
    const v1 = points.length;
    points.push({ x: i + 0.5, y: lines + 1 });
    edges.push([v0, v1]);

    const h0 = points.length;
    points.push({ x: 0, y: i + 0.5 });
    const h1 = points.length;
    points.push({ x: lines + 1, y: i + 0.5 });
    edges.push([h0, h1]);
  }
  return { points, edges, polygons: [{ outer: [0, 1, 2, 3], region: 1 }] };
}

function percentile(sorted: readonly number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)))]!;
}

function measure(label: string, makeInput: () => Parameters<typeof triangulateCDT>[0], warmups = 8, samples = 25): void {
  for (let i = 0; i < warmups; i++) triangulateCDT(makeInput());
  const times: number[] = [];
  let triangles = 0;
  let points = 0;
  for (let i = 0; i < samples; i++) {
    const input = makeInput();
    const t0 = performance.now();
    const out = triangulateCDT(input);
    const dt = performance.now() - t0;
    times.push(dt);
    triangles = out.triangles.length / 3;
    points = out.points.length;
  }
  times.sort((a, b) => a - b);
  console.log(JSON.stringify({
    label,
    points,
    triangles,
    samples,
    minMs: +times[0]!.toFixed(3),
    medianMs: +percentile(times, 0.5).toFixed(3),
    p95Ms: +percentile(times, 0.95).toFixed(3),
  }));
}

for (const n of [100, 250, 500, 1000, 5000]) {
  measure(`unconstrained-${n}`, () => ({ points: randomPoints(n) }));
}

for (const lines of [5, 7]) {
  measure(`pslg-grid-${lines}x${lines}`, () => gridRoads(lines), 3, 10);
}
