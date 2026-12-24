let tracker;
self.onmessage=async({data})=>{
 try{
  if(data.start){
   const {FilesetResolver,HandLandmarker}=await import('./mediapipe/vision_bundle.mjs');
   const vision=await FilesetResolver.forVisionTasks(new URL('./mediapipe/wasm',location.href).href);
   tracker=await HandLandmarker.createFromOptions(vision,{
    baseOptions:{modelAssetPath:new URL('./mediapipe/hand_landmarker.task',location.href).href,delegate:'CPU'},
    runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.62,minHandPresenceConfidence:.62,minTrackingConfidence:.6
   });
   postMessage({ready:true,edges:HandLandmarker.HAND_CONNECTIONS});return;
  }
  const {landmarks}=tracker.detectForVideo(data.frame,data.at);
  postMessage({landmarks,at:data.at});
 }catch(e){postMessage({failed:true,reason:e.name})}
 finally{data.frame?.close()}
};
