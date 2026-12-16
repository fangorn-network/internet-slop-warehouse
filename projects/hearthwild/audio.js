// SPDX-License-Identifier: CC0-1.0
// Synthesised outdoors: wind through grass with gusts, the fire, birds in the trees, footsteps on grass or dirt, a sword cut.
export function makeAudio() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)(), master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
  const noise = (() => { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } return b; })();
  const white = (() => { const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
  const loop = (buf) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };

  const wind = loop(noise), wf = ctx.createBiquadFilter(), wg = ctx.createGain(); wf.type = 'bandpass'; wf.Q.value = 0.6; wf.frequency.value = 500; wg.gain.value = 0.25;
  wind.connect(wf).connect(wg).connect(master);
  const rustle = loop(white), rf = ctx.createBiquadFilter(), rg = ctx.createGain(); rf.type = 'highpass'; rf.frequency.value = 3500; rg.gain.value = 0.02; rustle.connect(rf).connect(rg).connect(master);

  const fireG = ctx.createGain(); fireG.gain.value = 0; fireG.connect(master);
  const roar = loop(noise), ff = ctx.createBiquadFilter(); ff.type = 'lowpass'; ff.frequency.value = 300; roar.connect(ff).connect(fireG);
  const crackle = () => { const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(); s.buffer = white; f.type = 'bandpass'; f.frequency.value = 1500 + Math.random() * 3000; f.Q.value = 3; const t = ctx.currentTime; g.gain.setValueAtTime(0.5 + Math.random(), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.03 + Math.random() * 0.05); s.connect(f).connect(g).connect(fireG); s.start(t, Math.random()); s.stop(t + 0.1); };

  const bird = (pan) => { // a short warble: a few falling-rising whistles
    const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(); p.pan.value = pan; o.type = 'sine';
    const t = ctx.currentTime, base = 2600 + Math.random() * 1800, notes = 3 + ((Math.random() * 5) | 0);
    g.gain.setValueAtTime(0, t);
    for (let i = 0; i < notes; i++) { const s = t + i * 0.11; o.frequency.setValueAtTime(base * (1 + Math.random() * 0.3), s); o.frequency.exponentialRampToValueAtTime(base * (0.7 + Math.random() * 0.2), s + 0.08); g.gain.linearRampToValueAtTime(0.04, s + 0.01); g.gain.linearRampToValueAtTime(0, s + 0.09); }
    o.connect(g).connect(p).connect(master); o.start(t); o.stop(t + notes * 0.11 + 0.1);
  };
  const thump = (freq, q, gain, len) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = white; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; const t = ctx.currentTime; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.02); };

  let birdT = 2;
  return {
    ctx,
    resume() { if (ctx.state !== 'running') ctx.resume(); },
    /** gust 0..1 in step with the grass; fireDist metres; nearTrees 0..1. */
    update(dt, { gust = 0.5, fireDist = 99, nearTrees = 0.5 } = {}) {
      const t = ctx.currentTime;
      wg.gain.setTargetAtTime(0.12 + gust * 0.35, t, 0.3); wf.frequency.setTargetAtTime(350 + gust * 500, t, 0.3); rg.gain.setTargetAtTime(0.008 + gust * 0.03, t, 0.3);
      const fv = Math.max(0, 1 - fireDist / 14) ** 2; fireG.gain.setTargetAtTime(fv * 0.5, t, 0.2);
      if (fv > 0.01 && Math.random() < dt * 9) crackle();
      if ((birdT -= dt) < 0) { birdT = 1.5 + Math.random() * 6 * (1.2 - nearTrees); bird(Math.random() * 2 - 1); }
    },
    step(onDirt, crouch) { thump(onDirt ? 900 : 2400, onDirt ? 1.2 : 0.7, (onDirt ? 0.35 : 0.22) * (crouch ? 0.4 : 1), onDirt ? 0.08 : 0.12); },
    swish() { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = white; f.type = 'bandpass'; f.Q.value = 2; const t = ctx.currentTime; f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(3200, t + 0.18); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.3); },
    hit() { thump(320, 1, 0.9, 0.15); },
    howl(pan = 0, far = 1) { const o = ctx.createOscillator(), v = ctx.createOscillator(), vg = ctx.createGain(), g = ctx.createGain(), p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(); p.pan.value = pan; f.type = 'lowpass'; f.frequency.value = 1800 * far + 300;
      const t = ctx.currentTime, base = 330 + Math.random() * 60; o.type = 'sawtooth'; o.frequency.setValueAtTime(base, t); o.frequency.linearRampToValueAtTime(base * 1.9, t + 0.7); o.frequency.setValueAtTime(base * 1.9, t + 2.2); o.frequency.linearRampToValueAtTime(base * 1.3, t + 3.2);
      v.frequency.value = 5.5; vg.gain.value = 9; v.connect(vg).connect(o.frequency);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09 * far, t + 0.5); g.gain.setValueAtTime(0.09 * far, t + 2.4); g.gain.linearRampToValueAtTime(0, t + 3.3);
      o.connect(f).connect(g).connect(p).connect(master); o.start(t); v.start(t); o.stop(t + 3.4); v.stop(t + 3.4); },
    growl() { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = 160; f.Q.value = 4; lfo.frequency.value = 22; lg.gain.value = 0.25; const t = ctx.currentTime;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.6, t + 0.15); g.gain.linearRampToValueAtTime(0, t + 0.9); lfo.connect(lg).connect(g.gain); s.connect(f).connect(g).connect(master); s.start(t, Math.random()); lfo.start(t); s.stop(t + 1); lfo.stop(t + 1); },
    hurt() { thump(180, 0.8, 1.2, 0.25); },
    pick() { thump(4000, 1.5, 0.15, 0.06); setTimeout(() => thump(3000, 1.5, 0.12, 0.05), 60); },
  };
}
