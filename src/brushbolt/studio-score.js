// One sixteenth-note grid per bar. Rests are explicit so each world has
// its own phrasing, rhythm section, and instrument envelope.
const scores={
 // Zane Little's CC0 course loops, sequenced 1, 3, 2 for the forest run.
 // https://www.newgrounds.com/audio/listen/1475739 · https://opengameart.org/content/apple-cider-juiced
 paper:{title:'Apple Cider Juiced!',recording:'./assets/apple-cider-juiced.m4a',fallbackTitle:'Little Creases',bpm:116,roots:[50,55,47,52],scale:[0,2,4,7,9],melody:[0,-1,-1,2,3,-1,4,-1,-1,2,-1,1,3,-1,1,-1],bass:[0,6,10],kick:[0,8],snare:[4,12],hats:[2,6,10,14],voice:'triangle',tail:.24,attack:.004,filter:2850},
 tide:{title:'Pelagic Drift',bpm:92,roots:[43,46,41,48],scale:[0,3,5,7,10],melody:[0,-1,-1,-1,-1,2,-1,-1,4,-1,-1,3,-1,-1,-1,-1],bass:[0,10],kick:[0,10],snare:[8],hats:[3,7,11,15],voice:'sine',tail:.75,attack:.095,filter:1600},
 kiln:{title:'Wheel & Water',bpm:106,roots:[46,46,51,44],scale:[0,2,3,7,9],melody:[0,-1,-1,2,-1,-1,1,-1,3,-1,-1,1,-1,2,-1,-1],bass:[0,3,8,14],kick:[0,7,10],snare:[4,12,15],hats:[2,5,9,13],voice:'sine',tail:.19,attack:.002,filter:3200},
 candy:{title:'Sugar Skip',bpm:140,roots:[53,58,55,48],scale:[0,4,7,9,12],melody:[0,1,-1,2,-1,3,-1,1,4,-1,2,1,-1,0,-1,2],bass:[0,4,7,10,12],kick:[0,4,8,12],snare:[4,12],hats:[2,6,10,14],voice:'square',tail:.115,attack:.008,filter:1550},
 mobile:{title:'Counterweight',bpm:122,roots:[40,40,47,43],scale:[0,1,7,12,13],melody:[0,-1,-1,-1,-1,2,-1,1,-1,-1,3,-1,-1,2,-1,-1],bass:[0,6,11],kick:[0,6,11],snare:[4,13],hats:[2,7,9,14],voice:'sawtooth',tail:.105,attack:.003,filter:1050}
};
export function scoreFor(key){return scores[key];}
export function playScoreStep(audio,score,step,time){
 const beat=step%16,bar=Math.floor(step/16),root=score.roots[Math.floor(bar/2)],bus='music';
 const note=(midi,duration,gain,type='sine',extra={})=>audio.voice({frequency:440*2**((midi-69)/12),time,duration,gain,type,bus,...extra});
 if(score.kick.includes(beat))audio.voice({frequency:130,end:46,time,bus,gain:.48,duration:.18,filter:550});
 if(score.snare.includes(beat))audio.voice({noise:true,time,bus,filter:score.voice==='sine'?1050:2100,gain:.18,duration:.095});
 if(score.hats.includes(beat))audio.voice({noise:true,time,bus,filter:6400,gain:.072,duration:.055});
 if(score.bass.includes(beat))note(root-12,.24,.29,'triangle',{filter:650});
 const m=score.melody[beat];
 if(m>=0){
  const n=root+12+score.scale[(m+(bar%2===1&&beat>=8?1:0))%score.scale.length];
  note(n,score.tail,.14,score.voice,{filter:score.filter,attack:score.attack,pan:.24*Math.sin(step*.73)});
  if(score===scores.paper||score===scores.kiln)note(n+(score===scores.paper?12:19),.082,.042);
 }
 if(beat===0 && (score===scores.tide||score===scores.paper))for(const interval of [0,7,12])note(root+interval,score===scores.tide?1.65:.8,.046,'sine',{attack:.13,pan:interval===7?-.4:.4});
}
