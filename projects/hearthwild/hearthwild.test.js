import { describe, it, expect } from 'vitest';
import { generate, N, CAMP_CELL, MAXD } from './world.js';
import { newPlayer, takePack, brew, consume, cook, give, count, tick, HERBS, ITEMS, EFFECTS } from './sim.js';

describe('world', () => {
  const w = generate(1);
  it('is the same world for the same seed', () => {
    const b = generate(1);
    expect(b.map.cells).toEqual(w.map.cells);
    expect(b.trees.slice(0, 20)).toEqual(w.trees.slice(0, 20));
    expect(b.herbs.map((h) => h.id)).toEqual(w.herbs.map((h) => h.id));
  });
  it('starts at a camp on a long path', () => {
    expect(w.map.cells[CAMP_CELL.y * N + CAMP_CELL.x]).toBe('camp@1');
    expect(w.map.reached.size).toBeGreaterThanOrEqual(40);
    expect(w.pathDist(w.camp.x, w.camp.z)).toBeLessThan(1);
  });
  it('keeps trees, rocks and knoll crowns off the path', () => {
    for (const t of w.trees) expect(w.pathDist(t.x, t.z)).toBeGreaterThan(3);
    for (const k of w.knolls) expect(w.pathDist(k.x, k.z)).toBeGreaterThan(k.r + 2);
    expect(w.dist.reduce((a, b) => Math.min(a, b))).toBeLessThan(0.3);
    expect(w.dist.reduce((a, b) => Math.max(a, b))).toBe(MAXD);
  });
  it('gives every herb a home and has unique ids', () => {
    const ids = new Set([...w.herbs, ...w.animals].map((o) => o.id));
    expect(ids.size).toBe(w.herbs.length + w.animals.length);
    for (const h of HERBS) expect(w.herbs.some((o) => o.kind === h)).toBe(true);
  });
});

describe('sim', () => {
  it('every effect is brewable from some pair of herbs', () => {
    const can = new Set();
    for (const a of HERBS) for (const b of HERBS) if (a < b) for (const e of ITEMS[a].herb) if (ITEMS[b].herb.includes(e)) can.add(e);
    expect([...can].sort()).toEqual(Object.keys(EFFECTS).sort());
  });
  it('brews by shared properties, and teaches them', () => {
    const p = newPlayer('knight'); takePack(p); give(p, 'thistle'); give(p, 'clover');
    const r = brew(p, ['thistle', 'clover']);
    expect(r.id).toBe('potion:haste');
    expect(p.known.thistle).toEqual(['haste']);
    expect(count(p, 'flask')).toBe(1);
    give(p, 'yarrow'); give(p, 'mushroom');
    expect(brew(p, ['yarrow', 'mushroom']).id).toBe('murk');
    expect(brew(p, ['yarrow', 'clover']).ok).toBe(false); // out of flasks
  });
  it('cooks, eats and drinks', () => {
    const p = newPlayer('villager'); takePack(p); give(p, 'venison');
    cook(p, 'venison'); expect(count(p, 'roast_venison')).toBe(1);
    p.satiety = 10; consume(p, 'roast_venison'); expect(p.satiety).toBe(55);
    give(p, 'potion:haste+calm'); consume(p, 'potion:haste+calm');
    expect(p.effects.haste).toBeGreaterThan(0); expect(p.effects.calm).toBeGreaterThan(0);
    tick(p, 200); expect(p.effects.haste).toBeUndefined();
  });
});

import { spawn, recover, hurt } from './fauna.js';
import { strikeFire, fireStrength, FIRE, REGROW, ORIGINS } from './sim.js';
describe('scarcity', () => {
  const w = generate(3);
  it('a herd with two left breeds back; a herd of one never does', () => {
    const s = spawn(w), herd = s.filter((a) => a.herd === 0);
    for (const a of herd.slice(1)) { hurt(a, 999, { x: 0, z: 0 }); a.dressed = true; }
    for (let i = 0; i < 200; i++) recover(s, w, 30, Date.now(), () => 0);
    expect(herd.filter((a) => a.state !== 'dead').length).toBe(1);
    herd[1].state = 'graze'; herd[1].dressed = false; herd[1].hp = 100;
    recover(s, w, 30, Date.now(), () => 0);
    expect(herd.filter((a) => a.state !== 'dead').length).toBe(3);
  });
  it('leaves carcasses to scavengers after eight minutes', () => {
    const s = spawn(w), a = s[0]; hurt(a, 999, { x: 0, z: 0 });
    recover(s, w, 1, a.died + 9 * 60000, () => 1);
    expect(a.dressed).toBe(true);
  });
  it('fires need wood and flint, and burn down', () => {
    const p = newPlayer('knight'); expect(strikeFire(p).ok).toBe(false);
    takePack(p); give(p, 'deadwood', 3); expect(strikeFire(p).ok).toBe(true); expect(count(p, 'deadwood')).toBe(0);
    expect(fireStrength(0, 1000)).toBe(1); expect(fireStrength(0, FIRE.burn * 0.9)).toBeCloseTo(0.5); expect(fireStrength(0, FIRE.burn)).toBe(0);
  });
  it('every forage kind regrows, and every origin carries flint', () => {
    for (const k of new Set(w.herbs.map((h) => h.kind))) expect(REGROW[k]).toBeGreaterThan(0);
    for (const o of Object.values(ORIGINS)) expect(o.pack.tinderbox).toBe(1);
  });
});

import { thinkWolves, denOf } from './fauna.js';
import { wound, fall, dayPart } from './sim.js';
describe('wolves', () => {
  const w = generate(3);
  const run = (s, opts, secs) => { const bites = []; for (let i = 0; i < secs * 20; i++) bites.push(...thinkWolves(s, w, opts, 0.05, Date.now(), () => 0.5)); return bites; };
  it('stay in the den by day and come out at night', () => {
    const s = spawn(w), wolves = s.filter((a) => a.kind === 'wolf');
    expect(wolves.length).toBe(4);
    run(s, { night: 0 }, 10); expect(wolves.every((a) => a.state === 'gone')).toBe(true);
    run(s, { night: 1 }, 10); expect(wolves.every((a) => a.state !== 'gone')).toBe(true);
  });
  it('hunt down a player in the open and bite', () => {
    const s = spawn(w), den = denOf(w); run(s, { night: 1 }, 10);
    const me = { id: 'me', x: den.x * 0.8, z: den.z * 0.8 };
    expect(run(s, { night: 1, players: [me] }, 30).length).toBeGreaterThan(0);
  });
  it('never step into firelight', () => {
    const s = spawn(w), den = denOf(w); run(s, { night: 1 }, 10);
    const me = { id: 'me', x: den.x * 0.8, z: den.z * 0.8 }, fire = { x: me.x + 1, z: me.z, s: 1 };
    expect(run(s, { night: 1, players: [me], fires: [fire] }, 40).length).toBe(0);
    for (const a of s.filter((a) => a.kind === 'wolf')) expect(Math.hypot(a.x - fire.x, a.z - fire.z)).toBeGreaterThan(6);
  });
  it('a fall costs your meat and leaves you weak', () => {
    const p = newPlayer('knight'); give(p, 'venison', 2); give(p, 'yarrow');
    expect(wound(p, 500)).toBe(true); fall(p);
    expect(count(p, 'venison')).toBe(0); expect(count(p, 'yarrow')).toBe(1); expect(p.health).toBe(78);
    expect(dayPart(12)).toBe('midday'); expect(dayPart(23)).toBe('night');
  });
});

import { newMarket, sellTo, buyFrom, tickMarket, offer } from './sim.js';
describe('market', () => {
  it('pays less for each pelt in a glut, runs out of silver, and recovers', () => {
    const m = newMarket(), p = newPlayer('knight'); give(p, 'pelt', 30);
    const first = offer(m, 'pelt'); sellTo(m, p, 'pelt'); expect(offer(m, 'pelt')).toBeLessThan(first);
    let sold = 1; while (sellTo(m, p, 'pelt').ok) sold++;
    expect(m.purse).toBeLessThan(offer(m, 'pelt') + 1); expect(count(p, 'silver')).toBe(40 - m.purse);
    tickMarket(m, 24); expect(m.purse).toBe(60); expect(offer(m, 'pelt')).toBeLessThan(first); tickMarket(m, 72); expect(offer(m, 'pelt')).toBe(first);
  });
  it('sells bread until it is gone', () => {
    const m = newMarket(), p = newPlayer('prince'); takePack(p);
    let n = 0; while (buyFrom(m, p, 'bread').ok) n++;
    expect(n).toBe(4); // 12 silver, 3 each
    give(p, 'silver', 99); while (buyFrom(m, p, 'bread').ok) n++; expect(n).toBe(6);
  });
});

import { work, WORK } from './sim.js';
describe('work', () => {
  it('pays for split logs until the day is done, then again tomorrow', () => {
    const m = newMarket(), p = newPlayer('villager');
    for (let i = 0; i < WORK.perDay; i++) expect(work(m, p).ok).toBe(true);
    expect(work(m, p).ok).toBe(false); expect(count(p, 'silver')).toBe(WORK.pay * WORK.perDay);
    tickMarket(m, 24); expect(work(m, p).ok).toBe(true);
  });
});

import { scorch } from './fauna.js';
import { learnSign, cast, SIGNS } from './sim.js';
describe('ember sign', () => {
  it('must be learned, costs stamina, and scatters what is in front only', () => {
    const p = newPlayer('knight'); expect(cast(p, 'ember').ok).toBe(false);
    learnSign(p, 'ember'); expect(cast(p, 'ember').ok).toBe(true); expect(p.stamina).toBe(100 - SIGNS.ember.cost);
    expect(cast(p, 'ember').ok).toBe(true); expect(cast(p, 'ember').ok).toBe(false);
    const s = spawn(generate(3)), a = s.find((o) => o.kind === 'deer'), b = s.find((o) => o.kind === 'hare');
    const hit = scorch(s, a.x, a.z - 4, 0, 8, 30); // facing +z toward the deer
    expect(hit).toContain(a.id); expect(a.state).toBe('flee'); expect(a.hp).toBe(70);
    expect(scorch(s, b.x, b.z - 4, Math.PI, 8, 30)).not.toContain(b.id); // facing away
  });
});

import { biomeLayout, BIOMES, BG } from './world.js';
describe('biomes', () => {
  it('lay out by adjacency rules, include every biome, and start you in a meadow beside woodland', () => {
    const allowed = { meadow: ['woodland', 'heath', 'fen'], woodland: ['meadow', 'pinewood', 'fen'], pinewood: ['woodland', 'heath'], heath: ['meadow', 'pinewood'], fen: ['meadow', 'woodland'] };
    for (const seed of [1, 2, 3]) {
      const { cells } = biomeLayout(seed);
      for (const b of BIOMES) expect(cells).toContain(b);
      for (let y = 0; y < BG; y++) for (let x = 0; x < BG; x++) { const a = cells[y * BG + x]; for (const [dx, dy] of [[1, 0], [0, 1]]) { const b = cells[(y + dy) * BG + x + dx]; if (b && x + dx < BG && a !== b) expect(allowed[a]).toContain(b); } }
      const w = generate(seed);
      expect(w.biomeAt(w.camp.x, w.camp.z)).toBe('meadow');
      expect(w.biomeAt(w.den.x, w.den.z)).toBe('pinewood');
      expect(w.trees.some((t) => t.species === 'spruce')).toBe(true);
      expect(new Set(w.decor.map((d) => d.kind)).size).toBe(3);
    }
  });
});

import { chop, CHOP } from './sim.js';
describe('felling', () => {
  it('gives a log a blow, rests after four, then yields again', () => {
    const cuts = new Map();
    for (let i = 0; i < CHOP.blows; i++) expect(chop(cuts, 'tree:1', 1000 + i).items).toEqual({ log: 1 });
    expect(chop(cuts, 'tree:1', 2000).ok).toBe(false);
    expect(chop(cuts, 'tree:2', 2000).ok).toBe(true);
    expect(chop(cuts, 'tree:1', 1003 + CHOP.rest).ok).toBe(true);
  });
  it('burns logs when deadwood runs short', () => {
    const p = newPlayer(); takePack(p); give(p, 'deadwood', 1); give(p, 'log', 2);
    expect(strikeFire(p).ok).toBe(true); expect(count(p, 'log')).toBe(0);
  });
});
