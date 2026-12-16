// SPDX-License-Identifier: CC0-1.0
// Hearthwild rules: items, origins, inventory, body stats, cooking and discovery alchemy. Pure; no DOM, no clock.

export const EFFECTS = {
  haste: { name: 'Haste', blurb: 'You run half again as fast.', time: 90 },
  leaping: { name: 'Leaping', blurb: 'You jump twice as high.', time: 90 },
  vigor: { name: 'Vigour', blurb: 'Stamina hardly drains.', time: 120 },
  mending: { name: 'Mending', blurb: 'Wounds close over a few breaths.', time: 12 },
  calm: { name: 'Calm', blurb: 'Animals let you come closer.', time: 120 },
  owleye: { name: 'Owl-eye', blurb: 'Herbs catch your eye from far off.', time: 120 },
  sickness: { name: 'Sickness', blurb: 'Your gut turns. You slow and weaken.', time: 30 },
};

export const ITEMS = {
  bread: { name: 'Heel of bread', food: 22 },
  flask: { name: 'Empty flask' },
  silver: { name: 'Silver penny' },
  signet: { name: 'Signet ring', blurb: 'A crest you are not sure you should show.' },
  venison: { name: 'Raw venison', food: 8, raw: true, cooks: 'roast_venison' },
  roast_venison: { name: 'Roast venison', food: 45 },
  hare: { name: 'Raw hare', food: 5, raw: true, cooks: 'roast_hare' },
  roast_hare: { name: 'Roast hare', food: 28 },
  hide: { name: 'Deer hide' },
  pelt: { name: 'Hare pelt' },
  wolfpelt: { name: 'Wolf pelt', blurb: 'Thick grey fur. Someone will want this.' },
  yarrow: { name: 'Yarrow', herb: ['mending', 'vigor'], food: 1 },
  thistle: { name: 'Swiftthistle', herb: ['haste', 'sickness'], food: 1 },
  clover: { name: "Hare's-foot clover", herb: ['leaping', 'haste'], food: 1 },
  meadowsweet: { name: 'Meadowsweet', herb: ['vigor', 'calm'], food: 1 },
  mushroom: { name: 'Field mushroom', herb: ['owleye', 'sickness'], food: 4 },
  keys: { name: 'Sycamore keys', herb: ['leaping', 'owleye'], food: 1 },
  blackberry: { name: 'Blackberries', herb: ['mending', 'calm'], food: 6 },
  marigold: { name: 'Marsh marigold', herb: ['haste', 'calm'], food: 1 },
  resin: { name: 'Pine resin', herb: ['vigor', 'sickness'] },
  bilberry: { name: 'Bilberries', herb: ['owleye', 'mending'], food: 5 },
  deadwood: { name: 'Deadwood' },
  log: { name: 'Log', blurb: 'Green timber, cut from a standing tree.' },
  tinderbox: { name: 'Flint and steel' },
  potion: { name: 'Potion' }, // stacks by effect list: potion:haste+calm
  murk: { name: 'Murky draught', blurb: 'Nothing took.' },
};
export const HERBS = Object.keys(ITEMS).filter((k) => ITEMS[k].herb);

export const ORIGINS = {
  wanderer: { title: 'Nomadic wanderer', blurb: 'The road has been your only home. You read the country well.', sword: "Wayfarer's blade", damage: 1, health: 100, stamina: 130, pack: { bread: 2, flask: 4, yarrow: 2, tinderbox: 1 }, knows: { yarrow: ['mending'] } },
  knight: { title: 'Knight errant', blurb: 'Sworn to no lord now. Your arm still remembers the drills.', sword: 'Arming sword', damage: 1.35, health: 130, stamina: 100, pack: { bread: 2, flask: 2, tinderbox: 1 }, knows: {} },
  prince: { title: 'Lost prince', blurb: 'A crown you never wore, and people who would rather you stayed lost.', sword: 'Crested longsword', damage: 1.15, health: 110, stamina: 105, pack: { bread: 1, flask: 3, silver: 12, signet: 1, tinderbox: 1 }, knows: {} },
  villager: { title: 'Villager fleeing the war', blurb: 'The smoke behind you was home. You can cook, and you can run.', sword: "Grandfather's sword", damage: 0.85, health: 95, stamina: 115, pack: { bread: 3, flask: 2, blackberry: 4, tinderbox: 1 }, knows: { blackberry: ['mending'] }, cook: 1.4 },
};

export const potionId = (effects) => `potion:${[...effects].sort().join('+')}`;
export function itemName(id) {
  if (id.startsWith('potion:')) return `Potion of ${id.slice(7).split('+').map((e) => EFFECTS[e].name).join(' & ')}`;
  return ITEMS[id]?.name ?? id;
}

export function newPlayer(origin = 'wanderer') {
  const o = ORIGINS[origin];
  return { origin, maxHealth: o.health, maxStamina: o.stamina, health: o.health, stamina: o.stamina, satiety: 85, bag: {}, hasPack: false, effects: {}, known: structuredClone(o.knows), log: [] };
}

export const count = (p, id) => p.bag[id] ?? 0;
export function give(p, id, n = 1) { p.bag[id] = count(p, id) + n; return p; }
export function take(p, id, n = 1) { if (count(p, id) < n) return false; p.bag[id] -= n; if (!p.bag[id]) delete p.bag[id]; return true; }
export function takePack(p) { if (p.hasPack) return false; p.hasPack = true; for (const [k, n] of Object.entries(ORIGINS[p.origin].pack)) give(p, k, n); return true; }
const learn = (p, herb, effect) => { const k = (p.known[herb] ??= []); if (!k.includes(effect)) { k.push(effect); return true; } return false; };

export function addEffect(p, e, scale = 1) { p.effects[e] = Math.max(p.effects[e] ?? 0, EFFECTS[e].time * scale); }

/** Eat or drink something. Returns a sentence for the player. */
export function consume(p, id, roll = Math.random()) {
  if (!take(p, id)) return null;
  if (id.startsWith('potion:')) { const ef = id.slice(7).split('+'); for (const e of ef) addEffect(p, e); return `You drink. ${ef.map((e) => EFFECTS[e].blurb).join(' ')}`; }
  if (id === 'murk') { return 'It tastes of pond and regret.'; }
  const it = ITEMS[id];
  p.satiety = Math.min(100, p.satiety + (it.food ?? 0));
  if (it.herb) {
    const first = it.herb[0], fresh = learn(p, id, first);
    if (first === 'sickness' || it.herb.includes('sickness') && roll < 0.3) { addEffect(p, 'sickness', 0.5); return `Bitter. Your stomach lurches.${fresh ? ` (${it.name}: ${EFFECTS[first].name})` : ''}`; }
    if (first === 'mending') p.health = Math.min(p.maxHealth, p.health + 6);
    return fresh ? `You chew the ${it.name.toLowerCase()}. Something in it: ${EFFECTS[first].name.toLowerCase()}.` : `You chew the ${it.name.toLowerCase()}.`;
  }
  if (it.raw && roll < 0.45) { addEffect(p, 'sickness', 0.7); return 'Raw meat. Your gut turns against you.'; }
  return `You eat the ${it.name.toLowerCase()}.`;
}

/** Cook one raw thing over a fire. */
export function cook(p, id) {
  const it = ITEMS[id]; if (!it?.cooks || !take(p, id)) return null;
  give(p, it.cooks); return `The ${it.name.toLowerCase().replace('raw ', '')} browns and spits. ${ITEMS[it.cooks].name}.`;
}

/**
 * Brew 2–3 different herbs into a flask. The potion carries every effect at least two of them share.
 * Brewing teaches you which of each herb's properties took part. Nothing shared: murk, and the herbs are spent.
 */
export function brew(p, herbs) {
  const set = [...new Set(herbs)];
  if (set.length < 2 || set.length > 3 || !set.every((h) => ITEMS[h]?.herb && count(p, h) > 0)) return { ok: false, text: 'Choose two or three different herbs you carry.' };
  if (!take(p, 'flask')) return { ok: false, text: 'You need an empty flask.' };
  for (const h of set) take(p, h);
  const tally = {}; for (const h of set) for (const e of ITEMS[h].herb) tally[e] = (tally[e] ?? 0) + 1;
  const effects = Object.keys(tally).filter((e) => tally[e] >= 2);
  if (!effects.length) { give(p, 'murk'); return { ok: true, id: 'murk', text: 'The herbs sulk in the water. Murk.' }; }
  const learned = [];
  for (const h of set) for (const e of ITEMS[h].herb) if (effects.includes(e) && learn(p, h, e)) learned.push(`${ITEMS[h].name}: ${EFFECTS[e].name}`);
  const id = potionId(effects); give(p, id);
  return { ok: true, id, learned, text: `${itemName(id)}.${learned.length ? ` You learn: ${learned.join('; ')}.` : ''}` };
}

/** Advance the body: hunger, stamina, timed effects. `exertion` is 0 at rest, 1 sprinting. */
export function tick(p, dt, { exertion = 0 } = {}) {
  p.satiety = Math.max(0, p.satiety - dt / 22);
  const hungry = p.satiety < 20, sick = (p.effects.sickness ?? 0) > 0;
  const drain = exertion * 16 * (p.effects.vigor ? 0.15 : 1), regen = exertion > 0.2 ? 0 : 12 * (hungry ? 0.4 : 1) * (sick ? 0.5 : 1);
  p.stamina = Math.min(p.maxStamina, Math.max(0, p.stamina + (regen - drain) * dt));
  if (p.effects.mending) p.health = Math.min(p.maxHealth, p.health + 4 * dt);
  if (sick) p.health = Math.max(1, p.health - 0.6 * dt);
  if (p.satiety <= 0) p.health = Math.max(1, p.health - 0.25 * dt);
  for (const e of Object.keys(p.effects)) if ((p.effects[e] -= dt) <= 0) delete p.effects[e];
  return p;
}

/** Movement multipliers the body allows right now. */
export function moveScale(p) {
  return { speed: (p.effects.haste ? 1.5 : 1) * (p.effects.sickness ? 0.75 : 1), jump: p.effects.leaping ? 2 : 1, canSprint: p.stamina > 4 };
}

/** What a carcass yields when you dress it. */
export const CARCASS = { deer: { venison: 2, hide: 1 }, hare: { hare: 1, pelt: 1 }, wolf: { wolfpelt: 1 } };

/** Part contract: attach(object, { origin }) → { player, update(dt, { exertion }), dispose() }. */
export function attach(object, { origin = 'wanderer' } = {}) { const player = newPlayer(origin); return { player, update(dt, o) { tick(player, dt, o); }, dispose() {} }; }

/** How long a picked plant takes to grow back, in milliseconds of real time (it keeps growing while you are away). */
export const REGROW = { yarrow: 6, thistle: 8, clover: 5, meadowsweet: 10, mushroom: 12, keys: 15, blackberry: 20, deadwood: 25, marigold: 10, resin: 18, bilberry: 14 };
for (const k in REGROW) REGROW[k] *= 60000;
/** A fire you strike yourself: three deadwood and a flint. Burns this long, dying down over the last fifth. */
export const FIRE = { wood: 3, burn: 10 * 60000 };
export function strikeFire(p) {
  if (!count(p, 'tinderbox')) return { ok: false, text: 'You have nothing to strike a spark with.' };
  if (count(p, 'deadwood') + count(p, 'log') < FIRE.wood) return { ok: false, text: `You need ${FIRE.wood} wood: deadwood from under the trees, or logs you cut.` };
  const dry = Math.min(FIRE.wood, count(p, 'deadwood')); take(p, 'deadwood', dry); if (dry < FIRE.wood) take(p, 'log', FIRE.wood - dry);
  return { ok: true, text: dry === FIRE.wood ? 'Sparks catch the tinder. The deadwood takes.' : 'Sparks catch. The green wood hisses, then takes.' };
}
export const fireStrength = (litAt, now) => { const age = now - litAt; return age >= FIRE.burn ? 0 : Math.min(1, (FIRE.burn - age) / (FIRE.burn * 0.2)); };

/** Wounds. Returns true when this blow drops you. */
export function wound(p, dmg) { p.health = Math.max(0, p.health - dmg); return p.health <= 0; }
/** Waking after you fell: weak, and whatever smelled of meat is gone. Returns what was lost. */
export function fall(p) {
  const lost = Object.keys(p.bag).filter((k) => ['venison', 'roast_venison', 'hare', 'roast_hare'].includes(k));
  for (const k of lost) delete p.bag[k];
  p.health = Math.round(p.maxHealth * 0.6); p.stamina = p.maxStamina * 0.5; p.effects = {}; return lost;
}
/** Hours (0–24) as a name for the time of day. */
export function dayPart(h) { return h < 5 ? 'night' : h < 7 ? 'dawn' : h < 11 ? 'morning' : h < 14 ? 'midday' : h < 17.5 ? 'afternoon' : h < 19.5 ? 'dusk' : 'night'; }

/* ---------------- The hamlet trader ----------------
 * A purse and a stock that refill slowly with game time, and prices that sag as you sell her more of one thing.
 * Scarcity both ways: she can run out of silver, and she can run out of bread. */
export const PRICES = { pelt: 5, hide: 8, wolfpelt: 16, venison: 3, roast_venison: 5, hare: 2, roast_hare: 4, yarrow: 1, thistle: 1, clover: 1, meadowsweet: 1, mushroom: 1, keys: 1, blackberry: 1, deadwood: 1, log: 2, marigold: 2, resin: 3, bilberry: 1, murk: 0 };
export const WARES = { bread: 3, flask: 4 };
export const newMarket = () => ({ purse: 40, stock: { bread: 6, flask: 4 }, glut: {} });
export function offer(m, id) { // what she pays for one
  const base = id.startsWith('potion:') ? 9 * id.slice(7).split('+').length : PRICES[id];
  return base ? Math.max(1, Math.round(base * 0.82 ** (m.glut[id] ?? 0))) : 0;
}
export const ask = (m, id) => WARES[id] ?? 0; // what she charges
export function sellTo(m, p, id) {
  const price = offer(m, id);
  if (!price) return { ok: false, text: 'She shakes her head. No use to her.' };
  if (m.purse < price) return { ok: false, text: 'She has no silver left today.' };
  if (!take(p, id)) return { ok: false, text: 'You have none.' };
  m.purse -= price; m.glut[id] = (m.glut[id] ?? 0) + 1; give(p, 'silver', price);
  return { ok: true, price, text: `${itemName(id)}: ${price} silver.` };
}
export function buyFrom(m, p, id) {
  const price = ask(m, id);
  if (!price || !(m.stock[id] > 0)) return { ok: false, text: 'Sold out.' };
  if (!take(p, 'silver', price)) return { ok: false, text: `That's ${price} silver.` };
  m.stock[id]--; m.purse += price; give(p, id);
  return { ok: true, price, text: `${ITEMS[id].name} for ${price} silver.` };
}
/** Game hours pass: silver trickles in from elsewhere, stock is baked and bought, gluts ease. */
export function tickMarket(m, hours) {
  m.purse = Math.min(60, m.purse + hours * 3);
  m.stock.bread = Math.min(8, m.stock.bread + hours / 2); m.stock.flask = Math.min(5, m.stock.flask + hours / 4);
  for (const k of Object.keys(m.glut)) if ((m.glut[k] -= hours / 2) <= 0) delete m.glut[k];
  m.work ??= { left: WORK.perDay }; m.work.left = Math.min(WORK.perDay, m.work.left + hours * WORK.perDay / 24);
  return m;
}

/* ---------------- Work ----------------
 * Osric pays for split logs, but only needs so many armfuls a day. Labour earns coin; demand caps it. */
export const WORK = { seconds: 12, pay: 3, perDay: 5 };
export function work(m, p) {
  m.work ??= { left: WORK.perDay };
  if (m.work.left < 1) return { ok: false, text: '"That\'s plenty for today. Come back tomorrow."' };
  m.work.left -= 1; give(p, 'silver', WORK.pay); give(p, 'deadwood', 1);
  return { ok: true, text: `You stack an armful of split logs. Osric pays ${WORK.pay} silver and lets you keep a bundle of kindling.` };
}

/* ---------------- Signs ----------------
 * Magic is found, not chosen: the stone ring teaches Ember to whoever stands inside it at night. */
export const SIGNS = { ember: { name: 'Ember', blurb: 'A cone of fire from your open hand. Burns, and scatters beasts.', cost: 45, cooldown: 4, reach: 8, damage: 30 } };
export function learnSign(p, sign) { p.signs ??= []; if (p.signs.includes(sign)) return false; p.signs.push(sign); return true; }
export function cast(p, sign) {
  const s = SIGNS[sign]; if (!p.signs?.includes(sign)) return { ok: false, text: '' };
  if (p.stamina < s.cost) return { ok: false, text: 'You are too spent to shape the sign.' };
  p.stamina -= s.cost; return { ok: true, sign: s };
}

/* ---------------- Felling ----------------
 * Any standing tree gives a log a blow, four blows, then it needs half a minute before it yields again.
 * ponytail: per-tree rest, not felling; real felling (stumps, regrowth over days) when settlements need timber. */
export const CHOP = { blows: 4, rest: 30000 };
export function chop(cuts, id, now) {
  const c = cuts.get(id) ?? { blows: 0, until: 0 };
  if (now < c.until) return { ok: false, text: `The tree has given what it will for now. (${Math.ceil((c.until - now) / 1000)}s)` };
  if (c.until) { c.blows = 0; c.until = 0; }
  c.blows++; if (c.blows >= CHOP.blows) c.until = now + CHOP.rest; cuts.set(id, c);
  return { ok: true, items: { log: 1 }, text: c.blows >= CHOP.blows ? 'A last log comes away. Leave this one be a while.' : `You cut a log. (${c.blows}/${CHOP.blows})` };
}
