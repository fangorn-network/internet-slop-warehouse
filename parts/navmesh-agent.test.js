// navmesh-agent: agents route around walls, never stand in one, snap off-mesh goals, chase, keep apart, wander,
// and re-plan when the floor changes. Runs on the mirrored three-pathfinding source.
import { test, expect } from "vitest";
import * as THREE from "three";
import { Pathfinding } from "./upstream/donmccurdy-three-pathfinding/src/index.js";
import { navmeshFromGrid, createNavmesh, attach } from "./navmesh-agent.js";

const LEVEL = [
    "..........",
    ".########.",
    ".#......#.",
    ".#.####.#.",
    "...#..#...",
    "####..####",
];
const nav = (rows = LEVEL, cell = 1) => createNavmesh({ Pathfinding, geometry: navmeshFromGrid(rows, { cell }) });
const at = (x, z) => new THREE.Vector3(x, 0, z);
const inWall = (rows, p, cell = 1) => {
    const x = Math.floor(p.x / cell + 1e-6), z = Math.floor(p.z / cell + 1e-6);
    // on a cell boundary, it's in a wall only if every cell touching the point is wall
    const xs = Math.abs(p.x / cell - Math.round(p.x / cell)) < 1e-3 ? [Math.round(p.x / cell) - 1, Math.round(p.x / cell)] : [x];
    const zs = Math.abs(p.z / cell - Math.round(p.z / cell)) < 1e-3 ? [Math.round(p.z / cell) - 1, Math.round(p.z / cell)] : [z];
    return xs.every((cx) => zs.every((cz) => (rows[cz]?.[cx] ?? "#") === "#"));
};
const run = (agents, seconds, each = () => {}) => { for (let t = 0; t < seconds; t += 1 / 60) { each(t); for (const a of agents) a.update(1 / 60); } };

test("navmeshFromGrid: two triangles per walkable cell, shared corners", () => {
    const g = navmeshFromGrid(["..", ".#"], { cell: 2 });
    expect(g.index.count / 3).toBe(6);
    expect(g.attributes.position.count).toBe(8);
    expect(() => navmeshFromGrid(["##"])).toThrow(RangeError);
});

test("goTo walks around the walls to the goal and never stands in one", () => {
    const n = nav(), body = new THREE.Object3D();
    body.position.set(0.5, 0, 0.5);
    let arrived = 0;
    const a = attach(body, { nav: n, speed: 4, onArrive: () => arrived++ });
    expect(a.goTo(at(5.5, 2.5))).toBe(true);
    let bad = 0;
    run([a], 8, () => { if (inWall(LEVEL, body.position)) bad++; });
    expect(bad).toBe(0);
    expect(arrived).toBe(1);
    expect(a.mode).toBe("idle");
    expect(body.position.distanceTo(at(5.5, 2.5))).toBeLessThan(0.2);
});

test("a goal inside a wall is snapped to the nearest floor", () => {
    const n = nav(), body = new THREE.Object3D();
    body.position.set(0.5, 0, 0.5);
    const a = attach(body, { nav: n, speed: 4 });
    a.goTo(at(4.5, 1.5)); // wall cell; floor is half a cell away above and below
    run([a], 8);
    expect(inWall(LEVEL, body.position)).toBe(false);
    expect(body.position.distanceTo(at(4.5, 1.5))).toBeLessThan(0.55);
});

test("follow chases a moving target and holds within range", () => {
    const n = nav(), body = new THREE.Object3D(), prey = new THREE.Object3D();
    body.position.set(0.5, 0, 0.5);
    prey.position.set(9.5, 0, 0.5);
    const a = attach(body, { nav: n, speed: 3 });
    a.follow(prey, 1);
    run([a], 10, (t) => { prey.position.set(9.5, 0, Math.min(4.5, 0.5 + t)); });
    expect(body.position.distanceTo(prey.position)).toBeLessThan(1.3);
    expect(body.rotation.y).not.toBe(0); // turned to face its way
});

test("an unreachable target: it goes as close as its island allows", () => {
    const n = nav(), body = new THREE.Object3D();
    body.position.set(0.5, 0, 0.5);
    const a = attach(body, { nav: n, speed: 4 });
    a.goTo(at(4.5, 4.5)); // the sealed pocket at the bottom
    run([a], 8, () => expect(inWall(LEVEL, body.position)).toBe(false));
    expect(body.position.distanceTo(at(4.5, 4.5))).toBeLessThan(2.2);
});

test("rebuild: opening a wall lets agents into the pocket", () => {
    const n = nav(), body = new THREE.Object3D();
    body.position.set(0.5, 0, 0.5);
    const a = attach(body, { nav: n, speed: 4 });
    const opened = LEVEL.map((r, z) => (z === 3 ? ".#.#..#.#." : r));
    n.rebuild(navmeshFromGrid(opened));
    a.goTo(at(4.5, 4.5));
    run([a], 10);
    expect(body.position.distanceTo(at(4.5, 4.5))).toBeLessThan(0.2);
});

test("a crowd heading for one spot keeps apart", () => {
    const n = nav(["........", "........", "........", "........"]);
    const bodies = [0, 1, 2].map((i) => { const b = new THREE.Object3D(); b.position.set(0.5 + i, 0, 0.5); return b; });
    const agents = bodies.map((b) => attach(b, { nav: n, speed: 3, crowd: bodies, separation: 0.8 }));
    agents.forEach((a) => a.goTo(at(6, 2)));
    run(agents, 6);
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(bodies[i].position.distanceTo(bodies[j].position)).toBeGreaterThan(0.5);
});

test("wander keeps moving on the floor; offsetY lifts the body above its feet", () => {
    const n = nav(), body = new THREE.Object3D();
    body.position.set(0.5, 0.9, 0.5);
    const a = attach(body, { nav: n, speed: 3, offsetY: 0.9 });
    a.wander(6);
    const seen = new Set();
    run([a], 12, () => {
        expect(inWall(LEVEL, body.position)).toBe(false);
        expect(body.position.y).toBeCloseTo(0.9, 5);
        seen.add(Math.floor(body.position.x) + "," + Math.floor(body.position.z));
    });
    expect(seen.size).toBeGreaterThan(4);
});
