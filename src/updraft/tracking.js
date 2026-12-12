import {HandRaiseGesture,MotionInterpreter,poseMetrics} from './rules.js';
import {BodyPoseMapper} from './body-pose.js';
const $=id=>document.getElementById(id);
const connections=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,29],[29,31],[28,30],[30,32]];
export class CameraTracker {
 constructor(callbacks){this.callbacks=callbacks;this.motion=new MotionInterpreter();this.gesture=new HandRaiseGesture();this.ready=false;this.inFrame=false;this.active=false;this.busy=false;this.lastValid=0;this.lastVideo=-1;this.session=0;this.video=$('camera-video');this.canvas=$('pose-canvas');this.ctx=this.canvas.getContext('2d');
  this.previewVisible=true;
  if(typeof IntersectionObserver!=='undefined'){
   this.previewObserver=new IntersectionObserver(([entry])=>{this.previewVisible=entry.isIntersecting;});
   this.previewObserver.observe(this.canvas);
  }
  this.visibilityChanged=()=>{if(!document.hidden&&this.active){this.lastResultAt=performance.now();if(this.busy)this.inferenceStarted=performance.now();}if(this.streamCapture)this.worker?.postMessage({type:'visibility',hidden:document.hidden});};document.addEventListener('visibilitychange',this.visibilityChanged);}
 get canControl(){return this.ready&&this.inFrame&&performance.now()-this.lastValid<250;}
 message(text,error=false){if(this.lastMessage===text&&this.lastError===error)return;this.lastMessage=text;this.lastError=error;$('camera-message').textContent=text;$('camera-message').classList.toggle('error',error);}
 tag(text,live=false){if(this.lastTag===text&&this.lastLive===live)return;this.lastTag=text;this.lastLive=live;$('camera-tag').textContent=text;$('camera-tag').classList.toggle('live',live);}
 async enable(){
  if(this.active){if(!this.ready)this.recalibrate();return;}
  if(!window.isSecureContext)throw new Error('Camera access needs a secure connection. Open the published app or localhost.');
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('This browser cannot access a camera. Try opening the app in Chrome or Safari.');
  const session=++this.session;this.active=true;this.ready=false;this.tag('CONNECTING');
  try{
   this.message('Allow camera access to start. Video is processed only on this device.');
   const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:60,max:60}}});
   if(session!==this.session){stream.getTracks().forEach(t=>t.stop());return;}
   this.stream=stream;this.video.srcObject=stream;await this.video.play();
   for(const track of stream.getVideoTracks())track.addEventListener('ended',()=>{if(this.active){this.stop();this.message('Camera disconnected. Reconnect it and enable the camera again.',true);}});
   $('camera-placeholder').hidden=true;$('preview-label').hidden=false;$('camera-actions').hidden=false;$('camera-button').hidden=true;
   this.message('Loading motion tracking. This can take a moment…');
   await new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./pose-worker.js?v=signal-run-11a',import.meta.url));this.worker=worker;
    const timeout=setTimeout(()=>reject(new Error('Motion tracking took too long to load. Please retry.')),45000);
    this.cancelInit=()=>{clearTimeout(timeout);reject(new Error('Camera setup cancelled.'));};
    worker.onerror=()=>{clearTimeout(timeout);reject(new Error('Motion tracking could not start. Try a current Chrome or Safari browser.'));};
    worker.onmessage=({data})=>{if(data.type==='ready'){this.workerProcessesTracks=!!data.trackProcessor;this.directFrames=!!data.directFrames&&typeof VideoFrame!=='undefined';clearTimeout(timeout);this.cancelInit=null;resolve();}else if(data.type==='error'){clearTimeout(timeout);reject(new Error('Motion tracking could not load. Please retry.'));}};
    worker.postMessage({type:'init'});
   });
   if(session!==this.session)return;
   this.worker.onmessage=({data})=>{
    if(session!==this.session||!this.active)return;
    this.busy=false;this.inferenceStarted=0;this.lastResultAt=performance.now();
    if(data.type==='pose'){
     if(data.capturePath==='track')this.worker.postMessage({type:'pose-ack'});
     const processingMs=performance.now()-data.timestamp;
     if(data.frameUnsupported)this.directFrames=false;
     // Dispatch first: preview, UI and pose processing cannot hold the next frame.
     void this.capture();
     if(data.landmarks&&processingMs<250)this.callbacks.onPerformance?.({processingMs,inferenceMs:data.inferenceMs,backend:data.backend,capturePath:data.capturePath,cameraFps:this.cameraFps});
     // Never apply an old movement after a stalled inference or tab switch.
     this.handlePose(!document.hidden&&processingMs<250?data.landmarks:null,data.worldLandmarks,data.timestamp);

    }else if(data.type==='stream-fallback'){
     if(this.streamCapture){
      this.streamCapture=false;this.processorTrack?.stop();this.processorTrack=null;
      this.directFrames=false;this.lastVideo=-1;this.scheduleVideo();void this.capture();
     }
    }else if(data.type==='error'){this.stop();this.message('The motion tracker stopped. Enable the camera to retry.',true);}
   };
   this.worker.onerror=()=>{this.stop();this.message('The motion tracker stopped. Enable the camera to retry.',true);};
   this.recalibrate();this.startTrackCapture();this.lastResultAt=performance.now();this.lastValid=performance.now();this.lastVideo=-1;this.scheduleVideo();this.tick();
  }catch(error){if(session!==this.session)return;this.stop();const messages={NotAllowedError:'Camera access was denied. Allow it in your browser’s site settings, then retry.',NotFoundError:'No camera found. Connect a camera or try keyboard controls.',NotReadableError:'Your camera is busy. Close other apps using it, then retry.',OverconstrainedError:'This camera is not available. Try a different camera.'};throw new Error(messages[error.name]||error.message||'Could not start the camera. Please retry.');}
 }
 startTrackCapture(){
  this.streamRecoveryAt=null;this.streamCapture=false;this.cameraFps=this.stream?.getVideoTracks()[0]?.getSettings?.().frameRate;
  // Some browsers expose the native track reader only inside a worker.
  if(this.workerProcessesTracks&&typeof MediaStreamTrackProcessor==='undefined'){
   let track;
   try{
    track=this.stream.getVideoTracks()[0].clone();
    this.worker.postMessage({type:'camera-track',track,timeOrigin:performance.timeOrigin},[track]);
    this.streamCapture=true;
    this.visibilityChanged();
    return;
   }catch{track?.stop();}
  }
  if(typeof MediaStreamTrackProcessor==='undefined')return;
  try{
   this.processorTrack=this.stream.getVideoTracks()[0].clone();
   const processor=new MediaStreamTrackProcessor({track:this.processorTrack,maxBufferSize:1});
   this.worker.postMessage({type:'stream',readable:processor.readable,timeOrigin:performance.timeOrigin||0},[processor.readable]);
   this.streamCapture=true;this.visibilityChanged();
  }catch{this.streamCapture=false;this.processorTrack?.stop();this.processorTrack=null;}
 }
 recalibrate(){this.ready=false;this.inFrame=false;this.motion.reset();this.bodyMapper=new BodyPoseMapper();this.gesture.reset();$('calibration-fill').style.width='0%';this.tag('FINDING YOU');this.message('Fit your shoulders, hips and feet in the frame. Stand upright and hold still.');this.callbacks.onLost();}
 scheduleVideo(){
  if(!this.active||this.streamCapture||!this.video.requestVideoFrameCallback)return;
  this.videoFrame=this.video.requestVideoFrameCallback((now,metadata)=>{
   if(!this.active)return;
   this.videoFrameInfo=metadata;
   void this.capture();
   this.scheduleVideo();
  });
 }
 tick(){
  if(!this.active)return;const now=performance.now();
  if(this.streamCapture&&!document.hidden&&now-this.lastResultAt>1600&&
     (this.streamRecoveryAt==null||this.streamRecoveryAt<this.lastResultAt)){
   this.streamRecoveryAt=now;
   this.worker.postMessage({type:'cancel-stream'});
  }
  if(!document.hidden&&((this.busy&&now-this.inferenceStarted>6000)||(this.streamCapture&&now-this.lastResultAt>6000))){this.stop();this.message('Motion tracking is not responding. Enable the camera to retry.',true);return;}
  if(now-this.lastValid>250){this.gesture.reset();if(this.ready){this.ready=false;this.inFrame=false;this.callbacks.onLost();}if(this.motion.baseline){this.tag('STEP INTO VIEW');this.message('Tracking paused. Bring your whole body back into the frame.');}}
  if(!this.video.requestVideoFrameCallback)void this.capture();
  if(this.active)this.frame=requestAnimationFrame(()=>this.tick());
 }
 async capture(){
  if(!this.active||this.streamCapture||this.busy||document.hidden||this.video.readyState<2||this.video.currentTime===this.lastVideo)return;
  const session=this.session,now=performance.now();
  // Local webcams can expose the sensor capture time through the video callback.
  // Use it only for the matching frame and in the local performance clock.
  const info=this.videoFrameInfo;
  const captureTime=info&&Math.abs(info.mediaTime-this.video.currentTime)<.008&&
   Number.isFinite(info.captureTime)&&info.captureTime<=now&&now-info.captureTime<1000?info.captureTime:now;
  this.busy=true;this.inferenceStarted=now;this.lastVideo=this.video.currentTime;
  try{
   // Transfer the decoder's frame handle synchronously. Its GPU upload
   // goes straight to the detector, without an awaited bitmap copy or 2D canvas.
   let bitmap,frame;
   if(this.directFrames){
    try{frame=new VideoFrame(this.video,{timestamp:Math.round(now*1000)});}
    catch{this.directFrames=false;}
   }
   if(!frame){
    const scale=Math.min(1,384/(this.video.videoWidth||640));
    bitmap=await createImageBitmap(this.video,{resizeWidth:Math.round((this.video.videoWidth||640)*scale),resizeHeight:Math.round((this.video.videoHeight||480)*scale),resizeQuality:'low'});
   }
   const image=frame||bitmap;
   if(!this.active||session!==this.session||document.hidden){image.close();if(session===this.session)this.busy=false;return;}
   try{this.worker.postMessage({type:'frame',...(frame?{frame}:{bitmap}),timestamp:captureTime},[image]);}
   catch(error){image.close();this.directFrames=false;throw error;}
  }catch{if(session===this.session){this.busy=false;this.handlePose(null);}}
 }
 handlePose(points,world,capturedAt=performance.now()){
  if(!this.active)return;
  // Apply controls before drawing the preview. Batch preview work into the
  // next repaint so it cannot delay the next camera capture.
  this.previewPoints=points;
  if(this.previewVisible&&!this.previewFrame&&performance.now()-(this.lastPreview||0)>=66)this.previewFrame=requestAnimationFrame(()=>{this.previewFrame=null;this.lastPreview=performance.now();if(this.active)this.draw(this.previewPoints);});
  const now=performance.now(),metrics=poseMetrics(points),calibrated=!!this.motion.baseline;
  // Calibration and hand raises need a clear view of the whole body. Once
  // calibrated, play continues through crouches and side-on turns: the mapper
  // only needs the torso in view and places limbs the model cannot see.
  const mapped=calibrated&&!!this.callbacks.onBodyPose;
  const body=mapped?this.bodyMapper.update(points,world,this.motion.baseline,capturedAt,(this.video.videoWidth||640)/(this.video.videoHeight||480),this.callbacks.sensitivity?.()):null;
  this.inFrame=mapped?!!body:!!metrics;
  if(!this.inFrame){
   this.gesture.reset();this.callbacks.onHandProgress?.({progress:0,needsLowering:true});
   if(!calibrated){this.motion.calibrate(null,now);$('calibration-fill').style.width='0%';this.tag('FINDING YOU');this.message('Step back until your shoulders, hips and feet are visible.');}
   else if(points)this.message('Keep your shoulders, hips and feet in the frame so your body can be tracked.');
   return;
  }
  if(body){body.receivedAt=now;this.callbacks.onBodyPose(body);}
  this.lastValid=now;
  if(!this.motion.baseline){const progress=this.motion.calibrate(metrics,now);$('calibration-fill').style.width=`${progress*100}%`;this.tag('CALIBRATING');this.message(progress===0?'Stand upright and keep your whole body in view.':`Hold still… ${Math.max(1,Math.ceil((1-progress)*2.4))} seconds to find your center.`);if(progress<1)return;}
  if(!this.ready){this.ready=true;this.motion.filtered=null;this.gesture.reset();this.tag('TRACKING',true);this.message('Tracking your movements. Keep your whole body in view.');$('calibration-fill').style.width='0%';this.callbacks.onReady();}
  // Legacy movement labels are optional; body-controlled play consumes joints.
  if(metrics&&this.callbacks.onMove){const move=this.motion.update(metrics,now);if(move)this.callbacks.onMove(move);}
  if(this.callbacks.canUseHandsFree?.()){
    const gesture=this.gesture.update(metrics,now);
    this.callbacks.onHandProgress?.(gesture);
    if(gesture.triggered)this.callbacks.onHandRaise?.();
  }else this.gesture.reset();
 }
 draw(points){
  const width=this.video.videoWidth||640,height=this.video.videoHeight||480;
  // Match object-fit: contain exactly so landmark overlays stay aligned.
  const rect=this.canvas.getBoundingClientRect(),scale=Math.min(rect.width/width,rect.height/height);
  const w=Math.round(rect.width*2),h=Math.round(rect.height*2);if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
  const c=this.ctx;c.clearRect(0,0,w,h);if(!points)return;
  const ox=(rect.width-width*scale)/2,oy=(rect.height-height*scale)/2;
  const p=i=>[(ox+(1-points[i].x)*width*scale)*2,(oy+points[i].y*height*scale)*2];
  c.strokeStyle='#d6fc75';c.fillStyle='#ecffba';c.lineWidth=3;c.lineCap='round';
  for(const [a,b] of connections){if((points[a].visibility??0)<.5||(points[b].visibility??0)<.5)continue;c.beginPath();c.moveTo(...p(a));c.lineTo(...p(b));c.stroke();}
  for(const i of [11,12,13,14,15,16,23,24,25,26,27,28]){if((points[i].visibility??0)<.5)continue;c.beginPath();c.arc(...p(i),4,0,Math.PI*2);c.fill();}
 }
 stop(){
  ++this.session;this.cancelInit?.();this.cancelInit=null;this.active=false;this.ready=false;this.inFrame=false;this.busy=false;this.video.cancelVideoFrameCallback?.(this.videoFrame);cancelAnimationFrame(this.frame);cancelAnimationFrame(this.previewFrame);this.previewFrame=null;this.previewPoints=null;this.videoFrameInfo=null;this.processorTrack?.stop();this.processorTrack=null;this.streamCapture=false;this.worker?.terminate();this.worker=null;this.stream?.getTracks().forEach(track=>track.stop());this.stream=null;this.video.srcObject=null;this.motion.reset();this.gesture.reset();this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);
  $('camera-placeholder').hidden=false;$('preview-label').hidden=true;$('camera-actions').hidden=true;$('camera-button').hidden=false;$('camera-button').disabled=false;$('calibration-fill').style.width='0%';this.tag('CAMERA OFF');this.message('Stand back so your whole body fits in the frame.');$('motion-label').textContent='WAITING FOR YOU';for(const name of ['left','right','jump','duck'])$('detect-'+name).classList.remove('active');this.callbacks.onOff();
 }
}
