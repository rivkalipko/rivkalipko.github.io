import {Runner} from './engine.js';
import {runDifficulty,DIFFICULTIES,difficultyKey} from './rules.js';
import {icon,gameHud} from './trail-hud.js';
import {editions,editionKey} from './editions.js';
const $=id=>document.getElementById(id);
const key=editionKey(window.location?.search),edition={key,...editions[key]};
document.title=key==='paper'?edition.title:edition.title+' · Brushbolt';
$('setting').textContent=edition.setting;
$('cover-title').textContent=edition.title;
$('intro').textContent=edition.intro;
$('track-name').textContent=' · '+edition.music;
$('edition-select').value=key;
if(key!=='paper'){
 const art=document.querySelector('.cover-art');
 art.style.backgroundImage='url(./assets/cover-'+key+'.webp?v=leaf-16)';
 art.setAttribute('aria-label',edition.setting+' game scene');
}
$('shell').style.setProperty?.('--print',edition.css);
let mode='keyboard',countdownTimer=null,tracking=null,flashTimer,enabling=false,pendingCameraStart=false;
let handsFreeAction=null,countdown=null,pageActive=true,lastObstacle='barrier';
const overlay=$('overlay');
const formatter=new Intl.NumberFormat();
function recordKey(difficulty,input){return ['motion-score-v1',key,difficultyKey(difficulty),input].join('-');}
function readBest(difficulty,input){
 try{const n=Number(localStorage.getItem(recordKey(difficulty,input)));return Number.isSafeInteger(n)&&n>0?n:0;}catch{return 0;}
}
function showCoverBest(difficulty){
 const label=$('cover-best');if(!label)return;
 const camera=readBest(difficulty,'camera'),keyboard=readBest(difficulty,'keyboard');
 const entries=[];if(camera)entries.push('Camera '+formatter.format(camera));if(keyboard)entries.push('Keyboard '+formatter.format(keyboard));
 label.hidden=!entries.length;label.textContent='Best · '+entries.join(' / ');
}
let resultRun=null;
const updateHud=gameHud(key);
$('coin-icon').innerHTML=icon(key==='paper'?'leaf':'coin');
$('music-credit').hidden=key!=='paper';
let game,lastDistance=-1,lastCoins=-1,lastMotionLabel='',lastLevel=-1,lastPerfAt=0;
try{game=new Runner($('game-canvas'),g=>{
 const score=formatter.format(g.score||0);
 if($('score-value').textContent!==score)$('score-value').textContent=score;
 const distance=Math.floor(g.distance);
 if(distance!==lastDistance){lastDistance=distance;$('distance-value').textContent=distance;}
 if(g.coins!==lastCoins){if(g.coins>lastCoins&&lastCoins>=0)pulse('coins');lastCoins=g.coins;$('coins').textContent=g.coins;}
 const {level}=runDifficulty(g.elapsed,g.difficulty);if(level!==lastLevel){lastLevel=level;$('difficulty-label').textContent=`${DIFFICULTIES[difficultyKey(g.difficulty)].name.toUpperCase()} · LEVEL ${level}`;}
 updateHud(g);
 if(g.scenery&&$('district-label').textContent!==g.scenery.districtLabel)$('district-label').textContent=g.scenery.districtLabel;
},kind=>showEnd(kind),edition);game.covered=true;}catch(e){$('intro').textContent='Open this game in a browser with WebGL enabled to play.';$('hero-camera').disabled=true;$('keyboard-start').disabled=true;console.error(e);}
function pulse(id){if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;$(id).animate?.([{transform:'scale(1)',opacity:.65},{transform:'scale(1.12)',opacity:1},{transform:'scale(1)',opacity:1}],{duration:300});}
function status(text){$('game-status').textContent=text;}
function flash(text,art){const node=$('move-flash');if(art){node.innerHTML=icon(art);node.title=text;}else{node.textContent=text;}$('move-flash').classList.add('visible');clearTimeout(flashTimer);flashTimer=setTimeout(()=>$('move-flash').classList.remove('visible'),600);}
function showCard(title,copy,button,action,secondary){game.covered=false;overlay.classList.remove('cover');overlay.hidden=false;overlay.innerHTML=`<div class="start-card"><span class="start-eyebrow">${edition.title}</span><h2>${title}</h2><div class="card-copy">${copy}</div><button class="button primary" id="overlay-action">${button}</button>${secondary?'<button class="text-button" id="overlay-secondary">'+secondary.label+'</button>':''}</div>`;$('overlay-action').onclick=action;if(secondary)$('overlay-secondary').onclick=secondary.action;}
function armHandsFree(action){handsFreeAction=action;tracking?.gesture.reset();}
function handPrompt(action){
 const verb=action==='resume'?'resume':action==='replay'?'run again':'start';
 return `<div class="hand-prompt"><strong>Raise either hand to ${verb}</strong><span id="hand-hint">Lower your hand, then hold it above your shoulder.</span><div id="hand-progress" class="hand-progress" role="progressbar" aria-label="Hand raise hold" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="hand-fill"></span></div></div>`;
}
function canUseHandsFree(){return !!(handsFreeAction&&mode==='camera'&&tracking?.canControl&&game&&['idle','paused','over'].includes(game.state)&&pageActive&&!document.hidden);}
function enterRunning(){
 $('settings').hidden=true;$('settings-button').setAttribute('aria-expanded','false');
 $('tracking-panel').classList.toggle('minimized',mode==='camera');
 $('hide-preview').textContent=mode==='camera'?'+':'−';
 game.audio?.setRunning(true);game.audio?.effect('start');game.setControlMode(mode);lastLevel=-1;$('difficulty-note').textContent=game.selectedDifficulty===game.difficulty?'Change difficulty for your next run.':'Applies to your next run.';
 overlay.hidden=true;armHandsFree(null);$('pause-button').disabled=false;
 $('pause-button').textContent='Ⅱ';$('pause-button').ariaLabel='Pause run';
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
 game.covered=false;countdown={action,seed,previous:game.state,deadline:performance.now()+3000};
 game.state='countdown';game.audio?.setRunning(false);armHandsFree(null);$('pause-button').disabled=true;status('Get ready');
 let shown=0;
 const tick=()=>{
  if(!countdown)return;
  if(!pageActive||document.hidden||(mode==='camera'&&!tracking?.canControl)){cancelCountdown();return;}
  const remaining=Math.ceil((countdown.deadline-performance.now())/1000);
  if(remaining<=0){
   const {action,seed}=countdown;clearInterval(countdownTimer);countdownTimer=null;countdown=null;
   if(action==='resume')game.state='running';else{const difficulty=seed===undefined?undefined:resultRun?.difficulty;resultRun=null;game.start(seed,difficulty);}
   enterRunning();return;
  }
  if(remaining===shown)return;shown=remaining;game.audio?.effect('count',{index:remaining});
  overlay.classList.remove('cover');overlay.hidden=false;
  overlay.innerHTML=`<div class="start-card"><span class="start-eyebrow">${action==='resume'?'BACK TO YOUR RUN':mode==='camera'?'YOU ARE THE CONTROLLER':'KEYBOARD MODE'}</span><h2>${remaining}</h2><p>${mode==='camera'?'Lower your hand and get ready.':'Arrows to move · ↑ jump · ↓ duck'}</p><button class="text-button" id="cancel-countdown">Cancel</button></div>`;
  $('cancel-countdown').onclick=cancelCountdown;
 };
 countdownTimer=setInterval(tick,100);tick();
}
function start(modeChoice=mode,seed){
 if(!game||game.state==='countdown')return;
 if(modeChoice==='camera'&&!tracking?.canControl)return;
 void game.audio?.unlock();mode=modeChoice;game.setControlMode(mode);pendingCameraStart=false;beginCountdown('start',seed);
}
function showReady(){
 armHandsFree(null);$('pause-button').disabled=true;
 if(mode==='camera'&&tracking?.active){
  armHandsFree('start');
  showCard('Raise a hand.<br><em>Let’s run.</em>',tracking.ready?handPrompt('start'):'Fit your whole body in the frame and hold still.<br>Then raise a hand to start.','Start moving',()=>start('camera'),{label:'Play with keyboard',action:()=>start('keyboard')});
 }else showCard(edition.title,edition.intro+' Step sideways, jump and duck to play.','Enable camera',enableCamera,{label:'Play with keyboard',action:()=>start('keyboard')});
}
function showPause(reason='Take a breather.'){
 armHandsFree(mode==='camera'?'resume':null);$('pause-button').disabled=false;
 $('pause-button').textContent='▶';$('pause-button').ariaLabel='Resume run';status('Run paused');
 const instruction=mode==='camera'?`<p>${tracking?.ready?reason:'Bring your whole body into view and wait for tracking.'}</p>${handPrompt('resume')}`:reason;
 showCard('Catch your<br><em>breath.</em>',instruction,'Resume run',resume,{label:mode==='camera'?'Switch to keyboard':'Start a new run',action:()=>start('keyboard')});
}
function pause(reason='Take a breather.'){
 if(countdown){cancelCountdown();return;}
 if(!game||!['running','paused'].includes(game.state))return;
 game.state='paused';game.audio?.setRunning(false);game.ducking=false;showPause(reason);
}
function resume(){
 if(game?.state!=='paused')return;void game.audio?.unlock();
 if(mode==='camera'){beginCountdown('resume');return;}
 game.state='running';enterRunning();
}
function showEnd(kind){
 lastObstacle=kind;armHandsFree(mode==='camera'?'replay':null);$('pause-button').disabled=true;status('Nice moving. Ready for another?');
 const forest=key==='paper',hint=kind==='bramble'?'Step into the neighboring lane to pass the thicket.':kind==='sign'?(forest?'Duck until the flowering branch has passed.':'Duck until the overhead obstacle has passed.'):(forest?'Jump the fallen log, or take an open lane.':'Jump the low obstacle, or take an open lane.');
 const score=game.score||0,metres=Math.floor(game.distance);
 if(!resultRun){
  const previous=readBest(game.difficulty,mode),best=Math.max(previous,score);
  resultRun={previous,best,difficulty:game.difficulty,input:mode};
  try{
   if(score>previous)localStorage.setItem(recordKey(game.difficulty,mode),String(score));
   const old='metro-best-'+difficultyKey(game.difficulty)+'-'+mode;
   localStorage.setItem(old,String(Math.max(metres,Number(localStorage.getItem(old))||0)));
  }catch{}
 }
 const {previous,best}=resultRun;
 const title=previous&&score>previous?'Personal best!':'Run complete';
 const copy='<div class="finish-score"><strong>'+formatter.format(score)+'</strong><span>points</span></div><p class="best-result">Best '+formatter.format(best)+' · '+DIFFICULTIES[difficultyKey(resultRun.difficulty)].name+' · '+resultRun.input+'</p><div class="result-grid"><div><strong>'+metres+' m</strong><span>distance</span></div><div><strong>'+game.coins+'</strong><span>coins</span></div><div><strong>'+(game.perfectTrails||0)+'</strong><span>perfect trails</span></div><div><strong>'+(game.powers?.bestStreak||0)+'</strong><span>best streak</span></div></div><p>'+hint+'</p>';
 showCard(title,copy+(mode==='camera'?handPrompt('replay'):''),'Retry this trail',()=>start(mode,game.seed),{label:'New trail',action:()=>start(mode)});

}
function cameraReady(){
 if(pendingCameraStart){pendingCameraStart=false;mode='camera';game.setControlMode(mode);game.state='idle';showReady();return;}
 if(mode!=='camera')return;
 if(game?.state==='paused')showPause();else if(game?.state==='over')showEnd(lastObstacle);else if(game?.state==='idle')showReady();
}
async function enableCamera(){
 if(enabling||!game)return;
 $('settings').hidden=true;$('settings-button').setAttribute('aria-expanded','false');
 $('tracking-panel').hidden=false;$('tracking-panel').classList.remove('minimized');$('hide-preview').textContent='−';enabling=true;void game.audio?.unlock();
 pause();pendingCameraStart=true;armHandsFree(null);$('camera-button').disabled=true;
 $('camera-message').textContent='Loading your motion tracker…';
 try{
  const {CameraTracker}=await import('./tracking.js');
  tracking??=new CameraTracker({
   onPerformance:stats=>{if(game)game.poseCostMs=(game.poseCostMs??stats.processingMs)*.85+stats.processingMs*.15;const now=performance.now();if(now-lastPerfAt<500)return;lastPerfAt=now;$('performance-readout').textContent=`${Math.round(stats.processingMs)} ms pose processing · ${Math.round(1000/(game?.frameMs||16.7))} fps${stats.backend?' · '+stats.backend:''}${stats.capturePath==='track'?' · direct camera':''}`;},
   onBodyPose:pose=>{
    if(mode!=='camera')return;
    game.setBodyPose(pose);
    const duck=pose.joints.head.y<1.65;
    for(const name of ['left','right','jump','duck'])$('detect-'+name).classList.toggle('active',name==='left'?pose.x<-.3:name==='right'?pose.x>.3:name==='jump'?pose.lift>.08:duck);
    const label=duck?'BENDING':pose.lift>.08?'FEET UP':'LIVE BODY TRACKING';
    if(label!==lastMotionLabel){lastMotionLabel=label;$('motion-label').textContent=label;}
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
   onLost:()=>{if(mode==='camera')pause('Tracking paused. Bring your whole body back into the frame.');},
   onOff:()=>{$('tracking-panel').hidden=true;if(mode==='camera'){pause('Camera is off. Enable it again or start a keyboard run.');armHandsFree(null);}
    pendingCameraStart=false;lastMotionLabel='';$('performance-readout').textContent='Enable camera to see pose processing time.';if(game?.state==='idle')showReady();}
  });
  await tracking.enable();
  if(!pendingCameraStart)return;
  if(tracking.ready)cameraReady();
  else if(tracking.active)showCard('Step into<br><em>the frame.</em>','Stand back until your whole body is visible.<br>Hold still to calibrate, then raise a hand to start.','Try with keyboard',()=>start('keyboard'));
 }catch(e){$('tracking-panel').hidden=false;pendingCameraStart=false;$('camera-message').textContent=e.message;$('camera-message').classList.add('error');}
 finally{enabling=false;$('camera-button').disabled=false;}
}
$('hero-camera').onclick=enableCamera;$('camera-button').onclick=enableCamera;$('keyboard-start').onclick=()=>start('keyboard');$('pause-button').onclick=()=>game?.state==='paused'?resume():pause();$('recalibrate').onclick=()=>{pause('Hold still while your camera recalibrates.');tracking?.recalibrate();};$('camera-off').onclick=()=>tracking?.stop();
let savedDifficulty='normal';try{savedDifficulty=difficultyKey(localStorage.getItem('metro-difficulty'));}catch{}
showCoverBest(savedDifficulty);$('difficulty-select').value=savedDifficulty;game?.setDifficulty?.(savedDifficulty);$('difficulty-label').textContent=DIFFICULTIES[savedDifficulty].name.toUpperCase()+' · LEVEL 1';$('difficulty-description').textContent=DIFFICULTIES[savedDifficulty].description;
$('difficulty-select').onchange=e=>{const key=difficultyKey(e.target.value);showCoverBest(key);game?.setDifficulty?.(key);try{localStorage.setItem('metro-difficulty',key);}catch{}$('difficulty-description').textContent=DIFFICULTIES[key].description;const active=game&&['running','paused','countdown'].includes(game.state);$('difficulty-note').textContent=active?'Applies to your next run. Your current run keeps its difficulty.':'Ready for your next run.';if(!active){lastLevel=-1;$('difficulty-label').textContent=DIFFICULTIES[key].name.toUpperCase()+' · LEVEL 1';}};
$('graphics-quality').onchange=e=>game?.setQuality(e.target.value);
$('show-hitboxes').onchange=e=>game?.setHitboxes(e.target.checked);
function toggleSettings(open){
 if(open)pause('Resume when you’re ready.');
 $('settings').hidden=!open;$('settings-button').setAttribute('aria-expanded',String(open));
 if(open)$('settings-close').focus?.();else $('settings-button').focus?.();
}
$('settings-button').onclick=()=>toggleSettings($('settings').hidden);
$('settings-close').onclick=()=>toggleSettings(false);
$('hide-preview').onclick=()=>{const compact=$('tracking-panel').classList.toggle('minimized');$('hide-preview').textContent=compact?'+':'−';$('hide-preview').setAttribute('aria-label',compact?'Expand camera preview':'Minimize camera preview');};
$('edition-select').onchange=e=>{const next=e.target.value;if(Object.hasOwn(editions,next))window.location.assign(next==='paper'?'./':'./?edition='+next);};
function audioUI(){
 const a=game?.audio;if(!a)return;
 $('sound-button').ariaLabel=a.enabled&&a.context?.state==='running'?'Mute all sound':'Enable sound';$('sound-button').title=$('sound-button').ariaLabel;
 $('sound-button').setAttribute('aria-pressed',String(a.enabled));$('sound-icon').textContent=a.enabled?'♫':'♪';
 $('music-toggle').checked=a.music;$('audio-volume').value=Math.round(a.volume*100);$('audio-status').textContent=a.status;
}
function saveAudio(){try{localStorage.setItem('metro-audio',JSON.stringify({enabled:game.audio.enabled,music:game.audio.music,volume:game.audio.volume}));}catch{}}
if(game?.audio){
 try{const saved=JSON.parse(localStorage.getItem('metro-audio'));if(saved&&typeof saved==='object'){if(typeof saved.enabled==='boolean')game.audio.setEnabled(saved.enabled);if(typeof saved.music==='boolean')game.audio.setMusic(saved.music);if(typeof saved.volume==='number')game.audio.setVolume(saved.volume);}}catch{}
 game.audio.onChange=audioUI;audioUI();
}
$('sound-button').onclick=()=>{const a=game?.audio;if(!a)return;if(a.enabled&&a.context?.state!=='running'){void a.unlock();return;}a.setEnabled(!a.enabled);if(a.enabled)void a.unlock();saveAudio();};
$('music-toggle').onchange=e=>{const a=game?.audio;if(!a)return;a.setMusic(e.target.checked);if(e.target.checked){a.setEnabled(true);void a.unlock();}saveAudio();};
$('audio-volume').oninput=e=>{game?.audio?.setVolume(Number(e.target.value)/100);saveAudio();};
$('fullscreen-button').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.querySelector('.game-shell').requestFullscreen();}catch{flash('Fullscreen unavailable');}};
window.addEventListener('keydown',e=>{if(!$('settings').hidden){if(e.key==='Escape'){e.preventDefault();toggleSettings(false);}return;}if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target.tagName==='SELECT')return;if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' ','Escape','a','d','w','s'].includes(e.key))e.preventDefault();if(e.key==='Escape'){if(game?.state==='running')pause();else if(game?.state==='paused')resume();return;}if(e.repeat||game?.state!=='running')return;switch(e.key.toLowerCase()){case 'arrowleft':case 'a':game.move(game.lane-1);flash('Left','left');break;case 'arrowright':case 'd':game.move(game.lane+1);flash('Right','right');break;case 'arrowup':case 'w':case ' ':if(game.jump())flash('Jump','jump');break;case 'arrowdown':case 's':game.duck();flash('Duck','duck');break;}});
let touchStart;$('viewport').addEventListener('pointerdown',e=>{if(game?.state==='running'&&e.target.tagName==='CANVAS'){touchStart={x:e.clientX,y:e.clientY};}});$('viewport').addEventListener('pointerup',e=>{if(!touchStart||game?.state!=='running')return;const dx=e.clientX-touchStart.x,dy=e.clientY-touchStart.y;touchStart=null;if(Math.max(Math.abs(dx),Math.abs(dy))<20)return;if(Math.abs(dx)>Math.abs(dy))game.move(game.lane+Math.sign(dx));else if(dy<0)game.jump();else game.duck();});$('game-canvas').style.touchAction='none';
document.addEventListener('visibilitychange',()=>{if(document.hidden){game?.audio?.silence();tracking?.gesture.reset();pause('Your run was paused while you were away.');}});
window.addEventListener('blur',()=>{pageActive=false;game?.audio?.silence();tracking?.gesture.reset();pause('Your run is paused. Come back when you’re ready.');});
window.addEventListener('focus',()=>{pageActive=true;tracking?.gesture.reset();});
window.addEventListener('pagehide',()=>{game?.audio?.silence();tracking?.stop();});
// Expose the same visible actions through the optional WebMCP browser API.
const context=document.modelContext;if(context?.registerTool){const lifecycle=new AbortController();for(const tool of [{name:'read_run_status',description:'Read the current motion-controlled run and camera status.',annotations:{readOnlyHint:true},inputSchema:{type:'object',properties:{},additionalProperties:false},execute:input=>{if(!input||Object.keys(input).length)throw new Error('No parameters expected');return {state:game?.state,score:game?.score||0,trailSeed:game?.seed,perfectTrails:game?.perfectTrails||0,distance:Math.floor(game?.distance||0),coins:game?.coins||0,mode,difficulty:game?.difficulty,nextDifficulty:game?.selectedDifficulty,cameraReady:!!tracking?.ready};}},{name:'pause_run',description:'Pause the current motion-controlled run.',annotations:{readOnlyHint:false},inputSchema:{type:'object',properties:{},additionalProperties:false},execute:input=>{if(!input||Object.keys(input).length)throw new Error('No parameters expected');pause();return {state:game?.state};}}]){try{Promise.resolve(context.registerTool(tool,{signal:lifecycle.signal})).catch(()=>{});}catch{}}window.addEventListener('pagehide',()=>lifecycle.abort(),{once:true});}
