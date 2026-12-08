let detector,createDetector,delegate='CPU',streamReader=null,hidden=false,lastInferenceAt=-1,poseOutstanding=false,pendingPose=null;
function deliverPose(message,stream){
 if(!stream){self.postMessage(message);return;}
 if(poseOutstanding){pendingPose=message;return;}
 poseOutstanding=true;self.postMessage(message);
}
async function infer(data){
 const image=data.frame||data.bitmap;
 try{
  if(!detector)throw new Error('Tracker is not ready');
  const started=performance.now();lastInferenceAt=Math.max(data.timestamp,lastInferenceAt+.001);
  const result=detector.detectForVideo(image,lastInferenceAt),inferenceMs=performance.now()-started;
  deliverPose({type:'pose',landmarks:result.landmarks[0]??null,worldLandmarks:result.worldLandmarks?.[0]??null,timestamp:data.timestamp,inferenceMs,backend:delegate,capturePath:data.stream?'track':'video'},data.stream);return true;
 }catch(error){
  if(data.frame){if(!data.stream)self.postMessage({type:'pose',landmarks:null,timestamp:data.timestamp,frameUnsupported:true});return false;}
  if(delegate==='GPU'){
   try{delegate='CPU';try{detector.close();}catch{}detector=await createDetector('CPU');self.postMessage({type:'pose',landmarks:null,timestamp:data.timestamp});}
   catch(fallbackError){self.postMessage({type:'error',message:fallbackError.message});}
  }else self.postMessage({type:'error',message:error.message});return false;
 }finally{image.close();}
}
async function consume(readable,mainOrigin,ownedTrack){
 let reader;
 try{
  reader=readable.getReader();streamReader=reader;let clockOffset=Infinity;
  const originOffset=(performance.timeOrigin||0)-mainOrigin;
  for(;;){
   const {value:frame,done}=await reader.read();if(done)break;
   if(hidden){frame.close();continue;}
   const now=performance.now()+originOffset,clock=frame.timestamp/1000;
   // Camera clocks need not share performance.now's epoch. The smallest
   // observed offset aligns them without inventing a sensor-latency estimate.
   if(Number.isFinite(clock))clockOffset=Math.min(clockOffset,now-clock);
   const timestamp=Number.isFinite(clock)?Math.min(now,clock+clockOffset):now;
   if(now-timestamp>100){frame.close();continue;}
   if(!await infer({frame,timestamp,stream:true}))throw new Error('Track frames unsupported');
  }
 }catch{}finally{
  if(reader){try{await reader.cancel();}catch{}try{reader.releaseLock();}catch{}}
  ownedTrack?.stop();streamReader=null;pendingPose=null;poseOutstanding=false;self.postMessage({type:'stream-fallback'});
 }
}
self.onmessage=async({data})=>{
 if(data.type==='init'){
  try{
   const {FilesetResolver,PoseLandmarker}=await import('./vendor/vision_bundle.mjs');
   const vision=await FilesetResolver.forVisionTasks(new URL('./vendor/wasm',self.location.href).href);
   createDetector=backend=>PoseLandmarker.createFromOptions(vision,{
    baseOptions:{modelAssetPath:new URL('./models/pose_landmarker_lite.task',self.location.href).href,delegate:backend},
    ...(backend==='GPU'?{canvas:new OffscreenCanvas(256,256)}:{}),
    runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.55,minPosePresenceConfidence:.55,minTrackingConfidence:.55,outputSegmentationMasks:false
   });
   if(typeof OffscreenCanvas!=='undefined'){try{detector=await createDetector('GPU');delegate='GPU';}catch{}}
   if(!detector)detector=await createDetector('CPU');
   self.postMessage({type:'ready',trackProcessor:typeof MediaStreamTrackProcessor!=='undefined',directFrames:typeof VideoFrame!=='undefined'});
  }catch(error){self.postMessage({type:'error',message:error.message||'Motion tracker could not load.'});}
 }else if(data.type==='camera-track'){
  try{
   const reader=new MediaStreamTrackProcessor({track:data.track,maxBufferSize:1});
   void consume(reader.readable,data.timeOrigin,data.track);
  }catch{
   data.track.stop();
   self.postMessage({type:'stream-fallback'});
  }
 }else if(data.type==='stream'){
  if(!streamReader)void consume(data.readable,data.timeOrigin||0);
 }else if(data.type==='cancel-stream'){
  if(streamReader)await streamReader.cancel().catch(()=>{});
 }else if(data.type==='pose-ack'){poseOutstanding=false;if(pendingPose){const latest=pendingPose;pendingPose=null;deliverPose(latest,true);}
 }else if(data.type==='visibility'){hidden=data.hidden;
 }else if(data.type==='frame'){
  if(streamReader){(data.frame||data.bitmap).close();return;}
  await infer(data);
 }
};
