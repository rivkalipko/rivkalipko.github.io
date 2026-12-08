import {POWERUPS} from './powerups.js';

export function icon(name){
 if(Object.hasOwn(POWERUPS,name))return '<img class="pic" alt="" src="./assets/charm-'+name+'.svg">';
 return '<svg class="pic" aria-hidden="true" focusable="false"><use href="./assets/trail-icons.svg#'+name+'"></use></svg>';
}

function readout(id){
 const node=document.getElementById(id);
 let previous=null;
 return (label,art='')=>{
  if(previous===label)return;
  previous=label;node.hidden=!label;
  node.innerHTML=label?art+'<span class="sr-only">'+label+'</span>':'';
  node.title=label;
 };
}

export function gameHud(edition){
 const leaf=edition==='paper'?'leaf':'coin';
 const trail=readout('trail-hud'),flow=readout('flow-hud'),multiplier=readout('signal-hud');
 const gust=readout('wind-hud'),event=readout('run-event');
 let lastPowers='',prevEvent='',prevTrail=-1,prevChain=-1,prevWind=-1,prevFlow=-1,prevMult=-1;
 const powers=document.getElementById('powerup-hud');
 const powerKinds=Object.keys(POWERUPS);
 const pips=(n,count,name)=>Array.from({length:n},(_,i)=>'<i class="pip '+(i<count?'filled':'')+'">'+icon(name)+'</i>').join('');
 return g=>{
  if(!g.powers)return;
  const count=g.progressTrail&&!g.progressTrail.missed?g.progressTrail.collected:0;
  if(count!==prevTrail){trail(count+' of 5 coins on this trail',pips(5,count,leaf));prevTrail=count;}
  const streak=g.powers.streak;
  if(streak!==prevFlow){flow(streak>=3?streak+' coin streak':'',icon('streak')+'<b>'+streak+'</b>');prevFlow=streak;}
  const multi=g.powers.multiplier*(g.tailwind>0?2:1);
  if(multi!==prevMult){multiplier(multi>1?multi+' times pickup points':'','×'+multi);prevMult=multi;}
  const chain=g.trailChain%3,wind=Math.ceil(g.tailwind);
  if(chain!==prevChain||wind!==prevWind){
   gust(wind?'Tailwind, '+wind+' seconds remaining':chain?chain+' of 3 perfect trails toward Tailwind':'',
    icon('wind')+(wind?'<b>'+wind+'<small>s</small></b>':'<i class="grove-dots" style="--n:'+chain+'"></i>'));
   prevWind=wind;prevChain=chain;
  }
  const times=powerKinds.map(k=>Math.ceil(g.powers.remaining[k]));
  const key=times.join(',');
  if(lastPowers!==key){
   lastPowers=key;powers.hidden=!times.some(Boolean);
   powers.innerHTML=powerKinds.map((k,i)=>{
    if(!times[i])return '';
    const info=POWERUPS[k],label=info.name+', '+times[i]+' seconds remaining';
    return '<i class="charm-timer" role="img" title="'+label+'" aria-label="'+label+'" style="--life:'+times[i]/info.duration+'">'+icon(k)+'</i>';
   }).join('');
  }
  const live=g.eventUntil>g.elapsed?g.event:'';
  if(live!==prevEvent){
   const art=g.eventIcon||'perfect',value=g.eventNumber||'';
   event(live,icon(art)+(value?'<b>'+value+'</b>':''));
   prevEvent=live;
  }
 };
}
