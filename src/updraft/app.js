import {exerciseSettings,poundsPerKg} from './exercise.js';
import {isCrouching} from './body-pose.js';
import {cameraDistance,defaultDistance,nextDistance} from './perspective.js';
import {Runner} from './engine.js';
import {runDifficulty,DIFFICULTIES,difficultyKey,dailyFlight,DAILY_LENGTH} from './rules.js';
import {POWERUPS} from './powerups.js';
const $=id=>document.getElementById(id);
const shell=$('shell'),stage=$('viewport'),overlay=$('overlay');
const titleMarkup=overlay.innerHTML;
const formatter=new Intl.NumberFormat();
const icon=name=>'<svg class="pic" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
const CHARM_VARS={shield:'var(--jade)',magnet:'var(--rose)',focus:'var(--violet)'};
let selectedRoute='endless';
let mode='keyboard',countdownTimer=null,tracking=null,enabling=false,pendingCameraStart=false;
let handsFreeAction=null,countdown=null,pageActive=true,lastObstacle='barrier',primaryAction=null;

function setState(state){shell.dataset.state=state;}
function trackRun(event,details={}){
 window.gtag?.('event',event,{game_name:'updraft',route:game.workout?'workout':game.day?'daily':'endless',difficulty:game.difficulty,control_mode:mode,...details});
}
// A daily record is replaced on the next date. Endless records carry over.
function recordKey(difficulty,input,day,workout){
 return ['updraft',workout?'workout':day?'daily':'endless',difficultyKey(difficulty),input].join('-');
}
function readBest(difficulty,input,day,workout){
 try{
  const stored=localStorage.getItem(recordKey(difficulty,input,day,workout));
  if(workout)return Number.isSafeInteger(Number(stored))&&Number(stored)>0?Number(stored):0;
  if(day){
   const record=JSON.parse(stored);
   return record?.day===day&&Number.isSafeInteger(record.score)?record.score:0;
  }
  for(const key of [stored,localStorage.getItem('foxfire-best-'+difficulty+'-'+input),localStorage.getItem('motion-score-v1-paper-'+difficulty+'-'+input)]){
   const n=Number(key);if(Number.isSafeInteger(n)&&n>0)return n;
  }
 }catch{}
 return 0;
}
function showCoverBest(difficulty){
 const label=$('cover-best');if(!label)return;
 const day=selectedRoute==='daily'?dailyFlight().day:null;
 const workout=selectedRoute==='workout';
 const camera=readBest(difficulty,'camera',day,workout),keyboard=readBest(difficulty,'keyboard',day,workout);
 const entries=[];
 if(camera)entries.push('camera '+formatter.format(camera));
 if(keyboard)entries.push('keys / touch '+formatter.format(keyboard));
 label.hidden=!entries.length;
 label.textContent=(day?'Today’s best':'Best')+' · '+entries.join(' · ');
 $('pace-label').textContent=DIFFICULTIES[difficultyKey(difficulty)].name;
}
function chooseRoute(route){
 selectedRoute=route;
 for(const button of overlay.querySelectorAll('[data-route]')){
  button.setAttribute('aria-pressed',String(button.dataset.route===route));
 }
 $('intro').textContent=route==='workout'?'Fly for three minutes. Hits break your streak.':route==='daily'?'One kilometre of sky mail. A new route every day.':'Step, jump and duck to deliver the sky mail.';
 showCoverBest(game?.selectedDifficulty||'normal');
}

// HUD: only touch the DOM when a value changes.
function hud(){
 const pips=$('trail-hud'),flow=$('flow-hud'),mult=$('signal-hud'),wind=$('wind-hud'),powers=$('powerup-hud'),event=$('run-event');
 let prev={};
 const changed=(key,value)=>{if(prev[key]===value)return false;prev[key]=value;return true;};
 pips.innerHTML=Array.from({length:5},()=>'<i class="pip">'+icon('mail')+'</i>').join('');
 const pipNodes=[...pips.children];
 return g=>{
  if(!g.powers)return;
  const camera=g.controlMode==='camera';
  if(changed('camera',camera))$('energy').hidden=!camera;
  if(camera&&changed('energy',Math.round(g.exercise.kcal*10)))$('calories').textContent='≈'+(prev.energy/10).toFixed(1);
  if(changed('workout',g.workout))$('workout-clock').hidden=!g.workout;
  const seconds=Math.ceil(g.workoutLeft);
  if(g.workout&&changed('clock',seconds)){
   $('time-left').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
   $('workout-clock').classList.toggle('final',seconds<=10);
  }
  const count=g.progressTrail&&!g.progressTrail.missed?g.progressTrail.collected:0;
  if(changed('trail',count)){pipNodes.forEach((p,i)=>p.classList.toggle('on',i<count));pips.classList.toggle('full',count===5);pips.setAttribute('aria-label',count+' of 5 letters collected');}
  const streak=g.powers.streak;
  if(changed('streak',streak>=3?streak:0)){flow.hidden=streak<3;flow.innerHTML=icon('streak')+streak;flow.title=streak+' letter streak';}
  const multi=g.powers.multiplier*(g.tailwind>0?2:1);
  if(changed('multi',multi)){mult.hidden=multi<2;mult.textContent='×'+multi;mult.title=multi+' times points';}
  const chain=g.trailChain%3,gust=Math.ceil(g.tailwind);
  if(changed('wind',gust+':'+chain)){
   wind.hidden=!gust&&!chain;
   wind.innerHTML=icon('wind')+(gust?gust+'s':'<i class="boost-dots">'+[0,1,2].map(i=>'<i class="'+(i<chain?'on':'')+'"></i>').join('')+'</i>');
   wind.title=gust?'Tailwind, '+gust+' seconds left':chain+' of 3 full deliveries toward a Tailwind';
  }
  const times=Object.keys(POWERUPS).map(k=>[k,g.powers.remaining[k]]);
  const key=times.map(([,t])=>Math.ceil(t*4)).join(',');
  if(changed('powers',key)){
   powers.hidden=!times.some(([,t])=>t>0);
   powers.innerHTML=times.filter(([,t])=>t>0).map(([k,t])=>'<i class="charm-timer" role="img" aria-label="'+POWERUPS[k].name+', '+Math.ceil(t)+' seconds" style="--c:'+CHARM_VARS[k]+';--life:'+(t/POWERUPS[k].duration).toFixed(3)+'">'+icon(k)+'</i>').join('');
  }
  stage.classList.toggle('slowmo',g.powers.remaining.focus>0);
  const live=g.eventUntil>g.elapsed?g.eventSerial:0;
  if(changed('event',live)){
   event.hidden=!live;
   if(live){
    const kind=g.eventIcon||'perfect',art={recover:'plane',level:'level',perfect:'perfect',wind:'wind',jump:'jump',duck:'duck',thread:'thread',shield:'shield',magnet:'magnet',focus:'focus'}[kind]||'perfect';
    event.dataset.kind=kind;event.innerHTML=icon(art)+'<span>'+g.event+'</span>'+(g.eventNumber&&kind!=='level'?'<b>'+g.eventNumber+'</b>':'');
    event.style.animation='none';void event.offsetWidth;event.style.animation='';
   }
  }
 };
}
const updateHud=hud();
let game,lastDistance=-1,lastCoins=-1,lastLevel=-1,lastPlace='',lastPerfAt=0;
function bannerPlace(name){
 const banner=$('place-banner');$('district-label').textContent=name;
 banner.classList.remove('show');void banner.offsetWidth;banner.classList.add('show');
}
try{
 game=new Runner($('game-canvas'),g=>{
  const score=formatter.format(g.score||0);
  if($('score-value').textContent!==score)$('score-value').textContent=score;
  const distance=Math.floor(g.distance);
  if(distance!==lastDistance&&g.day){
   $('flight-line').style.width=(100*distance/DAILY_LENGTH)+'%';
   $('route-progress').setAttribute('aria-valuenow',String(distance));
  }
  if(distance!==lastDistance){lastDistance=distance;$('distance-value').textContent=formatter.format(distance);}
  if(g.coins!==lastCoins){if(g.coins>lastCoins&&lastCoins>=0){const w=document.querySelector('.mail');w.classList.remove('bump');void w.offsetWidth;w.classList.add('bump');}lastCoins=g.coins;$('coins').textContent=g.coins;}
  const {level}=runDifficulty(g.elapsed,g.difficulty);if(level!==lastLevel){lastLevel=level;$('difficulty-label').textContent=`${DIFFICULTIES[difficultyKey(g.difficulty)].name.toUpperCase()} · LEVEL ${level}`;}
  updateHud(g);
  const place=g.scenery.districtLabel;if(place!==lastPlace){if(lastPlace)bannerPlace(place);lastPlace=place;}
 },kind=>showEnd(kind));
 game.onCrash=()=>{$('pause-button').disabled=true;if(game.reducedMotion)return;const f=$('impact');f.classList.remove('hit');void f.offsetWidth;f.classList.add('hit');};
 game.reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname))window.updraft=game;
}catch(e){
 $('intro').textContent='Updraft needs WebGL. Open it in a current version of Chrome, Safari, Edge or Firefox.';
 $('hero-camera').disabled=true;$('keyboard-start').disabled=true;console.error(e);
}
function status(text){$('game-status').textContent=text;}
function focusPrimary(){requestAnimationFrame(()=>$('overlay-action')?.focus({preventScroll:true}));}
function showCard({eyebrow,title,body='',button,action,secondary,tertiary}){
 overlay.className='overlay';overlay.hidden=false;
 overlay.innerHTML=`<div class="card" role="dialog" aria-label="${title.replace(/<[^>]+>/g,'')}"><span class="eyebrow">${eyebrow}</span><h2>${title}</h2>${body}<div class="actions"><button class="btn primary" id="overlay-action">${button}</button>${secondary?'<button class="btn ghost" id="overlay-secondary">'+secondary.label+'</button>':''}</div>${tertiary?'<button class="text-button" id="overlay-tertiary">'+tertiary.label+'</button>':''}</div>`;
 primaryAction=action;$('overlay-action').onclick=action;
 if(secondary)$('overlay-secondary').onclick=secondary.action;
 if(tertiary)$('overlay-tertiary').onclick=tertiary.action;
 focusPrimary();
}
function showTitle(){
 overlay.className='overlay title';overlay.hidden=false;overlay.innerHTML=titleMarkup;
 if(!game){
  $('intro').textContent='Updraft needs WebGL. Try a current browser with graphics acceleration enabled.';
  for(const button of overlay.querySelectorAll('button'))button.disabled=true;
  return;
 }
 $('hero-camera').onclick=enableCamera;$('keyboard-start').onclick=()=>start('keyboard');
 for(const button of overlay.querySelectorAll('[data-route]'))button.onclick=()=>chooseRoute(button.dataset.route);
 $('quick-pace').onclick=()=>{toggleSettings(true);$('difficulty-select').focus();};
 chooseRoute(selectedRoute);
 primaryAction=()=>start('keyboard');
 setState('title');game?.setView('title');
}
function armHandsFree(action){handsFreeAction=action;tracking?.gesture.reset();}
function handPrompt(action){
 const verb=action==='resume'?'resume':action==='replay'?'run again':'start';
 return `<div class="hand-prompt"><strong>Raise either hand to ${verb}</strong><span id="hand-hint">Lower your hand, then hold it above your shoulder.</span><div id="hand-progress" class="hand-progress" role="progressbar" aria-label="Hand raise hold" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="hand-fill" style="width:0"></span></div></div>`;
}
function canUseHandsFree(){return !!($('settings').hidden&&handsFreeAction&&mode==='camera'&&tracking?.canControl&&game&&['idle','paused','over'].includes(game.state)&&pageActive&&!document.hidden);}
function enterRunning(){
 setDrawer(false);
 setPreviewCompact(mode==='camera');
 game.audio?.setRunning(true);game.audio?.effect('start');game.setControlMode(mode);lastLevel=-1;
 $('difficulty-note').textContent=game.selectedDifficulty===game.difficulty?'Change the pace for your next run.':'Applies to your next run.';
 overlay.hidden=true;primaryAction=null;armHandsFree(null);$('pause-button').disabled=false;setState('running');
 $('pause-button').innerHTML=icon('pause');$('pause-button').ariaLabel='Pause run';
 status(mode==='camera'?'Your whole body is in play':'Keyboard controls active');
 $('mode-label').textContent=mode==='camera'?'Live body tracking':'Keyboard mode';
}
function cancelCountdown(){
 if(!countdown)return;
 const previous=countdown.previous;clearInterval(countdownTimer);countdownTimer=null;countdown=null;
 game.state=previous;game.audio?.silence();
 if(previous==='paused')showPause();else if(previous==='over')showEnd(lastObstacle);else showReady();
}
function beginCountdown(action,seed){
 if(!game||game.state==='countdown'||!pageActive||document.hidden)return;
 if(mode==='camera'&&!tracking?.canControl)return;
 countdown={action,seed,previous:game.state,deadline:performance.now()+3000};
 if(game.state==='over')game.prepareReplay();
 game.state='countdown';game.setView('chase');
 setState('countdown');game.audio?.setRunning(false);armHandsFree(null);$('pause-button').disabled=true;status('Get ready');
 let shown=0;
 const tick=()=>{
  if(!countdown)return;
  if(!pageActive||document.hidden||(mode==='camera'&&!tracking?.ready)){cancelCountdown();return;}
  // An occasional blank frame should not cancel an entire countdown. The
  // tracker pauses after 250 ms without a valid pose. Never start on a blank.
  if(mode==='camera'&&!tracking.canControl)return;
  const remaining=Math.ceil((countdown.deadline-performance.now())/1000);
  if(remaining<=0){
   const {action,seed}=countdown;clearInterval(countdownTimer);countdownTimer=null;countdown=null;
   if(action==='resume')game.resume();
   else{
    const retry=seed!==undefined&&resultRun;
    const daily=selectedRoute==='daily'?dailyFlight():null;
    const day=retry?resultRun.day:daily?.day;
    const difficulty=retry?resultRun.difficulty:game.selectedDifficulty;
    resultRun=null;lastDistance=-1;
    $('route-progress').hidden=!day;
    game.start(seed??daily?.seed,difficulty,day,selectedRoute==='workout');
    trackRun('game_start');
   }
   enterRunning();return;
  }
  if(remaining===shown)return;shown=remaining;game.audio?.effect('count',{index:remaining});
  overlay.className='overlay countdown';overlay.hidden=false;primaryAction=null;
  overlay.innerHTML=`<div class="count"><span class="eyebrow">${action==='resume'?'BACK TO YOUR RUN':mode==='camera'?'YOU ARE THE CONTROLLER':'GET READY'}</span><b>${remaining}</b><p>${mode==='camera'?'Lower your hand and find your stance.':matchMedia('(pointer:coarse)').matches?'Swipe left, right, up or down':'← → to step · ↑ to jump · ↓ to duck'}</p><button class="text-button" id="cancel-countdown">Cancel</button></div>`;
  $('cancel-countdown').onclick=cancelCountdown;
 };
 countdownTimer=setInterval(tick,100);tick();
}
function start(modeChoice=mode,seed){
 if(!game||game.state==='countdown')return;
 if(modeChoice==='camera'&&!tracking?.canControl)return;
 if(modeChoice==='keyboard'){if(tracking?.active)tracking.stop();$('tracking-panel').hidden=true;}
 void game.audio?.unlock();mode=modeChoice;game.setControlMode(mode);pendingCameraStart=false;beginCountdown('start',seed);
}
function showReady(){
 armHandsFree(null);$('pause-button').disabled=true;
 if(mode==='camera'&&tracking?.active){
  armHandsFree('start');setState('paused');
  showCard({eyebrow:'Body tracking',title:tracking.ready?'Ready to fly?':'Find your stance',body:tracking.ready?handPrompt('start'):'<p>Fit your whole body in the frame and hold still. Then raise a hand to start.</p>',button:'Start',action:()=>start('camera'),secondary:{label:'Use keyboard',action:()=>start('keyboard')},tertiary:{label:'Title screen',action:toTitle}});
 }else showTitle();
}
function sessionSummary(){
 return game.session.kcal>0?'<p class="session-total">'+icon('fire')+' Session ≈'+game.session.kcal.toFixed(1)+' kcal</p>':'';
}
function showPause(reason='Your mail is safe. Take a breather.'){
 armHandsFree(mode==='camera'?'resume':null);$('pause-button').disabled=false;setState('paused');
 $('pause-button').innerHTML=icon('play');$('pause-button').ariaLabel='Resume run';status('Run paused');
 const body=mode==='camera'?`<p>${tracking?.ready?reason:'Bring your whole body into view and wait for tracking.'}</p>${sessionSummary()}${handPrompt('resume')}`:`<p>${reason}</p>`;
 showCard({eyebrow:'Paused',title:'Catch your breath',body,button:icon('play')+'Resume',action:resume,secondary:{label:mode==='camera'?'Use keyboard':'New run',action:()=>start('keyboard')},tertiary:{label:'Title screen',action:toTitle}});
}
function pause(reason){
 if(countdown){cancelCountdown();return;}
 if(!game||!['running','paused'].includes(game.state))return;
 game.suspend();game.audio?.setRunning(false);game.ducking=false;showPause(reason);
}
function resume(){
 if(game?.state!=='paused')return;void game.audio?.unlock();
 if(mode==='camera'&&tracking?.active){beginCountdown('resume');return;}
 mode='keyboard';
 game.resume();enterRunning();
}
function toTitle(){
 if(!game)return;if(countdown){clearInterval(countdownTimer);countdownTimer=null;countdown=null;}
 resultRun=null;game.toTitle();game.audio?.silence();armHandsFree(null);$('pause-button').disabled=true;
 pendingCameraStart=false;if(tracking?.active)tracking.stop();
 $('tracking-panel').hidden=true;mode='keyboard';game.setControlMode(mode);showTitle();
}
let resultRun=null;
function countUp(node,to){
 if(game.reducedMotion||to<20){node.textContent=formatter.format(to);return;}
 const begin=performance.now(),length=Math.min(1100,400+to/4);
 const step=now=>{const t=Math.min(1,(now-begin)/length),e=1-(1-t)**3;node.textContent=formatter.format(Math.round(to*e));if(t<1&&node.isConnected)requestAnimationFrame(step);};
 requestAnimationFrame(step);
}
const HINTS={
 bramble:'Step around tall stacks marked ×.',
 sign:'Duck under the blue wing when you see ↓.',
 barrier:'Jump over the yellow arrows or step aside.',
 case:'Jump over the low crate or change lanes.'
};
function showEnd(kind){
 const delivered=kind==='delivered',workout=kind==='workout';
 lastObstacle=kind;armHandsFree(mode==='camera'?'replay':null);
 $('pause-button').disabled=true;setState('over');status(workout?'Workout complete!':delivered?'Mail delivered!':'Run over. Ready for another?');
 const score=game.score||0,metres=Math.floor(game.distance);
 if(!resultRun){
  const {day,difficulty}=game;
  const previous=readBest(difficulty,mode,day,workout),best=Math.max(previous,score);
  resultRun={previous,best,difficulty,input:mode,day,exercise:mode==='camera'||game.exercise.seconds>0?game.exercise:null};
  trackRun('post_score',{score,distance_m:metres,run_seconds:Math.round(game.elapsed),result:workout?'complete':delivered?'delivered':'crash'});
  if(score>previous){
   const saved=day?JSON.stringify({day,score}):String(score);
   try{localStorage.setItem(recordKey(difficulty,mode,day,workout),saved);}catch{}
  }
 }
 const {previous,best,difficulty,day}=resultRun,record=previous>0&&score>previous;
 const ex=resultRun.exercise;
 const stats=ex?[['fire','≈'+ex.kcal.toFixed(1),'est. kcal'],['step',ex.steps,'sidesteps'],['jump',ex.jumps,'jumps'],['duck',ex.ducks,'ducks']]:
  [['flag',metres,'metres'],['mail',game.coins,'letters'],['perfect',game.perfectTrails,'deliveries'],['streak',game.powers.bestStreak,'streak']];
 const summary=formatter.format(metres)+' m · '+game.coins+' letters · '+game.powers.bestStreak+' best streak';
 const hint=workout?(game.hits===0?'Perfect flight! No hits.':game.hits+' '+(game.hits===1?'recovery':'recoveries')+' · Try for a clean flight') :
  delivered?'You crossed the finish line! A new route arrives at midnight UTC.':HINTS[kind]||HINTS.barrier;
 const body='<div class="finish-score" id="final-score">0</div>'+
  (record?'<span class="record">New best!</span>':'<p class="best-result">Best '+formatter.format(best)+' · '+DIFFICULTIES[difficulty].name+' · '+(resultRun.input==='camera'?'camera':'keys / touch')+'</p>')+
  (ex?'<p class="run-totals">'+summary+'</p>':'')+
  '<div class="result-grid'+(ex?' exercise-grid':'')+'">'+stats.map(([art,value,name])=>'<div>'+icon(art)+'<strong>'+(typeof value==='number'?formatter.format(value):value)+'</strong><span>'+name+'</span></div>').join('')+'</div>'+
  (ex&&Math.abs(game.session.kcal-ex.kcal)>.005?sessionSummary():'')+
  '<p class="hint">'+hint+'</p>'+
  (mode==='camera'?handPrompt('replay'):'');
 showCard({
  eyebrow:workout?'3-minute workout':day?'Daily delivery · '+day:'Endless flight',
  title:workout?'Flight complete!':delivered?'Mail delivered!':record?'New record':'Run over',
  body,button:icon('play')+'Fly again',action:()=>start(mode,game.seed),
  secondary:day?undefined:{label:'New route',action:()=>start(mode)},
  tertiary:{label:'Title screen',action:toTitle}
 });
 countUp($('final-score'),score);
}
function cameraReady(){
 if(pendingCameraStart){
  pendingCameraStart=false;mode='camera';game.setControlMode(mode);
  if(game.state==='paused')showPause();
  else if(game.state==='over'&&resultRun)showEnd(lastObstacle);
  else showReady();
  return;
 }
 if(mode!=='camera')return;
 if(game?.state==='paused')showPause();else if(game?.state==='over'&&resultRun)showEnd(lastObstacle);else if(game?.state==='idle')showReady();
}
async function enableCamera(){
 if(enabling||!game||countdown)return;
 setDrawer(false);
 $('tracking-panel').hidden=false;setPreviewCompact(false);enabling=true;void game.audio?.unlock();
 pause();pendingCameraStart=true;armHandsFree(null);$('camera-button').disabled=true;
 if(game.state==='idle')game.setView('chase');
 setState('paused');
 showCard({eyebrow:'Body tracking',title:'Connect your camera',body:'<p>Allow camera access in your browser. Your video stays on this device.</p>',button:'Title screen',action:toTitle});
 $('camera-message').classList.remove('error');
 $('camera-message').textContent='Loading your motion tracker…';
 try{
  const {CameraTracker}=await import('./tracking.js');
  if(!pendingCameraStart)return;
  tracking??=new CameraTracker({
   sensitivity:()=>game.profile.sensitivity/100,
   onPerformance:stats=>{if(game)game.poseCostMs=(game.poseCostMs??stats.processingMs)*.85+stats.processingMs*.15;const now=performance.now();if(now-lastPerfAt<500)return;lastPerfAt=now;$('performance-readout').textContent=`${Math.round(stats.processingMs)} ms pose processing · ${Math.round(1000/(game?.frameMs||16.7))} fps${stats.backend?' · '+stats.backend:''}${stats.capturePath==='track'?' · direct camera':''}`;},
   onBodyPose:pose=>{
    if(mode!=='camera')return;
    game.setBodyPose(pose);
    const duck=isCrouching(pose);
    for(const name of ['left','right','jump','duck'])$('detect-'+name).classList.toggle('active',name==='left'?pose.x<-.3:name==='right'?pose.x>.3:name==='jump'?pose.lift>.08:duck);
    const label=duck?'DUCKING':pose.lift>.08?'IN THE AIR':'TRACKING';
    if($('motion-label').textContent!==label)$('motion-label').textContent=label;
   },
   canUseHandsFree,
   onHandProgress:({progress,needsLowering})=>{
    if(!$('hand-progress'))return;
    $('hand-progress').setAttribute('aria-valuenow',Math.round(progress*100));$('hand-fill').style.width=`${progress*100}%`;
    const hint=!tracking?.canControl?'Keep your whole body in view.':needsLowering?'Lower your hand, then raise it.':progress>0?'Hold it there…':'Raise either hand above your shoulder.';
    if($('hand-hint').textContent!==hint)$('hand-hint').textContent=hint;
   },
   onHandRaise:()=>{if(!canUseHandsFree())return;if(handsFreeAction==='resume')resume();else start('camera',handsFreeAction==='replay'?game.seed:undefined);},
   onReady:cameraReady,
   onLost:()=>{
    if(mode!=='camera')return;
    setPreviewCompact(false);
    if(game.state==='idle')showReady();
    else pause('Tracking paused. Step back into the frame.');
   },
   onOff:()=>{
    $('tracking-panel').hidden=true;
    if(mode==='camera'){
     mode='keyboard';game.setControlMode(mode);armHandsFree(null);
     pause('Camera off. Resume with keyboard or swipes, or turn the camera back on in Settings.');
     if(game.state==='over'&&resultRun)showEnd(lastObstacle);
    }
    pendingCameraStart=false;$('performance-readout').textContent='Enable the camera to see pose processing time.';if(game?.state==='idle'&&!enabling)showTitle();}
  });
  await tracking.enable();
  if(!pendingCameraStart)return;
  if(tracking.ready)cameraReady();
  else if(tracking.active){setState('paused');showCard({eyebrow:'Body tracking',title:'Step into the frame',body:'<p>Stand back until your whole body is visible, then hold still while the tracker calibrates.</p>',button:'Use keyboard instead',action:()=>start('keyboard'),tertiary:{label:'Title screen',action:toTitle}});}
 }catch(e){
  $('tracking-panel').hidden=true;pendingCameraStart=false;
  setState('paused');
  showCard({eyebrow:'Body tracking',title:'Camera unavailable',body:'<p id="camera-error" role="alert"></p>',button:'Try again',action:enableCamera,secondary:{label:'Use keyboard',action:()=>start('keyboard')},tertiary:{label:'Title screen',action:toTitle}});
  $('camera-error').textContent=e.message;
 }
 finally{enabling=false;$('camera-button').disabled=false;}
}
showTitle();
$('camera-button').onclick=enableCamera;$('pause-button').onclick=()=>game?.state==='paused'?resume():pause();
$('recalibrate').onclick=()=>{pause('Hold still while your camera recalibrates.');tracking?.recalibrate();};$('camera-off').onclick=()=>tracking?.stop();
let savedDifficulty='normal';try{savedDifficulty=difficultyKey(localStorage.getItem('foxfire-pace')??localStorage.getItem('metro-difficulty'));}catch{}
showCoverBest(savedDifficulty);$('difficulty-select').value=savedDifficulty;game?.setDifficulty?.(savedDifficulty);$('difficulty-label').textContent=DIFFICULTIES[savedDifficulty].name.toUpperCase()+' · LEVEL 1';$('difficulty-description').textContent=DIFFICULTIES[savedDifficulty].description;
$('difficulty-select').onchange=e=>{const key=difficultyKey(e.target.value);showCoverBest(key);game?.setDifficulty?.(key);try{localStorage.setItem('foxfire-pace',key);}catch{}$('difficulty-description').textContent=DIFFICULTIES[key].description;const active=game&&['running','paused','countdown'].includes(game.state);$('difficulty-note').textContent=active?'Applies to your next run. This run keeps its pace.':'Ready for your next run.';if(!active){lastLevel=-1;$('difficulty-label').textContent=DIFFICULTIES[key].name.toUpperCase()+' · LEVEL 1';}};
// Only preferences are persisted. Movement and energy totals live for one
// tab session and are never included in analytics events or score records.
function setupExercise(){
 let saved;
 try{saved=JSON.parse(localStorage.getItem('updraft-movement'));}catch{}
 const profile=game.profile=exerciseSettings(saved);
 const weight=$('weight'),unit=$('weight-unit'),effort=$('effort'),sensitivity=$('sensitivity');
 const scale=()=>profile.unit==='lb'?poundsPerKg:1;
 function display(){
  unit.value=profile.unit;
  weight.min=Math.ceil(20*scale());weight.max=Math.floor(350*scale());
  weight.value=Math.max(+weight.min,Math.min(+weight.max,+(profile.kg*scale()).toFixed(1)));
  effort.value=String(profile.met);
  sensitivity.value=String(profile.sensitivity);
  $('step-value').value=profile.sensitivity+'%';
  sensitivity.setAttribute('aria-valuetext',profile.sensitivity+'%');
 }
 function save(){
  display();
  try{localStorage.setItem('updraft-movement',JSON.stringify(profile));}catch{}
 }
 weight.onchange=()=>{
  if(!weight.value||!weight.validity.valid){display();return;}
  profile.kg=weight.valueAsNumber/scale();save();
 };
 unit.onchange=()=>{profile.unit=unit.value;save();};
 effort.onchange=()=>{profile.met=Number(effort.value);save();};
 sensitivity.oninput=()=>{profile.sensitivity=sensitivity.valueAsNumber;save();};
 $('reset-step').onclick=()=>{profile.sensitivity=100;save();};
 display();
}
if(game)setupExercise();
const distanceInput=$('camera-distance');
function chooseDistance(value,save=true){
 const distance=cameraDistance(value);
 distanceInput.value=distance;
 $('distance-setting').value=distance+'%';
 distanceInput.setAttribute('aria-valuetext',distance===0?'Very close':distance===100?'Very far':distance+'%');
 game?.setLens(distance);
 if(save)try{localStorage.setItem('updraft-view',String(distance));}catch{}
}
distanceInput.oninput=()=>chooseDistance(distanceInput.valueAsNumber);
$('reset-distance').onclick=()=>chooseDistance(defaultDistance);
let savedDistance;
try{savedDistance=localStorage.getItem('updraft-view');}catch{}
chooseDistance(savedDistance,false);
$('graphics-quality').onchange=e=>{game?.setQuality(e.target.value);try{localStorage.setItem('foxfire-graphics',e.target.value);}catch{}};
try{const q=localStorage.getItem('foxfire-graphics');if(['auto','fast','detail'].includes(q)){$('graphics-quality').value=q;game?.setQuality(q);}}catch{}
$('show-hitboxes').onchange=e=>game?.setHitboxes(e.target.checked);
function showSession(){
 const total=game?.session.kcal||0;
 $('session-kcal').textContent='≈'+total.toFixed(1)+' kcal';
 $('reset-session').disabled=total===0;
}
$('reset-session').onclick=()=>{
 game.session.kcal=0;
 showSession();
 overlay.querySelector('.session-total')?.remove();
};
function setDrawer(open){
 if(open)showSession();
 $('settings').hidden=!open;$('settings-button').setAttribute('aria-expanded',String(open));
 game?.setPreview(open?$('distance-preview'):null);
}
function toggleSettings(open){
 if(open){pause('Resume when you’re ready.');tracking?.gesture.reset();}
 setDrawer(open);
 if(open)$('settings-close').focus?.();else $('settings-button').focus?.();
}
$('settings-button').onclick=()=>toggleSettings($('settings').hidden);
$('settings-close').onclick=()=>toggleSettings(false);
function setPreviewCompact(compact){
 $('tracking-panel').classList.toggle('minimized',compact);
 $('hide-preview').textContent=compact?'+':'−';
 $('hide-preview').setAttribute('aria-label',compact?'Expand camera preview':'Minimize camera preview');
}
$('hide-preview').onclick=()=>setPreviewCompact(!$('tracking-panel').classList.contains('minimized'));
function audioUI(){
 const a=game?.audio;if(!a)return;
 const on=a.enabled&&a.context?.state==='running';
 $('sound-button').ariaLabel=on?'Mute sound':'Turn sound on';$('sound-button').title=$('sound-button').ariaLabel;
 $('sound-button').setAttribute('aria-pressed',String(a.enabled));$('sound-icon').setAttribute('href',a.enabled?'#i-sound':'#i-mute');
 $('music-toggle').checked=a.music;$('audio-volume').value=Math.round(a.volume*100);$('audio-status').textContent=a.status;
}
function saveAudio(){try{localStorage.setItem('foxfire-audio',JSON.stringify({enabled:game.audio.enabled,music:game.audio.music,volume:game.audio.volume}));}catch{}}
if(game?.audio){
 try{const saved=JSON.parse(localStorage.getItem('foxfire-audio')??localStorage.getItem('metro-audio'));if(saved&&typeof saved==='object'){if(typeof saved.enabled==='boolean')game.audio.setEnabled(saved.enabled);if(typeof saved.music==='boolean')game.audio.setMusic(saved.music);if(typeof saved.volume==='number')game.audio.setVolume(saved.volume);}}catch{}
 game.audio.onChange=audioUI;audioUI();
}
$('sound-button').onclick=()=>{const a=game?.audio;if(!a)return;if(a.enabled&&a.context?.state!=='running'){void a.unlock();return;}a.setEnabled(!a.enabled);if(a.enabled)void a.unlock();saveAudio();};
$('music-toggle').onchange=e=>{const a=game?.audio;if(!a)return;a.setMusic(e.target.checked);if(e.target.checked){a.setEnabled(true);void a.unlock();}saveAudio();};
$('audio-volume').oninput=e=>{game?.audio?.setVolume(Number(e.target.value)/100);saveAudio();};
$('fullscreen-button').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await shell.requestFullscreen();}catch{}};
const GAME_KEYS=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' ','a','d','w','s','A','D','W','S'];
window.addEventListener('keydown',e=>{
 if(!$('settings').hidden){if(e.key==='Escape'){e.preventDefault();toggleSettings(false);}return;}
 const typing=e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target.tagName==='SELECT';
 if(typing)return;
 if(e.key==='Escape'){e.preventDefault();if(game?.state==='running')pause();else if(game?.state==='paused')resume();return;}
 if(game?.state!=='running'){
  // Enter or Space on an open card (not already on a button) takes its main action.
  if((e.key==='Enter'||e.key===' ')&&!(e.target instanceof HTMLButtonElement)&&primaryAction&&!e.repeat){e.preventDefault();primaryAction();}
  return;
 }
 if(e.key.toLowerCase()==='v'&&!e.repeat&&!e.metaKey&&!e.altKey&&!e.ctrlKey){
  chooseDistance(nextDistance(game.lens));
  status('Camera distance '+distanceInput.getAttribute('aria-valuetext'));
  return;
 }
 if(GAME_KEYS.includes(e.key))e.preventDefault();
 if(e.repeat)return;
 switch(e.key.toLowerCase()){case 'arrowleft':case 'a':game.move(game.lane-1);break;case 'arrowright':case 'd':game.move(game.lane+1);break;case 'arrowup':case 'w':case ' ':game.jump();break;case 'arrowdown':case 's':game.duck();break;}
});
let touchStart;stage.addEventListener('pointerdown',e=>{if(game?.state==='running'&&e.target.tagName==='CANVAS'){touchStart={x:e.clientX,y:e.clientY};}});stage.addEventListener('pointerup',e=>{if(!touchStart||game?.state!=='running')return;const dx=e.clientX-touchStart.x,dy=e.clientY-touchStart.y;touchStart=null;if(Math.max(Math.abs(dx),Math.abs(dy))<20)return;if(Math.abs(dx)>Math.abs(dy))game.move(game.lane+Math.sign(dx));else if(dy<0)game.jump();else game.duck();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){game?.audio?.silence();tracking?.gesture.reset();pause('Your run paused while you were away.');}});
window.addEventListener('blur',()=>{pageActive=false;game?.audio?.silence();tracking?.gesture.reset();pause('Your run is paused. Come back when you’re ready.');});
window.addEventListener('focus',()=>{pageActive=true;tracking?.gesture.reset();});
window.addEventListener('pagehide',()=>{game?.audio?.silence();tracking?.stop();});
// Expose the same visible actions through the optional WebMCP browser API.
const context=document.modelContext;if(context?.registerTool){const lifecycle=new AbortController();for(const tool of [{name:'read_run_status',description:'Read the current run and camera status.',annotations:{readOnlyHint:true},inputSchema:{type:'object',properties:{},additionalProperties:false},execute:input=>{if(!input||Object.keys(input).length)throw new Error('No parameters expected');return {state:game?.state,score:game?.score||0,trailSeed:game?.seed,perfectTrails:game?.perfectTrails||0,distance:Math.floor(game?.distance||0),letters:game?.coins||0,route:game?.workout?'workout':game?.day?'daily':'endless',mode,difficulty:game?.difficulty,nextDifficulty:game?.selectedDifficulty,cameraReady:!!tracking?.ready};}},{name:'pause_run',description:'Pause the current run.',annotations:{readOnlyHint:false},inputSchema:{type:'object',properties:{},additionalProperties:false},execute:input=>{if(!input||Object.keys(input).length)throw new Error('No parameters expected');pause();return {state:game?.state};}}]){try{Promise.resolve(context.registerTool(tool,{signal:lifecycle.signal})).catch(()=>{});}catch{}}window.addEventListener('pagehide',()=>lifecycle.abort(),{once:true});}
