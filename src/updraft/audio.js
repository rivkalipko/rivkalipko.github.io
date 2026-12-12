// Zane Little's CC0 "Apple Cider Juiced!" plays during runs. If the recording
// cannot load, a small pentatonic score is synthesized in its place.
// https://www.newgrounds.com/audio/listen/1475739 · https://opengameart.org/content/apple-cider-juiced
const SCORE={title:'Apple Cider Juiced!',recording:'./assets/apple-cider-juiced.m4a',fallbackTitle:'Air Mail',bpm:116,roots:[50,55,47,52],scale:[0,2,4,7,9],melody:[0,-1,-1,2,3,-1,4,-1,-1,2,-1,1,3,-1,1,-1],bass:[0,6,10],kick:[0,8],snare:[4,12],hats:[2,6,10,14]};
function playScoreStep(audio,score,step,time){
 const beat=step%16,bar=Math.floor(step/16),root=score.roots[Math.floor(bar/2)%score.roots.length],bus='music';
 const note=(midi,duration,gain,type='sine',extra={})=>audio.voice({frequency:440*2**((midi-69)/12),time,duration,gain,type,bus,...extra});
 if(score.kick.includes(beat))audio.voice({frequency:130,end:46,time,bus,gain:.48,duration:.18,filter:550});
 if(score.snare.includes(beat))audio.voice({noise:true,time,bus,filter:2100,gain:.16,duration:.095});
 if(score.hats.includes(beat))audio.voice({noise:true,time,bus,filter:6400,gain:.06,duration:.05});
 if(score.bass.includes(beat))note(root-12,.24,.29,'triangle',{filter:650});
 const m=score.melody[beat];
 if(m>=0){
  const n=root+12+score.scale[(m+(bar%2===1&&beat>=8?1:0))%score.scale.length];
  note(n,.3,.13,'triangle',{filter:2600,attack:.004,pan:.24*Math.sin(step*.73)});
  note(n+12,.1,.04);
 }
 if(beat===0)for(const interval of [0,7,12])note(root+interval,.9,.045,'sine',{attack:.13,pan:interval===7?-.4:.4});
}
const hz=midi=>440*2**((midi-69)/12);
// Music and effects share an audio clock and master volume, independent of pose inference.
export class RunAudio{
 constructor(){this.score=SCORE;this.trackOffset=0;this.enabled=true;this.music=true;this.volume=.45;this.playing=false;this.step=0;this.level=1;this.voices=new Set();this.last=new Map();this.onChange=()=>{};}
 async unlock(){
  if(!this.enabled)return;
  try{
   if(!this.context){
    const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Context){this.unavailable=true;this.onChange();return;}
    const c=this.context=new Context({latencyHint:'interactive'});
    this.master=c.createGain();this.master.gain.value=this.volume;
    const limiter=c.createDynamicsCompressor();limiter.threshold.value=-12;limiter.knee.value=12;limiter.ratio.value=4;limiter.attack.value=.003;limiter.release.value=.15;
    this.master.connect(limiter);limiter.connect(c.destination);
    this.musicBus=c.createGain();this.musicBus.gain.value=.40;this.musicBus.connect(this.master);
    this.fxBus=c.createGain();this.fxBus.gain.value=.8;this.fxBus.connect(this.master);
    this.noise=c.createBuffer(1,c.sampleRate*.8,c.sampleRate);const samples=this.noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    c.onstatechange=()=>{this.sync();this.onChange();};
   }
   await this.context.resume();if(this.music)this.prepareTrack();this.sync();this.onChange();
  }catch{this.onChange();}
 }
 get status(){return !this.enabled?'Sound muted':this.unavailable?'Audio unavailable in this browser':this.context?.state!=='running'?'Tap sound to enable audio':!this.playing?(this.music?'Music ready · starts with your run':'Sound effects ready · music off'):this.music?'Now playing · '+(this.score?.recording&&!this.trackSource?this.score.fallbackTitle:this.score?.title||'Green Line Groove'):'Sound effects on · music off';}
 setEnabled(value){this.enabled=value;if(!value)this.stopVoices();this.sync();this.onChange();}
 setMusic(value){this.music=value;if(value&&this.context)this.prepareTrack();if(!value)this.stopVoices('music');this.sync();this.onChange();}
 setVolume(value){this.volume=Math.max(0,Math.min(1,Number(value)||0));if(this.master)this.master.gain.setTargetAtTime(this.volume,this.context.currentTime,.02);}
 setRunning(value,level=this.level){this.level=level;if(value===this.playing)return;this.playing=value;if(!value)this.stopVoices();this.sync();this.onChange();}
 silence(){this.setRunning(false);this.stopVoices();}
 reset(){
  this.step=0;this.last.clear();this.stopTrack();this.trackOffset=0;this.stopVoices();
  this.nextTime=(this.context?.currentTime||0)+.04;
  if(this.playing)this.sync();
 }
 prepareTrack(){
  if(!this.score?.recording||this.trackRequest||!this.context?.decodeAudioData)return;
  // Decode only after audio has been enabled. Gameplay and the local score can
  // start immediately, even when the recording is slow or unavailable.
  this.trackRequest=fetch(this.score.recording)
   .then(response=>{if(!response.ok)throw new Error('Music unavailable');return response.arrayBuffer();})
   .then(bytes=>this.context.decodeAudioData(bytes))
   .then(buffer=>{this.trackBuffer=buffer;this.sync();this.onChange();})
   .catch(()=>{}); // Keep the synthesized score for this session.
 }
 stopTrack(){
  if(!this.trackSource)return;
  this.trackOffset=(this.trackOffset+this.context.currentTime-this.trackStartedAt)%this.trackBuffer.duration;
  this.trackSource.stop();this.trackSource.disconnect();this.trackSource=null;
 }
 sync(){
  const active=this.enabled&&this.music&&this.playing&&this.context?.state==='running';
  const useSynth=active&&!this.trackBuffer;
  if(!useSynth&&this.timer){clearInterval(this.timer);this.timer=null;this.stopVoices('music');}
  if(useSynth&&!this.timer){this.nextTime=this.context.currentTime+.04;this.schedule();this.timer=setInterval(()=>this.schedule(),25);}
  if(!active){this.stopTrack();return;}
  if(this.trackBuffer&&!this.trackSource){
   const source=this.context.createBufferSource();
   source.buffer=this.trackBuffer;source.loop=true;source.connect(this.musicBus);
   this.trackStartedAt=this.context.currentTime;source.start(this.trackStartedAt,this.trackOffset);this.trackSource=source;
  }
 }
 stopVoices(bus){for(const v of [...this.voices])if(!bus||v.bus===bus){try{v.source.stop();}catch{}v.cleanup();}}
 voice({frequency=440,end=frequency,type='sine',time=this.context?.currentTime||0,duration=.12,gain=.10,noise=false,filter=1800,pan=0,bus='fx',attack=.006}={}){
  const c=this.context;if(!this.enabled||c?.state!=='running'||this.voices.size>=48)return;
  if(bus==='music'&&(!this.music||!this.playing))return;
  const source=noise?c.createBufferSource():c.createOscillator(),env=c.createGain(),tone=c.createBiquadFilter(),stereo=c.createStereoPanner();
  tone.type=noise?'bandpass':'lowpass';tone.frequency.value=filter;tone.Q.value=noise?.65:.5;stereo.pan.value=Math.max(-1,Math.min(1,pan));
  if(noise)source.buffer=this.noise;else{source.type=type;source.frequency.setValueAtTime(frequency,time);source.frequency.exponentialRampToValueAtTime(Math.max(20,end),time+duration);}
  env.gain.setValueAtTime(.0001,time);env.gain.exponentialRampToValueAtTime(Math.max(.0001,gain),time+attack);env.gain.exponentialRampToValueAtTime(.0001,time+duration);
  source.connect(tone);tone.connect(env);env.connect(stereo);stereo.connect(bus==='music'?this.musicBus:this.fxBus);
  const v={source,bus,cleanup:()=>{source.disconnect();tone.disconnect();env.disconnect();stereo.disconnect();this.voices.delete(v);}};
  source.onended=v.cleanup;this.voices.add(v);source.start(time);source.stop(time+duration+.015);
 }
 schedule(){
  const c=this.context;if(!this.playing||!this.enabled||!this.music||c?.state!=='running')return;
  // Skip a stale scheduling window after a suspended tab; never catch up in a burst.
  if(this.nextTime<c.currentTime)this.nextTime=c.currentTime+.02;
  while(this.nextTime<c.currentTime+.12){this.musicStep(this.step++%128,this.nextTime);this.nextTime+=60/((this.score?.bpm||124)+Math.min(12,(this.level-1)*1.5))/4;}
 }
 musicStep(step,time){
  if(this.score){playScoreStep(this,this.score,step,time);return;}
  const beat=step%16,bar=Math.floor(step/16),root=[45,45,41,41,48,48,43,43][bar],bus='music';
  const note=(midi,duration,gain,extra={})=>this.voice({frequency:hz(midi),duration,gain,time,bus,...extra});
  if(beat%4===0)this.voice({frequency:145,end:42,time,duration:.24,gain:.65,filter:650,bus});
  if(beat===4||beat===12){this.voice({noise:true,filter:1600,time,duration:.14,gain:.30,bus});note(38,.10,.12);}
  if(beat%2===0)this.voice({noise:true,filter:9000,time,duration:beat%4===2?.09:.04,gain:beat%4===2?.13:.07,bus});
  if([0,3,6,8,10,14].includes(beat))note(root+(beat===14?12:0),.19,.24,{type:'triangle',filter:850});
  if(beat===0||beat===8)for(const interval of [12,15,19,22])note(root+interval,.72,.035,{type:'triangle',filter:1600,attack:.06,pan:interval%2?.35:-.35});
  const motif=[24,null,31,27,null,22,19,27];
  if(beat%2===1&&motif[(beat-1)/2]!==null)note(root+motif[(beat-1)/2],.24,.075,{type:'sine',filter:3600,pan:Math.sin(step)*.45});
  if(bar%2===1&&beat>=14)this.voice({noise:true,filter:5000,time,duration:.035,gain:.08,bus});
 }
 effect(name,{pan=0,roof=false,index=0}={}){
  const c=this.context;if(!this.enabled||c?.state!=='running')return;
  const cooldown={coin:.045,step:.13,train:1.6,jump:.3,land:.25,duck:.4}[name]||.12;
  if(c.currentTime-(this.last.get(name)??-Infinity)<cooldown)return;this.last.set(name,c.currentTime);
  const note=(frequency,duration=.15,gain=.12,extra={})=>this.voice({frequency,duration,gain,pan,...extra});
  const noise=(duration,gain,filter)=>this.voice({noise:true,duration,gain,filter,pan});
  const chord=(notes)=>notes.forEach((m,i)=>note(hz(m),.30,.10,{time:c.currentTime+i*.055}));
  switch(name){
   case 'step':noise(.055,roof?.08:.065,roof?2100:650);note(roof?135:80,.065,.065);break;
   case 'jump':note(190,.20,.10,{end:640});noise(.15,.04,2500);break;
   case 'duck':noise(.22,.13,1300);note(240,.15,.05,{end:90});break;
   case 'land':noise(.12,.18,roof?2400:700);note(120,.13,.15,{end:48});break;
   case 'coin':{const m=[81,83,86,88,90,93,95,98][Math.min(7,Math.floor(index/2))];note(hz(m),.32,.085);note(hz(m)*3,.12,.018);note(hz(m+12),.05,.02,{time:c.currentTime+.025});break;}
   case 'signal':chord(index%3===0?[76,81,85,88]:[76,83]);break;
   case 'tailwind':
    noise(.55,.075,2000);
    [76,81,83,88].forEach((m,i)=>note(hz(m),.34,.085,{type:'sine',time:c.currentTime+i*.085,pan:(i-1.5)*.25}));
    break;
   case 'powerup':chord([69,76,81,88]);break;
   case 'shield':noise(.35,.21,3100);chord([81,76,69]);break;
   case 'train':noise(.65,.14,430);note(65,.6,.07,{end:42,attack:.08});break;
   case 'bump':noise(.16,.14,740);note(220,.22,.11,{end:82});break;
   case 'crash':
    noise(.21,.22,880);note(149,.31,.21,{end:38});
    note(526,.46,.092,{end:131,type:'triangle',time:c.currentTime+.066});
    for(const [i,m] of [86,81,78].entries()){
     this.voice({noise:true,duration:.14,gain:.058,filter:2800,time:c.currentTime+.12+i*.085,pan:i*.56-.56});
     note(hz(m),.21,.054,{time:c.currentTime+.18+i*.094,pan:i*.4-.4});
    }
    break;
   case 'count':note(index===1?660:440,.10,.10);break;
   case 'start':
    noise(.55,.1,950);
    chord([69,73,76,81]);break;
   case 'delivered':
    [69,73,76,81,83,85,88].forEach((m,i)=>note(hz(m),.65,.14,{type:'triangle',time:c.currentTime+i*.09,pan:(i-3)*.14}));
    break;
   case 'level':case 'streak':chord([76,81,88]);break;
   case 'roof':note(460,.12,.07,{end:680});break;
  }
 }
}
