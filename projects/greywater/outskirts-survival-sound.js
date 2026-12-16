import { rng } from '../../parts/worldgen.js';

const foleyArchive=new URL('../mairas-dream/assets/foley.json',import.meta.url);
const lobbyTrack=new URL('./assets/heartland-lobby.ogg',import.meta.url);
const dogClips={
  bark:new URL('./assets/dog-bark.ogg',import.meta.url),
  bay:new URL('./assets/dog-trail-bay.ogg',import.meta.url),
  whine:new URL('./assets/dog-whine.ogg',import.meta.url),
  warning:new URL('./assets/dog-warning.ogg',import.meta.url),
  charge:new URL('./assets/dog-charge.ogg',import.meta.url),
  snap:new URL('./assets/dog-snap.ogg',import.meta.url),
};
const radioClips={
  dispatch:new URL('./assets/base-four-call.ogg',import.meta.url),
  recorded:new URL('./assets/base-four-message.ogg',import.meta.url),
};

export function survivalSound(seed) {
  let audio, nextTick=0, nextStep=0, nextCrack=0, foot=0, marchFoot=0, trailCall=0, transmission, pendingCall, lobby;
  const samples=new Map();
  const random=rng(seed^24897);
  function start() {
    if (!globalThis.AudioContext) return;
    if (audio) {
      void audio.context.resume().catch(()=>{});
      return;
    }
    const context=new AudioContext();
    const buffer=context.createBuffer(1,context.sampleRate*3,context.sampleRate);
    const data=buffer.getChannelData(0);
    let brown=0;
    for (let i=0;i<data.length;i++) {
      brown=(brown+(random()*2-1)*.021)/1.021;
      data[i]=brown*4.9;
    }
    const source=context.createBufferSource(), filter=context.createBiquadFilter(), wind=context.createGain();
    source.buffer=buffer;
    source.loop=true;
    filter.type='lowpass';
    filter.frequency.value=420;
    wind.gain.value=0;
    source.connect(filter).connect(wind).connect(context.destination);
    const fireBed=context.createGain(), fireTone=context.createBiquadFilter();
    fireBed.gain.value=0;
    fireTone.type='bandpass';
    fireTone.frequency.value=290;
    fireTone.Q.value=.62;
    source.connect(fireTone).connect(fireBed).connect(context.destination);
    source.start();
    const drone=context.createGain();
    drone.gain.value=0;
    drone.connect(context.destination);
    for (const frequency of [53,58.3,112]) {
      const tone=context.createOscillator();
      tone.type='triangle';
      tone.frequency.value=frequency;
      tone.connect(drone);
      tone.start();
    }
    const water=context.createGain(), hiss=context.createBiquadFilter();
    hiss.type='bandpass';
    hiss.frequency.value=1700;
    hiss.Q.value=.55;
    water.gain.value=0;
    source.connect(hiss).connect(water).connect(context.destination);
    const radio=context.createGain(), receiver=context.createBiquadFilter();
    const interference=context.createBufferSource(), staticBuffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate);
    const waveform=staticBuffer.getChannelData(0);
    let impulse=0;
    for (let i=0;i<waveform.length;i++) {
      if (random()<.00012) impulse=.66+random()*.45;
      waveform[i]=(random()*2-1)*(.40+impulse);
      impulse*=.976;
    }
    interference.buffer=staticBuffer;
    interference.loop=true;
    receiver.type='highpass';receiver.frequency.value=1600;
    const radioSpeaker=context.createBiquadFilter();
    radioSpeaker.type='lowpass';radioSpeaker.frequency.value=6400;
    radio.gain.value=0;
    interference.connect(receiver).connect(radioSpeaker).connect(radio).connect(context.destination);
    interference.start();
    const motor=context.createOscillator(), motorTone=context.createBiquadFilter(), engineLevel=context.createGain();
    motor.setPeriodicWave(context.createPeriodicWave([0,1,.41,.32,.13,.12,.085,.041],[0,0,.12,.06,0,0,.06,.04]));
    motor.frequency.value=31;
    motorTone.type='lowpass'; motorTone.frequency.value=205;
    engineLevel.gain.value=0;
    motor.connect(motorTone).connect(engineLevel).connect(context.destination);
    motor.start();
    const tireTone=context.createBiquadFilter(), tireLevel=context.createGain();
    tireTone.type='bandpass'; tireTone.frequency.value=430; tireTone.Q.value=.82;
    tireLevel.gain.value=0;
    interference.connect(tireTone).connect(tireLevel).connect(context.destination);
    audio={context,buffer,filter,wind,fireBed,fireTone,drone,water,hiss,radio,motor,motorTone,engineLevel,tireTone,tireLevel};
    void context.resume().catch(()=>{});
    void Promise.allSettled(Object.entries({...dogClips,...radioClips}).map(async ([kind,url])=>{
      const response=await fetch(url);
      if (response.ok) {
        samples.set(kind,await context.decodeAudioData(await response.arrayBuffer()));
        if (pendingCall?.kind===kind) playBroadcast();
      }
    }));
    void fetch(foleyArchive).then(response=>response.json()).then(({clips})=>
      Promise.allSettled(Object.entries(clips).map(async ([id,url])=>{
        const bytes=await fetch(url).then(response=>response.arrayBuffer());
        samples.set(id,await context.decodeAudioData(bytes));
      })),
    ).catch(()=>{});
  }

  function sample(name,time,amount) {
    const clip=samples.get(name);
    if (!clip) return false;
    const {context}=audio, source=context.createBufferSource(), level=context.createGain();
    source.buffer=clip;
    source.playbackRate.value=.91+random()*.18;
    level.gain.value=amount;
    source.connect(level).connect(context.destination);
    source.start(time);
    return true;
  }

  function step(time,wet) {
    if (!wet && sample(`footstep_concrete_00${foot++%3}`,time,.27)) return;
    const {context,buffer}=audio, sound=context.createBufferSource(), filter=context.createBiquadFilter(), tap=context.createGain();
    sound.buffer=buffer;
    filter.type='bandpass';
    filter.frequency.value=wet?845:275;
    tap.gain.setValueAtTime(wet?.105:.078,time);
    tap.gain.exponentialRampToValueAtTime(.001,time+.13);
    sound.connect(filter).connect(tap).connect(context.destination);
    sound.start(time,(time*.37)%2,.16);
  }

  function processionStep(source,listener,yaw,weight) {
    if (audio?.context.state!=='running') return;
    const dx=source.x-listener.x,dy=source.y-listener.y-1.5,dz=source.z-listener.z;
    const distance=Math.max(1,Math.hypot(dx,dy,dz));
    if (distance>=58) return;
    const {context,buffer}=audio, now=context.currentTime;
    const clip=samples.get(`footstep_concrete_00${marchFoot++%3}`);
    const strike=context.createBufferSource(), level=context.createGain();
    const air=context.createBiquadFilter(), panner=context.createStereoPanner();
    strike.buffer=clip??buffer;
    strike.playbackRate.value=.78+random()*.24;
    air.type='lowpass';
    air.frequency.value=Math.max(430,4900/(1+distance*.11))*(dy>2?.70:1);
    panner.pan.value=(dx*Math.cos(yaw)-dz*Math.sin(yaw))/distance*.86;
    const falloff=weight*(1-distance/58)**1.40;
    const gain=falloff*(clip?.49:.26);
    level.gain.setValueAtTime(gain,now);
    strike.connect(air).connect(level).connect(panner).connect(context.destination);
    if (clip) strike.start(now);
    else {
      level.gain.exponentialRampToValueAtTime(.0001,now+.14);
      strike.start(now,random()*2,.15);
    }
    const heel=context.createOscillator(), impact=context.createGain();
    heel.frequency.setValueAtTime(84+random()*16,now);
    heel.frequency.exponentialRampToValueAtTime(47,now+.10);
    impact.gain.setValueAtTime(.0001,now);
    impact.gain.linearRampToValueAtTime(Math.max(.0001,.13*falloff),now+.012);
    impact.gain.exponentialRampToValueAtTime(.0001,now+.13);
    heel.connect(impact).connect(panner);
    heel.start(now);
    heel.stop(now+.135);
  }

  function tick(time) {
    const {context}=audio, oscillator=context.createOscillator(), volume=context.createGain();
    oscillator.type='triangle';
    oscillator.frequency.setValueAtTime(1190,time);
    oscillator.frequency.exponentialRampToValueAtTime(790,time+.025);
    volume.gain.setValueAtTime(.034,time);
    volume.gain.exponentialRampToValueAtTime(.001,time+.033);
    oscillator.connect(volume).connect(context.destination);
    oscillator.start(time);
    oscillator.stop(time+.036);
  }

  function glass() {
    if (!audio || audio.context.state!=='running') return;
    const {context,buffer}=audio, t=context.currentTime;
    sample('impactGlass_light_000',t,.58);
    const noise=context.createBufferSource(), filter=context.createBiquadFilter(), gain=context.createGain();
    noise.buffer=buffer;
    filter.type='highpass';
    filter.frequency.value=1900;
    gain.gain.setValueAtTime(.71,t);
    gain.gain.exponentialRampToValueAtTime(.001,t+.12);
    noise.connect(filter).connect(gain).connect(context.destination);
    noise.start(t,(t*.37)%2,.14);
    for (const [offset,freq] of [[0,2830],[.028,3430],[.046,2160]]) {
      const ring=context.createOscillator(), level=context.createGain(), onset=t+offset;
      ring.frequency.value=freq;
      level.gain.setValueAtTime(.024,onset);
      level.gain.exponentialRampToValueAtTime(.001,onset+.049);
      ring.connect(level).connect(context.destination);
      ring.start(onset);
      ring.stop(onset+.052);
    }
  }

  function crack(time,amount,pitch=2300,duration=.07) {
    const {context,buffer}=audio, source=context.createBufferSource(), filter=context.createBiquadFilter(), gain=context.createGain();
    source.buffer=buffer;
    filter.type='bandpass';
    filter.frequency.value=pitch;
    gain.gain.setValueAtTime(amount,time);
    gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
    source.connect(filter).connect(gain).connect(context.destination);
    source.start(time,random()*2,duration);
  }

  function cue(kind) {
    if (!audio || audio.context.state!=='running') return;
    const time=audio.context.currentTime;
    if (kind==='stash') {
      if (!sample('impactMetal_light_000',time,.27)) crack(time,.07,670,.12);
    } else if (kind==='eat') {
      for (const dt of [0,.12,.29]) crack(time+dt,.14,580+random()*520,.12);
    } else {
      for (const dt of [0,.05,.15,.22]) crack(time+dt,.21,1900+random()*2000,.16);
    }
  }

  function bark(source,listener,yaw,event='trail',obstructed=false) {
    if (audio?.context.state!=='running') return false;
    const dx=source.x-listener.x,dz=source.z-listener.z;
    const distance=Math.max(1,Math.hypot(dx,dz));
    const kind=event==='trail' ? (trailCall%2===0?'bark':distance>11?'bay':'whine') : event;
    const clip=samples.get(kind)??(event==='trail'?samples.get('bark'):null);
    if (!clip) return false;
    if (event==='trail') trailCall++;
    const {context}=audio, sound=context.createBufferSource(), gain=context.createGain();
    const direction=context.createStereoPanner(), air=context.createBiquadFilter();
    air.type='lowpass';
    air.frequency.value=Math.max(740,6300/(1+distance*.12))*(obstructed?.65:1);
    direction.pan.value=(dx*Math.cos(yaw)-dz*Math.sin(yaw))/distance*.91;
    sound.buffer=clip;
    sound.playbackRate.value=.97+random()*.06;
    const level={whine:.32,warning:.53,charge:.65,snap:.65}[kind]??.77;
    gain.gain.value=level/(1+distance*.09);
    sound.connect(air).connect(direction).connect(gain).connect(context.destination);
    sound.start();
    return true;
  }
  const weaponFoley={
    rod:{handle:[[0,.12,1060,.075],[.043,.08,530,.08]],swing:[[.021,.12,380,.17],[.083,.10,1400,.10]],hit:[[0,.29,410,.11],[.024,.12,980,.08]]},
    bat:{handle:[[0,.10,290,.069],[.038,.07,480,.069]],swing:[[.032,.17,275,.21]],hit:[[0,.32,150,.15],[.016,.11,435,.07]]},
    plank:{handle:[[0,.13,410,.093],[.053,.075,310,.10]],swing:[[.019,.11,480,.22],[.073,.04,850,.09]],hit:[[0,.26,230,.12],[.030,.13,640,.063]]},
  };
  function weapon(kind,event) {
    if (audio?.context.state!=='running') return;
    const strokes=weaponFoley[kind]?.[event];
    if (!strokes) return;
    const {currentTime}=audio.context;
    for (const [delay,volume,pitch,duration] of strokes) crack(currentTime+delay,volume,pitch*(.94+random()*.12),duration);
  }
  function hit(source,listener,yaw,kind) {
    if (audio?.context.state!=='running') return;
    sample('impactSoft_medium_000',audio.context.currentTime,.43);
    weapon(kind,'hit');
    bark(source,listener,yaw,'whine');
  }

  function crow(source,listener,yaw) {
    if (audio?.context.state!=='running') return false;
    const dx=source.x-listener.x,dz=source.z-listener.z;
    const range=Math.max(1,Math.hypot(dx,dz));
    if (range>50) return false;
    const {context,buffer}=audio, now=context.currentTime;
    const stereo=context.createStereoPanner();
    stereo.pan.value=(dx*Math.cos(yaw)-dz*Math.sin(yaw))/range*.88;
    stereo.connect(context.destination);
    for (const [i,delay] of [0,.32,.69].entries()) {
      const time=now+delay,len=.20+i*.018;
      const buzz=context.createOscillator(), grain=context.createBufferSource(), noise=context.createGain();
      const bark=context.createBiquadFilter(), gain=context.createGain();
      buzz.type='sawtooth';
      buzz.frequency.setValueAtTime(398-i*22,time);
      buzz.frequency.exponentialRampToValueAtTime(226-i*11,time+len);
      grain.buffer=buffer;
      noise.gain.value=.45;
      grain.connect(noise).connect(bark);
      bark.type='bandpass';
      bark.frequency.setValueAtTime(1570-i*85,time);
      bark.frequency.exponentialRampToValueAtTime(960,time+len);
      bark.Q.value=1.6;
      gain.gain.setValueAtTime(.0001,time);
      gain.gain.exponentialRampToValueAtTime(.28/(1+range*.095),time+.029);
      gain.gain.exponentialRampToValueAtTime(.0001,time+len);
      buzz.connect(bark).connect(gain).connect(stereo);
      buzz.start(time);
      grain.start(time,i*.48,len);
      buzz.stop(time+len);
      buzz.onended=()=>{if(i===2) stereo.disconnect();};
    }
    return true;
  }

  function radio(strength,enabled) {
    if (audio?.context.state!=='running') return;
    audio.radio.gain.setTargetAtTime(enabled?.29*(1-strength)**2.2:0,audio.context.currentTime,.045);
    if (!enabled || strength<.28) {
      pendingCall=null;
      transmission?.stop();
      transmission=null;
    }
  }

  function broadcast(kind,finished) {
    if (transmission) {
      transmission.stop();
      transmission=null;
    }
    pendingCall={kind,finished};
    void audio?.context.resume().then(playBroadcast).catch(()=>{});
  }

  function playBroadcast() {
    if (audio?.context.state!=='running' || transmission || !pendingCall) return;
    const {kind,finished}=pendingCall;
    const clip=samples.get(kind);
    if (!clip) return;
    const {context}=audio, voice=context.createBufferSource(), volume=context.createGain();
    transmission=voice;
    pendingCall=null;
    voice.buffer=clip;
    volume.gain.value=.69;
    voice.connect(volume).connect(context.destination);
    voice.onended=()=>{
      if (transmission!==voice) return;
      transmission=null;
      finished?.();
    };
    voice.start();
  }

  function innMusic(level,pan=0) {
    if (audio?.context.state!=='running') return;
    if (!lobby && level>.015) {
      const {context}=audio, gain=context.createGain(), stereo=context.createStereoPanner(), filter=context.createBiquadFilter();
      gain.gain.value=0;
      filter.type='lowpass'; filter.frequency.value=2400;
      filter.connect(stereo).connect(gain).connect(context.destination);
      lobby={gain,stereo,filter};
      void fetch(lobbyTrack).then(response=>response.ok?response.arrayBuffer():Promise.reject(response.status))
        .then(bytes=>context.decodeAudioData(bytes)).then(buffer=>{
          const source=context.createBufferSource();
          source.buffer=buffer;source.loop=true;
          source.connect(filter);source.start();
        }).catch(()=>{});
    }
    if (!lobby) return;
    const now=audio.context.currentTime;
    lobby.gain.gain.setTargetAtTime(level*.30,now,.34);
    lobby.stereo.pan.setTargetAtTime(pan,now,.26);
    lobby.filter.frequency.setTargetAtTime(960+level*2900,now,.34);
  }

  function wagon(seated,fueled,speed=0,throttle=0) {
    if (audio?.context.state!=='running') return;
    const {context,motor,motorTone,engineLevel,tireTone,tireLevel}=audio, now=context.currentTime;
    const pace=Math.abs(speed), load=Math.abs(throttle);
    motor.frequency.setTargetAtTime(32+pace*3.4+load*12+Math.sin(now*23)*1.1,now,.13);
    motorTone.frequency.setTargetAtTime(105+pace*17+load*122,now,.16);
    engineLevel.gain.setTargetAtTime(seated&&fueled?.055+load*.044+pace*.002:0,now,.15);
    tireTone.frequency.setTargetAtTime(280+pace*72,now,.18);
    tireLevel.gain.setTargetAtTime(seated?Math.min(.15,pace*.010):0,now,.18);
  }

  function wagonCue(kind) {
    if (audio?.context.state!=='running') return;
    const {context}=audio, now=context.currentTime;
    if (kind==='door') {
      sample('impactSoft_medium_000',now,.60);
      crack(now,.20,230,.14);
      crack(now+.023,.085,820,.065);
    } else {
      const start=kind==='start';
      for (const [i,delay] of [0,.09,.17,.28].entries()) {
        crack(now+delay,(start?.075:.11)*(1-i*.13),start?360+i*100:510-i*86,.10);
      }
    }
  }

  function update({indoors,wet,moving,dose,menu,run,fire,staticField,rain=false,water=0,blaze=0}) {
    if (!audio || audio.context.state!=='running') return;
    const now=audio.context.currentTime;
    const wind=menu?.011:indoors?.012:.088+.032*Math.sin(now*.43);
    audio.wind.gain.setTargetAtTime(wind,now,.36);
    audio.filter.frequency.setTargetAtTime(indoors?179:390+66*Math.sin(now*.77),now,.27);
    audio.fireBed.gain.setTargetAtTime(menu?0:blaze*(indoors?.12:.58)*(.91+.08*Math.sin(now*6.8)),now,.18);
    audio.fireTone.frequency.setTargetAtTime(170+blaze*210+31*Math.sin(now*2.9),now,.22);
    audio.water.gain.setTargetAtTime(menu?0:water*.28+(rain?.075:0),now,.19);
    audio.hiss.frequency.setTargetAtTime(water>0?1850:1190,now,.21);
    audio.drone.gain.setTargetAtTime(menu?0:staticField*(.018+.008*Math.sin(now*1.3)),now,.24);
    if (fire>.04 && !menu && now>=nextCrack) {
      crack(now,(.04+random()*.23)*fire,1900+random()*2900);
      nextCrack=now+.038+random()*.26;
    }
    if (moving && !menu && now>=nextStep) {
      step(now,wet);
      nextStep=now+(run?.31:.52);
    }
    if (dose>0 && !menu && now>=nextTick) {
      tick(now);
      nextTick=now+(.29+.21*Math.sin(now*5))/(dose+.21);
    }
  }
  return {start,update,glass,cue,bark,crow,processionStep,hit,weapon,radio,broadcast,innMusic,wagon,wagonCue};
}
