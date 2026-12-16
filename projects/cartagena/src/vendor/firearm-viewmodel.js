// CC0-1.0. First-person gun handling for any model with "muzzle" and "sight" nodes (see firearm-models):
// hip/aim-down-sights blend, walk bob, recoil kick and recovery, auto / pump / bolt cycling with animation,
// magazine or one-round-at-a-time reloads drawn from an injected ammo source, muzzle flash and scope zoom.
// The game owns hits: every shot calls onShot with an origin and pellet directions.
import * as THREE from 'three';

export function attach(camera, {
    model,
    fire = { mode: 'auto', rpm: 600, mag: 30, reload: 2.4, spread: 0.03, ads: 0.004, recoil: 0.012, pellets: 1 },
    magazine = { type: null, n: 0 },                 // loaded rounds (mutated in place, so it can live in a save)
    takeAmmo = () => 0,                              // (type, n) -> rounds actually taken
    returnAmmo = () => {},                           // (type, n) rounds unloaded when switching ammo type
    available = () => ({}),                          // () -> { type: count } the reload may draw from
    ammoType = null,                                 // preferred type for the next reload
    hip = [0.17, -0.16, -0.36], adsDistance = 0.3, adsSpeed = 9,
    hipFov = camera.fov,
    zoom = model?.userData?.attachments?.includes('scope') ? 4 : model?.userData?.attachments?.includes('holo') ? 1.35 : 1.15,
    scoped = model?.userData?.attachments?.includes('scope') ?? false,
    suppressed = model?.userData?.attachments?.includes('silencer') ?? false,
    rng = Math.random,
    onShot = () => {}, onKick = () => {}, onDry = () => {}, onMechanics = () => {}, onScope = () => {}, onReload = () => {},
} = {}) {
    if (!model) throw new Error('model required');
    const rig = new THREE.Group(); rig.name = 'viewmodel'; rig.add(model); camera.add(rig);
    model.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    const sight = model.getObjectByName('sight'), muzzle = model.getObjectByName('muzzle');
    const pump = model.getObjectByName('pump'), bolt = model.getObjectByName('bolt');
    const flash = new THREE.PointLight(0xffb060, 0, 7, 2); muzzle?.add(flash);
    const flashSprite = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    muzzle?.add(flashSprite);
    const adsPos = new THREE.Vector3(0, 0, -adsDistance).sub(sight ? sight.position : new THREE.Vector3(0, 0.1, 0));
    const hipPos = new THREE.Vector3(...hip);
    let a = 0, cooldown = 0, cycling = 0, cycleTotal = 0, reload = null, prevFire = false, kick = 0, flashT = 0, t = 0, wasScoped = false, dead = false;
    const interval = fire.mode === 'auto' ? 60 / (fire.rpm || 600) : 0.15;
    const dir = new THREE.Vector3(), origin = new THREE.Vector3(), mWorld = new THREE.Vector3(), q = new THREE.Quaternion();

    function pickType() {
        const have = available();
        if (ammoType && have[ammoType] > 0) return ammoType;
        if (magazine.type && have[magazine.type] > 0) return magazine.type;
        return Object.keys(have).find((k) => have[k] > 0) ?? null;
    }
    function startReload() {
        if (reload || cycling > 0 || dead) return false;
        const type = pickType();
        if (!type || (magazine.n >= fire.mag && magazine.type === type)) return false;
        const single = !!fire.reloadEach;
        reload = { t: 0, type, single, total: single ? fire.reloadEach : fire.reload };
        onReload('start', type); onMechanics(single ? 'shell' : 'mag-out');
        return true;
    }
    function swapType(type) { if (magazine.n > 0 && magazine.type !== type) { returnAmmo(magazine.type, magazine.n); magazine.n = 0; } magazine.type = type; }
    function shoot(moving, running) {
        magazine.n--; cooldown = interval;
        camera.getWorldPosition(origin); camera.getWorldQuaternion(q);
        const spread = THREE.MathUtils.lerp(fire.spread, fire.ads, a) * (moving ? 1.6 : 1) * (running ? 2.5 : 1);
        const directions = [];
        for (let i = 0; i < (fire.pellets || 1); i++) {
            const r = spread * Math.sqrt(rng()), th = rng() * Math.PI * 2;
            dir.set(Math.cos(th) * r, Math.sin(th) * r, -1).normalize().applyQuaternion(q); directions.push(dir.clone());
        }
        muzzle?.getWorldPosition(mWorld);
        onShot({ origin: origin.clone(), muzzle: mWorld.clone(), directions, ammo: magazine.type, suppressed, fire });
        kick = 1; flashT = suppressed ? 0.02 : 0.05;
        onKick(fire.recoil * (0.8 + rng() * 0.4) * (1 - a * 0.35), (rng() - 0.5) * fire.recoil * 0.6);
        if (fire.mode !== 'auto') { cycling = cycleTotal = fire.cycle || 1; setTimeout(() => !dead && onMechanics(fire.mode), 120); }
    }

    return {
        rig,
        get magazine() { return magazine; },
        get reloading() { return !!reload; },
        get aim() { return a; },
        get ammoType() { return ammoType; },
        setAmmoType(type) { ammoType = type; },
        reload: startReload,
        update(dt, { fire: trigger = false, ads = false, moving = false, running = false } = {}) {
            if (dead || !(dt > 0)) return;
            dt = Math.min(dt, 0.05); t += dt;
            cooldown = Math.max(0, cooldown - dt); kick = Math.max(0, kick - dt * 9); flashT = Math.max(0, flashT - dt);
            const pressed = trigger && !prevFire; prevFire = trigger;
            // reload progress; single-round loads can be interrupted by the trigger
            if (reload) {
                if (reload.single && pressed && magazine.n > 0) { reload = null; onReload('cancel'); }
                else if ((reload.t += dt) >= reload.total) {
                    swapType(reload.type);
                    const got = takeAmmo(reload.type, reload.single ? 1 : fire.mag - magazine.n); magazine.n += got;
                    if (reload.single && got && magazine.n < fire.mag && available()[reload.type] > 0) { reload.t = 0; onMechanics('shell'); }
                    else { reload = null; onMechanics(fire.reloadEach ? (fire.mode === 'bolt' ? 'bolt' : 'pump') : 'mag-in'); onReload('done'); }
                }
            }
            if (cycling > 0) cycling = Math.max(0, cycling - dt);
            if (!reload && cycling === 0 && cooldown === 0 && trigger && (fire.mode === 'auto' || pressed)) {
                if (magazine.n > 0) shoot(moving, running); else if (pressed) onDry();
            }
            // pose
            const target = ads && !reload && !running ? 1 : 0;
            a += (target - a) * Math.min(1, dt * adsSpeed);
            rig.position.lerpVectors(hipPos, adsPos, a);
            const bob = moving ? (running ? 1.8 : 1) * (1 - a * 0.85) : 0.15 * (1 - a);
            rig.position.x += Math.sin(t * (running ? 13 : 9)) * 0.006 * bob;
            rig.position.y += Math.abs(Math.cos(t * (running ? 13 : 9))) * 0.008 * bob + (running ? -0.04 : 0);
            rig.position.z += kick * 0.05 * (fire.recoil * 40);
            rig.rotation.set(kick * fire.recoil * 3 + (running ? -0.35 : 0), running ? 0.5 : 0, 0);
            if (reload) { const p = Math.sin(Math.min(1, reload.t / reload.total) * Math.PI); rig.rotation.x -= p * (reload.single ? 0.15 : 0.5); rig.rotation.z += p * 0.4; rig.position.y -= p * 0.06; }
            const cyc = cycleTotal ? Math.sin((1 - cycling / cycleTotal) * Math.PI) : 0;
            if (pump) pump.position.z = cycling > 0 ? cyc * 0.09 : 0;
            if (bolt) { bolt.rotation.z = cycling > 0 ? Math.min(1, cyc * 2) * 1.1 : 0; bolt.position.z = 0.07 + (cycling > 0 ? Math.max(0, cyc * 2 - 1) * 0.09 : 0); }
            flash.intensity = flashT > 0 ? 8 : 0; flashSprite.material.opacity = flashT > 0 ? (suppressed ? 0.25 : 0.9) : 0; flashSprite.rotation.z = rng() * 6;
            const fov = hipFov / THREE.MathUtils.lerp(1, zoom, a);
            if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
            const isScoped = scoped && a > 0.92;
            if (isScoped !== wasScoped) { wasScoped = isScoped; model.visible = !isScoped; onScope(isScoped); }
        },
        dispose() {
            dead = true; rig.removeFromParent(); flashSprite.geometry.dispose(); flashSprite.material.dispose();
            if (camera.fov !== hipFov) { camera.fov = hipFov; camera.updateProjectionMatrix(); }
            if (wasScoped) onScope(false);
        },
    };
}