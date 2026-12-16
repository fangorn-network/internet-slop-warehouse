// Strata cliff: a cliff face grown from geology instead of hand-dressed. Rock beds of different hardness are
// stacked, tilted and warped; each bed is cut into blocks by joints; an erosion sim wears soft beds back into
// notches until the hard blocks above are undercut and fall, piling as talus at the foot. Edges round off as
// blocks weather, and fresh scars stay sharp and pale. Pure data core (generate, erode, knock, surface) plus a
// three.js mesh (attach). Original code dedicated to CC0.
import * as THREE from "three";

/** Seeded random in [0, 1) (mulberry32): the same seed grows the same cliff. */
export function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
function hash(x, y, s) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Smooth value noise in [0, 1]. */
export function noise2(x, y, seed = 0) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, seed, octaves = 3) {
    let s = 0, amp = 0.5, f = 1, n = 0;
    for (let i = 0; i < octaves; i++) { s += amp * noise2(x * f, y * f, seed + i * 17); n += amp; amp *= 0.5; f *= 2; }
    return s / n;
}

/** Rock types: hardness 0..1 (how slowly it weathers, how far it can overhang), colour, joint spacing (block width, m), bed thickness range (m). */
export const ROCKS = {
    sandstone: { hardness: 0.7, color: 0xc29a6b, joint: 2.2, thick: [1.2, 3.2] },
    limestone: { hardness: 0.85, color: 0xcdc6b4, joint: 3.0, thick: [1.5, 3.5] },
    redbed: { hardness: 0.55, color: 0xa2583a, joint: 1.7, thick: [0.8, 2.2] },
    siltstone: { hardness: 0.45, color: 0x947c66, joint: 1.3, thick: [0.6, 1.6] },
    shale: { hardness: 0.22, color: 0x6c6762, joint: 0.7, thick: [0.4, 1.3] },
};
const HARD = ["sandstone", "limestone", "redbed"], SOFT = ["siltstone", "shale"];

/** A bed sequence at least `height` metres thick: hard and soft beds alternating, hard on top (the caprock that holds cliffs up). */
export function stack(height, rand = Math.random, rocks = ROCKS) {
    const beds = [];
    let y = 0, hard = rand() < 0.5;
    for (;;) {
        const pool = (hard ? HARD : SOFT).filter((n) => rocks[n]);
        const name = pool[Math.floor(rand() * pool.length)], r = rocks[name];
        const thickness = r.thick[0] + rand() * (r.thick[1] - r.thick[0]);
        beds.push({ name, hardness: r.hardness, color: r.color, joint: r.joint, thickness });
        y += thickness;
        if (y >= height && hard) break; // stop once a hard bed caps the stack
        hard = !hard;
    }
    return beds;
}

/**
 * Grow a cliff face. The face lies in x (0..width) and y (0..height), facing +z; recess is how far a point has
 * worn back from the original face, in metres.
 */
export function generate({
    width = 40, height = 18, cell = 0.25, seed = 1, layers, rocks = ROCKS,
    dip = 0.05, warp = 0.5, rate = 0.03, cantilever = 1, round = 0.4, groove = 0.1,
} = {}) {
    const rand = rng(seed), nx = Math.max(2, Math.round(width / cell)), ny = Math.max(2, Math.round(height / cell));
    const lo = -Math.abs(dip) * width / 2 - warp - 0.01, hi = height + Math.abs(dip) * width / 2 + warp + 0.01;
    const beds = (layers ?? stack(hi - lo, rand, rocks)).map((b) => ({ ...b }));
    let y0 = lo;
    for (const b of beds) { b.bottom = y0; b.top = y0 + b.thickness; y0 = b.top; }
    if (y0 < hi) beds[beds.length - 1].top = hi;
    const bedAt = (yy) => { let i = 0; while (i < beds.length - 1 && yy >= beds[i].top) i++; return i; };

    // Joints: a jittered grid of Voronoi seeds per bed, in bedding coordinates, so blocks follow the beds' tilt.
    const seeds = beds.map((b, layer) => {
        const out = [], cols = Math.ceil(width / b.joint) + 2, rows = Math.max(1, Math.round((b.top - b.bottom) / (b.joint * 0.9)));
        for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++)
            out.push({ x: (c - 0.5 + (rand() - 0.5) * 0.7) * b.joint, y: b.bottom + (r + 0.5 + (rand() - 0.5) * 0.5) * (b.top - b.bottom) / rows, layer });
        return out;
    });
    const offset = []; let total = 0;
    for (const s of seeds) { offset.push(total); total += s.length; }

    const n = nx * ny, blockOf = new Int32Array(n), yy = new Float32Array(n);
    for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
        const x = (ix + 0.5) * cell, y = (iy + 0.5) * cell, i = iy * nx + ix;
        const by = y + dip * (x - width / 2) + warp * (fbm(x * 0.04, y * 0.04, seed) - 0.5) * 2;
        const layer = bedAt(by), list = seeds[layer];
        let best = 0, bd = Infinity;
        for (let k = 0; k < list.length; k++) {
            const dx = list[k].x - x, dy = (list[k].y - by) * 0.6, d = dx * dx + dy * dy;
            if (d < bd) { bd = d; best = k; }
        }
        blockOf[i] = offset[layer] + best; yy[i] = by;
    }

    // Keep only seeds that own cells, renumbered 0..blocks-1.
    const remap = new Int32Array(total).fill(-1), blocks = [];
    for (let i = 0; i < n; i++) {
        let id = remap[blockOf[i]];
        if (id < 0) {
            const layer = seeds.findIndex((_, L) => blockOf[i] >= offset[L] && blockOf[i] < offset[L] + seeds[L].length), bed = beds[layer];
            id = remap[blockOf[i]] = blocks.length;
            blocks.push({ id, layer, hardness: bed.hardness, joint: bed.joint, cells: 0, sx: 0, sy: 0, minY: Infinity, maxY: -Infinity, recess: 0, age: 1e3, noise: rand(), top: false, ground: 0, under: new Map(), falls: 0 });
        }
        blockOf[i] = id;
        const b = blocks[id], ix = i % nx, iy = (i / nx) | 0;
        b.cells++; b.sx += (ix + 0.5) * cell; b.sy += (iy + 0.5) * cell;
        b.minY = Math.min(b.minY, iy * cell); b.maxY = Math.max(b.maxY, (iy + 1) * cell);
        if (iy === ny - 1) b.top = true;
    }
    // What holds each block up: the cells just below its underside, by the block (or ground) they belong to.
    for (let i = 0; i < n; i++) {
        const iy = (i / nx) | 0, b = blocks[blockOf[i]];
        if (iy === 0) b.ground++;
        else { const o = blockOf[i - nx]; if (o !== b.id) b.under.set(o, (b.under.get(o) ?? 0) + 1); }
    }
    for (const b of blocks) { b.cx = b.sx / b.cells; b.cy = b.sy / b.cells; b.under = [...b.under]; delete b.sx; delete b.sy; }

    // Distance (in cells) from each cell to its block's edge: multi-source BFS from the joint and bedding cracks.
    const dist = new Uint8Array(n).fill(255), queue = new Int32Array(n);
    let qh = 0, qt = 0;
    for (let i = 0; i < n; i++) {
        const ix = i % nx, iy = (i / nx) | 0, b = blockOf[i];
        if ((ix > 0 && blockOf[i - 1] !== b) || (ix < nx - 1 && blockOf[i + 1] !== b) || (iy > 0 && blockOf[i - nx] !== b) || (iy < ny - 1 && blockOf[i + nx] !== b)) { dist[i] = 0; queue[qt++] = i; }
    }
    while (qh < qt) {
        const i = queue[qh++], ix = i % nx, iy = (i / nx) | 0, d = dist[i] + 1;
        if (d > 32) continue;
        for (const j of [ix > 0 ? i - 1 : -1, ix < nx - 1 ? i + 1 : -1, iy > 0 ? i - nx : -1, iy < ny - 1 ? i + nx : -1])
            if (j >= 0 && blockOf[j] === blockOf[i] && dist[j] > d) { dist[j] = d; queue[qt++] = j; }
    }

    return {
        width, height, cell, nx, ny, seed, beds, blocks, blockOf, yy, dist,
        opts: { rate, cantilever, round, groove }, rand: rng(seed ^ 0x9e3779b9), time: 0, talus: [], pile: new Map(),
    };
}

/** The average recess of the face along the foot of the cliff near x: where fallen rock lands. */
function footRecess(state, x) {
    const ix = Math.min(state.nx - 1, Math.max(0, Math.floor(x / state.cell)));
    return state.blocks[state.blockOf[ix]].recess;
}

/** Drop one block: it retreats by a slab and its rock piles at the foot. Returns the rockfall event. */
export function fall(state, b, onFall) {
    const { rand, cell } = state, before = b.recess, depth = b.joint * (0.45 + 0.4 * rand());
    b.recess += depth; b.age = 0; b.falls++;
    const volume = b.cells * cell * cell * depth, count = Math.max(1, Math.min(8, Math.round(volume / 1.2)));
    const size = Math.min(1.6, Math.max(0.2, Math.cbrt(volume / count) * 0.85)), color = state.beds[b.layer].color, pieces = [];
    for (let k = 0; k < count; k++) {
        const s = size * (0.6 + 0.6 * rand()), x = Math.min(state.width, Math.max(0, b.cx + (rand() - 0.5) * Math.min(3, b.cells * cell * cell)));
        const foot = -footRecess(state, x), out = 0.3 + rand() * (0.15 * b.cy + 0.5);
        // Rock can't land higher than it fell from: it rolls outward off a pile it can't top.
        let z = foot + out, key, h;
        for (let tries = 0; ; tries++) {
            key = `${Math.round(x / 0.7)},${Math.round(z / 0.7)}`; h = state.pile.get(key) ?? 0;
            if (h + s * 0.45 <= b.cy || tries > 40) break;
            z += 0.7;
        }
        state.pile.set(key, h + s * 0.55);
        const piece = { from: [b.cx, b.cy, -before], to: [x, h + s * 0.45, z], size: s, color, rot: [rand() * 6.28, rand() * 6.28, rand() * 6.28], time: state.time, block: b.id };
        state.talus.push(piece); pieces.push(piece);
    }
    const event = { block: b.id, layer: b.layer, rock: state.beds[b.layer].name, x: b.cx, y: b.cy, volume, pieces, time: state.time };
    onFall?.(event);
    return event;
}

/** Run the erosion sim for `steps` ticks: soft beds wear back, undercut blocks fall. Returns the rockfalls. */
export function erode(state, steps = 1, onFall) {
    const { blocks, opts } = state, events = [];
    for (let s = 0; s < steps; s++) {
        state.time++;
        for (const b of blocks) {
            const soft = 1 - b.hardness;
            b.recess += opts.rate * soft * soft * (0.6 + 0.8 * b.noise) * (b.top ? 1.6 : 1);
            b.age++;
        }
        for (const b of blocks) {
            let over = 0, count = b.ground;
            for (const [o, c] of b.under) { over += c * Math.max(0, blocks[o].recess - b.recess); count += c; }
            if (count && over / count > opts.cantilever * (0.25 + 1.3 * b.hardness)) events.push(fall(state, b, onFall));
        }
    }
    return events;
}

/** The block at face point (x, y) in cliff coordinates, or null. */
export function blockAt(state, x, y) {
    const ix = Math.floor(x / state.cell), iy = Math.floor(y / state.cell);
    if (ix < 0 || iy < 0 || ix >= state.nx || iy >= state.ny) return null;
    return state.blocks[state.blockOf[iy * state.nx + ix]];
}

/** Knock the block at (x, y) loose by hand. Returns the rockfall event, or null if nothing is there. */
export function knock(state, x, y, onFall) {
    const b = blockAt(state, x, y);
    return b ? fall(state, b, onFall) : null;
}

const rgb = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

/**
 * Write the face into flat arrays: nx*ny face vertices (one per cell, row by row) then nx cap vertices along the
 * top, each [x, y, z] with x centred on 0. Colours carry bed tint, weathering, desert-varnish streaks and fresh scars.
 */
export function surface(state, { positions, colors, cap = 4, soil = 0x6b5a3a } = {}) {
    const { nx, ny, cell, width, blocks, blockOf, beds, yy, dist, seed, opts } = state, n = nx * ny;
    positions ??= new Float32Array((n + nx) * 3); colors ??= new Float32Array((n + nx) * 3);
    const bedRgb = beds.map((b) => rgb(b.color));
    for (let i = 0; i < n; i++) {
        const ix = i % nx, iy = (i / nx) | 0, x = (ix + 0.5) * cell, y = (iy + 0.5) * cell;
        const b = blocks[blockOf[i]], h = b.hardness, fresh = Math.exp(-b.age / 40), d = dist[i] * cell;
        const R = opts.round * (1.2 - h * 0.7), k = d < R ? 1 - d / R : 0;
        let r = b.recess + R * 0.7 * k * k * (1 - fresh * 0.6);
        if (dist[i] === 0) r += opts.groove * (1.1 - h);
        r += (noise2(x * 3, y * 3, seed + 5) - 0.5) * 0.08 * (1.2 - h) + Math.sin(yy[i] * 30) * 0.025 * (1 - h);
        positions[i * 3] = x - width / 2; positions[i * 3 + 1] = y; positions[i * 3 + 2] = -r;

        const [cr, cg, cb] = bedRgb[b.layer];
        const lam = (noise2(0.5, yy[i] * 4, seed + 7) - 0.5) * 0.14;
        const streak = Math.max(0, fbm(x * 0.7, y * 0.04, seed + 9) - 0.45) * 2 * (1 - fresh);
        const shade = 1 + lam - 0.3 * streak - 0.18 * k * (1 - fresh) + 0.22 * fresh;
        colors[i * 3] = Math.min(1, cr * shade); colors[i * 3 + 1] = Math.min(1, cg * shade); colors[i * 3 + 2] = Math.min(1, cb * shade * (1 - 0.04 * streak));
    }
    const [sr, sg, sb] = rgb(soil);
    for (let ix = 0; ix < nx; ix++) {
        const top = (ny - 1) * nx + ix, j = n + ix;
        positions[j * 3] = positions[top * 3]; positions[j * 3 + 1] = state.height; positions[j * 3 + 2] = positions[top * 3 + 2] - cap;
        colors[j * 3] = sr; colors[j * 3 + 1] = sg; colors[j * 3 + 2] = sb;
    }
    return { positions, colors };
}

/** Triangle indices for surface(): the face grid plus the cap strip over the top edge. */
export function indices(nx, ny) {
    const out = new Uint32Array(((nx - 1) * (ny - 1) + (nx - 1)) * 6);
    let k = 0;
    const quad = (a, b, c, d) => { out[k++] = a; out[k++] = b; out[k++] = c; out[k++] = c; out[k++] = b; out[k++] = d; };
    for (let iy = 0; iy < ny - 1; iy++) for (let ix = 0; ix < nx - 1; ix++) { const a = iy * nx + ix; quad(a, a + 1, a + nx, a + nx + 1); }
    const top = (ny - 1) * nx, cap = nx * ny;
    for (let ix = 0; ix < nx - 1; ix++) quad(top + ix, top + ix + 1, cap + ix, cap + ix + 1);
    return out;
}

/**
 * Build the cliff in a three.js scene: a vertex-coloured face mesh and an instanced talus pile whose new rocks
 * tumble down when blocks fall. Position or rotate `group` to set the cliff on your landscape (it faces +z,
 * foot at y = 0, centred on x = 0).
 */
export function attach(parent, opts = {}) {
    const { erode: years = 120, maxTalus = 1500, material, talusMaterial, onFall, cap = 4, soil, gravity = 9.8 } = opts;
    let state = generate(opts);
    const group = new THREE.Group(), geo = new THREE.BufferGeometry();
    const mesh = new THREE.Mesh(geo, material ?? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
    mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
    const talus = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), talusMaterial ?? new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), maxTalus);
    talus.castShadow = talus.receiveShadow = true; talus.count = 0; talus.frustumCulled = false; group.add(talus);
    parent.add(group);

    let falling = [], clock = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const place = (i, piece, at, spin = 0) => {
        e.set(piece.rot[0] + spin, piece.rot[1], piece.rot[2] + spin * 0.7); q.setFromEuler(e);
        p.set(at[0] - state.width / 2, at[1], at[2]); sc.setScalar(piece.size);
        talus.setMatrixAt(i, m.compose(p, q, sc)); talus.instanceMatrix.needsUpdate = true;
    };
    let written = 0;
    const add = (pieces, animate) => {
        for (const piece of pieces.slice(-maxTalus)) {
            // Past the budget the oldest talus is recycled: old scree weathers away.
            const i = written++ % maxTalus;
            talus.count = Math.min(written, maxTalus);
            if (written > maxTalus) falling = falling.filter((f) => f.i !== i);
            talus.setColorAt(i, c.setHex(piece.color).multiplyScalar(0.8 + 0.2 * piece.rot[0] / 6.28));
            if (talus.instanceColor) talus.instanceColor.needsUpdate = true;
            const h = Math.max(0.1, piece.from[1] - piece.to[1]);
            if (animate) { falling.push({ i, piece, t0: clock, dur: Math.sqrt(2 * h / gravity) }); place(i, piece, piece.from); }
            else place(i, piece, piece.to);
        }
    };
    const refresh = () => {
        const { nx, ny } = state;
        if (!geo.index || geo.userData.nx !== nx || geo.userData.ny !== ny) {
            geo.setIndex(new THREE.BufferAttribute(indices(nx, ny), 1));
            geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((nx * ny + nx) * 3), 3));
            geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array((nx * ny + nx) * 3), 3));
            geo.userData = { nx, ny };
        }
        surface(state, { positions: geo.attributes.position.array, colors: geo.attributes.color.array, cap, soil });
        geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
        geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox();
    };
    const fell = (ev) => { onFall?.(ev); add(ev.pieces, true); };
    const start = () => { erode(state, years); refresh(); add(state.talus, false); };
    start();

    return {
        group, mesh, talus,
        get state() { return state; },
        /** Run `steps` more ticks of erosion; new rockfalls tumble. */
        erode(steps = 1) { const ev = erode(state, steps, fell); refresh(); return ev; },
        /** Knock loose the block under a world-space point (e.g. a raycast hit). */
        knock(point) {
            const local = group.worldToLocal(point.clone());
            const ev = knock(state, local.x + state.width / 2, local.y, fell);
            if (ev) refresh();
            return ev;
        },
        /** A new cliff from another seed (or other options). */
        regenerate(next = {}) { Object.assign(opts, next); state = generate(opts); talus.count = 0; written = 0; falling = []; start(); },
        /** Animate tumbling rock; call every frame with seconds elapsed. */
        update(dt) {
            clock += dt;
            falling = falling.filter((f) => {
                const t = Math.min(1, (clock - f.t0) / f.dur), { from, to } = f.piece;
                const at = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t * t, from[2] + (to[2] - from[2]) * t];
                place(f.i, f.piece, at, (1 - t) * 4);
                return t < 1;
            });
        },
        refresh,
        dispose() { group.removeFromParent(); geo.dispose(); talus.geometry.dispose(); talus.dispose(); },
    };
}
