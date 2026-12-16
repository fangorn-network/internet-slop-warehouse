// CC0-1.0. Procedural, texture-free PBR firearms for first-person and world use: assault rifle, pump shotgun,
// bolt-action rifle, plus scope, silencer and holographic sight that mount themselves.
// Metres, +Y up, barrel toward -Z, origin at the firing hand. Named nodes: "muzzle" (flash point, moves with a
// silencer), "sight" (eye line for aiming down sights, moves to a fitted optic), "rail", "pump", "bolt", "reticle".
import * as THREE from 'three';

export const KINDS = ['assault-rifle', 'shotgun', 'bolt-rifle'];
export const ATTACHMENTS = ['scope', 'silencer', 'holo'];
export const FITS = { 'assault-rifle': ['silencer', 'holo'], shotgun: ['silencer'], 'bolt-rifle': ['scope'] };

export function defaultMaterials() {
    const m = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
    return {
        steel: m(0x1d1e20, 0.7, 0.48),
        parkerized: m(0x30312d, 0.45, 0.62),
        polymer: m(0x1c1d1e, 0, 0.72),
        wood: m(0x553723, 0, 0.55),
        rubber: m(0x111111, 0, 0.95),
        glass: m(0x0b1824, 0.3, 0.04),
        reticle: m(0xff2a1a, 0, 1, { emissive: 0xff2a1a, emissiveIntensity: 3 }),
    };
}

function kit(mats) {
    const g = new THREE.Group();
    const add = (mesh, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => { mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };
    const box = (w, h, d, mat, x, y, z, rx, ry, rz, parent) => add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats[mat]), x, y, z, rx, ry, rz, parent);
    // Cylinder along Z from z0 (radius r0) to z1 (radius r1). Rotating +90deg about X puts the cylinder's top at +Z.
    const tube = (r0, z0, z1, mat, x, y, parent, r1 = r0, seg = 16) => add(new THREE.Mesh(new THREE.CylinderGeometry(z1 > z0 ? r1 : r0, z1 > z0 ? r0 : r1, Math.abs(z1 - z0), seg), mats[mat]), x, y, (z0 + z1) / 2, Math.PI / 2, 0, 0, parent);
    const node = (name, x, y, z, parent = g) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); parent.add(o); return o; };
    return { g, box, tube, node };
}

function assaultRifle(mats) {
    const { g, box, tube, node } = kit(mats);
    box(0.058, 0.085, 0.40, 'parkerized', 0, 0.035, -0.08);              // receiver
    box(0.022, 0.012, 0.34, 'steel', 0, 0.084, -0.11);                  // top rail
    for (let i = 0; i < 14; i++) box(0.026, 0.004, 0.012, 'steel', 0, 0.092, 0.05 - i * 0.024);
    box(0.066, 0.072, 0.30, 'polymer', 0, 0.032, -0.43);                // handguard
    for (let i = 0; i < 5; i++) box(0.068, 0.012, 0.03, 'rubber', 0, 0.028, -0.33 - i * 0.05);
    tube(0.011, -0.58, -0.80, 'steel', 0, 0.035);                         // barrel
    tube(0.016, -0.80, -0.85, 'steel', 0, 0.035, undefined, 0.016, 8);   // muzzle brake
    box(0.006, 0.055, 0.012, 'steel', 0, 0.09, -0.555);                  // front sight post
    box(0.03, 0.026, 0.02, 'steel', 0, 0.1, 0.07);                       // rear sight
    box(0.014, 0.012, 0.03, 'steel', 0.035, 0.06, 0.02);                 // charging handle
    // curved magazine
    [[0, -0.12], [0.18, -0.13], [0.36, -0.145]].forEach(([a, z], i) => box(0.026, 0.07, 0.07, 'polymer', 0, -0.035 - i * 0.062, z - i * 0.012, a));
    box(0.032, 0.11, 0.045, 'polymer', 0, -0.06, 0.035, 0.32);           // pistol grip
    box(0.006, 0.006, 0.07, 'steel', 0, -0.02, -0.02);                   // trigger guard
    box(0.004, 0.02, 0.006, 'steel', 0, -0.005, -0.01, 0.3);             // trigger
    tube(0.016, 0.12, 0.30, 'steel', 0, 0.03);                            // buffer tube
    box(0.046, 0.11, 0.17, 'polymer', 0, 0.0, 0.3);                       // stock
    box(0.048, 0.13, 0.02, 'rubber', 0, -0.005, 0.39);                    // butt pad
    node('rail', 0, 0.09, -0.06); node('muzzle', 0, 0.035, -0.86); node('sight', 0, 0.112, 0.08);
    return g;
}

function shotgun(mats) {
    const { g, box, tube, node } = kit(mats);
    box(0.054, 0.085, 0.24, 'steel', 0, 0.03, -0.05);                     // receiver
    box(0.004, 0.01, 0.2, 'steel', 0, 0.077, -0.05);
    tube(0.013, -0.17, -0.70, 'steel', 0, 0.055);                         // barrel
    tube(0.012, -0.17, -0.62, 'steel', 0, 0.016);                         // magazine tube
    tube(0.012, -0.62, -0.635, 'steel', 0, 0.016, undefined, 0.013);
    const pump = new THREE.Group(); pump.name = 'pump'; g.add(pump);
    box(0.062, 0.05, 0.2, 'wood', 0, 0.015, -0.37, 0, 0, 0, pump);       // pump forend
    for (let i = 0; i < 6; i++) box(0.064, 0.004, 0.006, 'polymer', 0, 0.03, -0.3 - i * 0.025, 0, 0, 0, pump);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 6), mats.steel); bead.position.set(0, 0.072, -0.69); g.add(bead);
    box(0.006, 0.006, 0.08, 'steel', 0, -0.02, 0.0);                      // trigger guard
    box(0.04, 0.065, 0.11, 'wood', 0, -0.02, 0.11, -0.25);               // wrist
    box(0.046, 0.11, 0.26, 'wood', 0, -0.045, 0.27, -0.12);              // stock
    box(0.048, 0.125, 0.02, 'rubber', 0, -0.06, 0.405, -0.12);          // butt pad
    node('rail', 0, 0.075, -0.05); node('muzzle', 0, 0.055, -0.71); node('sight', 0, 0.082, 0.05);
    return g;
}

function boltRifle(mats) {
    const { g, box, tube, node } = kit(mats);
    box(0.05, 0.055, 0.52, 'wood', 0, 0.01, -0.33);                       // forend
    box(0.052, 0.08, 0.2, 'wood', 0, 0.0, 0.0);                           // action body
    box(0.04, 0.075, 0.08, 'wood', 0, -0.035, 0.13, 0.35);               // wrist / grip
    box(0.048, 0.12, 0.28, 'wood', 0, -0.045, 0.3, -0.08);               // buttstock
    box(0.05, 0.13, 0.02, 'rubber', 0, -0.055, 0.445, -0.08);
    tube(0.017, 0.11, -0.13, 'steel', 0, 0.05);                           // receiver
    tube(0.0105, -0.13, -0.78, 'steel', 0, 0.05, undefined, 0.009);       // tapered barrel
    box(0.005, 0.03, 0.01, 'steel', 0, 0.07, -0.76);                      // front post
    box(0.006, 0.006, 0.08, 'steel', 0, -0.03, -0.02);                    // trigger guard
    box(0.03, 0.01, 0.07, 'steel', 0, -0.04, -0.06);                      // floorplate
    const bolt = new THREE.Group(); bolt.name = 'bolt'; bolt.position.set(0, 0.05, 0.07); g.add(bolt);
    tube(0.009, -0.05, 0.05, 'steel', 0, 0, bolt);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.06, 8), mats.steel); handle.rotation.z = Math.PI / 2; handle.position.set(0.032, -0.005, 0.03); bolt.add(handle);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), mats.steel); knob.position.set(0.062, -0.01, 0.03); bolt.add(knob);
    node('rail', 0, 0.068, -0.01); node('muzzle', 0, 0.05, -0.79); node('sight', 0, 0.082, 0.06);
    return g;
}

export function buildAttachment(kind, mats = defaultMaterials()) {
    const { g, box, tube, node } = kit(mats);
    g.name = kind;
    if (kind === 'scope') {
        tube(0.013, 0.09, -0.11, 'steel', 0, 0.04);                       // main tube
        tube(0.013, -0.11, -0.17, 'steel', 0, 0.04, undefined, 0.022);    // objective bell
        tube(0.022, -0.17, -0.19, 'steel', 0, 0.04);
        tube(0.013, 0.09, 0.13, 'steel', 0, 0.04, undefined, 0.019);      // ocular bell
        tube(0.019, 0.13, 0.17, 'rubber', 0, 0.04);
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.022, 12), mats.steel); top.position.set(0, 0.062, -0.01); g.add(top);
        const side = top.clone(); side.rotation.z = Math.PI / 2; side.position.set(0.022, 0.04, -0.01); g.add(side);
        for (const z of [0.05, -0.07]) { box(0.03, 0.03, 0.018, 'steel', 0, 0.02, z); box(0.024, 0.01, 0.02, 'steel', 0, 0.004, z); }
        for (const z of [-0.191, 0.171]) { const lens = new THREE.Mesh(new THREE.CircleGeometry(z < 0 ? 0.02 : 0.017, 20), mats.glass); lens.position.set(0, 0.04, z); lens.rotation.y = z < 0 ? Math.PI : 0; g.add(lens); }
        node('sight', 0, 0.04, 0.1);
    } else if (kind === 'holo') {
        box(0.032, 0.012, 0.07, 'polymer', 0, 0.006, 0);                  // base
        box(0.034, 0.014, 0.045, 'polymer', 0, 0.018, 0.012);             // battery housing
        for (const x of [-0.015, 0.015]) box(0.004, 0.04, 0.03, 'polymer', x, 0.04, -0.02);
        box(0.034, 0.004, 0.032, 'polymer', 0, 0.06, -0.02);              // hood
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.032), mats.glass.clone()); glass.material.transparent = true; glass.material.opacity = 0.25; glass.position.set(0, 0.042, -0.03); g.add(glass);
        const dot = new THREE.Mesh(new THREE.RingGeometry(0.0035, 0.0045, 24), mats.reticle); dot.name = 'reticle'; dot.position.set(0, 0.042, -0.029); g.add(dot);
        const pip = new THREE.Mesh(new THREE.CircleGeometry(0.0007, 8), mats.reticle); pip.position.set(0, 0.042, -0.0289); g.add(pip);
        node('sight', 0, 0.042, 0.05);
    } else if (kind === 'silencer') {
        tube(0.018, 0, -0.19, 'polymer', 0, 0);
        tube(0.0185, 0, -0.012, 'steel', 0, 0); tube(0.0185, -0.18, -0.19, 'steel', 0, 0);
        node('muzzle', 0, 0, -0.195);
    } else throw new Error('Unknown attachment ' + kind);
    return g;
}

/** Build a gun with attachments fitted. Unknown or unfitting attachments are ignored. */
export function build(kind, { attachments = [], materials = defaultMaterials() } = {}) {
    const make = { 'assault-rifle': assaultRifle, shotgun, 'bolt-rifle': boltRifle }[kind];
    if (!make) throw new Error('Unknown firearm ' + kind);
    const g = make(materials); g.name = kind;
    const muzzle = g.getObjectByName('muzzle'), sight = g.getObjectByName('sight'), rail = g.getObjectByName('rail');
    for (const a of attachments) {
        if (!FITS[kind].includes(a)) continue;
        const part = buildAttachment(a, materials);
        if (a === 'silencer') {
            part.position.copy(muzzle.position); g.add(part);
            muzzle.position.z += part.getObjectByName('muzzle').position.z;
        } else {
            part.position.copy(rail.position); g.add(part);
            sight.position.copy(rail.position).add(part.getObjectByName('sight').position);
        }
        part.getObjectByName('muzzle')?.removeFromParent();
        part.getObjectByName('sight')?.removeFromParent();
    }
    g.userData = { kind, attachments: attachments.filter((a) => FITS[kind].includes(a)) };
    return g;
}

/** Mount a firearm on `parent` (a camera rig, a hand bone, a rack). */
export function attach(parent, { kind = 'assault-rifle', attachments = [], materials = defaultMaterials() } = {}) {
    let object = build(kind, { attachments, materials }); parent.add(object);
    return {
        get object() { return object; },
        set(nextKind = kind, nextAttachments = attachments) { object.removeFromParent(); kind = nextKind; attachments = nextAttachments; object = build(kind, { attachments, materials }); parent.add(object); return object; },
        update() {},
        dispose() { object.removeFromParent(); object.traverse((o) => o.geometry?.dispose()); },
    };
}