// SPDX-License-Identifier: CC0-1.0
// Hearthwild over p2p-room. The world is rebuilt from the seed on every peer; only changes travel.
// Host: owns herbs and animals, answers requests. Everyone: owns their own body.
import { connect, attach as poseLoop, every, q } from '../../parts/p2p-room.js';
import * as transport from '../../parts/vendor/trystero-0.27.0.js';

const APP = 'hearthwild.v1';
const STATES = ['graze', 'walk', 'alert', 'flee', 'dead', 'gone', 'prowl', 'hunt', 'home'];
const okId = (s) => typeof s === 'string' && s.length < 40;

export async function open({ hostSeed, code }) {
  const room = await connect(transport, { app: APP, host: hostSeed != null, code, maxUsers: 6 });
  const seedCh = room.channel('seed', { from: 'host', validate: (d) => Number.isInteger(d?.seed) });
  const herbCh = room.channel('herbs', { from: 'host', validate: (d) => Array.isArray(d?.gone) && d.gone.every(okId) });
  const beastCh = room.channel('beasts', { from: 'host', limitHz: 20, validate: (d) => Array.isArray(d) });
  const askCh = room.channel('ask', { limitHz: 15, validate: (d) => (['pick', 'hit', 'dress', 'sell', 'buy', 'work', 'chop'].includes(d?.t) && okId(d.id)) || (['fire', 'ember'].includes(d?.t) && Number.isFinite(d.x) && Number.isFinite(d.z) && (d.t !== 'ember' || Number.isFinite(d.yaw))) });
  const fireCh = room.channel('fires', { from: 'host', validate: (d) => Array.isArray(d) && d.every((f) => okId(f?.id) && Number.isFinite(f.x) && Number.isFinite(f.z) && Number.isFinite(f.age)) });
  const giveCh = room.channel('give', { from: 'host', validate: (d) => d && typeof d.items === 'object' });
  const marketCh = room.channel('market', { from: 'host', validate: (d) => Number.isFinite(d?.purse) && typeof d.stock === 'object' && typeof d.glut === 'object' });
  const clockCh = room.channel('clock', { from: 'host', validate: (d) => Number.isFinite(d?.h) && d.h >= 0 && d.h < 24 });
  const harmCh = room.channel('harm', { from: 'host', validate: (d) => Number.isFinite(d?.dmg) && d.dmg > 0 && d.dmg < 40 });
  const seed = hostSeed != null ? Promise.resolve(hostSeed) : new Promise((res) => seedCh.on((d) => res(d.seed)));
  return {
    room, seed, isHost: room.isHost, id: room.id,
    /** Wire the game in once the world exists. g: { herbs, animals, onAsk(peer, req) → {items,text}?, onPose, onLeave } */
    start(g) {
      const others = new Map();
      if (room.isHost) {
        const welcome = (peer) => { seedCh.send({ seed: hostSeed }, peer); herbCh.send({ gone: [...g.herbs.gone.keys()] }, peer); fireCh.send(g.fires(), peer); clockCh.send({ h: g.hours() }, peer); marketCh.send(g.market(), peer); };
        room.onJoin(welcome); for (const p of room.peers) welcome(p);
        askCh.on((d, peer) => { const r = g.onAsk(peer, d); if (r?.items) giveCh.send(r, peer); });
      } else {
        herbCh.on((d) => { const now = new Set(d.gone); for (const id of [...g.herbs.gone.keys()]) if (!now.has(id)) g.herbs.restore(id); for (const id of d.gone) g.herbs.remove(id); });
        fireCh.on((d) => g.onFires(d));
        clockCh.on((d) => g.onClock(d.h));
        marketCh.on((d) => g.onMarket(d));
        harmCh.on((d) => g.onHarm(d.dmg));
        beastCh.on((d) => { for (const row of d) { const a = g.animals[row[0]]; if (!a) continue; [, a.x, a.z, a.yaw] = row; a.state = STATES[row[4]] ?? 'graze'; a.speed = row[5]; a.dressed = !!row[6]; } });
        giveCh.on((d) => g.onGive(d));
      }
      const poses = poseLoop(room, { mine: g.mine, onPose: (d, id) => others.set(id, d), validate: (d) => Array.isArray(d) && d.length >= 5 && d.slice(0, 4).every(Number.isFinite) });
      room.onLeave((id) => { others.delete(id); g.onLeave?.(id); });
      const beat = every(8), tock = every(1 / 3);
      return {
        others,
        ask: (req) => askCh.send(req, room.hostId),
        herbsChanged: () => room.isHost && herbCh.send({ gone: [...g.herbs.gone.keys()] }),
        firesChanged: () => room.isHost && fireCh.send(g.fires()),
        harm: (peer, dmg) => harmCh.send({ dmg }, peer),
        marketChanged: () => room.isHost && marketCh.send(g.market()),
        clockChanged: () => room.isHost && clockCh.send({ h: g.hours() }),
        update(dt) {
          poses.update(dt);
          if (room.isHost && tock(dt)) clockCh.send({ h: g.hours() });
          if (room.isHost && beat(dt)) beastCh.send(g.animals.map((a, i) => [i, q(a.x), q(a.z), q(a.yaw), STATES.indexOf(a.state), q(a.speed, 1), a.dressed ? 1 : 0]));
        },
      };
    },
    leave: () => room.leave(),
  };
}
