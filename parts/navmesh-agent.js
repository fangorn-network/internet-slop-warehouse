// CC0. Navmesh agents for three.js: walk any Object3D around walls along three-pathfinding paths (Don McCurdy, MIT).
// Logic parts import only three, so the page passes the Pathfinding class in:
//   import { Pathfinding } from "three-pathfinding";
//   const nav = createNavmesh({ Pathfinding, geometry: navmeshFromGrid(rows, { cell: 2 }) });
//   const enemy = attach(enemyMesh, { nav, speed: 2.5 });  enemy.follow(player);  ...  enemy.update(dt);
import * as THREE from "three";

const EPS = 1e-3;

/** Walkable character map → one indexed BufferGeometry, a quad per walkable cell, corners shared so cells connect.
 *  rows: ["..#..", ...]; blocked: symbols that aren't floor; y: a height, or (x, z) → height at a cell corner. */
export function navmeshFromGrid(rows, { cell = 1, origin = [0, 0], y = 0, blocked = ["#"] } = {}) {
    if (!Array.isArray(rows) || !rows.length || rows.some((r) => typeof r !== "string")) throw new RangeError("rows: an array of strings");
    if (!(cell > 0)) throw new RangeError("cell: a positive size");
    const height = typeof y === "function" ? y : () => y;
    const pos = [], idx = [], at = new Map();
    const v = (x, z) => {
        const k = x + "," + z;
        if (!at.has(k)) { at.set(k, pos.length / 3); pos.push(origin[0] + x * cell, height(x, z), origin[1] + z * cell); }
        return at.get(k);
    };
    rows.forEach((row, z) => [...row].forEach((ch, x) => {
        if (blocked.includes(ch)) return;
        const a = v(x, z), b = v(x + 1, z), c = v(x + 1, z + 1), d = v(x, z + 1);
        idx.push(a, d, c, a, c, b); // faces +Y
    }));
    if (!idx.length) throw new RangeError("rows: no walkable cells");
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

/** One navmesh, shared by every agent on it. geometry: walkable floor (+Y up) whose neighbouring polygons share whole edges. */
export function createNavmesh({ Pathfinding, geometry, zone = "level", tolerance } = {}) {
    if (typeof Pathfinding?.createZone !== "function") throw new TypeError("Pathfinding: the class from three-pathfinding");
    const pathfinding = new Pathfinding();
    const nav = {
        pathfinding, zone,
        /** Replace the floor (a door opened, a wall fell). Agents re-plan on their next update. */
        rebuild(g) { pathfinding.setZoneData(zone, Pathfinding.createZone(g, tolerance)); nav.version++; },
        version: 0,
        /** Which connected island a point is on. */
        group(p) { return pathfinding.getGroup(zone, p); },
        /** The nearest point on the mesh (on island `group`) to p, into out. Returns its node. */
        snap(p, group = nav.group(p), out = new THREE.Vector3()) {
            const node = pathfinding.getClosestNode(p, zone, group);
            if (!node) return null;
            const hit = pathfinding.clampStep(node.centroid, p, node, zone, group, out) ?? node;
            out.lerp(hit.centroid, EPS); // just inside the polygon, so findPath accepts it
            return hit;
        },
        /** A random walkable point within range of near, on near's island. */
        randomPoint(near, range = 10, group = nav.group(near)) {
            const n = pathfinding.getRandomNode(zone, group, near, range);
            return n ? n.clone() : null;
        },
    };
    nav.rebuild(geometry);
    nav.version = 0;
    return nav;
}

/** Make object an agent on nav. It doesn't move until goTo, follow or wander, and only in update(dt). */
export function attach(object, {
    nav, speed = 3, arrive = 0.15, turnRate = 12, yawOffset = 0, offsetY = 0,
    repath = 0.4, repathDistance = 0.75, within = 0,
    crowd = [], separation = 0.8,
    onArrive = () => {}, onNoPath = () => {}, onWaypoint = () => {},
} = {}) {
    if (!nav?.pathfinding) throw new TypeError("nav: from createNavmesh()");
    const pf = nav.pathfinding, zone = nav.zone;
    const feet = new THREE.Vector3(), tmp = new THREE.Vector3(), push = new THREE.Vector3(), goal = new THREE.Vector3(), start = new THREE.Vector3();
    let group, node, path = [], mode = "idle", target = null, range = 0, timer = 0, version = nav.version, dead = false;

    function place(p) { // p: where the feet go
        feet.copy(p);
        group = nav.group(feet);
        node = nav.snap(feet, group, feet);
        object.position.set(feet.x, feet.y + offsetY, feet.z);
        version = nav.version;
    }
    place(tmp.copy(object.position).setY(object.position.y - offsetY));

    function plan(to) {
        if (!nav.snap(to, group, goal)) { path = []; onNoPath(to); return false; }
        start.copy(feet).lerp(node.centroid, EPS);
        const found = pf.findPath(start, goal, zone, group) ?? pf.findPath(node.centroid, goal, zone, group);
        if (!found) { path = []; onNoPath(to); return false; }
        path = found;
        timer = 0;
        return true;
    }
    const targetPos = () => (target?.isObject3D ? target.position : target);

    function face(dx, dz, dt) {
        if (!turnRate || dx * dx + dz * dz < 1e-8) return;
        const want = Math.atan2(dx, dz) + yawOffset;
        let d = ((want - object.rotation.y + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
        object.rotation.y += Math.abs(d) < turnRate * dt ? d : Math.sign(d) * turnRate * dt;
    }

    const agent = {
        /** Walk to a point (snapped onto the mesh if it's off it). */
        goTo(p) { mode = "moving"; target = p.clone(); return plan(target); },
        /** Chase an Object3D (or a Vector3 you keep moving), re-planning as it moves; hold within `dist` of it. */
        follow(t, dist = within) { mode = "following"; target = t; within = dist; return plan(targetPos()); },
        /** Wander to random points within r of where it is now. */
        wander(r = 8) { mode = "wandering"; range = r; target = null; path = []; },
        stop() { mode = "idle"; target = null; path = []; },
        /** Teleport the feet onto the mesh, at or near p. */
        place(p) { place(p); path = []; },
        get path() { return path; },
        get mode() { return mode; },
        get moving() { return path.length > 0; },
        get feet() { return feet; },
        update(dt) {
            if (dead || !(dt > 0)) return;
            dt = Math.min(dt, 0.1);
            if (version !== nav.version) { place(feet); if (target) plan(targetPos()); }
            if (mode === "following") {
                const tp = targetPos();
                timer += dt;
                const last = path.length ? path[path.length - 1] : feet;
                if (timer >= repath || last.distanceTo(tp) > repathDistance) plan(tp);
                if (within > 0 && feet.distanceTo(tp) <= within) path = [];
            } else if (mode === "wandering" && !path.length) {
                const p = nav.randomPoint(feet, range, group);
                if (p) plan(p);
            }

            tmp.copy(feet);
            let step = speed * dt;
            while (step > 0 && path.length) {
                const next = path[0], d = tmp.distanceTo(next);
                if (d <= Math.max(step, path.length > 1 ? 0 : arrive)) {
                    tmp.copy(next); step -= d; path.shift(); onWaypoint(next);
                } else { tmp.addScaledVector(push.subVectors(next, tmp).divideScalar(d), step); step = 0; }
            }
            if (!path.length && mode === "moving") { mode = "idle"; onArrive(target); }

            // Keep a little apart from the rest of the crowd.
            if (crowd.length && separation > 0) {
                push.set(0, 0, 0);
                for (const o of crowd) {
                    if (o === object || o === agent) continue;
                    const op = o.isObject3D ? o.position : o.feet ?? o;
                    const dx = tmp.x - op.x, dz = tmp.z - op.z, d2 = dx * dx + dz * dz;
                    if (d2 > 1e-8 && d2 < separation * separation) { const d = Math.sqrt(d2); push.x += (dx / d) * (separation - d); push.z += (dz / d) * (separation - d); }
                }
                tmp.addScaledVector(push, Math.min(1, 8 * dt));
            }

            const dx = tmp.x - feet.x, dz = tmp.z - feet.z;
            node = pf.clampStep(feet, tmp, node, zone, group, feet) ?? node;
            object.position.set(feet.x, feet.y + offsetY, feet.z);
            face(dx, dz, dt);
        },
        dispose() { dead = true; path = []; target = null; },
    };
    return agent;
}
