import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { generate, erode, knock, surface, indices, stack, rng, attach, ROCKS } from './strata-cliff.js';

const small = { width: 16, height: 10, cell: 0.25 };

describe('strata-cliff', () => {
    it('is deterministic per seed and differs between seeds', () => {
        const a = generate({ ...small, seed: 3 }), b = generate({ ...small, seed: 3 }), c = generate({ ...small, seed: 4 });
        expect(a.blockOf).toEqual(b.blockOf);
        expect(a.blockOf).not.toEqual(c.blockOf);
        erode(a, 80); erode(b, 80);
        expect(a.talus).toEqual(b.talus);
        expect(surface(a).positions).toEqual(surface(b).positions);
    });

    it('stacks beds that alternate hardness and end in a hard caprock', () => {
        for (let s = 1; s < 20; s++) {
            const beds = stack(20, rng(s));
            expect(beds.reduce((t, b) => t + b.thickness, 0)).toBeGreaterThanOrEqual(20);
            expect(beds.at(-1).hardness).toBeGreaterThanOrEqual(ROCKS.redbed.hardness);
            for (let i = 1; i < beds.length; i++) expect(beds[i].hardness >= 0.55).not.toBe(beds[i - 1].hardness >= 0.55);
        }
    });

    it('cuts every bed into blocks that each sit in one bed and own cells', () => {
        const st = generate({ ...small, seed: 7 });
        expect(st.blocks.length).toBeGreaterThan(10);
        expect(st.blocks.every((b) => b.cells > 0)).toBe(true);
        expect(st.blocks.reduce((t, b) => t + b.cells, 0)).toBe(st.nx * st.ny);
    });

    it('wears soft beds back further than hard ones', () => {
        const st = generate({ ...small, seed: 11, cantilever: 1e9 }); // no falls: pure weathering
        erode(st, 100);
        const mean = (f) => { const bs = st.blocks.filter(f); return bs.reduce((t, b) => t + b.recess, 0) / bs.length; };
        expect(mean((b) => b.hardness < 0.5)).toBeGreaterThan(mean((b) => b.hardness >= 0.55) * 3);
    });

    it('drops undercut blocks as talus and never loses rock', () => {
        let total = 0;
        for (let seed = 1; seed <= 6; seed++) {
            const st = generate({ ...small, seed }), seen = [];
            const ev = erode(st, 300, (e) => seen.push(e));
            expect(seen).toEqual(ev);
            total += ev.length;
            expect(st.talus.length).toBe(ev.reduce((t, e) => t + e.pieces.length, 0));
            for (const p of st.talus) {
                expect(p.to[1]).toBeGreaterThan(0);
                expect(p.to[1]).toBeLessThan(p.from[1] + 0.5 + p.size);
                expect([...p.from, ...p.to].every(Number.isFinite)).toBe(true);
            }
        }
        expect(total).toBeGreaterThan(5);
    });

    it('knocks a block loose by hand, which can undercut the ones above', () => {
        const st = generate({ ...small, seed: 5, cantilever: 0.2 });
        const ev = knock(st, 8, 0.3);
        expect(ev.pieces.length).toBeGreaterThan(0);
        expect(st.blocks[ev.block].recess).toBeGreaterThan(0.2);
        expect(knock(st, -1, 2)).toBe(null);
        expect(erode(st, 1).length).toBeGreaterThan(0);
    });

    it('writes finite surface geometry with in-range indices', () => {
        const st = generate({ ...small, seed: 2 });
        erode(st, 150);
        const { positions, colors } = surface(st), idx = indices(st.nx, st.ny), verts = st.nx * st.ny + st.nx;
        expect(positions.length).toBe(verts * 3);
        expect([...positions].every(Number.isFinite)).toBe(true);
        expect([...colors].every((v) => v >= 0 && v <= 1)).toBe(true);
        expect(Math.max(...idx)).toBe(verts - 1);
    });

    it('builds and animates a three.js cliff', () => {
        const scene = new THREE.Scene(), falls = [];
        const cliff = attach(scene, { ...small, seed: 9, erode: 60, onFall: (e) => falls.push(e) });
        const before = cliff.talus.count;
        expect(cliff.mesh.geometry.attributes.position.count).toBe(cliff.state.nx * cliff.state.ny + cliff.state.nx);
        const ev = cliff.knock(new THREE.Vector3(0, 0.3, 0));
        expect(ev).not.toBe(null);
        expect(falls.length).toBe(1);
        expect(cliff.talus.count).toBe(before + ev.pieces.length);
        for (let i = 0; i < 60; i++) cliff.update(1 / 30);
        cliff.erode(20);
        cliff.regenerate({ seed: 10 });
        expect(cliff.state.seed).toBe(10);
        cliff.dispose();
        expect(scene.children.length).toBe(0);
    });
});

describe('strata-cliff talus budget', () => {
    it('recycles the oldest talus once the budget is full', () => {
        const cliff = attach(new THREE.Scene(), { ...small, seed: 3, erode: 0, maxTalus: 20 });
        cliff.erode(400);
        expect(cliff.state.talus.length).toBeGreaterThan(20);
        expect(cliff.talus.count).toBe(20);
    });
});
