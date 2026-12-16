# @three-roads/cdt API guide

## Main import

```ts
import { triangulateCDT, delaunayTriangulate, orientSign, incircleSign } from '@three-roads/cdt';
```

## `triangulateCDT(input, options)`

Runs the full authoring pipeline:

```txt
input points / edges / polygons
→ duplicate merge and optional snap quantization
→ constraint noding: T-junctions, crossings, collinear overlaps
→ fast Delaunay triangulation
→ constraint recovery
→ constrained legalization
→ polygon / hole region filtering
→ flat typed-friendly result arrays
```

### Minimal input

```ts
const result = triangulateCDT({
  points: [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ],
});
```

### Polygon domain

```ts
const result = triangulateCDT({
  points,
  polygons: [{
    outer: [0, 1, 2, 3],
    holes: [[4, 5, 6, 7]],
    region: 12,
  }],
});
```

### Constraint edges

```ts
const result = triangulateCDT({
  points,
  edges: [[roadStart, roadEnd], [riverStart, riverEnd]],
  polygons: [{ outer: cityRing, region: 1 }],
});
```

## Result interpretation

`result.triangles` is a flat array:

```ts
for (let i = 0; i < result.triangles.length; i += 3) {
  const a = result.triangles[i]!;
  const b = result.triangles[i + 1]!;
  const c = result.triangles[i + 2]!;
  // result.points[a], result.points[b], result.points[c]
}
```

`result.constraints` is also flat:

```ts
for (let i = 0; i < result.constraints.length; i += 2) {
  const a = result.constraints[i]!;
  const b = result.constraints[i + 1]!;
}
```

`result.triangleRegions[t]` corresponds to triangle `t`, where `t = i / 3` for the flat triangle offset.

## Performance guidance for agents

For live dragging, call `triangulateCDT(input)` without `validate`. For committed changes or CI, call `triangulateCDT(input, { validate: true })`.

Use `Float64Array` for large point clouds to reduce object churn at the API boundary.

Pre-flatten splines into segments before calling the kernel. This package expects planar straight-line constraints, not curves.

Use explicit hub vertices for many roads/rays meeting at one logical point. That is faster and more stable than submitting many crossing lines and expecting the noding stage to discover the same hub repeatedly.
